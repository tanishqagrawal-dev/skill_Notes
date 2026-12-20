let storageConfig = null;
let storageConfigLoadedAt = 0;
let supabaseClients = [];
const CLIENT_CONFIG_TTL_MS = 60 * 1000;

// Initialize Dynamic Configuration (with TTL refresh for provider recovery)
async function getStorageConfig(forceRefresh = false) {
    if (!forceRefresh && storageConfig && (Date.now() - storageConfigLoadedAt) < CLIENT_CONFIG_TTL_MS) {
        return storageConfig;
    }
    
    const API_BASE = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') 
        ? '' 
        : 'https://skil-matrix-server.onrender.com';

    try {
        const { dbClient } = await import('./db-client.js?v=1.0');
        storageConfig = { success: true, r2Enabled: true, databases: [] };
        storageConfigLoadedAt = Date.now();
        supabaseClients = [{ id: 'cloudflare_d1', healthy: true, client: dbClient }];
        return storageConfig;
    } catch (e) {
        console.error("Failed to load Cloudflare DB client:", e);
        throw e;
    }
}

// Upload to specific Supabase client with 1-Year Immutable CDN Cache
async function uploadToSupabase(sbClient, filePath, file) {
    const { data: uploadData, error: uploadError } = await sbClient.storage
        .from('notes')
        .upload(filePath, file, { 
            upsert: true,
            cacheControl: '31536000' // 1 Year Immutable Browser & CDN Cache (Saves 95% Egress)
        });

    if (uploadError) throw uploadError;

    const { data: { publicUrl } } = sbClient.storage
        .from('notes')
        .getPublicUrl(filePath);

    return { publicUrl, storageKey: uploadData?.path || `notes/${filePath}` };
}

