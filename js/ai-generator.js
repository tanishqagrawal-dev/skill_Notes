/**
 * SKiL MATRiX - AI Model Paper Generator
 * Key: 
 */

const AI_LIMIT = 10;

window.AIGenerator = {
    // Check usage (D1 primary, Firestore fallback)
    getUsageCount: async (uid) => {
        if (!uid || uid === 'guest') return 0;
        try {
            const sb = window.skilDb || window.supabase || (await import('./db-client.js?v=1.0').then(m => m.dbClient).catch(() => null));
            if (sb) {
                const { data } = await sb.from('users').select('model_papers_count').eq('uid', uid).maybeSingle();
                if (data && typeof data.model_papers_count === 'number') return data.model_papers_count;
            }
        } catch (_) {}
        const { db, doc, getDoc } = window.firebaseServices || {};
        if (!db) return 0;
        try {
            const usageRef = doc(db, "ai_usage", uid);
            const snap = await getDoc(usageRef);
            return snap.exists() ? snap.data().count : 0;
        } catch (e) {
            console.error("Usage count error:", e);
            return 0;
        }
    },

    // Increment usage
    incrementUsage: async (uid) => {
        const { db, doc, setDoc, increment, serverTimestamp } = window.firebaseServices || {};
        if (!db) return;
        try {
            const usageRef = doc(db, "ai_usage", uid);
            await setDoc(usageRef, {
                count: increment(1),
                lastUsed: serverTimestamp()
            }, { merge: true });
        } catch (e) { console.error(e); }
    },

    // Per-user anti-repeat helpers (tracks seen paper IDs & signatures per subject + exam type)
    _seenStorageKey: (uid, subjectKey, examType) => {
        const clean = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 60);
        return `skm_seen_papers_${clean(uid || 'guest')}_${clean(subjectKey)}_${clean(examType)}`;
    },

    _getPaperSignature: (paper) => {
        try {
            const firstSec = paper?.sections?.[0]?.questions || [];
            const texts = firstSec.slice(0, 2).map((q) => {
                const sub = Array.isArray(q?.subQuestions) && q.subQuestions[0]?.text;
                return String(q?.text || sub || q?.orQuestion?.text || '').trim().toLowerCase().slice(0, 60);
            }).filter(Boolean).join('|');
            return texts || `p_${JSON.stringify(paper || {}).length}`;
        } catch (_) {
            return '';
        }
    },

    _getSeenPapers: (uid, subjectKey, examType) => {
        try {
            const raw = localStorage.getItem(window.AIGenerator._seenStorageKey(uid, subjectKey, examType));
            const arr = raw ? JSON.parse(raw) : [];
            return Array.isArray(arr) ? arr : [];
        } catch (_) {
            return [];
        }
    },

    _markPaperSeen: (uid, subjectKey, examType, marker) => {
        if (!marker) return;
        try {
            const key = window.AIGenerator._seenStorageKey(uid, subjectKey, examType);
            const seen = window.AIGenerator._getSeenPapers(uid, subjectKey, examType).filter((x) => x !== marker);
            seen.push(marker);
            // Keep last 40 markers so rotation stays fresh without filling localStorage
            localStorage.setItem(key, JSON.stringify(seen.slice(-40)));
        } catch (_) {}
    },

    _pickUnseenPaper: (items, uid, subjectKey, examType, getIdFn, getContentFn) => {
        if (!Array.isArray(items) || items.length === 0) return null;
        const seen = window.AIGenerator._getSeenPapers(uid, subjectKey, examType);
        const seenSet = new Set(seen);
        const lastSeen = seen.length > 0 ? seen[seen.length - 1] : null;

        let pool = items.filter((item) => {
            const marker = getIdFn(item) || window.AIGenerator._getPaperSignature(getContentFn(item));
            return marker && !seenSet.has(marker);
        });

        // If user has seen every stored paper in DB, reset pool but avoid the very last shown paper
        if (pool.length === 0) {
            pool = items.filter((item) => {
                const marker = getIdFn(item) || window.AIGenerator._getPaperSignature(getContentFn(item));
                return !lastSeen || marker !== lastSeen;
            });
            if (pool.length === 0) pool = items;
        }

        const picked = pool[Math.floor(Math.random() * pool.length)];
        const pickedMarker = getIdFn(picked) || window.AIGenerator._getPaperSignature(getContentFn(picked));
        window.AIGenerator._markPaperSeen(uid, subjectKey, examType, pickedMarker);
        return picked;
    },

    // Main paper getter
    getPaper: async (subjectId, subjectName, examType, syllabusContext = "", uid = "guest") => {
        const resolvedUid = window.firebaseServices?.auth?.currentUser?.uid || window.currentUser?.uid || window.currentUser?.id || uid || 'guest';
        const subjectKey = subjectName || subjectId || 'general';
        if (typeof gtag === 'function') {
            gtag('event', 'ai_generate_model_paper', {
                subject_id: subjectId,
                subject_name: subjectName,
                exam_type: examType
            });
        }

        const { db, collection, addDoc, serverTimestamp } = window.firebaseServices || {};

        // Helper: load combined paper pool (Cloudflare D1 generated_papers + static cached_papers.json)
        const loadCombinedPool = async () => {
            const pool = [];
            try {
                const sb = window.skilDb || window.supabase || (await import('./db-client.js?v=1.0')).dbClient;
                if (sb) {
                    const { data: d1Papers, error: d1Err } = await sb
                        .from('generated_papers')
                        .select('id, content')
                        .ilike('subject_name', subjectName || subjectId || '')
                        .eq('exam_type', examType)
                        .order('created_at', { ascending: false })
                        .limit(50);
                    if (!d1Err && Array.isArray(d1Papers)) {
                        for (const row of d1Papers) {
                            try {
                                const parsed = typeof row.content === 'string' ? JSON.parse(row.content) : row.content;
                                if (parsed && parsed.sections) {
                                    pool.push({
                                        marker: row.id ? `d1_${row.id}` : window.AIGenerator._getPaperSignature(parsed),
                                        source: 'd1',
                                        content: parsed
                                    });
                                }
                            } catch (_) {}
                        }
                    }
                }
            } catch (_) {}

            const possiblePaths = ['./data/cached_papers.json', '../data/cached_papers.json', '../../data/cached_papers.json'];
            for (const path of possiblePaths) {
                try {
                    const staticRes = await fetch(path);
                    if (staticRes.ok) {
                        const allPapers = await staticRes.json();
                        if (Array.isArray(allPapers)) {
                            const matches = allPapers.filter((p) =>
                                (p.subjectId?.toLowerCase() === subjectId?.toLowerCase() ||
                                 p.subjectName?.toLowerCase() === subjectName?.toLowerCase()) &&
                                p.examType === examType
                            );
                            for (const p of matches) {
                                if (p && p.content && p.content.sections) {
                                    const sig = window.AIGenerator._getPaperSignature(p.content);
                                    // Avoid duplicating same paper already in D1
                                    if (!pool.some((x) => window.AIGenerator._getPaperSignature(x.content) === sig)) {
                                        pool.push({
                                            marker: p.id ? `static_${p.id}` : sig,
                                            source: 'static',
                                            content: p.content
                                        });
                                    }
                                }
                            }
                        }
                        break;
                    }
                } catch (_) {}
            }
            return pool;
        };

        // 1. DB-FIRST: Serve an UNSEEN paper from the shared pool (D1 + static cache)
        const seenBefore = window.AIGenerator._getSeenPapers(resolvedUid, subjectKey, examType);
        const seenSet = new Set(seenBefore);
        const existingPool = await loadCombinedPool();
        const unseenPool = existingPool.filter((item) => item.marker && !seenSet.has(item.marker));

        if (unseenPool.length > 0) {
            const pick = unseenPool[Math.floor(Math.random() * unseenPool.length)];
            window.AIGenerator._markPaperSeen(resolvedUid, subjectKey, examType, pick.marker);
            if (db) window.AIGenerator.incrementUsage(resolvedUid).catch(() => {});
            console.log(`♻️ Served unseen paper from ${pick.source} pool (${unseenPool.length - 1} unseen left for this user)`);
            return pick.content;
        }

        // 2. POOL EXHAUSTED FOR THIS USER: Check usage limit, then generate a brand-new paper via AI & save it to D1
        try {
            const userObj = window.firebaseServices?.auth?.currentUser || window.currentUser || {};
            const ADMIN_EMAILS = ['tanishqagrawal1103@gmail.com', 'skilmatrix3@gmail.com'];
            const isAdmin = userObj && (userObj.role === 'admin' || userObj.isAdmin || (userObj.email && ADMIN_EMAILS.includes(userObj.email.toLowerCase())));
            if (!isAdmin && resolvedUid && resolvedUid !== 'guest') {
                const candidateBases = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
                    ? ['http://localhost:3000', 'https://skil-matrix-server.onrender.com']
                    : ['https://skil-matrix-server.onrender.com'];
                for (const base of candidateBases) {
                    try {
                        const limitRes = await fetch(`${base}/api/use-feature`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ uid: resolvedUid, feature: 'modelPaper' }),
                            signal: AbortSignal.timeout(10000)
                        });
                        if (!limitRes.ok) {
                            const errData = await limitRes.json().catch(() => ({}));
                            if (limitRes.status === 403 || (errData.error && errData.error.toLowerCase().includes('limit'))) {
                                throw new Error(errData.error || 'Monthly Model Paper limit reached.');
                            }
                        } else {
                            break;
                        }
                    } catch (limitErr) {
                        if (limitErr.message && limitErr.message.toLowerCase().includes('limit')) throw limitErr;
                    }
                }
            }

            console.log("✨ All stored papers seen by this user — generating a fresh unique paper via AI...");
            const filteredSyllabus = window.AIGenerator.filterSyllabus(syllabusContext, examType);
            const avoidFromPool = existingPool
                .slice(-4)
                .map((item) => window.AIGenerator._getPaperSignature(item.content))
                .filter(Boolean);
            const paper = await window.AIGenerator.callGemini(subjectName, examType, filteredSyllabus, {
                setNumber: existingPool.length + 1,
                seed: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
                avoidStems: avoidFromPool
            });

            // Save generated paper permanently to Cloudflare D1 (pool grows for all future users!)
            let savedMarker = window.AIGenerator._getPaperSignature(paper);
            try {
                const sb = window.skilDb || window.supabase || (await import('./db-client.js?v=1.0')).dbClient;
                if (sb) {
                    const { data: insData, error: insErr } = await sb.from('generated_papers').insert([{
                        subject_id: String(subjectId || ''),
                        subject_name: String(subjectName || ''),
                        exam_type: String(examType || 'End Sem'),
                        content: JSON.stringify(paper),
                        generated_by: String(resolvedUid)
                    }]);
                    if (insErr) {
                        console.warn('⚠️ D1 paper save skipped:', insErr.message);
                    } else {
                        const newId = Array.isArray(insData) && insData[0]?.id ? insData[0].id : null;
                        if (newId) savedMarker = `d1_${newId}`;
                        console.log(`✅ New unique paper saved to D1 (pool size is now ${existingPool.length + 1})`);
                    }
                }
            } catch (_) {}
            window.AIGenerator._markPaperSeen(resolvedUid, subjectKey, examType, savedMarker);

            // Background Save to Local Backend (Filesystem)
            const apiBase = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
                ? ''
                : 'https://skil-matrix-server.onrender.com';
            fetch(`${apiBase}/api/save-paper`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ subjectId, subjectName, examType, content: paper })
            }).catch(() => {});

            // Background Save to Firebase (if available)
            if (db) {
                addDoc(collection(db, "generated_papers"), {
                    subjectId, subjectName, examType, content: paper, generatedBy: resolvedUid, createdAt: serverTimestamp() || new Date()
                }).catch(() => {});
                window.AIGenerator.incrementUsage(resolvedUid).catch(() => {});
            }

            return paper;
        } catch (e) {
            console.error("AI Generation failed after pool exhausted, recycling least-recent paper:", e);
            if (existingPool.length > 0) {
                const lastSeen = seenBefore.length > 0 ? seenBefore[seenBefore.length - 1] : null;
                const recyclePool = existingPool.filter((item) => !lastSeen || item.marker !== lastSeen);
                const pick = (recyclePool.length > 0 ? recyclePool : existingPool)[Math.floor(Math.random() * (recyclePool.length > 0 ? recyclePool.length : existingPool.length))];
                window.AIGenerator._markPaperSeen(resolvedUid, subjectKey, examType, pick.marker);
                return pick.content;
            }
            // Final try: Legacy API (local Node.js server or Render)
            try {
                const apiBase = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
                    ? ''
                    : 'https://skil-matrix-server.onrender.com';
                const apiRes = await fetch(`${apiBase}/api/get-random-paper?subjectId=${encodeURIComponent(subjectId)}&examType=${encodeURIComponent(examType)}`);
                if (apiRes.ok) {
                    const data = await apiRes.json();
                    return data.paper;
                }
            } catch (_) {}
            throw new Error("AI is offline and no cached papers found for this subject. Please try again later.");
        }
    },

    // Filter syllabus based on exam type (works with both HTML and plain-text/markdown syllabi)
    filterSyllabus: (html, type) => {
        if (!html) return "";
        const temp = document.createElement("div");
        temp.innerHTML = html;
        const plainText = (temp.innerText || temp.textContent || html).replace(/\s+\n/g, '\n').trim();
        const t = String(type || '').toUpperCase();

        if (t.includes('MST 1') || t === 'MST1') {
            const u1 = window.AIGenerator.getExactUnitSyllabus(html, 1);
            const u2 = window.AIGenerator.getExactUnitSyllabus(html, 2);
            const combined = [u1, u2].filter(Boolean).join('\n\n').trim();
            if (combined) return combined;
        } else if (t.includes('MST 2') || t === 'MST2') {
            const u3 = window.AIGenerator.getExactUnitSyllabus(html, 3);
            const u4 = window.AIGenerator.getExactUnitSyllabus(html, 4);
            const combined = [u3, u4].filter(Boolean).join('\n\n').trim();
            if (combined) return combined;
        }

        // Fallback: legacy <h4>+<p> extraction or full plain text
        const units = Array.from(temp.querySelectorAll("h4"));
        const contents = Array.from(temp.querySelectorAll("p"));
        if (units.length > 0) {
            let filtered = [];
            units.forEach((u, i) => {
                const title = u.innerText;
                const desc = contents[i] ? contents[i].innerText : "";
                const unitText = `${title}\n${desc}`;
                if (t.includes('MST 1')) {
                    if (/unit\s*(i|1)\b|unit\s*(ii|2)\b/i.test(title)) filtered.push(unitText);
                } else if (t.includes('MST 2')) {
                    if (/unit\s*(iii|3)\b|unit\s*(iv|4)\b/i.test(title)) filtered.push(unitText);
                } else {
                    filtered.push(unitText);
                }
            });
            if (filtered.length > 0) return filtered.join("\n\n");
        }
        return plainText;
    },

    getExactUnitSyllabus: (html, unitNumber) => {
        if (!html) return "";
        const temp = document.createElement("div");
        temp.innerHTML = html;
        const text = temp.innerText || temp.textContent || html;
        
        // Find all matches of Unit headers in the text
        const regex = /\bunit\b\s*[-–: ]*\s*\b(i|ii|iii|iv|v|1|2|3|4|5)\b/gi;
        let matches = [];
        let match;
        while ((match = regex.exec(text)) !== null) {
            const matchedNumText = match[1].toLowerCase();
            let matchedUnitNum = 0;
            if (["1", "i", "one"].includes(matchedNumText)) matchedUnitNum = 1;
            else if (["2", "ii", "two"].includes(matchedNumText)) matchedUnitNum = 2;
            else if (["3", "iii", "three"].includes(matchedNumText)) matchedUnitNum = 3;
            else if (["4", "iv", "four"].includes(matchedNumText)) matchedUnitNum = 4;
            else if (["5", "v", "five"].includes(matchedNumText)) matchedUnitNum = 5;
            
            matches.push({
                index: match.index,
                length: match[0].length,
                unit: matchedUnitNum
            });
        }
        
        // Sort matches by index
        matches.sort((a, b) => a.index - b.index);
        
        // Find the match for the chosen unit number
        const unitMatchIndex = matches.findIndex(m => m.unit === unitNumber);
        if (unitMatchIndex !== -1) {
            const startIdx = matches[unitMatchIndex].index;
            const nextMatch = matches[unitMatchIndex + 1];
            const endIdx = nextMatch ? nextMatch.index : text.length;
            const exactText = text.substring(startIdx, endIdx).trim();
            if (exactText) return exactText;
        }
        
        // Sibling/DOM Fallback:
        let headerElement = null;
        const romanMap = {
            1: ["i", "1", "one"],
            2: ["ii", "2", "two"],
            3: ["iii", "3", "three"],
            4: ["iv", "4", "four"],
            5: ["v", "5", "five"]
        };
        const targets = romanMap[unitNumber] || [];
        for (let el of temp.querySelectorAll("h4, h3, strong, p, div")) {
            const elText = el.innerText.trim().toLowerCase();
            const headingRegex = new RegExp(`\\bunit\\b\\s*[-:]?\\s*\\b(${targets.join("|")})\\b`, "i");
            if (headingRegex.test(elText)) {
                headerElement = el;
                break;
            }
        }
        
        if (headerElement) {
            let content = [headerElement.innerText];
            let sibling = headerElement.nextElementSibling;
            while (sibling) {
                const sibText = sibling.innerText.trim().toLowerCase();
                let isNextHeader = false;
                if (["h3", "h4"].includes(sibling.tagName.toLowerCase())) {
                    isNextHeader = true;
                } else {
                    const unitRegex = /\bunit\b\s*[-:]?\\s*\b(i|ii|iii|iv|v|1|2|3|4|5)\b/i;
                    if (unitRegex.test(sibText)) {
                        isNextHeader = true;
                    }
                }
                
                if (isNextHeader) break;
                
                content.push(sibling.innerText);
                sibling = sibling.nextElementSibling;
            }
            return content.join("\n").trim();
        }
        
        const h4s = Array.from(temp.querySelectorAll("h4"));
        const ps = Array.from(temp.querySelectorAll("p"));
        if (h4s.length > 0) {
            let foundIdx = -1;
            h4s.forEach((h, idx) => {
                const hText = h.innerText.toLowerCase();
                const headingRegex = new RegExp(`\\bunit\\b\\s*[-:]?\\s*\\b(${targets.join("|")})\\b`, "i");
                if (headingRegex.test(hText)) {
                    foundIdx = idx;
                }
            });
            if (foundIdx !== -1) {
                const title = h4s[foundIdx].innerText;
                const desc = ps[foundIdx] ? ps[foundIdx].innerText : "";
                return `${title}\n${desc}`;
            }
        }
        
        return text.trim();
    },

    callGemini: async (subject, type, syllabus, variety = null) => {
        const isMST = type.includes('MST');
        const varietyInstruction = variety ? `
        Paper Variation: Generate a FRESH, UNIQUE Set #${variety.setNumber || 1} (Variation ID: ${variety.seed || Date.now()}).
        Focus on different angles, numericals, comparisons, and subtopics from the syllabus than previous papers.${
            Array.isArray(variety.avoidStems) && variety.avoidStems.length > 0
                ? `\n        DO NOT repeat these previously asked opening questions:\n        - ${variety.avoidStems.join('\n        - ')}`
                : ''
        }` : '';
        
        let structureInstructions = "";
        if (isMST) {
            structureInstructions = `
            STRICT MST STRUCTURE (20 Marks Total):
            - NO MCQS.
            - Q1: i (2 marks), ii (3 marks), iii (5 marks) OR iv (5 marks). Total: 10.
            - Q2: i (2 marks), ii (3 marks), iii (5 marks) OR iv (5 marks). Total: 10.
            - SUM: 10 + 10 = 20 marks.
            - Sections: "Section A" for Q1, "Section B" for Q2.
            - DO NOT INCLUDE unit names or numbers in Section titles.
            `;
        } else {
            structureInstructions = `
            STRICT END SEM STRUCTURE (60 Marks Total):
            - 5 Sections (Section A to E). 12 Marks per section.
            - Absolute numbering from Q1 to Q15 across all sections.
            - Each Section has exactly 3 questions:
              - First: 2 marks.
              - Second: 4 marks.
              - Third: "a" (6 marks) OR "b" (6 marks).
            - Example Section A: Q1 (2), Q2 (4), Q3 a (6) OR Q3 b (6).
            - Example Section B: Q4 (2), Q5 (4), Q6 a (6) OR Q6 b (6).
            - Total per section: 12. SUM: 12 * 5 = 60 marks.
            - DO NOT INCLUDE unit names or numbers in Section titles. Just use "Section A", "Section B", etc.
            `;
        }

        const prompt = `You are an expert exam paper setter for SKiL MATRiX. 
        Create a high-quality Model Question Paper for "${subject}" (${type}). 
        Syllabus Context (Use ONLY these units): ${syllabus || "Official university pattern"}.
        
        ${structureInstructions}
        ${varietyInstruction}
        
        Guidelines:
        1. If MST 1: Include ONLY questions from Unit 1 and Unit 2 topics in the Syllabus Context above.
        2. If MST 2: Include ONLY questions from Unit 3 and Unit 4 topics in the Syllabus Context above.
        3. If End Sem: Cover all 5 Units proportionally from the Syllabus Context above.
        4. Write clear, complete, exam-grade university questions strictly aligned with the Syllabus Context (no off-syllabus filler).
        5. EVERY sub-question and OR-question must include: marks, bl (01-04), co (01-05), po (1-12), pso (1-3).
        6. In JSON, "id" for each question MUST be ONLY the number string like "1", "2", "3" (DO NOT include "Q" or "Q." inside "id").
        
        Format: JSON only.
        For End Sem 2-mark and 4-mark questions (Q1, Q2, Q4, Q5, Q7, Q8, Q10, Q11, Q13, Q14), put the question directly in "text" and "marks" (do NOT include "subQuestions" or "orQuestion").
        For End Sem 6-mark choice questions (Q3, Q6, Q9, Q12, Q15), put choice (a) in "subQuestions": [{"id": "a", ...}] and choice (b) in "orQuestion": {"id": "b", ...}.
        For MST 1 / MST 2, Q1 and Q2 each have "subQuestions": [i (2m), ii (3m), iii (5m)] and "orQuestion": {"id": "iv", "marks": "5", ...}.
        Structure: {
            "university": "SKiL MATRiX",
            "examTitle": "${type} 2026",
            "subjectCode": "SKL-MOD",
            "subjectName": "${subject}",
            "sections": [
                {
                    "title": "Section A",
                    "questions": [
                        {
                            "id": "1",
                            "text": "...",
                            "marks": "2",
                            "bl": "01",
                            "co": "01",
                            "po": "1",
                            "pso": "1"
                        }
                    ]
                }
            ]
        }`;

        let responseContent = null;

        // Route through server-only dual-model AI endpoint (zero keys/models on client)
        const candidateBases = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
            ? ['http://localhost:3000', 'https://skil-matrix-server.onrender.com']
            : ['https://skil-matrix-server.onrender.com'];

        for (const backendUrl of candidateBases) {
            try {
                const res = await fetch(`${backendUrl}/api/ai/generate-raw`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ prompt, isJson: true })
                });
                if (res.ok) {
                    const data = await res.json();
                    if (data && data.success && data.content) {
                        responseContent = data.content;
                        break;
                    }
                }
            } catch (_) {}
        }

        if (!responseContent) {
            throw new Error("AI Paper Generation temporarily unavailable.");
        }
        
        const cleanedText = responseContent.replace(/```json|```/g, '').trim();
        return JSON.parse(cleanedText);
    },

    renderPaperHTML: (paper) => {
        const today = new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
        const sections = Array.isArray(paper?.sections) ? paper.sections : [];
        const isMstDoc = String(paper?.examTitle || '').toUpperCase().includes('MST');
        let globalQNum = 0;

        return `
        <div class="exam-container" id="printable-paper" style="background: white; color: black; padding: ${isMstDoc ? '12px 18px' : '16px 20px'}; font-family: 'Times New Roman', Times, serif; position: relative; width: 194mm; max-width: 100%; margin: 0 auto; line-height: ${isMstDoc ? '1.34' : '1.42'}; box-shadow: 0 0 10px rgba(0,0,0,0.1); box-sizing: border-box; overflow-wrap: break-word; word-break: break-word;">
            
            <style>
                .exam-container { 
                    position: relative; 
                    background-color: white;
                }
                /* Robust repeating watermark for multi-page PDF */
                .exam-container::before {
                    content: "";
                    position: absolute;
                    top: 0; left: 0; width: 100%; height: 100%;
                    background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='400' height='400' opacity='0.07'><text x='50%' y='50%' text-anchor='middle' fill='black' font-size='40' font-family='sans-serif' transform='rotate(-45 200,200)' font-weight='900'>SKiL MATRiX</text></svg>");
                    background-repeat: repeat;
                    opacity: 1;
                    pointer-events: none;
                    z-index: 0;
                }
                .section-header-pro { page-break-before: auto; page-break-after: avoid; break-after: avoid; }
                .question-block-pro { page-break-inside: auto; break-inside: auto; margin-bottom: ${isMstDoc ? '10px' : '16px'}; position: relative; z-index: 1; }
                .sub-question-row { page-break-inside: avoid; break-inside: avoid; display: flex; margin-bottom: ${isMstDoc ? '5px' : '7px'}; align-items: flex-start; }
            </style>

            <!-- Top Header Extras -->
            <div style="display: flex; justify-content: space-between; font-size: ${isMstDoc ? '0.8rem' : '0.85rem'}; margin-bottom: ${isMstDoc ? '0.3rem' : '0.5rem'}; font-weight: bold; position: relative; z-index: 1;">
                <div>No. of Questions: ${sections.reduce((acc, s) => acc + (Array.isArray(s.questions) ? s.questions.length : 0), 0)}</div>
                <div>Enrollment No. ________________</div>
            </div>

            <!-- Header Section -->
            <div style="display: flex; align-items: center; margin-bottom: ${isMstDoc ? '0.6rem' : '1rem'}; position: relative; z-index: 1; border-bottom: 1px solid #000; padding-bottom: ${isMstDoc ? '6px' : '10px'};">
                <div style="flex: 0 0 ${isMstDoc ? '80px' : '100px'};">
                    <img src="${paper.logoUrl || window._smInvoiceLogoDataUrl || '/assets/logo_transparent.png'}" alt="Logo" style="width: ${isMstDoc ? '56px' : '70px'}; height: ${isMstDoc ? '56px' : '70px'}; object-fit: contain; display: block;">
                </div>
                <div style="flex: 1; text-align: center;">
                    <h2 style="margin: 0; font-size: ${isMstDoc ? '1.15rem' : '1.3rem'}; font-weight: bold; text-transform: uppercase;">Faculty of Engineering</h2>
                    <h3 style="margin: 2px 0; font-size: ${isMstDoc ? '1.05rem' : '1.2rem'}; font-weight: bold;">${paper.examTitle} Examination ${today}</h3>
                    <h3 style="margin: 2px 0; font-size: ${isMstDoc ? '0.98rem' : '1.1rem'}; font-weight: bold;">${paper.subjectCode || 'SKL2026'} / ${paper.subjectName}</h3>
                    <div style="font-weight: bold; font-size: ${isMstDoc ? '0.85rem' : '1rem'};">(T)</div>
                </div>
            </div>

            <!-- Metadata Grid -->
            <div style="display: grid; grid-template-columns: 1.2fr 1fr; border-bottom: 2px solid black; padding: 4px 0; margin-bottom: ${isMstDoc ? '0.65rem' : '1rem'}; font-size: ${isMstDoc ? '0.86rem' : '0.95rem'}; position: relative; z-index: 1; font-weight: bold;">
                <div>
                    <div>Programme: B.Tech. / B.Sc.</div>
                    <div>Duration: ${isMstDoc ? '1 Hour' : '3 Hours'}</div>
                </div>
                <div>
                    <div>Branch/Specialization: CSE</div>
                    <div>Maximum Marks: ${isMstDoc ? '20' : '60'}</div>
                </div>
            </div>

            <div style="font-size: ${isMstDoc ? '0.78rem' : '0.85rem'}; line-height: 1.35; margin-bottom: ${isMstDoc ? '0.8rem' : '1.3rem'}; position: relative; z-index: 1; padding: ${isMstDoc ? '6px 9px' : '10px'}; border: 1px dashed #ccc; background: rgba(0,0,0,0.02);">
                <b>Note:</b> This is an AI-generated sample paper by <b>SKiL MATRiX</b> for practice purposes only. It is not an official university question paper. Do not misuse or distribute this as an original document. Assume suitable data if necessary.
            </div>

            <!-- Question Sections -->
            <div class="sections-content" style="position: relative; z-index: 1;">
                ${sections.map((s) => `
                    <div class="section-header-pro" style="margin-top: ${isMstDoc ? '0.85rem' : '1.3rem'};">
                        <div style="display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 1.5px solid #000; padding-bottom: 2px; margin-bottom: ${isMstDoc ? '8px' : '12px'};">
                            <h4 style="margin: 0; font-size: ${isMstDoc ? '0.95rem' : '1.05rem'}; font-weight: 900; text-transform: uppercase;">${s.title} (Answer all question(s))</h4>
                            <div style="font-size: 0.8rem; font-weight: bold; display: flex; gap: 10px; text-align: center; align-items: center;">
                                <div style="width: 44px; white-space: nowrap;">Marks</div>
                                <div style="width: 26px; white-space: nowrap;">BL</div>
                                <div style="width: 26px; white-space: nowrap;">CO</div>
                                <div style="width: 26px; white-space: nowrap;">PO</div>
                                <div style="width: 32px; white-space: nowrap;">PSO</div>
                            </div>
                        </div>
                        
                        ${(s.questions || []).map((rawQ) => {
                            globalQNum++;
                            const q = { ...rawQ };
                            const cleanQId = String(q.id ?? globalQNum).replace(/^\s*q[\s.:-]*/i, '').replace(/\.+$/, '').trim() || String(globalQNum);
                            let subQs = Array.isArray(q.subQuestions) ? q.subQuestions.filter(sq => sq && String(sq.text || '').trim()) : [];
                            let orQ = (q.orQuestion && String(q.orQuestion.text || '').trim()) ? q.orQuestion : null;
                            let mainText = String(q.text || '').trim();

                            // If main question is empty and only orQuestion exists (e.g. Q1/Q2 put inside orQuestion), promote orQuestion to main
                            if (subQs.length === 0 && !mainText && orQ) {
                                mainText = String(orQ.text).trim();
                                q.marks = q.marks || orQ.marks;
                                q.bl = q.bl || orQ.bl;
                                q.co = q.co || orQ.co;
                                q.po = q.po || orQ.po;
                                q.pso = q.pso || orQ.pso;
                                orQ = null;
                            }

                            // For End Sem choice questions where both 'a' and 'b' were placed in subQuestions, split 'b' into orQuestion
                            const isMstPaper = String(paper.examTitle || '').toUpperCase().includes('MST');
                            if (!isMstPaper && subQs.length === 2 && !orQ) {
                                orQ = subQs[1];
                                subQs = [subQs[0]];
                            }

                            return `
                            <!-- Main Question Block -->
                            <div class="question-block-pro" style="display: flex; font-size: 0.96rem;">
                                <div style="flex: 0 0 42px; font-weight: bold;">Q.${cleanQId}</div>
                                <div style="flex: 1; min-width: 0;">
                                    ${subQs.length > 0 ? subQs.map((sq, sqIdx) => {
                                        const cleanSqId = String(sq.id ?? (sqIdx + 1)).replace(/\.+$/, '').trim();
                                        return `
                                        <div class="sub-question-row">
                                            <div style="flex: 0 0 24px; font-weight: 600;">${cleanSqId}.</div>
                                            <div style="flex: 1; min-width: 0; padding-right: 10px;">
                                                <div>${sq.text}</div>
                                                ${sq.options ? `
                                                    <div style="display: grid; grid-template-columns: 1fr 1fr; margin-top: 5px; font-size: 0.9rem;">
                                                        ${sq.options.map(opt => `<div>${opt}</div>`).join('')}
                                                    </div>
                                                ` : ''}
                                            </div>
                                            <div style="flex: 0 0 194px; display: flex; gap: 10px; justify-content: flex-end; font-weight: bold; text-align: center; font-size: 0.84rem;">
                                                <div style="width: 44px;">${sq.marks || '2'}</div>
                                                <div style="width: 26px;">${sq.bl || '01'}</div>
                                                <div style="width: 26px;">${sq.co || '01'}</div>
                                                <div style="width: 26px;">${sq.po || '1'}</div>
                                                <div style="width: 32px;">${sq.pso || '1'}</div>
                                            </div>
                                        </div>`;
                                    }).join('') : `
                                        <div class="sub-question-row">
                                            <div style="flex: 1; min-width: 0; padding-right: 10px;">${mainText}</div>
                                            <div style="flex: 0 0 194px; display: flex; gap: 10px; justify-content: flex-end; font-weight: bold; text-align: center; font-size: 0.84rem;">
                                                <div style="width: 44px;">${q.marks || '2'}</div>
                                                <div style="width: 26px;">${q.bl || '01'}</div>
                                                <div style="width: 26px;">${q.co || '01'}</div>
                                                <div style="width: 26px;">${q.po || '1'}</div>
                                                <div style="width: 32px;">${q.pso || '1'}</div>
                                            </div>
                                        </div>
                                    `}
                                    
                                    ${orQ ? `
                                        <div style="text-align: center; font-weight: bold; margin: ${isMstDoc ? '5px 0' : '10px 0'}; font-size: ${isMstDoc ? '0.84rem' : '0.9rem'}; page-break-inside: avoid; break-inside: avoid;">(OR)</div>
                                        <div style="display: flex; page-break-inside: avoid; break-inside: avoid; align-items: flex-start;">
                                            <div style="flex: 0 0 24px; font-weight: bold;">${isMstPaper ? 'iv.' : 'b.'}</div>
                                            <div style="flex: 1; min-width: 0; padding-right: 10px;">${orQ.text || ''}</div>
                                            <div style="flex: 0 0 194px; display: flex; gap: 10px; justify-content: flex-end; font-weight: bold; text-align: center; font-size: 0.84rem;">
                                                <div style="width: 44px;">${orQ.marks || '6'}</div>
                                                <div style="width: 26px;">${orQ.bl || '01'}</div>
                                                <div style="width: 26px;">${orQ.co || '01'}</div>
                                                <div style="width: 26px;">${orQ.po || '1'}</div>
                                                <div style="width: 32px;">${orQ.pso || '1'}</div>
                                            </div>
                                        </div>
                                    ` : ''}
                                </div>
                            </div>`;
                        }).join('')}
                    </div>
                `).join('')}
            </div>

            <div style="text-align: center; margin-top: ${isMstDoc ? '1.1rem' : '2rem'}; font-weight: bold; font-size: 1rem; letter-spacing: 5px; page-break-inside: avoid; break-inside: avoid; position: relative; z-index: 1;">
                ******
            </div>
            
            <div style="margin-top: ${isMstDoc ? '0.75rem' : '1.5rem'}; text-align: right; font-size: 0.75rem; color: #666; font-style: italic; position: relative; z-index: 1;">
                For more resources visit <a href="https://skilmatrix.site/" style="color: #666; text-decoration: none;">skilmatrix.site</a>
            </div>
        </div>
        `;
    },

    downloadAsPDF: (paperHTML, fileName) => {
        const opt = {
            margin: [8, 8, 10, 8],
            filename: fileName,
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: { scale: 2, useCORS: true, scrollY: 0 },
            pagebreak: { mode: ['css', 'legacy'] },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
        };
        
        // Use html2pdf if available
        if (window.html2pdf) {
            const container = document.createElement("div");
            container.style.cssText = "position:fixed;left:-9999px;top:0;width:194mm;background:#fff;";
            container.innerHTML = paperHTML;
            document.body.appendChild(container); // Temporarily add to DOM for rendering
            window.html2pdf().from(container.firstElementChild || container).set(opt).save().then(() => {
                document.body.removeChild(container);
            }).catch(() => {
                if (container.parentNode) document.body.removeChild(container);
            });
        } else {
            // Load and run
            const script = document.createElement('script');
            script.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
            script.onload = () => window.AIGenerator.downloadAsPDF(paperHTML, fileName);
            document.head.appendChild(script);
        }
    },

    getSummary: async (subjectName, summaryType, syllabusText, unitNumber) => {

        let cleanSyllabus = "";
        if (summaryType === 'single-unit' && unitNumber) {
            cleanSyllabus = window.AIGenerator.getExactUnitSyllabus(syllabusText, unitNumber);
            if (!cleanSyllabus) {
                cleanSyllabus = syllabusText ? syllabusText.replace(/<[^>]*>?/gm, '').trim() : "Official university curriculum";
            }
        } else {
            cleanSyllabus = syllabusText ? syllabusText.replace(/<[^>]*>?/gm, '').trim() : "Official university curriculum";
        }

        let prompt = "";
        if (summaryType === 'single-unit' && unitNumber) {
            prompt = `You are a world-class academic tutor. Create a highly structured, concise, and systematic Concept Revision Summary for ONLY Unit ${unitNumber} of the subject "${subjectName}" based on the following syllabus context:
            
            Syllabus:
            ${cleanSyllabus}
            
            Guidelines:
            1. Focus strictly, exclusively, and only on the topics belonging to Unit ${unitNumber} explicitly listed in the Syllabus block above.
            2. STRICT CRITICAL REQUIREMENT: You must NOT include, explain, or define topics (such as Turing Test, Intelligent Agents, PEAS framework, or Agent Architectures) unless they are explicitly written inside the "Syllabus" text provided above. If a topic is not mentioned in the provided Syllabus text, you MUST NOT include it in the summary. Focus only on summarizing the exact topics provided (e.g. if BFS/DFS are listed, explain BFS/DFS; if Production Systems are listed, explain Production Systems).
            3. Keep the summary extremely concise, crisp, and high-yield. Explain every concept in at most 1-2 brief, direct sentences. Avoid long descriptions or wordy explanations.
            4. Structure the summary topic-by-topic matching the syllabus units. Use clear, bold headings for each sub-topic.
            5. Explain concepts point-by-point with bold terminology prefixes (e.g., "- **Production System**: A structure that..."). Do NOT use paragraphs.
            6. Highlight formal definitions of core terms inside blockquotes (e.g., "> **Definition - [Term]**: [Definition text]").
            7. Use comparison tables to summarize parameters, algorithms, or theories. Keep columns clean.
            8. Do NOT generate any ASCII/text flowcharts, diagrams, or boxes to avoid mobile/screen overflow issues.
            9. Include key mathematical formulas, algorithms, or equations if applicable. Make sure equations are written on separate lines.
            10. The output must be structured for rapid, efficient student revision before examinations. Use extremely clean, premium Markdown formatting. No raw HTML.
            11. Do NOT include any topics or definitions from other units or outside the provided Syllabus context. Your summary must match ONLY the topics listed in the Syllabus context above.`;
        } else {
            prompt = `You are a world-class academic tutor. Create a highly structured, concise, and systematic Unit-Wise Concept Revision Summary for the subject "${subjectName}" based on the following syllabus context:
            
            Syllabus:
            ${cleanSyllabus}
            
            Guidelines:
            1. Divide the summary clearly by units found in the syllabus using the exact same heading format \`## Unit X: [Unit Title]\` for EVERY unit (Unit 1, Unit 2, Unit 3, etc.) and \`### [Topic]\` for every sub-topic so all units have identical formatting and detail.
            2. Focus strictly, exclusively, and only on the topics explicitly listed in the Syllabus block above.
            3. STRICT CRITICAL REQUIREMENT: You must NOT include, explain, or define topics (such as Turing Test, Intelligent Agents, PEAS framework, or Agent Architectures) unless they are explicitly written inside the "Syllabus" text provided above. If a topic is not mentioned in the provided Syllabus text, you MUST NOT include it in the summary.
            4. Keep the summary extremely concise, crisp, and high-yield. Explain every concept in at most 1-2 brief, direct sentences. Avoid long descriptions or wordy explanations.
            5. For EACH unit, structure the summary topic-by-topic matching the syllabus topics. Use clear, bold headings for each sub-topic.
            6. Explain concepts point-by-point with bold terminology prefixes. Do NOT use paragraphs.
            7. Highlight formal definitions of core terms inside blockquotes (e.g., "> **Definition - [Term]**: [Definition text]").
            8. Use comparison tables to summarize parameters, algorithms, or theories. Keep columns clean.
            9. Do NOT generate any ASCII/text flowcharts, diagrams, or boxes to avoid mobile/screen overflow issues.
            10. Include key mathematical formulas, algorithms, or equations if applicable. Make sure equations are written on separate lines.
            11. The output must be structured for rapid, efficient student revision before examinations. Use extremely clean, premium Markdown formatting. No raw HTML.
            12. Do NOT include any topics or definitions from other units or outside the provided Syllabus context. Your summary must match ONLY the topics listed in the Syllabus context above.`;
        }

        let responseContent = null;
        const candidateBases = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
            ? ['http://localhost:3000', 'https://skil-matrix-server.onrender.com']
            : ['https://skil-matrix-server.onrender.com'];

        for (const backendUrl of candidateBases) {
            try {
                const res = await fetch(`${backendUrl}/api/ai/generate-raw`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ prompt, isJson: false })
                });
                if (res.ok) {
                    const data = await res.json();
                    if (data && data.success && data.content) {
                        responseContent = data.content;
                        break;
                    }
                }
            } catch (_) {}
        }

        if (!responseContent) {
            throw new Error("AI Summary service is temporarily busy. Please try again shortly.");
        }

        return responseContent;
    }
};