// Upload to Cloudflare R2 via Backend Proxy
async function uploadToR2(filename, file) {
    const API_BASE = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') 
        ? '' 
        : 'https://skil-matrix-server.onrender.com';

    // 1. Get Presigned URL
    const urlRes = await fetch(`${API_BASE}/api/get-r2-upload-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename, contentType: file.type || 'application/pdf', size: file.size })
    });
    const urlData = await urlRes.json();
    if (!urlData.success) throw new Error(urlData.error);

    // 2. Upload file directly to R2
    const uploadRes = await fetch(urlData.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'application/pdf' },
        body: file
    });
    
    if (!uploadRes.ok) throw new Error(`R2 Upload failed with status ${uploadRes.status}`);

    return { publicUrl: urlData.publicUrl, storageKey: filename };
}

/**
 * Verifies that the selected college, stream, and branch are active before
 * uploading files or inserting into pending_notes.
 */
async function verifyActiveAcademicContext(metadata) {
    const college = (metadata?.college || '').trim();
    const stream = (metadata?.stream || '').trim();
    const branch = (metadata?.branch || '').trim();
    if (!college || college.toLowerCase() === 'unknown') return;

    const primaryClient = supabaseClients[0]?.client;
    if (!primaryClient) return;

    const { data: cols, error: colErr } = await primaryClient
        .from('colleges')
        .select('id, name, status');
    if (colErr) {
        if (colErr.code === '42P01' || colErr.code === '42703' || /does not exist/i.test(colErr.message || '')) return;
        throw new Error(`Academic validation failed: ${colErr.message}`);
    }
    const cLower = college.toLowerCase();
    const matchedCol = (cols || []).find(
        c => (c.id && c.id.toLowerCase() === cLower) || (c.name && c.name.toLowerCase() === cLower)
    );
    if (matchedCol && matchedCol.status && matchedCol.status !== 'active') {
        throw new Error(`Cannot upload note: college "${matchedCol.name || matchedCol.id}" is archived.`);
    }
    const collegeId = matchedCol ? matchedCol.id : college;

    const [strRes, brRes] = await Promise.all([
        primaryClient.from('academic_streams').select('id, stream_key, name, is_active').eq('college_id', collegeId),
        primaryClient.from('academic_branches').select('id, stream_id, branch_key, name, is_active').eq('college_id', collegeId)
    ]);
    if (strRes.error && strRes.error.code !== '42P01' && !/does not exist/i.test(strRes.error.message || '')) {
        throw new Error(`Academic stream validation failed: ${strRes.error.message}`);
    }
    if (brRes.error && brRes.error.code !== '42P01' && !/does not exist/i.test(brRes.error.message || '')) {
        throw new Error(`Academic branch validation failed: ${brRes.error.message}`);
    }

    const streams = strRes.data || [];
    const branches = brRes.data || [];
    let matchedStream = null;
    if (stream && stream.toLowerCase() !== 'unknown' && stream.toLowerCase() !== 'general') {
        const sLower = stream.toLowerCase();
        matchedStream = streams.find(
            s => s.id === stream || (s.stream_key && s.stream_key.toLowerCase() === sLower) || (s.name && s.name.toLowerCase() === sLower)
        );
        if (matchedStream && matchedStream.is_active === false) {
            throw new Error(`Cannot upload note: stream "${matchedStream.name || matchedStream.stream_key}" is archived.`);
        }
    }
    if (branch && branch.toLowerCase() !== 'unknown') {
        const bLower = branch.toLowerCase();
        const brCandidates = branches.filter(
            b => b.id === branch || (b.branch_key && b.branch_key.toLowerCase() === bLower) || (b.name && b.name.toLowerCase() === bLower)
        );
        const matchedBranch = (matchedStream ? brCandidates.find(b => b.stream_id === matchedStream.id) : null) || brCandidates[0];
        if (matchedBranch && matchedBranch.is_active === false) {
            throw new Error(`Cannot upload note: branch "${matchedBranch.name || matchedBranch.branch_key}" is archived.`);
        }
    }
}

window.uploadNoteToFirebase = async function (file, metadata) {
    if (!file) return;

    const fileExt = file.name.split('.').pop().toLowerCase();
    const isPdf = fileExt === 'pdf';

    if (!isPdf) {
        const docLimit = 10 * 1024 * 1024; // 10MB
        if (file.size > docLimit) {
            throw new Error("Non-PDF documents (Word, PPT, etc.) are limited to 10MB. Please convert it to PDF or upload a smaller file.");
        }
    } else {
        const maxAllowedSize = 25 * 1024 * 1024; // 25MB
        if (file.size > maxAllowedSize) {
            throw new Error("PDF file size exceeds the 25MB limit. Please upload a smaller file.");
        }
    }

    try {
        const statusEl = document.getElementById('upload-status-text');
        const progressBar = document.getElementById('upload-progress');
        
        if (statusEl) statusEl.innerText = "🔄 Initializing storage systems...";
        if (progressBar) progressBar.style.width = '10%';

        await getStorageConfig();

        // ── 0. Academic Context Validation (Reject archived college/stream/branch) ──
        await verifyActiveAcademicContext(metadata);

        const currentUser = window.currentUser || window.authStatus?.data?.currentUser || {};
        const uploaderEmail = currentUser.email || 'guest@example.com';
        
        const fileExt = file.name.split('.').pop();
        const fileName = `${Date.now()}_${Math.random().toString(36).substr(2, 9)}.${fileExt}`;
        const filePath = `${metadata.college || 'general'}/${fileName}`;

        // ── Duplicate Check (Resilient across healthy/available Databases) ───
        if (statusEl) statusEl.innerText = "🔍 Checking for duplicates...";
        const titleNorm = (metadata.title || file.name).trim().toLowerCase();
        
        const duplicateQueries = [];
        for (const sb of supabaseClients) {
            duplicateQueries.push(
                sb.client.from('pending_notes').select('id, title').eq('college', metadata.college || 'Unknown').eq('subject', metadata.subject || 'Unknown').ilike('title', titleNorm).then(r => ({ ...r, dbId: sb.id, table: 'pending_notes' })),
                sb.client.from('approved_notes').select('id, title').eq('college', metadata.college || 'Unknown').eq('subject', metadata.subject || 'Unknown').ilike('title', titleNorm).then(r => ({ ...r, dbId: sb.id, table: 'approved_notes' }))
            );
        }
        
        const dupeOutcomes = await Promise.allSettled(duplicateQueries);
        let healthyDuplicateCheckCount = 0;
        for (const outcome of dupeOutcomes) {
            if (outcome.status === 'rejected') {
                console.warn('⚠️ Duplicate check provider error (skipped):', outcome.reason?.message || outcome.reason);
                continue;
            }
            const { data, error, dbId, table } = outcome.value;
            if (error) {
                console.warn(`⚠️ Duplicate check failed on ${dbId}.${table} (skipped):`, error.message);
                continue;
            }
            healthyDuplicateCheckCount++;
            if (data && data.length > 0) {
                const where = (table === 'approved_notes') ? 'already published' : 'already pending review';
                throw new Error(`❌ Duplicate detected! A note titled "${metadata.title}" is ${where} for this subject. Please use a unique title.`);
            }
        }
        if (supabaseClients.length > 0 && healthyDuplicateCheckCount === 0) {
            console.warn('⚠️ All duplicate-check queries failed; proceeding to fallback upload/DB check.');
        }
        // ───────────────────────────────────────────────────────────────────

        // ── 1. FILE STORAGE K-METHOD (Sequential Fallback) ──────────────────
        if (statusEl) statusEl.innerText = "📤 Uploading note file...";
        if (progressBar) progressBar.style.width = '30%';

        // Build priority list: 1. Primary Supabase -> 2. Cloudflare R2 -> 3. Secondary Supabase(s)
        const storageTargets = [];
        if (supabaseClients.length > 0) {
            storageTargets.push({ type: 'supabase', id: supabaseClients[0].id, client: supabaseClients[0].client });
        }
        if (storageConfig.r2Enabled) {
            storageTargets.push({ type: 'r2', id: 'cloudflare_r2' });
        }
        for (let i = 1; i < supabaseClients.length; i++) {
            storageTargets.push({ type: 'supabase', id: supabaseClients[i].id, client: supabaseClients[i].client });
        }

        let publicUrl = '';
        let finalStorageKey = filePath;
        let finalStorageProvider = '';
        let fileSuccess = false;

        for (const target of storageTargets) {
            try {
                if (statusEl) statusEl.innerText = `📤 Uploading securely...`;
                if (target.type === 'supabase') {
                    const upRes = await uploadToSupabase(target.client, filePath, file);
                    publicUrl = typeof upRes === 'string' ? upRes : upRes.publicUrl;
                    finalStorageKey = (typeof upRes === 'object' && upRes.storageKey) ? upRes.storageKey : `notes/${filePath}`;
                } else if (target.type === 'r2') {
                    const upRes = await uploadToR2(filePath, file);
                    publicUrl = typeof upRes === 'string' ? upRes : upRes.publicUrl;
                    finalStorageKey = (typeof upRes === 'object' && upRes.storageKey) ? upRes.storageKey : filePath;
                }
                finalStorageProvider = target.id;
                fileSuccess = true;
                console.log(`✅ Successfully uploaded to ${target.id}`);
                break; // Exit loop on success
            } catch (err) {
                console.warn(`⚠️ Storage ${target.id} failed:`, err.message);
                // Continue to next provider in fallback array
            }
        }

        if (!fileSuccess) {
            throw new Error("All storage systems are offline or full. Please try again later.");
        }

        if (progressBar) progressBar.style.width = '60%';
        if (statusEl) statusEl.innerText = "⏳ Saving note metadata...";

        // ── 2. DATABASE K-METHOD (Sequential Fallback + Idempotency) ────────
        let dbSuccess = false;
        let savedDbId = '';
        
        for (const sb of supabaseClients) {
            try {
                if (statusEl) statusEl.innerText = `⏳ Saving note details...`;
                // Idempotency guard: avoid creating duplicate pending_notes for the same storage_key
                const { data: existingRow, error: idemErr } = await sb.client
                    .from('pending_notes')
                    .select('id')
                    .eq('storage_key', finalStorageKey)
                    .limit(1);
                if (!idemErr && existingRow && existingRow.length > 0) {
                    dbSuccess = true;
                    savedDbId = sb.id;
                    console.log(`ℹ️ Metadata already exists in ${sb.id} for key ${finalStorageKey}`);
                    break;
                }

                const { error: insertError } = await sb.client
                    .from('pending_notes')
                    .insert([{
                        college: metadata.college || 'Unknown',
                        stream_id: metadata.streamId || metadata.stream || '',
                        branch: metadata.branch || 'Unknown',
                        semester: metadata.semester || 'Unknown',
                        subject: metadata.subject || 'Unknown',
                        subject_id: metadata.subjectId || '',
                        title: metadata.title || file.name,
                        file_url: publicUrl,
                        file_size: file.size || 0,
                        uploader_uid: currentUser?.id || currentUser?.uid || '',
                        uploader_email: uploaderEmail,
                        uploader_name: metadata.uploader_name || uploaderEmail.split('@')[0],
                        type: metadata.type || 'notes',
                        status: 'pending',
                        storage_key: finalStorageKey
                    }]);

                if (insertError) throw insertError;
                
                dbSuccess = true;
                savedDbId = sb.id;
                console.log(`✅ Successfully saved metadata to ${sb.id}`);
                
                // Try awarding XP on the SAME database that took the note (or primary)
                if (uploaderEmail && uploaderEmail !== 'guest@example.com') {
                    awardXP(sb.client, uploaderEmail, metadata, currentUser);
                }
                break; // Exit loop on success
            } catch (err) {
                console.warn(`⚠️ Database ${sb.id} failed:`, err.message);
                // Continue to next database
            }
        }

        if (!dbSuccess) {
            throw new Error("All database systems are offline or full.");
        }

        if (progressBar) progressBar.style.width = '100%';
        if (statusEl) statusEl.innerText = "✅ Upload complete!";
        
        if (window.showToast) window.showToast("✅ Note uploaded and pending approval!");

        return { success: true, url: publicUrl };

    } catch (err) {
        console.error("Upload Error:", err);
        const statusEl = document.getElementById('upload-status-text');
        if (statusEl) statusEl.innerText = "❌ Upload failed!";
        throw err;
    }
};

async function awardXP(supabase, uploaderEmail, metadata, currentUser) {
    try {
        const { data: userCheck } = await supabase.from('users').select('id').eq('email', uploaderEmail).single();
        if (!userCheck) {
            await supabase.from('users').insert([{
                id: currentUser.id || currentUser.uid || Math.random().toString(36).substr(2, 9),
                email: uploaderEmail,
                name: metadata.uploader_name || currentUser.name || uploaderEmail.split('@')[0],
                avatar: currentUser.photo || currentUser.avatar || null,
                collegename: metadata.college || currentUser.collegeName || 'Unknown',
                xp: 20,
                uploads: 1,
                focusminutes: 0
            }]);
        } else {
            const { error: rpcError } = await supabase.rpc('increment_user_stats', {
                target_email: uploaderEmail,
                xp_amount: 20,
                uploads_amount: 1
            });
            if (rpcError) console.error("RPC Error (XP):", rpcError);
        }
    } catch(e) {
        console.error("Global XP Sync Error:", e);
    }
}
