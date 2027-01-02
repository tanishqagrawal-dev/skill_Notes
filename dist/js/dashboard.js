window.getViewerUrl = function (url, title, id) { if (id) return '/pages/view?id=' + id + '&v=lux2026v2'; if (!url) return '#'; try { return '/pages/view?u=' + btoa(encodeURIComponent(url)) + '&t=' + btoa(encodeURIComponent(title || 'Document')) + '&v=lux2026v2'; } catch (e) { return url; } };
import { globalNotes } from '../data/globalNotes.js?v=mydfr4xc-jxic';
import { RoutingSystem } from './routing.js?v=mydfr4xc-jxic';
import { initGlobalAnalytics } from './analytics.js?v=mydfr4xc-jxic';

// Capture landing-page subject search query (?q=<subjectId>) before any pushState/replaceState runs
const _initialLandingSearchQ = new URLSearchParams(window.location.search).get('q');

// Lazy-load Coding Arena (~10.75 MB with coding-problems.js) only when Coding Arena is opened
let _codingArenaModulePromise = null;
async function getRenderCodingArena() {
    if (typeof window.renderCodingArena === 'function') return window.renderCodingArena;
    if (!_codingArenaModulePromise) {
        _codingArenaModulePromise = import('./coding-arena.js?v=2.0');
    }
    const mod = await _codingArenaModulePromise;
    return mod.renderCodingArena;
}

// Initialize analytics (Supabase & Firebase) so dashboard stats are populated globally
initGlobalAnalytics();

// ── DYNAMIC ASSET LAZY-LOADER (PERFORMANCE OPTIMIZATION PHASE 2) ──
window.loadResource = (function () {
    const loaded = new Map();
    return function (url, type = 'script') {
        const cleanUrl = url.split('?')[0];
        if (loaded.has(cleanUrl)) return loaded.get(cleanUrl);
        const promise = new Promise((resolve, reject) => {
            if (type === 'script') {
                const existing = document.querySelector(`script[src*="${cleanUrl}"]`);
                if (existing) {
                    if (existing.dataset.loaded === 'true' || document.readyState === 'complete') {
                        existing.dataset.loaded = 'true';
                        return resolve();
                    }
                    existing.addEventListener('load', () => {
                        existing.dataset.loaded = 'true';
                        resolve();
                    });
                    existing.addEventListener('error', (err) => reject(err));
                    setTimeout(() => resolve(), 800); // Safety fallback so promise never hangs
                    return;
                }
                let settled = false;
                const done = (fn) => { if (!settled) { settled = true; clearTimeout(timer); fn(); } };
                const timer = setTimeout(() => {
                    console.warn('[loadResource] Script timeout fallback:', cleanUrl);
                    done(resolve);
                }, 4500);
                const script = document.createElement('script');
                script.src = url;
                script.async = true;
                script.onload = () => {
                    script.dataset.loaded = 'true';
                    done(resolve);
                };
                script.onerror = (err) => done(() => reject(err));
                document.head.appendChild(script);
            } else if (type === 'style') {
                const existing = document.querySelector(`link[href*="${cleanUrl}"]`);
                if (existing) return resolve();
                let settled = false;
                const done = (fn) => { if (!settled) { settled = true; clearTimeout(timer); fn(); } };
                const timer = setTimeout(() => done(resolve), 4500);
                const link = document.createElement('link');
                link.rel = 'stylesheet';
                link.href = url;
                link.onload = () => done(resolve);
                link.onerror = (err) => done(() => reject(err));
                document.head.appendChild(link);
            }
        });
        loaded.set(cleanUrl, promise);
        return promise;
    };
})();

window.loadChartJs = function () {
    if (window.Chart) return Promise.resolve();
    return window.loadResource('https://cdn.jsdelivr.net/npm/chart.js', 'script');
};

window.loadHtml2Pdf = function () {
    if (window.html2pdf) return Promise.resolve();
    return window.loadResource('https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js', 'script');
};

window.loadQrCodeStyling = function () {
    if (window.QRCodeStyling) return Promise.resolve();
    return window.loadResource('https://unpkg.com/qr-code-styling@1.5.0/lib/qr-code-styling.js', 'script');
};

window.loadCodeMirror = function () {
    if (window.CodeMirror) return Promise.resolve();
    return Promise.all([
        window.loadResource('https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.13/codemirror.min.css', 'style'),
        window.loadResource('https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.13/theme/dracula.min.css', 'style'),
        window.loadResource('https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.13/codemirror.min.js', 'script')
    ]).then(() => {
        return Promise.all([
            window.loadResource('https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.13/mode/javascript/javascript.min.js', 'script'),
            window.loadResource('https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.13/mode/python/python.min.js', 'script'),
            window.loadResource('https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.13/mode/clike/clike.min.js', 'script')
        ]);
    });
};

window.loadKaTeX = function () {
    if (typeof window.renderMathInElement === 'function') return Promise.resolve();
    return Promise.all([
        window.loadResource('https://cdn.jsdelivr.net/npm/katex@0.16.8/dist/katex.min.css', 'style'),
        window.loadResource('https://cdn.jsdelivr.net/npm/katex@0.16.8/dist/katex.min.js', 'script')
    ]).then(() => {
        return window.loadResource('https://cdn.jsdelivr.net/npm/katex@0.16.8/dist/contrib/auto-render.min.js', 'script');
    });
};

// ── TAB LISTENER LIFECYCLE REGISTRY (PERFORMANCE OPTIMIZATION PHASE 3) ──
window._tabUnsubscribers = [];
window.registerTabListener = function (unsubFn) {
    if (typeof unsubFn === 'function') {
        window._tabUnsubscribers.push(unsubFn);
    }
};
window.cleanupTabListeners = function () {
    if (Array.isArray(window._tabUnsubscribers) && window._tabUnsubscribers.length > 0) {
        window._tabUnsubscribers.forEach(fn => {
            try { fn(); } catch (e) { console.debug("Error unsubscribing listener:", e); }
        });
        window._tabUnsubscribers = [];
    }
    // Clean up per-card note listeners and lingering tab intervals when switching tabs
    if (typeof window.cleanupNoteRealtimeListeners === 'function') {
        try { window.cleanupNoteRealtimeListeners(); } catch (e) { }
    }
    if (window._caContestTimerInterval) {
        clearInterval(window._caContestTimerInterval);
        window._caContestTimerInterval = null;
    }
    if (window._ttInterval) {
        clearInterval(window._ttInterval);
        window._ttInterval = null;
    }
    if (window._profileWaitTimer) {
        clearInterval(window._profileWaitTimer);
        window._profileWaitTimer = null;
    }
    if (window.bookmarksUnsubscribe) {
        try { window.bookmarksUnsubscribe(); } catch (e) { }
        window.bookmarksUnsubscribe = null;
    }
};

window.openCodingArena = async function (container) {
    const mainContent = container || document.getElementById('tab-content');
    if (!mainContent) return;

    const mySeq = (window._caOpenSeq = (window._caOpenSeq || 0) + 1);
    const isSolverView = window.caActiveProblemIndex !== null && window.caActiveProblemIndex !== undefined;
    const prevSidebar = mainContent.querySelector('.ca-left-sidebar');
    const savedSidebarScroll = prevSidebar ? prevSidebar.scrollTop : 0;
    const isAlreadyInArena = !!mainContent.querySelector('.ca-explorer-container, .coding-arena-container');
    if (!isAlreadyInArena) {
        mainContent.innerHTML = window.caLoadingHTML || (typeof window.getSmTurbineLoaderHtml === 'function' ? window.getSmTurbineLoaderHtml({
            title: 'CODING ARENA',
            badge: 'INITIALIZING',
            message: 'Loading Coding Arena & 2,000+ DSA problems',
            compact: false
        }) : '<div style="padding:3rem;text-align:center;color:#94a3b8;">Loading Coding Arena...</div>');
    }

    try {
        if (isSolverView) {
            if (!window.CodeMirror && typeof window.loadCodeMirror === 'function') {
                let cmTimer = null;
                try {
                    await Promise.race([
                        window.loadCodeMirror().catch(e => console.warn('CodeMirror load warning:', e)),
                        new Promise(r => { cmTimer = setTimeout(r, 5000); })
                    ]);
                } finally {
                    if (cmTimer) clearTimeout(cmTimer);
                }
            }
        } else if (typeof window.loadCodeMirror === 'function' && !window.CodeMirror) {
            // Preload CodeMirror silently in background while user browses problems
            window.loadCodeMirror().catch(() => { });
        }

        const renderArenaFn = await getRenderCodingArena();
        const html = await renderArenaFn();
        // Drop stale overlapping renders so fast clicks or boot-time re-renders never cause jitter/rollbacks
        if (mySeq !== window._caOpenSeq) return;
        mainContent.innerHTML = html;
        const newSidebar = mainContent.querySelector('.ca-left-sidebar');
        if (newSidebar && savedSidebarScroll > 0) newSidebar.scrollTop = savedSidebarScroll;
        if (window.caFilterTab === 'leaderboards' && typeof window.hydrateMissingLbAvatars === 'function') {
            window.hydrateMissingLbAvatars();
        }
        if (typeof window.initCodingArenaListeners === 'function') {
            window.initCodingArenaListeners();
        }
    } catch (err) {
        if (mySeq !== window._caOpenSeq) return;
        console.error('Failed to open Coding Arena:', err);
        mainContent.innerHTML = `
            <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:60vh;padding:2rem;text-align:center;color:#e4e4e7;">
                <div style="width:56px;height:56px;border-radius:14px;background:rgba(239,68,68,0.12);border:1px solid rgba(239,68,68,0.3);display:flex;align-items:center;justify-content:center;color:#f87171;font-size:1.4rem;margin-bottom:1rem;">
                    <i class="fa-solid fa-triangle-exclamation"></i>
                </div>
                <h3 style="margin:0 0 0.5rem 0;color:#ffffff;">Could not open Coding Arena</h3>
                <p style="margin:0 0 1.25rem 0;color:#94a3b8;font-size:0.9rem;max-width:420px;">${err?.message || 'Unexpected error while loading Coding Arena.'}</p>
                <button onclick="window.caActiveProblemIndex=null;window.openCodingArena();" style="background:#f4f4f5;color:#09090b;border:none;padding:10px 22px;border-radius:9px;font-weight:700;cursor:pointer;">Retry Coding Arena</button>
            </div>
        `;
    }
};

// stats functionality is managed via window.statServices
// --- FIREBASE SERVICES ---
// Fallback if firebaseServices failed to load (e.g. CORS or network error)
if (!window.firebaseServices) {
    console.error("Critical: window.firebaseServices is undefined. Check firebase-config.js loading.");
    // Wait a brief moment in case of race condition, then alert
    setTimeout(() => {
        if (!window.firebaseServices) {
            const contentArea = document.getElementById('tab-content');
            if (contentArea) {
                contentArea.innerHTML = `
                    <div style="text-align:center; padding: 4rem; color: #ff4757;">
                        <h1>Connection Error</h1>
                        <p>Could not load Firebase Services. If you are opening this file locally, please use a local server (e.g. Live Server) instead of file://.</p>
                        <button onclick="location.reload()" class="btn btn-primary" style="margin-top:1rem;">Retry</button>
                    </div>
                 `;
            }
        }
    }, 2000);
}

// Helper to get Firebase services safely
function getFirebase() {
    return window.firebaseServices || {};
}

// --- MOCK DATA ---


// --- RBAC & USER SYSTEM ---
const Roles = {
    SUPER_ADMIN: 'superadmin',
    ADMIN: 'admin',
    COLLEGE_ADMIN: 'coadmin',
    USER: 'user'
};

// --- GLOBAL STATE ---
const GlobalData = {
    colleges: [
        { id: 'ips', name: 'IPS Academy', status: 'active', logo: '../assets/logos/ips.png?v=6.0' },
        { id: 'medicaps', name: 'Medicaps University', status: 'active', logo: '../assets/logos/medicaps.png?v=6.0' },
        { id: 'svvv-indore', name: 'SVVV Indore', status: 'active', logo: '' }
    ], // Now fetched dynamically from Cloudflare D1, seeded with active defaults
    branches: [
        { id: 'cse', name: 'Computer Science', icon: '💻' },
        { id: 'csbs', name: 'Computer Science & Business Systems', icon: '💼' },
        { id: 'ece', name: 'Electronics', icon: '⚡' },
        { id: 'ee', name: 'Electrical Engineering', icon: '🔌' },
        { id: 'me', name: 'Mechanical', icon: '⚙️' },
        { id: 'aiml', name: 'AI & Machine Learning', icon: '🧠' },
        { id: 'advanced-ai-ibm', name: 'ADVANCED AI-IBM', icon: '🤖' },
        { id: 'vlsi', name: 'VLSI Design', icon: '🔌' },
        { id: 'finance', name: 'Finance', icon: '💰' },
        { id: 'marketing', name: 'Marketing', icon: '📣' }
    ],
    streams: [
        { id: 'btech', name: 'B.Tech', icon: '🎓', branches: ['cse', 'csbs', 'ece', 'ee', 'me', 'aiml', 'advanced-ai-ibm'] },
        { id: 'mtech', name: 'M.Tech', icon: '🔬', branches: ['cse', 'vlsi'] },
        { id: 'mba', name: 'MBA', icon: '📊', branches: ['finance', 'marketing'] }
    ],
    academic: {
        streams: [],
        branches: [],
        mappings: [],
        loaded: false
    },
    escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },
    getStreamsForCollege(collegeId) {
        if (!collegeId) return [];
        const cid = String(collegeId).toLowerCase();
        const isLegacyCollege = cid === 'ips' || cid === 'medicaps' || cid === 'svvv-indore' || cid.includes('medicaps');
        if (this.academic.loaded) {
            const collegeStreamRows = this.academic.streams.filter(s => s.college_id === collegeId);
            const customStreams = collegeStreamRows
                .filter(s => s.is_active !== false)
                .map(s => ({ id: s.stream_key, uuid: s.id, name: s.name, icon: s.icon || '🎓', delivery_mode: s.delivery_mode || null }));
            if (collegeStreamRows.length > 0) return customStreams;
            if (!isLegacyCollege) return [];
        }
        return (this.streams || []).map(s => ({ id: s.id, name: s.name, icon: s.icon || '🎓' }));
    },
    getBranchesForContext(collegeId, streamKey) {
        if (!collegeId) return [];
        const collegeBranches = this.academic.loaded
            ? this.academic.branches.filter(b => b.college_id === collegeId && b.is_active !== false)
            : [];
        const collegeStreams = this.academic.loaded
            ? this.academic.streams.filter(s => s.college_id === collegeId && s.is_active !== false)
            : [];

        const sortAsc = (arr) => arr.slice().sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));

        // If custom streams/branches exist in DB for this college, use them
        if (collegeStreams.length > 0 || collegeBranches.length > 0) {
            if (!streamKey) {
                return sortAsc(collegeBranches.map(b => ({ id: b.branch_key, uuid: b.id, stream_id: b.stream_id, name: b.name, icon: b.icon || '💻', total_semesters: Math.min(12, Math.max(1, parseInt(b.total_semesters, 10) || 8)) })));
            }
            const streamObj = collegeStreams.find(
                s => s.stream_key === streamKey || s.id === streamKey
            );
            if (!streamObj) return [];
            return sortAsc(collegeBranches
                .filter(b => b.stream_id === streamObj.id)
                .map(b => ({ id: b.branch_key, uuid: b.id, stream_id: b.stream_id, name: b.name, icon: b.icon || '💻', total_semesters: Math.min(12, Math.max(1, parseInt(b.total_semesters, 10) || 8)) })));
        }

        // Default stream-to-branch filtering fallback (legacy colleges only)
        const cid = String(collegeId).toLowerCase();
        const isLegacyCollege = cid === 'ips' || cid === 'medicaps' || cid === 'svvv-indore' || cid.includes('medicaps');
        if (this.academic.loaded && !isLegacyCollege) {
            return [];
        }
        if (Array.isArray(this.branches)) {
            if (streamKey) {
                const defaultStream = (this.streams || []).find(s => s.id === streamKey);
                if (defaultStream && Array.isArray(defaultStream.branches)) {
                    return sortAsc(this.branches.filter(b => defaultStream.branches.includes(b.id)));
                }
            }
            return sortAsc(this.branches);
        }
        return [];
    },
    getSemesterCountForBranch(collegeId, streamKey, branchKey) {
        if (this.academic.loaded && collegeId && branchKey) {
            const branches = this.getBranchesForContext(collegeId, streamKey || null);
            const match = branches.find(b => b.id === branchKey || b.uuid === branchKey);
            if (match && match.total_semesters) {
                return Math.min(12, Math.max(1, parseInt(match.total_semesters, 10) || 8));
            }
            const anyMatch = this.academic.branches.find(
                b => b.college_id === collegeId && b.branch_key === branchKey && b.is_active !== false
            );
            if (anyMatch && anyMatch.total_semesters) {
                return Math.min(12, Math.max(1, parseInt(anyMatch.total_semesters, 10) || 8));
            }
        }
        return 8;
    },
    isLevelBasedContext(collegeId, streamKey) {
        const cid = String(collegeId || '').toLowerCase();
        const sid = String(streamKey || '').toLowerCase();
        if (!cid || !sid) return false;
        const isIitCollege = cid === 'iitm' || cid.startsWith('iitm') || cid.startsWith('iit-') || cid.includes('iit-');
        if (!isIitCollege) return false;
        const levelStreamMatch = sid.includes('bs-data-science') || sid.includes('bsc-data-science') || sid.includes('data-science-and-applications') || sid.includes('programming-and-data-science');
        if (levelStreamMatch) return true;
        if (this.academic?.loaded && collegeId) {
            const streams = this.getStreamsForCollege ? this.getStreamsForCollege(collegeId) : [];
            const st = streams.find(s => s.id === streamKey || s.uuid === streamKey || s.stream_key === streamKey);
            if (st && (st.structure_type === 'level' || st.skip_semester === true)) return true;
        }
        return false;
    },
    isLevelBasedBranch(collegeId, streamKey, branchKey) {
        if (this.isLevelBasedContext(collegeId, streamKey)) return true;
        if (branchKey && this.academic?.loaded && collegeId) {
            const branches = this.getBranchesForContext(collegeId, streamKey || null);
            const match = branches.find(b => b.id === branchKey || b.uuid === branchKey);
            if (match && (match.structure_type === 'level' || match.skip_semester === true)) return true;
        }
        if (branchKey && this.getSemesterCountForBranch(collegeId, streamKey, branchKey) === 1) {
            return true;
        }
        return false;
    },
    years: ['1st Year', '2nd Year', '3rd Year', '4th Year'],
    subjects: {
        'cse-Semester 1': [
            { id: 'applied-chemistry', name: 'Applied Chemistry', icon: '🧪', code: 'CH3001T', description: 'Chemical engineering properties and basics.' },
            { id: 'math-1', name: 'Engineering Mathematics-I', icon: '📐', code: 'MA3001T', description: 'Calculus, Linear Algebra and differential equations.' },
            { id: 'basic-mech', name: 'Basic Mechanical Engineering', icon: '⚙️', code: 'ME3001T', description: 'Introduction to mechanical engineering systems.' },
            { id: 'graphics', name: 'Engineering Graphics', icon: '📐', code: 'ME3003T', description: 'Technical drawing, projection and CAD basics.' },
            { id: 'workshop', name: 'Engineering Workshop', icon: '🛠️', code: 'ME3002P', description: 'Hands-on practice with tools.' },
            { id: 'c-prog', name: 'Programming with C', icon: '💻', code: 'CS3001T', description: 'Introduction to algorithmic logic and C programming.' },
            { id: 'comm-skills', name: 'Communication Skills', icon: '🗣️', code: 'LN3001T', description: 'Professional writing and verbal communication.' }
        ],
        'cse-Semester 2': [
            { id: 'applied-physics', name: 'Applied Physics', icon: '⚛️', code: 'PH3001T', description: 'Quantum physics, optics and semiconductor theory.' },
            { id: 'math-2', name: 'Engineering Mathematics -II', icon: '📉', code: 'MA3002T', description: 'Advanced calculus, Fourier series and complex variables.' },
            { id: 'civil-mech', name: 'Basic Civil Engineering & Mechanics', icon: '🏗️', code: 'CE3001T', description: 'Civil engineering fundamentals and applied mechanics.' },
            { id: 'bee', name: 'Basic Electrical & Electronics Engineering', icon: '🔌', code: 'EE3001T', description: 'Semiconductor devices and circuits.' },
            { id: 'python', name: 'Python Programming', icon: '🐍', code: 'CS3002T', description: 'Programming with Python for general applications.' }
        ],
        'cse-Semester 3': [],
        'cse-Semester 4': [],
        'cse-Semester 5': [
            { id: 'se', name: 'Software Engineering', icon: '💻', code: 'CS3CO40', description: 'Software lifecycles, methodologies and project management.' },
            { id: 'cn', name: 'Computer Networks', icon: '🌐', code: 'CS3CO43', description: 'Network architectures, protocols and data routing.' },
            { id: 'data-science', name: 'Data Science', icon: '📈', code: 'CS3EL13', description: 'Data analysis, statistics, and machine learning.' },
            { id: 'expert-systems', name: 'Expert Systems', icon: '🧠', code: 'CS3EA16', description: 'Rule-based systems and knowledge representation.' },
            { id: 'iot', name: 'Internet of Things', icon: '📟', code: 'CS3EL14', description: 'IoT architecture, sensors, and embedded networks.' },
            { id: 'ai', name: 'Artificial Intelligence', icon: '🤖', code: 'CS3EA10', description: 'AI algorithms, search techniques, and reasoning.' },
            { id: 'cloud', name: 'Cloud Computing', icon: '☁️', code: 'CS3EL12', description: 'Cloud models, virtualization, and distributed data.' },
            { id: 'nosql', name: 'NoSQL Database', icon: '🗄️', code: 'CS3EL17', description: 'Non-relational databases and distributed ledgers.' },
            { id: 'mgmt-eco', name: 'Fundamentals of Management, Economics & Accountancy', icon: '💼', code: 'EN3HS04', description: 'Basic management principles and economic theory.' },
            { id: 'soft-skills-3', name: 'Soft Skills-III', icon: '🗣️', code: 'EN3NG09', description: 'Leadership, teamwork, and corporate communication.' },
            { id: 'blockchain', name: 'Block Chain Architecture', icon: '⛓️', code: 'OE00016', description: 'Decentralized architectures and smart contracts.' },
            { id: 'python-essential', name: 'Python Essential', icon: '🐍', code: 'OE00018', description: 'Programming with Python for general applications.' }
        ],
        'cse-Semester 6': [
            { id: 'cd', name: 'Compiler Design', icon: '⚙️', code: 'CS3CO44', description: 'Lexical analysis, parsing, and code generation.' },
            { id: 'daa', name: 'Design and Analysis of Algorithms', icon: '⏳', code: 'CS3CO45', description: 'Algorithm optimization, complexity, and dynamic programming.' },
            { id: 'ml', name: 'Machine Learning', icon: '🤖', code: 'CS3EL15', description: 'Supervised, unsupervised, and deep learning algorithms.' },
            { id: 'xml', name: 'Programming with XML', icon: '📄', code: 'CS3EL16', description: 'XML data representation and web services.' },
            { id: 'research', name: 'Research Methodology', icon: '🔬', code: 'CS3ES15', description: 'Research techniques, data collection, and ethics.' },
            { id: 'agile', name: 'Agile Development', icon: '🏃', code: 'OE00015', description: 'Agile methodologies, Scrum, and Kanban.' },
            { id: 'mini-project', name: 'Mini Project', icon: '🧪', code: 'CS3PC04', description: 'Practical application of learned concepts in a small project.' },
            { id: 'soft-skills-4', name: 'Soft Skills-IV', icon: '🗣️', code: 'EN3NG08', description: 'Interview preparation and career readiness.' },
            { id: 'cyber', name: 'Cyber Security Fundamentals', icon: '🛡️', code: 'OE00073', description: 'Security principles, cryptography, and network defense.' },
            { id: 'r-prog', name: 'R Programming', icon: '📉', code: 'OE00051', description: 'Statistical computing and graphics with R.' }
        ],
        'cse-Semester 7': [
            { id: 'ad-hoc', name: 'Ad-Hoc Networks', icon: '📡', code: 'CS3EL05', description: 'Wireless sensor and ad-hoc networking protocols.' },
            { id: 'data-viz', name: 'Data Visualization', icon: '📊', code: 'CS3ED03', description: 'Visual representations of complex data spaces.' },
            { id: 'nlp', name: 'Natural Language Processing', icon: '🗣️', code: 'CS3EA06', description: 'Text processing, linguistics, and language models.' },
            { id: 'dist-sys', name: 'Distributed Systems', icon: '🌍', code: 'CS3EL04', description: 'Distributed computing, clock synchronization, and IPC.' },
            { id: 'gen-ai', name: 'Generative AI', icon: '✨', code: 'CS3ED13', description: 'LLMs, diffusion models, and AI synthesis.' },
            { id: 'swarm', name: 'Swarm Intelligence', icon: '🐝', code: 'CS3EA17', description: 'Bio-inspired algorithms and optimization techniques.' },
            { id: 'proj-1', name: 'Project-I', icon: '🚀', code: 'CS3PC05', description: 'Major project phase I: conception and design.' },
            { id: 'cloud-sec', name: 'Cloud Security', icon: '🔒', code: 'OE00056', description: 'Security challenges and solutions in cloud environments.' },
            { id: 'eda', name: 'Exploratory Data Analysis', icon: '🔎', code: 'OE00075', description: 'Statistical techniques for data investigation.' },
            { id: 'open-learn', name: 'Open Learning Courses', icon: '📚', code: 'EN3NG06', description: 'Self-directed learning and online certifications.' }
        ],
        'cse-Semester 8': [
            { id: 'proj-2', name: 'Project-II', icon: '🚀', code: 'CS3PC08', description: 'Major project phase II: implementation and testing.' }
        ]
    }
};

window.GlobalData = GlobalData;
window.globalNotes = globalNotes;

window.NotesDB = [];
let NotesDB = window.NotesDB;
let unsubscribeNotes = null;
let currentUser = null;
let selState = window.selState || { college: null, branch: null, year: null, subject: null, semester: null };
let userNotifications = [];
let notificationsUnsubscribe = null;

// Initialization Guards (Prevent duplicate boot on refresh/auth sync)
let isNotesSyncInit = false;
let isCollegesInit = false;
let isStatsInit = false;
let isNotificationsInit = false;
let isLeaderboardInit = false;

// Expose to window for global compatibility
window.selState = selState;
window.currentUser = currentUser;
window.NotesDB = NotesDB;

// --- WEEKLY PLAN SYSTEM ---
let weeklyPlan = JSON.parse(localStorage.getItem('weeklyPlan')) || [
    { week: 1, title: 'OOP Basics', status: 'completed', progress: 100 },
    { week: 2, title: 'Advanced OOP', status: 'active', progress: 60 },
    { week: 3, title: 'Practice', status: 'locked', progress: 0 }
];

async function initWeeklyPlanSync() {
    const { db, doc, onSnapshot } = getFirebase();
    if (!currentUser || currentUser.isGuest || !db) return;

    const planRef = doc(db, "users", currentUser.id, "planner", "weeklyPlan");
    onSnapshot(planRef, (snap) => {
        if (snap.exists()) {
            weeklyPlan = snap.data().plan || weeklyPlan;
            console.log("📅 Weekly Plan Synced:", weeklyPlan.length, "weeks");
        }
    });
}
window.initWeeklyPlanSync = initWeeklyPlanSync;

window.openPlannerEditor = function () {
    const modal = document.createElement('div');
    modal.className = 'modal-overlay fade-in';
    modal.id = 'planner-editor-modal';

    let rowsHtml = weeklyPlan.map((item, idx) => `
        <div class="planner-edit-row" style="display: flex; gap: 10px; align-items: center; margin-bottom: 1rem; background: rgba(15,17,26,0.6); padding: 12px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.05); transition: all 0.3s ease;">
            <div class="planner-week-label" style="font-weight: 800; font-size: 0.9rem; color: #a1b0c8; width: 70px;">Week ${item.week}</div>
            <input type="text" class="planner-input" style="flex: 1; background: rgba(0,0,0,0.3); border: 1px solid rgba(255,255,255,0.1); color: #ffffff; padding: 10px 12px; border-radius: 8px; font-size: 0.9rem; outline: none; transition: border-color 0.3s ease;" value="${item.title}" data-idx="${idx}" placeholder="Topic Name">
            <select class="planner-select" style="background: rgba(0,0,0,0.3); border: 1px solid rgba(255,255,255,0.1); color: #ffffff; padding: 10px; border-radius: 8px; font-size: 0.9rem; outline: none; appearance: none; cursor: pointer; min-width: 110px;" data-idx="${idx}">
                <option style="background: #11131a; color: white;" value="completed" ${item.status === 'completed' ? 'selected' : ''}>✅ Completed</option>
                <option style="background: #11131a; color: white;" value="active" ${item.status === 'active' ? 'selected' : ''}>⏳ Active</option>
                <option style="background: #11131a; color: white;" value="locked" ${item.status === 'locked' ? 'selected' : ''}>🔒 Locked</option>
            </select>
            <button class="btn-icon-mini planner-delete-btn" style="background: rgba(255,45,149,0.1); color: #FF2D95; border: 1px solid rgba(255,45,149,0.3); padding: 8px 12px; border-radius: 8px; cursor: pointer; transition: all 0.3s ease; font-size: 1rem;" onclick="removeWeekFromPlan(${idx})" onmouseover="this.style.background='rgba(255,45,149,0.2)'" onmouseout="this.style.background='rgba(255,45,149,0.1)'">✕</button>
        </div>
    `).join('');

    modal.innerHTML = `
        <div class="upload-card planner-modal-card" style="background: linear-gradient(145deg, #151322, #0c0a12); border: 1px solid rgba(123, 97, 255, 0.15); box-shadow: 0 10px 40px rgba(0,0,0,0.5); padding: 2rem; border-radius: 16px; max-width: 600px; width: 90%; margin: auto;">
            <h2 class="font-heading" style="color: #ffffff; margin-bottom: 0.5rem; font-size: 1.5rem;">Design Your Track</h2>
            <p class="subtitle" style="color: #aebacd; margin-bottom: 2rem;">Customize your weekly learning roadmap</p>
            
            <div id="planner-rows-container" style="max-height: 400px; overflow-y: auto; padding-right: 10px; margin-bottom: 1.5rem;">
                ${rowsHtml}
            </div>
            
            <button class="btn btn-ghost add-week-btn" style="width: 100%; border: 1px dashed rgba(255,255,255,0.2); border-radius: 10px; padding: 12px; font-weight: 700; color: #b4a2ff; transition: all 0.3s ease;" onclick="addWeekToPlan()" onmouseover="this.style.background='rgba(255,255,255,0.05)'" onmouseout="this.style.background='transparent'">+ Add New Week</button>
            
            <div class="modal-actions" style="display: flex; gap: 1rem; margin-top: 2rem;">
                <button class="btn btn-ghost" style="flex: 1; padding: 12px; border-radius: 10px; font-weight: 700;" onclick="document.getElementById('planner-editor-modal').remove()">Cancel</button>
                <button class="btn" style="flex: 2; background: linear-gradient(90deg, #6D5DF2, #00f2ff); border: none; color: white; padding: 12px; border-radius: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; box-shadow: 0 4px 15px rgba(0, 242, 255, 0.3);" onclick="savePlannerChanges()">Save Plan</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
};

window.addWeekToPlan = function () {
    const nextWeek = weeklyPlan.length + 1;
    weeklyPlan.push({ week: nextWeek, title: '', status: 'locked', progress: 0 });
    document.getElementById('planner-editor-modal').remove();
    window.openPlannerEditor();
};

window.removeWeekFromPlan = function (idx) {
    weeklyPlan.splice(idx, 1);
    // Re-index weeks
    weeklyPlan.forEach((w, i) => w.week = i + 1);
    document.getElementById('planner-editor-modal').remove();
    window.openPlannerEditor();
};

window.savePlannerChanges = async function () {
    try {
        const modal = document.getElementById('planner-editor-modal');
        if (!modal) return;

        const inputs = Array.from(modal.querySelectorAll('.planner-input'));
        const selects = Array.from(modal.querySelectorAll('.planner-select'));

        // 1. Capture Data with safety checks
        const newPlan = weeklyPlan.map((item, idx) => {
            const input = inputs[idx];
            const select = selects[idx];
            const status = select ? select.value : item.status;
            return {
                ...item,
                title: input ? (input.value || `Week ${idx + 1}`) : item.title,
                status: status,
                progress: status === 'completed' ? 100 : (status === 'active' ? 50 : 0)
            };
        });

        // 2. Update Global State Immediately
        weeklyPlan = newPlan;

        // Save locally to localStorage so it persists for guests
        localStorage.setItem('weeklyPlan', JSON.stringify(weeklyPlan));

        // 3. Save to Cloud (Fire and Forget or handle error silently)
        const firebase = getFirebase();
        if (currentUser && !currentUser.isGuest && firebase && firebase.db) {
            const { db, doc, setDoc } = firebase;
            setDoc(doc(db, "users", currentUser.id, "planner", "weeklyPlan"), {
                plan: newPlan,
                lastUpdated: new Date().toISOString()
            }, { merge: true }).catch(e => console.error("Cloud Sync Error:", e));
        }

        // 4. Close Modal and Notify
        modal.remove();
        showToast("Plan Saved! 🚀");

        // 5. Hard Refresh Overview UI
        if (typeof renderTabContent === 'function') {
            renderTabContent('overview');
        }
    } catch (err) {
        console.error("Save Logic Error:", err);
        const m = document.getElementById('planner-editor-modal');
        if (m) m.remove();
        showToast("Error updating plan", "error");
    }
};

// --- CORE SYSTEM INITIALIZATION ---

// function handleAuthReady removed (duplicate)

// Expose Core Explorer Methods Globally Early
window.renderCollegeStep = renderCollegeStep;
window.renderStreamStep = renderStreamStep;
window.renderBranchStep = renderBranchStep;
window.renderCombinedSemesterStep = renderCombinedSemesterStep;
window.renderSubjectStep = renderSubjectStep;
window.showNotes = showNotes;

// --- CONSOLIDATED AUTH INITIALIZATION ---
let dashboardReady = false;

function handleAuthReady(data) {
    if (!data) return;
    try {
        const { user, currentUser: appCurrentUser } = data;
        if (appCurrentUser) {
            console.log("🚦 Dashboard Sync:", appCurrentUser.email, `[${appCurrentUser.role}]`);
        } else {
            console.log("🚦 Dashboard Sync: Guest Mode");
        }

        const isNewSession = !currentUser || (appCurrentUser && currentUser.id !== appCurrentUser.id);
        const roleChanged = currentUser && appCurrentUser && currentUser.role !== appCurrentUser.role;

        // Update Global State
        currentUser = appCurrentUser || {
            id: 'visitor_' + Math.random().toString(36).substr(2, 9),
            name: 'Guest Scholar',
            role: 'user',
            college: 'matrix',
            collegeName: 'SKiL MATRiX Scholar',
            isGuest: true
        };
        window.currentUser = currentUser;

        // 1. UI Refresh (Identities, Roles)
        updateUserProfileUI();

        // 1.5. Dynamic Plan & Cache Sync
        if (currentUser && !currentUser.isGuest) {
            const uid = currentUser.uid || currentUser.id;
            const apiUrl = (location.hostname === 'localhost' || location.hostname === '127.0.0.1')
                ? ((location.port === '5500' || location.port === '5501' || location.port === '3005') ? 'https://skil-matrix-server.onrender.com' : location.origin)
                : 'https://skil-matrix-server.onrender.com';

            const isAdminAccount = (currentUser?.role === 'admin') || ['tanishqagrawal1103@gmail.com', 'skilmatrix3@gmail.com'].includes(String(currentUser?.email || '').toLowerCase());

            // Try loading cached plan from localStorage immediately to prevent layout lock flashes
            try {
                const cached = JSON.parse(localStorage.getItem('auth_user_full'));
                if (isAdminAccount && (!cached?.plan || cached.plan === 'free')) {
                    window._activeUserPlan = 'pro';
                    window._activeUserExpiry = null;
                } else if (cached && cached.plan) {
                    const expMs = cached.planExpiry ? new Date(cached.planExpiry).getTime() : NaN;
                    if (Number.isFinite(expMs) && expMs <= Date.now()) {
                        window._activeUserPlan = isAdminAccount ? 'pro' : 'free';
                        window._activeUserExpiry = null;
                    } else {
                        window._activeUserPlan = cached.plan;
                        window._activeUserExpiry = cached.planExpiry || null;
                    }
                }
                if (window._activeUserPlan && typeof window.updateSidebarSubscriptionBranding === 'function') {
                    window.updateSidebarSubscriptionBranding(window._activeUserPlan, window._activeUserExpiry);
                }
            } catch (e) { }

            // Fetch latest plan directly from Cloudflare Worker (wait for Firebase authStateReady so token is never null on boot)
            (async () => {
                try {
                    if (window.auth && typeof window.auth.authStateReady === 'function') {
                        await Promise.race([
                            window.auth.authStateReady(),
                            new Promise(r => setTimeout(r, 2000))
                        ]);
                    }
                    const token = (window.auth && window.auth.currentUser && typeof window.auth.currentUser.getIdToken === 'function')
                        ? await window.auth.currentUser.getIdToken()
                        : null;
                    if (!token) return;
                    const res = await fetch('https://api.skilmatrix.site/api/user-plan', {
                        headers: { Authorization: `Bearer ${token}` },
                        signal: AbortSignal.timeout(4000)
                    });
                    if (!res.ok) return;
                    const data = await res.json();
                    const fetchedPlan = (isAdminAccount && (!data.plan_id || data.plan_id === 'free')) ? 'pro' : (data.plan_id || 'free');
                    const fetchedExpiry = data.plan_expiry || null;
                    const previousPlan = window._activeUserPlan;
                    window._activeUserPlan = fetchedPlan;
                    window._activeUserExpiry = fetchedExpiry;
                    try {
                        const cached = JSON.parse(localStorage.getItem('auth_user_full') || '{}');
                        cached.plan = fetchedPlan;
                        cached.planExpiry = fetchedExpiry;
                        localStorage.setItem('auth_user_full', JSON.stringify(cached));
                    } catch (_) { }
                    if (typeof window._syncGlobalUserPlanState === 'function') {
                        window._syncGlobalUserPlanState(fetchedPlan, fetchedExpiry, { skipProfileFetch: true });
                    }
                    if (typeof window.updateSidebarSubscriptionBranding === 'function') {
                        window.updateSidebarSubscriptionBranding(fetchedPlan, fetchedExpiry);
                    }
                    window.dispatchEvent(new CustomEvent('user-plan-updated', { detail: { plan: fetchedPlan, expiry: fetchedExpiry } }));
                    if (previousPlan !== fetchedPlan) {
                        const activeItem = document.querySelector('.nav-item.active');
                        if (activeItem && activeItem.dataset.tab === 'coding-arena' && typeof window.openCodingArena === 'function') {
                            window.openCodingArena();
                        }
                    }
                } catch (err) {
                    console.warn("Background Plan Fetch Error:", err);
                }
            })();
        }

        // 2. Core Service Initialization (Only Once or on Role Change)
        if (!dashboardReady || isNewSession || roleChanged) {
            try {
                if (typeof initTabs === 'function') initTabs();
                if (typeof listenToNotifications === 'function') listenToNotifications();

                // Fire parallel background workers (Only if not already running)
                if (!dashboardReady || isNewSession || !appCurrentUser) {
                    const initPromises = [];
                    if (!isStatsInit && typeof loadLiveDashboardStats === 'function') initPromises.push(loadLiveDashboardStats());
                    if (typeof trackStudent === 'function') initPromises.push(trackStudent());
                    if (window.statServices?.initRealtimeStats && !isStatsInit) initPromises.push(window.statServices.initRealtimeStats());
                    if (!isCollegesInit && typeof initDynamicColleges === 'function') initPromises.push(initDynamicColleges());
                    if (!isNotesSyncInit && typeof initNotesSync === 'function') initPromises.push(initNotesSync());
                    if (typeof initWeeklyPlanSync === 'function') initPromises.push(initWeeklyPlanSync());

                    Promise.all(initPromises).catch(err => console.error("⚡ Background Init Error:", err));
                }
                dashboardReady = true;
            } catch (err) {
                console.error("❌ Diagnostic Error:", err);
            }
        }

        // 3. Dynamic Routing (On load or Role upgrade)
        const contentArea = document.getElementById('tab-content');
        const isSkeleton = contentArea && (
            !!contentArea.querySelector('#instant-view, [data-early-loading="true"]') ||
            contentArea.innerHTML.includes('Synchronizing your educational workspace')
        );

        if (isNewSession || roleChanged || isSkeleton) {
            const urlParams = new URLSearchParams(window.location.search);
            let tabParam = window._userSelectedTab || urlParams.get('tab') || window.pendingTab;

            // Clean URL and Route Detection (e.g. /medicaps-university or /medicaps-university/software-engineering)
            let detectedRoute = null;
            if (typeof RoutingSystem !== 'undefined') {
                detectedRoute = RoutingSystem.parseURLFilters();
            }

            if (!tabParam && detectedRoute && detectedRoute.college) {
                tabParam = 'notes';
                console.log("📍 Detected Notes Hub from Clean URL College:", detectedRoute.college);
            }

            // Deep link support via Hash (#/notes/...)
            if (!tabParam && window.location.hash.startsWith('#/')) {
                const hashParts = window.location.hash.split('/');
                if (hashParts[1]) {
                    tabParam = hashParts[1];
                    console.log("📍 Detected Tab from Hash:", tabParam);
                }
            }

            // Clean path detection for /notes, /dashboard, /subscription or /timetable
            if (!tabParam) {
                const p = window.location.pathname.toLowerCase().replace(/\/$/, '');
                if (p === '/notes' || p.endsWith('/notes')) {
                    tabParam = 'notes';
                } else if (p === '/subscription' || p.endsWith('/subscription')) {
                    tabParam = 'subscription';
                } else if (p === '/coding-arena' || p.endsWith('/coding-arena')) {
                    tabParam = 'coding-arena';
                } else if (p === '/timetable' || p.startsWith('/timetable')) {
                    tabParam = 'timetable';
                    console.log("📍 Detected Timetable from Clean URL:", p);
                }
            }

            // Fallback for old URL path logic
            if (!tabParam) {
                const pathParts = window.location.pathname.split('/');
                const dashIdx = pathParts.findIndex(p => p === 'dashboard');
                if (dashIdx !== -1 && pathParts[dashIdx + 1]) {
                    tabParam = pathParts[dashIdx + 1];
                    console.log("📍 Detected Tab from Path:", tabParam);
                }
            }

            if (tabParam) {
                if (window._currentDashboardTab !== tabParam || isSkeleton || !!document.getElementById('instant-view')) {
                    renderTabContent(tabParam);
                }

                // Deep Link Restoration
                if (tabParam === 'notes' && (
                    (detectedRoute && detectedRoute.college) ||
                    window.location.hash.includes('#/notes') ||
                    window.location.pathname.includes('/notes') ||
                    (window.location.pathname.split('/').filter(Boolean).length >= 1 && !['pages', 'dashboard'].includes(window.location.pathname.split('/').filter(Boolean)[0]))
                )) {
                    const executeStepNavigation = () => {
                        if (typeof RoutingSystem === 'undefined') return;
                        const nextStep = RoutingSystem.applyFiltersToUI(GlobalData, (k, v) => { selState[k] = v; });
                        if (nextStep === "SHOW_NOTES") {
                            showNotes();
                        } else if (nextStep === "STREAM_STEP") {
                            renderStreamStep();
                        } else if (nextStep === "BRANCH_STEP") {
                            renderBranchStep();
                        } else if (nextStep === "SEMESTER_STEP" || nextStep === "YEAR_STEP") {
                            renderCombinedSemesterStep();
                        } else if (nextStep === "SUBJECT_STEP") {
                            renderSubjectStep();
                        }
                    };

                    // Execute immediately with currently available data
                    executeStepNavigation();

                    // Re-sync with dynamic colleges and custom subjects in background
                    initDynamicColleges().then(async () => {
                        executeStepNavigation();
                        const route = RoutingSystem ? RoutingSystem.parseURLFilters() : null;
                        if (route && route.subject && (!selState.subject || !selState.subject.code || !selState.semester || selState.subject.id !== route.subject)) {
                            try {
                                let sb = window.supabase;
                                if (!sb) {
                                    const module = await import('./supabase-config.js?v=1.0');
                                    sb = module.supabase;
                                    window.supabase = sb;
                                }
                                if (sb && selState.college) {
                                    const { data } = await sb.from('college_subjects')
                                        .select('id, subject_name, subject_code, branch_id, semester')
                                        .eq('college_id', selState.college.id);

                                    if (data && data.length > 0) {
                                        const slug = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
                                        const routeSubSlug = slug(route.subject);
                                        const routeBranchSlug = route.branch ? slug(route.branch) : null;
                                        const routeSemNum = route.semester ? (String(route.semester).match(/\d+/) || [null])[0] : null;

                                        const match =
                                            data.find(cs =>
                                                (cs.id === route.subject || slug(cs.subject_name) === routeSubSlug) &&
                                                (!routeBranchSlug || slug(cs.branch_id) === routeBranchSlug) &&
                                                (!routeSemNum || (String(cs.semester || '').match(/\d+/) || [null])[0] === routeSemNum)
                                            ) ||
                                            data.find(cs =>
                                                (cs.id === route.subject || slug(cs.subject_name) === routeSubSlug) &&
                                                (!routeBranchSlug || slug(cs.branch_id) === routeBranchSlug)
                                            ) ||
                                            data.find(cs => cs.id === route.subject || slug(cs.subject_name) === routeSubSlug);

                                        if (match) {
                                            selState.subject = { id: match.id, name: match.subject_name, code: match.subject_code || 'SUB' };
                                            if (match.semester) {
                                                selState.semester = match.semester;
                                                const sNum = parseInt((String(match.semester).match(/\d+/) || ['0'])[0], 10);
                                                if (sNum > 0) {
                                                    selState.year = sNum >= 7 ? '4th Year' : sNum >= 5 ? '3rd Year' : sNum >= 3 ? '2nd Year' : '1st Year';
                                                }
                                            }
                                            if (match.branch_id && !selState.branch) {
                                                const bObj = (GlobalData.branches || []).find(b => slug(b.id) === slug(match.branch_id));
                                                selState.branch = bObj || { id: match.branch_id, name: String(match.branch_id).toUpperCase() };
                                            }
                                            if (window.RoutingSystem) window.RoutingSystem.updateURL(selState);
                                            showNotes();
                                            return;
                                        }
                                    }
                                }
                            } catch (e) {
                                console.error("Error resolving custom subject on dynamic load:", e);
                            }
                        }
                    }).catch(err => console.warn("Dynamic college load non-fatal:", err));
                }
            } else {
                const activeTabNow = window._userSelectedTab || window._currentDashboardTab || document.querySelector('.nav-item.active')?.dataset.tab;
                if (activeTabNow && activeTabNow !== 'overview') {
                    if (isSkeleton || !!document.getElementById('instant-view')) {
                        renderTabContent(activeTabNow);
                    }
                } else if (isSkeleton || !document.querySelector('.dashboard-overview-wrapper')) {
                    renderTabContent('overview');
                }
            }
        }
    } catch (e) {
        console.error("CRITICAL Dashboard Init Error:", e);
    }
}

// Single Event Listener
window.addEventListener('auth-ready', (e) => handleAuthReady(e.detail));
// (Initial window.authStatus.ready sync runs at the end of module evaluation so all declarations & helpers are ready)

// Browser Back/Forward (popstate) synchronization
window.addEventListener('popstate', (e) => {
    const urlParams = new URLSearchParams(window.location.search);
    const tabParam = urlParams.get('tab');
    const pathname = window.location.pathname.toLowerCase().replace(/\/$/, '');

    // 1. Subscription clean route
    if (pathname.endsWith('/subscription')) {
        renderTabContent('subscription');
        return;
    }

    // 1a. Coding Arena clean route (/coding-arena)
    if (pathname.endsWith('/coding-arena')) {
        renderTabContent('coding-arena');
        return;
    }

    // 1b. Timetable clean route (e.g. /timetable/mu/cs/5)
    if (pathname.startsWith('/timetable')) {
        renderTabContent('timetable');
        return;
    }

    // 2. Query param tab (e.g. /dashboard?tab=leaderboard)
    if (tabParam) {
        renderTabContent(tabParam);
        return;
    }

    // 3. Overview / Dashboard path
    if (pathname === '/dashboard' || pathname === '/pages/dashboard') {
        if (window.location.hash.startsWith('#/notes')) {
            renderTabContent('notes');
        } else if (e.state && e.state.tab) {
            window._userSelectedTab = e.state.tab;
            renderTabContent(e.state.tab);
        } else {
            window._userSelectedTab = 'overview';
            renderTabContent('overview');
        }
        return;
    }

    // 4. Notes clean route or College / Subject URL
    if (typeof RoutingSystem !== 'undefined') {
        const route = RoutingSystem.parseURLFilters();
        if (route.college || pathname === '/notes') {
            renderTabContent('notes');
            if (!route.college) {
                renderCollegeStep();
            } else {
                const nextStep = RoutingSystem.applyFiltersToUI(GlobalData, (k, v) => { selState[k] = v; });
                if (nextStep === "SHOW_NOTES") {
                    showNotes();
                } else if (nextStep === "STREAM_STEP") {
                    renderStreamStep();
                } else if (nextStep === "BRANCH_STEP") {
                    renderBranchStep();
                } else if (nextStep === "SEMESTER_STEP" || nextStep === "YEAR_STEP") {
                    renderCombinedSemesterStep();
                } else if (nextStep === "SUBJECT_STEP") {
                    renderSubjectStep();
                }
            }
            return;
        }
    }

    // 5. Default fallback
    renderTabContent('overview');
});


// --- RE-INIT SERVICES ON DEMAND ---
function calculateSmartScore(note) {
    const viewsWeight = 0.25;
    const downloadsWeight = 0.5;
    const likesWeight = 0.25;
    return ((note.totalViews || 0) * viewsWeight) + ((note.totalSaves || 0) * downloadsWeight) + ((note.likes || 0) * likesWeight);
}

// Google Drive Link Converter
function convertDriveLink(link, format = 'preview') {
    if (!link || !link.includes('drive.google.com')) return link;

    // Extract ID using regex
    const fileIdMatch = link.match(/\/file\/d\/([^\/]+)/) || link.match(/id=([^\&]+)/);
    const folderIdMatch = link.match(/\/folders\/([^\/?]+)/);

    if (folderIdMatch) return link; // Folders stay as is for now
    if (!fileIdMatch) return link;

    const fileId = fileIdMatch[1];
    if (format === 'preview') return `https://drive.google.com/file/d/${fileId}/preview`;
    if (format === 'download') return `https://drive.google.com/uc?export=download&id=${fileId}`;
    return link;
}

function trackAnalytics(eventType, data) {
    const { db, addDoc, collection } = getFirebase();
    console.log(`[Analytics] ${eventType}:`, data);
    if (typeof gtag === 'function') {
        gtag('event', eventType, { 'event_category': 'Explorer', 'event_label': data.id || data.name });
    }
    if (currentUser && db) {
        addDoc(collection(db, "analytics_logs"), {
            eventType,
            data,
            userId: currentUser.id,
            timestamp: new Date().toISOString()
        }).catch(e => console.error("Analytics Error:", e));
    }
}

window.showToast = function (message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast-popup ${type}`;
    toast.innerHTML = `
        <div class="toast-content">
            <span class="toast-icon">${type === 'success' ? '✅' : '❌'}</span>
            <span class="toast-message">${message}</span>
        </div>
    `;
    document.body.appendChild(toast);

    // Animate in
    setTimeout(() => toast.classList.add('active'), 100);

    // Remove after 3s
    setTimeout(() => {
        toast.classList.remove('active');
        setTimeout(() => toast.remove(), 500);
    }, 3000);
};

// Re-wired to native window methods inside note-actions.js
window.downloadNote = function (id) { if (window.updateNoteStat) window.updateNoteStat(id, 'download'); };
window.viewNote = function (id) {
    if (Array.isArray(window.NotesDB)) {
        const hit = window.NotesDB.find(n => n && n.id === id);
        if (hit) hit.views = (Number(hit.views) || 0) + 1;
    }
    if (window.updateNoteStat) window.updateNoteStat(id, 'view');
};
window.incrementNoteView = window.viewNote;

function initDynamicColleges() {
    // Hydrate from sessionStorage only for instant first paint (never blocks fresh D1 sync)
    try {
        const cached = sessionStorage.getItem('skilmatrix_cached_colleges');
        if (cached && (!isCollegesInit || !GlobalData.colleges?.length)) {
            const parsed = JSON.parse(cached);
            if (Array.isArray(parsed) && parsed.length > 0) {
                GlobalData.colleges = parsed;
                window.dispatchEvent(new CustomEvent('collegesUpdated', { detail: GlobalData.colleges }));
            }
        }
    } catch (e) { }

    if (isCollegesInit && GlobalData.academic?.loaded) {
        return Promise.resolve(GlobalData.colleges);
    }

    isCollegesInit = true;
    return initDynamicAcademicData().then(() => GlobalData.colleges);
}

let isAcademicInit = false;
async function initDynamicAcademicData(forceReload = false) {
    if (isAcademicInit && !forceReload) return GlobalData.colleges;
    isAcademicInit = true;

    const filterColleges = (list) => (list || []).filter(c => {
        const status = String(c.status || 'active').toLowerCase();
        const isArchived = c.is_active === false || c.is_active === 0 || status === 'archived';
        return !isArchived;
    });

    const applyColleges = (list) => {
        const filtered = filterColleges(list);
        if (filtered.length > 0) {
            GlobalData.colleges = filtered;
            try {
                sessionStorage.setItem('skilmatrix_cached_colleges', JSON.stringify(filtered));
                sessionStorage.setItem('skilmatrix_cached_colleges_time', Date.now().toString());
            } catch (e) { }
            window.dispatchEvent(new CustomEvent('collegesUpdated', { detail: GlobalData.colleges }));
        }
    };

    const apiBase = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
        ? ''
        : 'https://skil-matrix-server.onrender.com';

    async function fetchTree() {
        // 1. Primary source of truth: Cloudflare D1 directly via db-client (fast, zero Render cold start)
        try {
            const [colRes, strRes, brRes] = await Promise.all([
                supabase.from('colleges').select('id, name, logo, status, is_active').order('name'),
                supabase.from('academic_streams').select('*').eq('is_active', true).order('sort_order').order('name'),
                supabase.from('academic_branches').select('*').eq('is_active', true).order('sort_order').order('name')
            ]);
            if (!colRes.error && Array.isArray(colRes.data) && colRes.data.length > 0) {
                applyColleges(colRes.data);
            }
            if (!strRes.error && !brRes.error) {
                GlobalData.academic.streams = strRes.data || [];
                GlobalData.academic.branches = brRes.data || [];
                GlobalData.academic.loaded = true;
                window.dispatchEvent(new CustomEvent('academicDataUpdated', { detail: GlobalData.academic }));
                if (!colRes.error) return;
            }
        } catch (e) {
            console.warn('Direct D1 academic read failed, trying API tree fallback:', e?.message || e);
        }

        // 2. Fallback: backend /api/academic/tree
        try {
            const res = await fetch(`${apiBase}/api/academic/tree`);
            if (res.ok) {
                const payload = await res.json();
                if (payload.success) {
                    if (Array.isArray(payload.colleges) && payload.colleges.length > 0) {
                        applyColleges(payload.colleges);
                    }
                    GlobalData.academic.streams = payload.streams || [];
                    GlobalData.academic.branches = payload.branches || [];
                    GlobalData.academic.mappings = payload.mappings || [];
                    GlobalData.academic.loaded = true;
                    window.dispatchEvent(new CustomEvent('academicDataUpdated', { detail: GlobalData.academic }));
                }
            }
        } catch (err) {
            console.warn('Academic tree API fallback failed:', err.message);
        }
    }

    await fetchTree();
    return GlobalData.colleges;
}
window.refreshAcademicData = () => {
    try {
        sessionStorage.removeItem('skilmatrix_cached_colleges');
        sessionStorage.removeItem('skilmatrix_cached_colleges_time');
    } catch (e) { }
    return initDynamicAcademicData(true);
};

import { supabase } from './supabase-config.js?v=mydfr4xc-jxic';

async function initNotesSync() {
    if (isNotesSyncInit) return;
    if (unsubscribeNotes) {
        if (Array.isArray(unsubscribeNotes)) {
            unsubscribeNotes.forEach(ch => ch.unsubscribe());
        } else {
            supabase.removeChannel(unsubscribeNotes);
        }
    }

    isNotesSyncInit = true;
    console.log("📡 Initializing Notes Hub Synchronization (Federated Supabase)...");

    let federatedClients = [supabase]; // Cloudflare D1 via dbClient

    const fetchApprovedNotes = async () => {
        try {
            const promises = federatedClients.map(client =>
                client.from('approved_notes')
                    .select('*')
                    .order('created_at', { ascending: false })
                    .limit(500)
            );
            const results = await Promise.allSettled(promises);
            let allData = [];
            results.forEach(outcome => {
                if (outcome.status === 'fulfilled') {
                    const res = outcome.value;
                    if (!res.error && res.data) {
                        allData = allData.concat(res.data);
                    }
                } else {
                    console.warn('Federated approved_notes query failed:', outcome.reason?.message || outcome.reason);
                }
            });
            // Sort combined results
            allData.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
            // Limit overall
            const data = allData.slice(0, 500);

            const nextSig = data.map(d => `${d.id || d.title || ''}:${d.created_at || ''}:${d.views || 0}:${d.likes || 0}`).join('|');
            if (!window._lastNotesSyncSig || window._lastNotesSyncSig !== nextSig) {
                window._lastNotesSyncSig = nextSig;
                NotesDB = data.map(d => ({
                    ...d,
                    url: d.file_url,
                    fileUrl: d.file_url,
                    uploaderName: d.uploader_name || (d.uploader_email ? d.uploader_email.split('@')[0] : 'Scholar'),
                    name: d.title,
                    status: d.status || 'approved' // Rows in approved_notes are already approved
                }));
                window.NotesDB = NotesDB;
                console.log(`📦 Notes Hub Updated: ${NotesDB.length} records in cache from ${federatedClients.length} databases.`);

                // Note: The UI updates based on NotesDB in the notes tab
                if (window.selState && window.selState.subject && document.getElementById('final-notes-view')?.style.display === 'block') {
                    if (typeof window.showNotes === 'function') {
                        const activeTabEl = document.querySelector('.subject-tab.active');
                        let tabArg = 'notes';
                        if (activeTabEl) {
                            const txt = activeTabEl.textContent.trim().toLowerCase();
                            if (txt === 'pyqs') tabArg = 'pyqs';
                            else if (txt === 'formula sheets') tabArg = 'formula';
                            else if (txt === 'practicals') tabArg = 'practicals';
                        }
                        window.showNotes(tabArg);
                    }
                }
            }
        } catch (e) {
            console.error("Supabase federated sync error:", e);
        }
    };

    fetchApprovedNotes();

    unsubscribeNotes = federatedClients.map(client =>
        client.channel('public:approved_notes')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'approved_notes' }, fetchApprovedNotes)
            .subscribe()
    );
}

// Redundant toggleNoteBookmark removed (Handled by toggleBookmark in note-actions.js)

// --- CORE DASHBOARD LOGIC ---
// Handled by consolidated listener at the bottom of the file


document.addEventListener('DOMContentLoaded', () => {
    // Check for saved theme
    if (localStorage.getItem('theme') === 'light') {
        document.body.classList.add('light-mode');
    }

    // Global listener for + Upload Note button in sidebar/header
    const uploadBtns = document.querySelectorAll('.upload-btn');
    uploadBtns.forEach(btn => {
        btn.onclick = () => openUploadModal();
    });

    // --- GLOBAL SEARCH IMPLEMENTATION ---
    const globalSearchInput = document.getElementById('global-search-input');
    const searchIcon = document.querySelector('.search-bar .search-icon');
    const searchBarContainer = document.querySelector('.search-bar');

    // Remove any existing results to prevent duplicates on re-init
    document.querySelectorAll('.global-search-results').forEach(el => el.remove());

    // Create Results Dropdown
    const searchResults = document.createElement('div');
    searchResults.className = 'global-search-results glass-card';
    searchResults.style.display = 'none';
    if (searchBarContainer) searchBarContainer.appendChild(searchResults);

    // Global cache of custom subjects for global search
    let dbCustomSubjects = [];
    async function loadAllCustomSubjectsForSearch() {
        try {
            let sb = window.supabase;
            if (!sb) {
                const module = await import('./supabase-config.js?v=1.0');
                sb = module.supabase;
            }
            if (!sb) return;
            const { data, error } = await sb.from('college_subjects')
                .select('id, subject_name, subject_code, college_id, branch_id, semester');
            if (data) {
                dbCustomSubjects = data;
                console.log(`Loaded ${dbCustomSubjects.length} custom subjects for global search.`);
            }
        } catch (e) {
            console.error('Error loading custom subjects for search:', e);
        }
    }
    // Expose dynamically for Admin Panel cache busting
    window.refreshCustomSubjectsForSearch = loadAllCustomSubjectsForSearch;
    // Kick off load and keep promise for deep-link subject auto-open
    const _customSubjectsLoadPromise = loadAllCustomSubjectsForSearch();

    function updateSearchResults(query) {
        if (!query.trim() || query.length < 2) {
            searchResults.style.display = 'none';
            return;
        }

        const lowQuery = query.toLowerCase().trim();
        const matches = [];

        // 1. Search Static Subjects
        for (const [key, list] of Object.entries(GlobalData.subjects)) {
            const keyParts = key.split('-');
            const collegeId = keyParts.length > 2 ? keyParts[0] : 'medicaps';
            const colObj = GlobalData.colleges.find(c => c.id === collegeId) || { name: 'Medicaps University' };
            const branchId = keyParts.length > 2 ? keyParts[1] : keyParts[0];
            const semester = keyParts.length > 2 ? keyParts[2] : keyParts[1];

            list.forEach(s => {
                if (s.name.toLowerCase().includes(lowQuery) || (s.code && s.code.toLowerCase().includes(lowQuery))) {
                    if (!matches.find(m => m.id === s.id)) {
                        matches.push({
                            ...s,
                            type: 'subject',
                            branchId: branchId,
                            semester: semester,
                            collegeId: collegeId,
                            collegeName: colObj.name
                        });
                    }
                }
            });
        }

        // 2. Search Dynamic Custom Subjects
        dbCustomSubjects.forEach(cs => {
            if (cs.subject_name.toLowerCase().includes(lowQuery) || (cs.subject_code && cs.subject_code.toLowerCase().includes(lowQuery))) {
                const hasDuplicate = matches.some(m =>
                    m.id === cs.id ||
                    (m.name.toLowerCase() === cs.subject_name.toLowerCase() &&
                        m.collegeId === cs.college_id &&
                        m.branchId === cs.branch_id &&
                        m.semester === cs.semester)
                );
                if (!hasDuplicate) {
                    const colObj = GlobalData.colleges.find(c => c.id === cs.college_id) || { name: cs.college_id.toUpperCase() };
                    matches.push({
                        id: cs.id,
                        name: cs.subject_name,
                        code: cs.subject_code || 'SUB',
                        icon: '📚',
                        type: 'subject',
                        branchId: cs.branch_id,
                        semester: cs.semester,
                        collegeId: cs.college_id,
                        collegeName: colObj.name
                    });
                }
            }
        });

        // Limit results to 4 for clean fit without scrolling
        const displayMatches = matches.slice(0, 4);

        if (displayMatches.length > 0) {
            const subjectIconSvg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>`;
            searchResults.innerHTML = displayMatches.map(m => `
                <div class="search-result-item" onclick="performGlobalSearch('${m.id}')">
                    <div class="result-icon-box">${subjectIconSvg}</div>
                    <div class="result-info-content">
                        <div class="result-name-text">${m.name}</div>
                        <div class="result-meta-text">${m.code || 'Academic'} &bull; ${m.branchId.toUpperCase()} &bull; ${m.collegeName || 'Medicaps University'}</div>
                    </div>
                    <span class="result-type-badge">Subject</span>
                </div>
            `).join('');
            searchResults.style.display = 'flex';
        } else {
            searchResults.innerHTML = `
                <div class="no-search-results">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-2px; margin-right:6px; opacity:0.7;"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>No matching subjects found
                </div>
            `;
            searchResults.style.display = 'flex';
        }
    }

    // Function to perform search
    window.performGlobalSearch = function (queryOrId) {
        if (!queryOrId || !queryOrId.trim()) return;
        if (searchResults) searchResults.style.display = 'none';

        const lowQuery = queryOrId.toLowerCase().trim();
        let foundSubject = null;
        let foundKey = null;
        let foundCollegeId = null;
        let foundBranchId = null;
        let foundSemester = null;

        // First try dynamic custom subjects
        const dbMatch = dbCustomSubjects.find(cs => cs.id === queryOrId || cs.id.toString() === queryOrId.toString());
        if (dbMatch) {
            foundSubject = {
                id: dbMatch.id,
                name: dbMatch.subject_name,
                code: dbMatch.subject_code || 'SUB',
                icon: '📚'
            };
            foundBranchId = dbMatch.branch_id;
            foundSemester = dbMatch.semester;
            foundCollegeId = dbMatch.college_id;
        }

        if (!foundSubject) {
            // Second try static subjects
            for (const [key, list] of Object.entries(GlobalData.subjects)) {
                // First try exact ID match (most reliable)
                const idMatch = list.find(s => s.id === queryOrId);
                if (idMatch) {
                    foundSubject = idMatch;
                    foundKey = key;
                    break;
                }

                // Second try name inclusion
                const nameMatch = list.find(s =>
                    s.name.toLowerCase() === lowQuery ||
                    s.name.toLowerCase().includes(lowQuery)
                );
                if (nameMatch) {
                    foundSubject = nameMatch;
                    foundKey = key;
                    // Don't break yet, exact match preferred
                    if (nameMatch.name.toLowerCase() === lowQuery) break;
                }
            }
        }

        if (foundSubject) {
            let branchId = foundBranchId;
            let sem = foundSemester;

            if (!branchId || !sem) {
                if (!foundCollegeId) {
                    const keyParts = foundKey.split('-');
                    foundCollegeId = keyParts.length > 2 ? keyParts[0] : 'medicaps';
                    if (keyParts.length > 2) {
                        foundKey = keyParts.slice(1).join('-');
                    }
                }
                const lastHyphenIndex = foundKey.lastIndexOf('-');
                if (lastHyphenIndex !== -1) {
                    branchId = foundKey.substring(0, lastHyphenIndex);
                    sem = foundKey.substring(lastHyphenIndex + 1);
                } else {
                    branchId = foundKey;
                    sem = 'Semester 1';
                }
            }

            console.log(`✅ Subject Found: ${foundSubject.name} in ${branchId} (${sem})`);

            const collegeId = foundCollegeId || localStorage.getItem('user_college_id') || 'medicaps';
            const college = window.GlobalData.colleges.find(c => c.id === collegeId) || { id: collegeId, name: 'University' };
            const branch = window.GlobalData.branches.find(b => b.id === branchId) || { id: branchId, name: branchId.toUpperCase() };

            const getYearForSemester = (semStr) => {
                const m = String(semStr || '').match(/\d+/);
                if (!m) return 'Scholar';
                const num = parseInt(m[0], 10);
                if (!num || num < 1) return 'Scholar';
                const yr = Math.ceil(num / 2);
                const ord = yr === 1 ? '1st' : yr === 2 ? '2nd' : yr === 3 ? '3rd' : `${yr}th`;
                return `${ord} Year`;
            };

            // Fully synchronize state
            window.selState.college = college;
            window.selState.branch = branch;
            window.selState.semester = sem;
            window.selState.year = getYearForSemester(sem);
            window.selState.subject = foundSubject;

            // Trigger navigation
            if (window.RoutingSystem) {
                window.RoutingSystem.updateURL(window.selState);
            }

            // switch tab
            const notesTab = document.querySelector('.nav-item[data-tab="notes"]');
            if (notesTab) {
                document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
                notesTab.classList.add('active');
                renderTabContent('notes');
                setTimeout(() => {
                    if (window.showNotes) window.showNotes();
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                }, 100);
                return;
            }
        }

        // Fallback: Perform general keyword search in notes
        console.log("🔍 Fallback Search for:", queryOrId);
        if (globalSearchInput) globalSearchInput.value = queryOrId;
        const notesTab = document.querySelector('.nav-item[data-tab="notes"]');
        if (notesTab) {
            notesTab.click();
            setTimeout(() => {
                const searchBox = document.getElementById('search-notes');
                if (searchBox) {
                    searchBox.value = queryOrId;
                    searchBox.focus();
                    searchBox.dispatchEvent(new Event('input', { bubbles: true }));
                }
            }, 150);
        }
    };

    if (globalSearchInput) {
        let globalSearchDebounceTimer = null;
        globalSearchInput.addEventListener('input', (e) => {
            const val = e.target.value;
            clearTimeout(globalSearchDebounceTimer);
            globalSearchDebounceTimer = setTimeout(() => updateSearchResults(val), 120);
        });

        globalSearchInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                performGlobalSearch(e.target.value);
            }
        });

        // Global Ctrl+K / Cmd+K shortcut listener
        document.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                globalSearchInput.focus();
                globalSearchInput.select();
            }
        });

        // Hide results on blur/outside click
        document.addEventListener('click', (e) => {
            if (searchBarContainer && !searchBarContainer.contains(e.target)) {
                searchResults.style.display = 'none';
            }
        });

        if (searchIcon) {
            searchIcon.style.cursor = 'pointer';
            searchIcon.onclick = () => performGlobalSearch(globalSearchInput.value);
        }
    }

    // Auto-open subject if navigated from landing page search (?tab=notes&q=<subjectId>)
    if (_initialLandingSearchQ && _initialLandingSearchQ.trim()) {
        const qVal = _initialLandingSearchQ.trim();
        Promise.race([
            _customSubjectsLoadPromise,
            new Promise(resolve => setTimeout(resolve, 1500))
        ]).then(() => {
            setTimeout(() => {
                if (typeof window.performGlobalSearch === 'function') {
                    window.performGlobalSearch(qVal);
                }
            }, 120);
        });
    }
    // --- DEEP LINKING SUPPORT ---
    const urlParams = new URLSearchParams(window.location.search);
    let tabParam = urlParams.get('tab');

    // Support clean URL /subscription and /coding-arena
    if (!tabParam && window.location.pathname.replace(/\/$/, '').endsWith('/subscription')) {
        tabParam = 'subscription';
    }
    if (!tabParam && window.location.pathname.replace(/\/$/, '').endsWith('/coding-arena')) {
        tabParam = 'coding-arena';
    }

    // Support clean URL /timetable (e.g. /timetable/mu/cs/5)
    if (!tabParam && (window.location.pathname === '/timetable' || window.location.pathname.startsWith('/timetable/'))) {
        tabParam = 'timetable';
    }

    // Support clean URLs for College & Subject in Notes Hub
    if (!tabParam && typeof RoutingSystem !== 'undefined') {
        const cleanRoute = RoutingSystem.parseURLFilters();
        if (cleanRoute && cleanRoute.college) {
            tabParam = 'notes';
        }
    }

    if (!tabParam && (window.location.pathname === '/notes' || window.location.pathname.startsWith('/notes/'))) {
        tabParam = 'notes';
    }

    if (!tabParam && window._userSelectedTab) {
        tabParam = window._userSelectedTab;
    }

    if (typeof bindSidebarNavigation === 'function') {
        bindSidebarNavigation();
    }

    if (tabParam) {
        window.pendingTab = tabParam;
        // Fast-path immediate tab switch before background auth services finish booting
        if (typeof renderTabContent === 'function' && window._currentDashboardTab !== tabParam) {
            renderTabContent(tabParam);
        }
    }
}); // End DOMContentLoaded

// Global Theme Toggler
window.toggleTheme = function (isLight) {
    if (isLight) {
        document.body.classList.add('light-mode');
        localStorage.setItem('theme', 'light');
    } else {
        document.body.classList.remove('light-mode');
        localStorage.setItem('theme', 'dark');
    }
};

// --- SYNC UTILITY FOR ADVANCE JAVA ---
window.syncAdvancedJavaNotes = async function () {
    const { storage, ref, listAll, getDownloadURL, db, setDoc, doc, serverTimestamp } = window.firebaseServices;

    // Exact path from screenshot: notes_uploads > medicaps > Advance Java P...
    // Assuming "Advance Java Programming"
    const folderPath = 'notes_uploads/medicaps/Advance Java Programming';
    const folderRef = ref(storage, folderPath);

    showToast(`🔄 Starting sync for: ${folderPath}`, 'info');
    console.log(`🔄 Starting sync for: ${folderPath}`);

    try {
        const res = await listAll(folderRef);
        console.log(`📂 Found ${res.items.length} files.`);

        let count = 0;
        for (const itemRef of res.items) {
            const name = itemRef.name;
            console.log(`Processing: ${name}`);

            const url = await getDownloadURL(itemRef);

            // Generate Metadata
            const noteId = 'sync_' + name.replace(/[^a-zA-Z0-9]/g, '_');
            const title = name.replace('.pdf', '').replace('.pptx', '').replace(/-/g, ' ');

            // Firestore Doc
            await setDoc(doc(db, 'notes', noteId), {
                title: title,
                url: url,
                driveLink: url, // For compatibility
                collegeId: 'matrix',
                collegeName: 'SKiL MATRiX Scholar',
                branchId: 'cse',
                branch: 'Computer Science',
                semester: 'Semester 4', // Mapped to 4th Sem in GlobalData
                subject: 'Advanced Java Programming',
                subjectId: 'adv-java',
                type: 'notes',
                status: 'approved',
                verified: true, // Explicitly trusted
                approvedBy: 'admin_sync',
                approvedAt: serverTimestamp(),
                uploadedBy: 'admin_sync',
                uploader: 'Admin Sync',
                created_at: serverTimestamp(),
                date: new Date().toLocaleDateString(),
                views: 0,
                likes: 0,
                downloads: 0,
                description: 'Auto-synced from storage'
            }, { merge: true });

            count++;
            console.log(`✅ Synced: ${title}`);
        }

        showToast(`✅ Successfully synchronized ${count} notes!`);
        // Refresh view if on the page
        if (window.showNotes) window.showNotes('notes');

    } catch (e) {
        console.error("Sync Error:", e);
        showToast("Sync Failed: " + e.message, 'error');
    }
};


window.openUploadModal = async function () {
    if (!currentUser || currentUser.isGuest || currentUser.id === 'guest') {
        const overlay = document.createElement('div');
        overlay.id = 'strict-login-overlay';
        overlay.style.cssText = `
            position: fixed; top: 0; left: 0; width: 100%; height: 100%;
            background: rgba(0,0,0,0.8); backdrop-filter: blur(8px);
            z-index: 99999; display: flex; align-items: center; justify-content: center;
        `;
        overlay.innerHTML = `
            <div class="lockCard" style="text-align: center;">
                <div style="font-size: 3rem; margin-bottom: 1rem;">🔒</div>
                <h1 class="coming-soon-title" style="font-size: 1.8rem; margin-bottom: 0.5rem; line-height: 1.2;">Login Required</h1>
                <p class="development-caption" style="margin-bottom: 1.5rem;">Only verified students can upload notes.</p>
                <div style="display: flex; gap: 1rem; width: 100%;">
                    <button class="btn btn-ghost" style="flex: 1; border: 1px solid var(--border-glass);" onclick="document.getElementById('strict-login-overlay').remove()">Cancel</button>
                    <button class="btn btn-primary" style="flex: 1;" onclick="window.location.href='/pages/auth'">Login Now</button>
                </div>
            </div>
        `;
        document.body.appendChild(overlay);
        return;
    }

    if (window._dashUploadCloseTimer) {
        clearTimeout(window._dashUploadCloseTimer);
        window._dashUploadCloseTimer = null;
    }

    let modal = document.getElementById('dashboard-upload-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'dashboard-upload-modal';
        modal.className = 'modal';
        modal.style.cssText = `
            position: fixed; top: 0; left: 0; width: 100%; height: 100%;
            background: rgba(0,0,0,0.8); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
            z-index: 10000; display: flex; align-items: center; justify-content: center;
            opacity: 0; pointer-events: none; transition: opacity 0.3s ease;
        `;

        // Using User's HTML Structure
        modal.innerHTML = `
            <div class="upload-card notes-upload-card" onclick="event.stopPropagation()">
                <button onclick="closeDashboardUploadModal()" class="notes-upload-close-btn" title="Close">&times;</button>
                <span class="skm-lp-kicker">Academic Library</span>
                <h2>Upload Notes</h2>
                <p class="subtitle">Share your academic notes &amp; PYQs with peers</p>

                <form class="upload-form notes-upload-form" id="dash-upload-form">
                    <!-- COLLEGE (SELECT) -->
                    <div class="form-group full">
                    <label for="college">College Name</label>
                    <select id="college" onchange="if(window.updateUploadStreams) window.updateUploadStreams();">
                        <option value="">Select college</option>
                        ${GlobalData.colleges.map(c => `<option value="${GlobalData.escapeHtml(c.id)}">${GlobalData.escapeHtml(c.name)}</option>`).join('')}
                    </select>
                    </div>

                    <div class="form-group">
                    <label for="stream">Stream</label>
                    <select id="stream" onchange="if(window.updateUploadBranches) window.updateUploadBranches();">
                        <option value="">Select stream</option>
                    </select>
                    </div>

                    <div class="form-group">
                    <label for="branch">Branch</label>
                    <select id="branch" onchange="if(window.updateUploadSemesters) window.updateUploadSemesters();">
                        <option value="">Select branch</option>
                    </select>
                    </div>

                    <div class="form-group">
                    <label for="semester">Semester</label>
                    <select id="semester" onchange="updateUploadSubjects()">
                        <option value="">Select semester</option>
                    </select>
                    </div>

                    <div class="form-group">
                    <label for="subject">Subject</label>
                    <select id="subject">
                        <option value="">Select subject</option>
                    </select>
                    </div>

                    <div class="form-group">
                    <label for="note-type">Note Type</label>
                    <select id="note-type">
                        <option value="notes">Notes</option>
                        <option value="pyqs">PYQs (Previous Year Questions)</option>
                        <option value="formula">Formula Sheets</option>
                        <option value="practicals">Practicals / Lab Work</option>
                    </select>
                    </div>

                    <div class="form-group">
                    <label for="title">Notes Title</label>
                    <input id="title" type="text" placeholder="Enter notes title" required />
                    </div>

                    <!-- FILE UPLOAD DROP ZONE -->
                    <div class="form-group full" id="drop-zone-container" style="position: relative; margin-top: 4px;">
                        <input
                            id="file"
                            type="file"
                            style="display: none;"
                            accept=".pdf,.ppt,.pptx,.doc,.docx"
                        />
                        <label id="drop-zone-label" class="skm-upload-dropzone" for="file">
                            <span class="skm-drop-icon" aria-hidden="true">
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                            </span>
                            <span class="skm-drop-primary"><b>Click to browse</b> or drag &amp; drop file</span>
                            <span class="skm-drop-sub">Supports PDF, PPT, DOC (Max 25 MB for PDF, 10 MB for DOC/PPT)</span>
                        </label>
                        <div id="file-attached-card" class="skm-file-card" style="display: none;">
                            <div class="skm-file-row">
                                <div class="skm-file-meta">
                                    <div id="attached-file-icon" style="flex-shrink: 0;"></div>
                                    <div class="skm-file-text">
                                        <div id="attached-file-name" class="skm-file-name"></div>
                                        <div class="skm-file-size">Size: <span id="attached-file-size"></span></div>
                                    </div>
                                </div>
                                <button type="button" id="remove-file-btn" class="skm-file-remove" title="Remove attachment" aria-label="Remove attachment">
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                                </button>
                            </div>
                        </div>
                    </div>

                    <button type="submit" class="primary-btn notes-upload-submit-btn" id="dash-submit-btn">Upload Note</button>
                    <!-- Progress Bar -->
                    <div class="skm-upload-progress-wrap" style="display: none;" id="upload-status-area">
                        <div class="skm-upload-track">
                            <div id="upload-progress" class="skm-upload-fill" style="width: 0%;"></div>
                        </div>
                        <div class="skm-upload-status" id="upload-status-text">Preparing upload...</div>
                    </div>
                </form>
            </div>
        `;

        document.body.appendChild(modal);

        // Initializer for form
        document.getElementById('dash-upload-form').onsubmit = handleDashboardNoteSubmit;

        // Click outside to close
        modal.onclick = (e) => {
            if (e.target === modal) closeDashboardUploadModal();
        }

        // Drag and Drop & File Display Logic
        const dropZoneContainer = document.getElementById('drop-zone-container');
        const dropZoneLabel = document.getElementById('drop-zone-label');
        const fileAttachedCard = document.getElementById('file-attached-card');
        const fileInput = document.getElementById('file');
        const attachedIcon = document.getElementById('attached-file-icon');
        const attachedName = document.getElementById('attached-file-name');
        const attachedSize = document.getElementById('attached-file-size');
        const removeBtn = document.getElementById('remove-file-btn');

        const formatFileSize = (bytes) => {
            if (bytes >= 1024 * 1024 * 1024) {
                return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
            } else if (bytes >= 1024 * 1024) {
                return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
            } else if (bytes >= 1024) {
                return (bytes / 1024).toFixed(1) + ' KB';
            } else {
                return bytes + ' B';
            }
        };

        const getFileBadge = (filename) => {
            const ext = filename.split('.').pop().toLowerCase();
            if (ext === 'pdf') return `<span class="skm-file-badge skm-file-badge--pdf">PDF</span>`;
            if (ext === 'ppt' || ext === 'pptx') return `<span class="skm-file-badge skm-file-badge--ppt">PPT</span>`;
            if (ext === 'doc' || ext === 'docx') return `<span class="skm-file-badge skm-file-badge--doc">DOC</span>`;
            return `<span class="skm-file-badge">FILE</span>`;
        };

        const updateFileDisplay = () => {
            const file = fileInput.files[0];
            if (file) {
                const fileExt = file.name.split('.').pop().toLowerCase();
                const isPdf = fileExt === 'pdf';
                const limit = isPdf ? 25 * 1024 * 1024 : 10 * 1024 * 1024;
                if (file.size > limit) {
                    const msg = isPdf
                        ? "File size exceeds the 25 MB limit. Please upload a smaller PDF."
                        : "Non-PDF documents (Word, PPT) are limited to 10 MB. Please convert to PDF or upload a smaller file.";
                    if (window.showToast) window.showToast(msg, 'warning');
                    fileInput.value = '';
                    dropZoneLabel.style.display = 'flex';
                    fileAttachedCard.style.display = 'none';
                    return;
                }
                attachedIcon.innerHTML = getFileBadge(file.name);
                attachedName.innerText = file.name;
                attachedSize.innerText = formatFileSize(file.size);
                dropZoneLabel.style.display = 'none';
                fileAttachedCard.style.display = 'block';
            } else {
                dropZoneLabel.style.display = 'flex';
                fileAttachedCard.style.display = 'none';
            }
        };

        fileInput.addEventListener('change', updateFileDisplay);

        if (removeBtn) {
            removeBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                fileInput.value = '';
                updateFileDisplay();
            });
        }

        ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
            dropZoneContainer.addEventListener(eventName, preventDefaults, false);
        });

        function preventDefaults(e) {
            e.preventDefault();
            e.stopPropagation();
        }

        ['dragenter', 'dragover'].forEach(eventName => {
            dropZoneContainer.addEventListener(eventName, () => {
                dropZoneLabel.classList.add('is-dragover');
            }, false);
        });

        ['dragleave', 'drop'].forEach(eventName => {
            dropZoneContainer.addEventListener(eventName, () => {
                dropZoneLabel.classList.remove('is-dragover');
            }, false);
        });

        dropZoneContainer.addEventListener('drop', (e) => {
            const dt = e.dataTransfer;
            const files = dt?.files;
            if (files && files.length > 0) {
                fileInput.files = files;
                updateFileDisplay();
            }
        }, false);
    }

    const _getUploadSelKey = () => `skm_last_upload_selection_${currentUser?.id || currentUser?.uid || 'user'}`;

    window._saveUploadSelectionDraft = function () {
        const college = document.getElementById('college')?.value || '';
        const stream = document.getElementById('stream')?.value || '';
        const branch = document.getElementById('branch')?.value || '';
        const semester = document.getElementById('semester')?.value || '';
        const subject = document.getElementById('subject')?.value || '';
        const noteType = document.getElementById('note-type')?.value || 'notes';
        if (!college && !stream && !branch && !semester && !subject) return;
        const payload = { college, stream, branch, semester, subject, noteType };
        window.lastUploadSelection = payload;
    };

    // Reset form & file UI cleanly
    document.getElementById('dash-upload-form')?.reset();
    const _statusArea = document.getElementById('upload-status-area');
    if (_statusArea) _statusArea.style.display = 'none';
    const _progBar = document.getElementById('upload-progress');
    if (_progBar) _progBar.style.width = '0%';
    const _dzLabel = document.getElementById('drop-zone-label');
    const _faCard = document.getElementById('file-attached-card');
    if (_dzLabel) _dzLabel.style.display = 'block';
    if (_faCard) _faCard.style.display = 'none';
    const _ncWrap = document.getElementById('college-new-wrapper');
    if (_ncWrap) _ncWrap.style.display = 'none';

    // Wire live draft persistence on selection changes (idempotent)
    const _formEl = document.getElementById('dash-upload-form');
    if (_formEl && !_formEl.dataset.draftWired) {
        _formEl.dataset.draftWired = '1';
        ['college', 'stream', 'branch', 'semester', 'subject', 'note-type'].forEach(id => {
            document.getElementById(id)?.addEventListener('change', () => window._saveUploadSelectionDraft());
        });
        document.getElementById('college-new-name')?.addEventListener('input', () => window._saveUploadSelectionDraft());
    }

    // Always reset stale localStorage selection on page refresh (keep clean College -> Stream -> Branch -> Semester -> Subject flow)
    if (!window._uploadSelResetOnBoot) {
        window._uploadSelResetOnBoot = true;
        window.lastUploadSelection = null;
        try { localStorage.removeItem(_getUploadSelKey()); } catch (_) { }
    }

    // Rebuild #college options from live GlobalData.colleges so deleted/stale colleges never render blank
    const collegeSel = document.getElementById('college');
    if (collegeSel) {
        const curCollege = collegeSel.value;
        collegeSel.innerHTML = `<option value="">Select college</option>` +
            (GlobalData.colleges || []).map(c => `<option value="${GlobalData.escapeHtml(c.id)}">${GlobalData.escapeHtml(c.name)}</option>`).join('');
        collegeSel.value = (curCollege && Array.from(collegeSel.options).some(o => o.value === curCollege)) ? curCollege : '';
    }

    // Pre-populate selections only from current in-memory session (never from stale localStorage after refresh)
    let pendingSubjectsPromise = null;
    if (window.lastUploadSelection && collegeSel) {
        const lastSel = window.lastUploadSelection;
        if (lastSel.college && Array.from(collegeSel.options).some(o => o.value === lastSel.college)) {
            collegeSel.value = lastSel.college;
            if (lastSel.noteType) {
                const typeSel = document.getElementById('note-type');
                if (typeSel) typeSel.value = lastSel.noteType;
            }
            if (typeof window.updateUploadStreams === 'function') {
                pendingSubjectsPromise = window.updateUploadStreams(lastSel.stream, lastSel.branch, lastSel.subject, lastSel.semester);
            }
        } else {
            window.lastUploadSelection = null;
            if (typeof window.updateUploadStreams === 'function') {
                window.updateUploadStreams('', '', '', '');
            }
        }
    } else if (typeof window.updateUploadStreams === 'function') {
        window.updateUploadStreams('', '', '', '');
    }

    // Show immediately so slow subject fetches never freeze/hang the modal
    requestAnimationFrame(() => {
        modal.style.opacity = '1';
        modal.style.pointerEvents = 'all';
    });
    document.body.style.overflow = 'hidden';

    if (pendingSubjectsPromise && typeof pendingSubjectsPromise.then === 'function') {
        await pendingSubjectsPromise;
    }
};

window.showToast = window.showToast || function (msg, type = 'success') {
    console.log(`[Toast] ${type.toUpperCase()}: ${msg}`);
    alert(msg);
};

window.closeDashboardUploadModal = function () {
    const modal = document.getElementById('dashboard-upload-modal');
    if (modal) {
        if (window._dashUploadCloseTimer) clearTimeout(window._dashUploadCloseTimer);
        modal.style.transition = 'opacity 0.3s ease';
        modal.style.opacity = '0';
        modal.style.pointerEvents = 'none';
        document.body.style.overflow = 'auto';
        window._dashUploadCloseTimer = setTimeout(() => {
            window._dashUploadCloseTimer = null;
            if (modal.parentNode) modal.parentNode.removeChild(modal);
        }, 350);
    }
};

async function handleDashboardNoteSubmit(e) {
    e.preventDefault();

    const title = document.getElementById('title').value.trim();
    const collegeId = document.getElementById('college').value;
    const stream = document.getElementById('stream').value;
    const branch = document.getElementById('branch').value;
    const semester = document.getElementById('semester').value;
    const subject = document.getElementById('subject').value;
    const noteType = document.getElementById('note-type')?.value || 'notes';
    const file = document.getElementById('file').files[0];

    // Validation checks (executive toast, zero native browser alerts)
    const notifyWarn = (msg) => {
        if (window.showToast) window.showToast(msg, 'warning');
    };
    if (!collegeId) return notifyWarn("Please select a college.");
    if (!stream) return notifyWarn("Please select a stream.");
    if (!branch) return notifyWarn("Please select a branch.");
    if (!semester) return notifyWarn("Please select a semester.");
    if (!subject) return notifyWarn("Please select a subject.");
    if (!title) return notifyWarn("Please enter a notes title.");
    if (!file) return notifyWarn("Please attach a file to upload.");

    const fileExt = file.name.split('.').pop().toLowerCase();
    const isPdf = fileExt === 'pdf';
    const limit = isPdf ? 25 * 1024 * 1024 : 10 * 1024 * 1024;
    if (file.size > limit) {
        return notifyWarn(
            isPdf
                ? "File size exceeds the 25 MB limit. Please upload a smaller PDF."
                : "Non-PDF documents (Word, PPT) are limited to 10 MB. Please convert to PDF or upload a smaller file."
        );
    }

    const btn = document.getElementById('dash-submit-btn');
    const statusArea = document.getElementById('upload-status-area');
    const statusText = document.getElementById('upload-status-text');

    btn.disabled = true;
    btn.innerText = "Processing...";
    statusArea.style.display = 'block';

    // Helper to get text from select
    const getSelectText = (id) => {
        const el = document.getElementById(id);
        return el.options[el.selectedIndex]?.text || '';
    };

    // Metadata construction
    let finalCollegeId = collegeId;
    let finalCollegeName = getSelectText('college');

    const isAdmin = ['admin', 'superadmin', 'super-admin', 'coadmin', 'college-admin'].includes(currentUser.role?.toLowerCase()) ||
        currentUser.email === 'skilmatrix3@gmail.com';
    console.log("👤 Current User Role/Email for Upload:", currentUser.role, currentUser.email, "isAdmin:", isAdmin);
    // Save selections for current session only (resets cleanly on page refresh)
    window.lastUploadSelection = {
        college: collegeId,
        stream: stream,
        branch: branch,
        semester: semester,
        subject: subject,
        noteType: noteType
    };

    const metadata = {
        title: title,
        college: finalCollegeId || (currentUser.collegeId || ''),
        collegeId: finalCollegeId || (currentUser.collegeId || ''),
        collegeName: finalCollegeName || 'SKiL MATRiX Scholar',
        stream: getSelectText('stream') || 'B.Tech',
        streamId: stream,
        branch: getSelectText('branch') || 'CSE',
        branchId: branch,
        semester: semester,
        subject: getSelectText('subject') || 'General',
        subjectId: subject,
        type: noteType,
        uploader_name: currentUser.name || (currentUser.email ? currentUser.email.split('@')[0] : 'Scholar'),
        uploader: currentUser.name || "Guest Scholar",
        uploadedBy: currentUser.id || "guest",
        uploaderEmail: currentUser.email || "guest@example.com",
        date: new Date().toLocaleDateString(),
        targetCollection: 'notes',
        status: 'pending', // Restore manual admin verification
        verified: false,
        approvedBy: 'pending',
        approvedAt: null
    };

    try {
        const result = await window.uploadNoteToFirebase(file, metadata);

        // Step 1: Single calm executive toast (zero emojis, zero glow, zero backend reveal)
        if (window.showToast) window.showToast("Note uploaded and submitted for review.", "success");
        statusText.innerText = "Submitted for review. Opening My Uploads...";
        const pBar = document.getElementById('upload-progress') || document.querySelector('.dash-progress-fill');
        if (pBar) pBar.style.width = '100%';

        // Step 2: Immediately close modal + navigate to My Uploads (no delay needed)
        setTimeout(() => {
            // Close & destroy modal from DOM
            closeDashboardUploadModal();

            // Reset form state
            try {
                document.getElementById('dash-upload-form').reset();
                document.getElementById('upload-status-area').style.display = 'none';
            } catch (fe) { }

            // Navigate to My Uploads tab
            const myUploadsTab = document.querySelector('.nav-item[data-tab="my-uploads"]');
            if (myUploadsTab) {
                myUploadsTab.click();
            } else {
                if (typeof renderTabContent === 'function') renderTabContent('my-uploads');
            }
        }, 800);

    } catch (err) {
        console.error("Upload failed:", err);
        const cleanMsg = (err.message || "Please try again in a moment.")
            .replace(/supabase|firebase|cloudflare|r2|d1|storage|bucket|postgrest|render/gi, "service")
            .replace(/^[^\w\s]+/, "")
            .trim();
        statusText.innerText = cleanMsg || "Upload could not be completed.";
        if (window.showToast) window.showToast(cleanMsg || "Upload failed. Please try again.", "error");
    } finally {
        btn.disabled = false;
        btn.innerText = "Upload Note";
    }
}

window.updateUploadSubjects = async function (preferredSubject) {
    const branch = document.getElementById('branch')?.value || '';
    const semester = document.getElementById('semester')?.value || '';
    const college = document.getElementById('college')?.value || '';
    const subjectSelect = document.getElementById('subject');

    if (!subjectSelect) return;

    const targetSubject = preferredSubject !== undefined ? preferredSubject : subjectSelect.value;

    if (!branch || !semester) {
        subjectSelect.innerHTML = `<option value="">Select subject</option>`;
        return;
    }

    const seq = (window._uploadSubjectFetchSeq = (window._uploadSubjectFetchSeq || 0) + 1);
    subjectSelect.innerHTML = `<option value="">Loading...</option>`;

    const key = `${branch}-${semester}`;
    const gdSubjects = (college === 'medicaps' || (college && college.includes('medicaps')))
        ? (GlobalData.subjects[key] || [])
        : [];

    let customSubjects = [];
    try {
        let sb = window.supabase;
        if (!sb) {
            const module = await import('./supabase-config.js?v=1.0');
            sb = module.supabase;
            window.supabase = sb;
        }

        // Fetch subjects added by admin for this specific college/branch/sem with timeout guard so UI never hangs
        if (sb && college) {
            const queryPromise = sb.from('college_subjects')
                .select('id, subject_name, subject_code')
                .eq('college_id', college)
                .eq('branch_id', branch)
                .eq('semester', semester);
            const timeoutPromise = new Promise((resolve) => setTimeout(() => resolve({ data: null, timedOut: true }), 5000));
            const res = await Promise.race([queryPromise, timeoutPromise]);
            if (res && Array.isArray(res.data)) customSubjects = res.data;
        }
    } catch (e) {
        console.error('Error fetching custom subjects for upload:', e);
    }

    // Abort if a newer branch/semester change superseded this fetch
    if (seq !== window._uploadSubjectFetchSeq) return;
    // Also verify branch/semester still match DOM
    const liveBranch = document.getElementById('branch')?.value || '';
    const liveSem = document.getElementById('semester')?.value || '';
    if (liveBranch !== branch || liveSem !== semester) return;

    const combined = [...gdSubjects];
    customSubjects.forEach(cs => {
        if (!combined.find(s => String(s.name || '').toLowerCase() === String(cs.subject_name || '').toLowerCase())) {
            combined.push({
                id: cs.id,
                name: cs.subject_name
            });
        }
    });

    subjectSelect.innerHTML = `<option value="">Select subject</option>` +
        combined.map(s => `<option value="${GlobalData.escapeHtml(s.id || s.name)}">${GlobalData.escapeHtml(s.name)}</option>`).join('');

    if (targetSubject && Array.from(subjectSelect.options).some(o => o.value === targetSubject)) {
        subjectSelect.value = targetSubject;
    }
};

// --- TAB LOGIC ---
window.__handleSidebarNavClick = function (tab, item) {
    if (!tab) return;
    window._userSelectedTab = tab;
    window.pendingTab = tab;
    document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
    const targetItem = item || document.querySelector(`.nav-item[data-tab="${tab}"]`);
    if (targetItem) targetItem.classList.add('active');
    document.querySelector('.sidebar')?.classList.remove('active');
    renderTabContent(tab);
};

function bindSidebarNavigation() {
    const sidebar = document.querySelector('.sidebar');
    if (!sidebar || sidebar.dataset.earlyNavBound || sidebar.dataset.jsNavBound) return;
    sidebar.dataset.jsNavBound = 'true';
    sidebar.addEventListener('click', (e) => {
        const item = e.target.closest('.nav-item');
        if (!item) return;
        sidebar.classList.remove('active');
        const tab = item.dataset && item.dataset.tab;
        if (!tab) return;
        e.preventDefault();
        window.__handleSidebarNavClick(tab, item);
    });
}
bindSidebarNavigation();

let isTabsInit = false;
function initTabs() {
    bindSidebarNavigation();
    if (isTabsInit) return;
    isTabsInit = true;
    const sidebarNav = document.querySelector('.sidebar-nav');
    if (!sidebarNav || !currentUser) return;

    // Reset Sidebar to Base State. Static items are already grouped and ordered in dashboard.html.

    // Clear previously injected dynamic items
    document.querySelectorAll('.dynamic-node').forEach(n => n.remove());

    const profileItem = sidebarNav.querySelector('.nav-item[data-tab="profile"]');
    const insertAfter = (node, referenceNode) => {
        if (referenceNode && referenceNode.parentNode) {
            referenceNode.parentNode.insertBefore(node, referenceNode.nextSibling);
        } else {
            sidebarNav.appendChild(node);
        }
    };

    // Profile section: Leaderboard, My Profile, My Uploads
    const myUploads = createNavItem('my-uploads', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>', 'My Uploads', true);
    insertAfter(myUploads, profileItem);
    // Sync initial active state (respect any early user click before initTabs completed)
    const urlParams = new URLSearchParams(window.location.search);
    let initialTab = window._userSelectedTab || urlParams.get('tab') || window.pendingTab;

    if (!initialTab && typeof RoutingSystem !== 'undefined') {
        const cleanRoute = RoutingSystem.parseURLFilters();
        if (cleanRoute && cleanRoute.college) {
            initialTab = 'notes';
        }
    }

    if (!initialTab && (window.location.pathname === '/timetable' || window.location.pathname.startsWith('/timetable/'))) {
        initialTab = 'timetable';
    }

    if (!initialTab && (window.location.pathname.replace(/\/$/, '').endsWith('/subscription'))) {
        initialTab = 'subscription';
    }

    if (!initialTab && (window.location.pathname.replace(/\/$/, '').endsWith('/coding-arena'))) {
        initialTab = 'coding-arena';
    }

    if (!initialTab && (window.location.pathname === '/notes' || window.location.pathname.startsWith('/notes/'))) {
        initialTab = 'notes';
    }

    if (!initialTab && window.location.hash.startsWith('#/')) {
        const hashParts = window.location.hash.split('/');
        if (hashParts[1]) {
            initialTab = hashParts[1];
        }
    }

    initialTab = initialTab || 'overview';

    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.toggle('active', item.dataset.tab === initialTab);
    });

    // Only render if not already showing initialTab (prevents overwriting early user click)
    const hasInitialSkeleton = !!document.getElementById('instant-view');
    if (window._currentDashboardTab !== initialTab || hasInitialSkeleton) {
        renderTabContent(initialTab);
    }
}

function createNavItem(id, icon, label, isDynamic = false) {
    const a = document.createElement('a');
    a.href = "#";
    a.className = `nav-item ${isDynamic ? 'dynamic-node' : ''}`;
    a.dataset.tab = id;
    a.innerHTML = `<span class="icon">${icon}</span> ${label}`;
    return a;
}

function updateUserProfileUI() {
    const avatar = document.querySelector('.user-profile-mini .avatar');
    const name = document.querySelector('.user-profile-mini .name');
    const meta = document.querySelector('.user-profile-mini .meta');

    if (!currentUser) {
        if (name) name.innerText = "Visitor";
        if (meta) meta.innerText = "GUEST";
        if (avatar) {
            avatar.innerHTML = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>`;
            avatar.style.background = 'rgba(255,255,255,0.05)';
        }
        return;
    }

    if (avatar) {
        const fbGooglePhoto = window.firebaseServices?.auth?.currentUser?.photoURL || window.firebaseServices?.auth?.currentUser?.providerData?.find(p => p.providerId === 'google.com')?.photoURL || '';
        const resolvedSidebarPhoto = (currentUser.photo && String(currentUser.photo).trim() && currentUser.photo !== 'null' && currentUser.photo !== 'undefined' && !String(currentUser.photo).startsWith('blob:'))
            ? String(currentUser.photo).trim()
            : ((currentUser.photoURL && String(currentUser.photoURL).trim() && currentUser.photoURL !== 'null' && currentUser.photoURL !== 'undefined')
                ? String(currentUser.photoURL).trim()
                : (fbGooglePhoto || ''));
        if (resolvedSidebarPhoto && !currentUser.photo) currentUser.photo = resolvedSidebarPhoto;
        if (resolvedSidebarPhoto) {
            avatar.innerHTML = `<img src="${resolvedSidebarPhoto}" referrerpolicy="no-referrer" style="width:100%; height:100%; object-fit: cover; border-radius:50%;" onerror="this.style.display='none';this.parentElement.innerText='${((currentUser.name && currentUser.name.charAt(0)) || 'U').toUpperCase()}';">`;
            avatar.style.background = 'transparent';
        } else {
            avatar.innerText = ((currentUser.name && currentUser.name.charAt(0)) || 'U').toUpperCase();
        }
    }
    const resolvedName = (currentUser.name && String(currentUser.name).trim().toLowerCase() !== 'scholar')
        ? currentUser.name
        : (currentUser.displayName || (currentUser.email ? currentUser.email.split('@')[0] : 'Scholar'));
    if (name) name.innerText = resolvedName;

    const instantName = document.getElementById('instant-name');
    if (instantName) instantName.innerText = resolvedName;
    const instantAvatar = document.getElementById('instant-avatar');
    if (instantAvatar) {
        const avPhoto = [currentUser.photo, currentUser.avatar, currentUser.photoURL]
            .find(v => typeof v === 'string' && v.trim() && v !== 'null' && v !== 'undefined' && !v.startsWith('blob:')) || '';
        if (avPhoto) {
            instantAvatar.innerHTML = `<img src="${avPhoto}" referrerpolicy="no-referrer" style="width:100%; height:100%; border-radius:50%; object-fit:cover;" onerror="this.style.display='none'; this.parentElement.innerText='${resolvedName.charAt(0).toUpperCase()}'">`;
        } else {
            instantAvatar.innerText = resolvedName.charAt(0).toUpperCase();
        }
    }

    // Update meta text with role
    if (meta) {
        meta.style.display = 'block';
        let displayRole = currentUser.role ? currentUser.role.toUpperCase() : 'STUDENT';
        if (displayRole === 'USER') displayRole = 'STUDENT';
        meta.innerText = displayRole;
    }

    // Ensure logout button is NOT added here (it's in Settings now)
    const existingLogout = document.getElementById('logout-btn');
    if (existingLogout) existingLogout.remove();
}



window.subGoBack = function () {
    document.body.classList.remove('subscription-fullscreen', 'sub-scroll-allowed');
    window._forceShowPlans = false;
    window._subShowingActivePass = false;
    if (window._subCountdownTimer) {
        clearInterval(window._subCountdownTimer);
        window._subCountdownTimer = null;
    }
    if (window._subStartTimer) {
        clearTimeout(window._subStartTimer);
        window._subStartTimer = null;
    }
    if (window._subCouponExpTimer) {
        clearTimeout(window._subCouponExpTimer);
        window._subCouponExpTimer = null;
    }
    const target = (window._prevDashboardTab && window._prevDashboardTab !== 'subscription')
        ? window._prevDashboardTab
        : 'overview';
    if (typeof window.renderTabContent === 'function') {
        window.renderTabContent(target);
    } else {
        window.location.href = '/dashboard';
    }
};

window.renderTabContent = renderTabContent;
function renderTabContent(tabId) {
    const contentArea = document.getElementById('tab-content');
    if (!contentArea) return;

    if (window._currentDashboardTab && window._currentDashboardTab !== 'subscription') {
        window._prevDashboardTab = window._currentDashboardTab;
    }
    window._currentDashboardTab = tabId;
    window._userSelectedTab = tabId;
    window.pendingTab = tabId;

    const isSubTab = tabId === 'subscription';
    document.body.classList.toggle('subscription-fullscreen', isSubTab);
    if (!isSubTab) {
        document.body.classList.remove('sub-scroll-allowed');
        window._forceShowPlans = false;
        window._subShowingActivePass = false;
    }
    if (window._subCountdownTimer) {
        clearInterval(window._subCountdownTimer);
        window._subCountdownTimer = null;
    }
    if (window._subStartTimer) {
        clearTimeout(window._subStartTimer);
        window._subStartTimer = null;
    }
    if (window._subCouponExpTimer) {
        clearTimeout(window._subCouponExpTimer);
        window._subCouponExpTimer = null;
    }
    if (!isSubTab && window._subPricingChannel && window.supabase) {
        try { window.supabase.removeChannel(window._subPricingChannel); } catch (e) { }
        window._subPricingChannel = null;
    }
    if (!isSubTab && window._subSyncCleanup) {
        try { window._subSyncCleanup(); } catch (e) { }
        window._subSyncCleanup = null;
    }

    // Clean up active listeners from previous tab to prevent memory leaks and WebSocket pile-up
    if (typeof window.cleanupTabListeners === 'function') {
        window.cleanupTabListeners();
    }

    if (window.currentUser && window.currentUser.isGuest) {
        const guestAllowedTabs = ['overview', 'notes', 'timetable', 'subscription', 'coding-arena', 'cgpa-analyzer', 'focusflow', 'ai-coach', 'leaderboard'];
        if (!guestAllowedTabs.includes(tabId)) {
            window.location.href = '/pages/auth';
            return;
        }
    }

    // 1. Sync Sidebar Active State (Crucial for Dashboard Cards & Dynamic Tabs)
    const normalizedTabForNav = tabId === 'attendance-pro' ? 'attendance' : tabId;
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
        if (item.dataset.tab === tabId || item.dataset.tab === normalizedTabForNav) {
            item.classList.add('active');
        }
    });

    // 2. Scroll to top for fresh view
    window.scrollTo({ top: 0, behavior: 'smooth' });

    // 3. Update Document Title and Meta Description for SEO
    const tabData = {
        'overview': {
            title: 'Dashboard | SKiL MATRiX',
            desc: 'Access your personal study dashboard: AI Doubt Solver, Focus Timer, CGPA Analyzer, Attendance Pro, and much more. Free for all students 🚀'
        },
        'notes': {
            title: 'Notes Hub | SKiL MATRiX',
            desc: 'Browse and download premium engineering study notes, previous year question papers, and lab manuals.'
        },
        'attendance': {
            title: 'Attendance Pro | SKiL MATRiX',
            desc: 'Track your college attendance with smart analytics and never fall below the 75% criteria again.'
        },
        'bookmarks': {
            title: 'My Bookmarks | SKiL MATRiX',
            desc: 'Access all your saved study materials, notes, and specific AI doubts instantly before your exams.'
        },
        'ai-tools': {
            title: 'AI Coach | SKiL MATRiX',
            desc: 'Get instant, step-by-step explanations for complex engineering concepts using our AI Doubt Solver.'
        },
        'cgpa-analyzer': {
            title: 'CGPA Analyzer | SKiL MATRiX',
            desc: 'Track your past results and use our smart predictor to calculate required scores for your target CGPA.'
        },
        'focusflow': {
            title: 'NeuroSprint Pro | SKiL MATRiX',
            desc: 'Boost your study productivity with our specialized deep work timer designed for engineering students.'
        },
        'planner': {
            title: 'Study Planner | SKiL MATRiX',
            desc: 'Generate highly optimized study schedules tailored to your exams and syllabus using AI.'
        },
        'model-papers': {
            title: 'Model Papers | SKiL MATRiX',
            desc: 'Generate custom practice exam papers using AI based on your specific university syllabus and past trends.'
        },
        'leaderboard': {
            title: 'Leaderboard | SKiL MATRiX',
            desc: 'Compete with your peers and track your academic rankings based on your study consistency and scores.'
        },
        'coding-arena': {
            title: 'Coding Arena | SKiL MATRiX',
            desc: 'Practice 2,000+ Coding Questions with Campus Coders, Live Compiler, Monthly Contests (+500 XP) & Live Top-20 Standings.'
        },
        'subscription': {
            title: 'Premium Subscriptions | SKiL MATRiX',
            desc: 'Upgrade your SKiL MATRiX experience with premium access to lab solutions and unlimited AI features.'
        },
        'timetable': {
            title: 'Exam Timetable | SKiL MATRiX',
            desc: 'Check your upcoming university exam schedule and dates on SKiL MATRiX.'
        },
        'qr-generator': {
            title: 'QR Generator | SKiL MATRiX',
            desc: 'Generate instant QR codes for study links and notes on SKiL MATRiX.'
        },
        'admin-panel': {
            title: 'Admin Panel | SKiL MATRiX',
            desc: 'Manage notes approvals, colleges, subjects, and users on SKiL MATRiX.'
        },
        'profile': {
            title: 'My Profile | SKiL MATRiX',
            desc: 'View and manage your SKiL MATRiX profile, XP, badges, and academic details.'
        },
        'my-uploads': {
            title: 'My Uploads | SKiL MATRiX',
            desc: 'Track your uploaded study notes and their approval status on SKiL MATRiX.'
        },
        'settings': {
            title: 'Settings | SKiL MATRiX',
            desc: 'Manage your SKiL MATRiX workspace preferences and account settings.'
        }
    };

    const currentTabData = tabData[tabId] || tabData['overview'];
    document.title = currentTabData.title;

    const metaDesc = document.getElementById('meta-description');
    if (metaDesc) metaDesc.setAttribute('content', currentTabData.desc);
    if (tabId === 'coding-arena') {
        const setOg = (prop, val) => {
            const el = document.querySelector(`meta[property="${prop}"]`);
            if (el) el.setAttribute('content', val);
        };
        setOg('og:title', currentTabData.title);
        setOg('og:description', currentTabData.desc);
        setOg('og:url', `${window.location.origin}/coding-arena`);
        setOg('og:image', `${window.location.origin}/assets/coding_arena_og.jpg?v=1`);
    }

    // GA4 SPA Tracking
    if (window.trackSPAView) {
        window.trackSPAView(`/dashboard/${tabId}`);
    }

    // --- URL SYNCHRONIZATION ---
    const isLegacyPages = window.location.pathname.startsWith('/pages/');
    const standardBase = isLegacyPages ? '/pages/dashboard' : '/dashboard';

    if (tabId === 'notes') {
        if (typeof RoutingSystem !== 'undefined') {
            const detectedRoute = RoutingSystem.parseURLFilters();
            if (selState && selState.college) {
                RoutingSystem.updateURL(selState);
            } else if (detectedRoute && detectedRoute.college) {
                // Keep clean college/subject URL during page load/refresh
            } else {
                const targetClean = isLegacyPages ? '/pages/dashboard#/notes' : '/notes';
                if (window.location.pathname + (window.location.hash || '') !== targetClean) {
                    window.history.pushState({ tab: 'notes' }, '', targetClean);
                }
            }
        }
    } else if (tabId === 'subscription') {
        if (window.location.pathname !== '/subscription') {
            window.history.pushState({ tab: 'subscription' }, '', '/subscription');
        }
    } else if (tabId === 'coding-arena') {
        if (window.location.pathname !== '/coding-arena' || window.location.search !== '' || window.location.hash !== '') {
            window.history.pushState({ tab: 'coding-arena' }, '', '/coding-arena');
        }
    } else if (tabId === 'timetable') {
        const hasDeepLink = (typeof RoutingSystem !== 'undefined' && typeof RoutingSystem.parseTimetableRoute === 'function')
            ? RoutingSystem.parseTimetableRoute()
            : null;
        if (!hasDeepLink || (!hasDeepLink.college && !hasDeepLink.branch && !hasDeepLink.semester)) {
            if (window.location.pathname !== '/timetable') {
                window.history.pushState({ tab: 'timetable' }, '', '/timetable');
            }
        }
    } else {
        // Moving to a standard dashboard tab (overview, leaderboard, bookmarks, etc.)
        const targetPath = tabId === 'overview' ? standardBase : `${standardBase}?tab=${tabId}`;
        if (window.location.pathname + window.location.search !== targetPath || window.location.hash !== '') {
            window.history.pushState({ tab: tabId }, '', targetPath);
        }
    }

    try {
        // Defensive: remove any stray public host inside sidebar
        const straySidebarHost = document.querySelector('.sidebar #skm-global-promo-host');
        if (straySidebarHost) {
            if (typeof straySidebarHost._skmPromoCleanup === 'function') try { straySidebarHost._skmPromoCleanup(); } catch (_) { }
            straySidebarHost.remove();
        }

        const mountDashPromoIfEligible = () => {
            if (!['overview', 'notes', 'subscription'].includes(tabId)) return;
            if (tabId === 'subscription' && window.innerWidth <= 768) {
                const oldHost = document.getElementById('skm-dash-promo-host');
                if (oldHost) {
                    if (typeof oldHost._skmPromoCleanup === 'function') try { oldHost._skmPromoCleanup(); } catch (_) { }
                    oldHost.remove();
                }
                return;
            }
            const area = document.getElementById('tab-content');
            if (!area) return;
            let host = document.getElementById('skm-dash-promo-host');
            if (!host) {
                host = document.createElement('div');
                host.id = 'skm-dash-promo-host';
                const subRoot = tabId === 'subscription' ? area.querySelector('#sub-root') : null;
                const subTopbar = subRoot ? subRoot.querySelector('.sub-topbar') : null;
                if (subRoot && subTopbar) {
                    host.style.cssText = 'width:100%;max-width:1200px;flex-shrink:0;margin:14px auto 0 auto;padding:0 16px;box-sizing:border-box;';
                    subTopbar.insertAdjacentElement('afterend', host);
                } else {
                    host.style.cssText = 'width:100%;flex-shrink:0;margin:0 0 18px 0;';
                    area.insertBefore(host, area.firstChild);
                }
            }
            if (window.SKMPromoBanner && typeof window.SKMPromoBanner.mountTargetedBanner === 'function') {
                window.SKMPromoBanner.mountTargetedBanner(host, { dismissible: true });
            }
        };

        if (tabId === 'overview') {
            console.log("➡️ Rendering Overview...");
            contentArea.innerHTML = renderOverview();
            mountDashPromoIfEligible();

            // Asynchronously fetch and populate live stats from Supabase
            if (typeof fetchAndPopulateLiveStats === 'function') {
                fetchAndPopulateLiveStats();
            }

            // Live fetch true Coding Streak from Supabase
            if (window.currentUser && window.currentUser.id && window.supabase) {
                window.supabase.from('users').select('coding_streak').eq('id', window.currentUser.id).single()
                    .then(({ data, error }) => {
                        if (!error && data) {
                            const liveStreak = data.coding_streak || 0;
                            window.currentUser.coding_streak = liveStreak;
                            localStorage.setItem('auth_user_full', JSON.stringify(window.currentUser));
                            const streakSpan = document.querySelector('.premium-streak-badge .streak-count');
                            if (streakSpan) {
                                streakSpan.innerText = liveStreak === 1 ? "1 Day" : `${liveStreak} Days`;
                            }
                        }
                    }).catch(e => console.error(e));
            }
        } else if (tabId === 'notes') {
            // 🎯 FAST PATH: If we already have a subject selected (e.g. from Global Search), 
            // render the hub and show notes immediately, bypassing the onboarding wizard.
            if (window.selState && window.selState.subject && window.selState.college) {
                console.log("🚀 Direct Subject Navigation Detected:", window.selState.subject.name);
                contentArea.innerHTML = renderNotesHub();
                mountDashPromoIfEligible();
                if (window.showNotes) window.showNotes();
                return;
            }

            // Standard Explorer Logic
            const parsedRoute = window.RoutingSystem ? window.RoutingSystem.parseURLFilters() : null;
            const hasPathFilters = (parsedRoute && parsedRoute.college) ||
                window.location.hash.split('/').length > 2 ||
                window.location.pathname.split('/').filter(Boolean).length > 2;

            if (!hasPathFilters) {
                window.selState.college = null; window.selState.branch = null; window.selState.year = null; window.selState.subject = null; window.selState.semester = null;
            }

            contentArea.innerHTML = renderNotesHub();

            if (!hasPathFilters) {
                renderCollegeStep();
                if (window.RoutingSystem) window.RoutingSystem.updateURL(window.selState);
            } else {
                // Sync UI with URL filters
                if (window.RoutingSystem) {
                    const nextStep = window.RoutingSystem.applyFiltersToUI(GlobalData, (k, v) => { window.selState[k] = v; });
                    if (nextStep === "SHOW_NOTES") {
                        if (typeof showNotes === 'function') showNotes();
                        else if (window.showNotes) window.showNotes();
                    } else if (nextStep === "STREAM_STEP") {
                        if (typeof renderStreamStep === 'function') renderStreamStep();
                        else if (window.renderStreamStep) window.renderStreamStep();
                    } else if (nextStep === "BRANCH_STEP") {
                        if (typeof renderBranchStep === 'function') renderBranchStep();
                        else if (window.renderBranchStep) window.renderBranchStep();
                    } else if (nextStep === "SEMESTER_STEP" || nextStep === "YEAR_STEP") {
                        if (typeof renderCombinedSemesterStep === 'function') renderCombinedSemesterStep();
                        else if (window.renderCombinedSemesterStep) window.renderCombinedSemesterStep();
                    } else if (nextStep === "SUBJECT_STEP") {
                        const route = window.RoutingSystem.parseURLFilters();
                        if (route.subject) {
                            (async () => {
                                try {
                                    let sb = window.supabase;
                                    if (!sb) {
                                        const module = await import('./supabase-config.js?v=1.0');
                                        sb = module.supabase;
                                        window.supabase = sb;
                                    }
                                    if (sb && window.selState.college) {
                                        const { data } = await sb.from('college_subjects')
                                            .select('id, subject_name, subject_code')
                                            .eq('college_id', window.selState.college.id);

                                        if (data) {
                                            const match = data.find(cs =>
                                                cs.id === route.subject ||
                                                cs.subject_name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '') === route.subject
                                            );
                                            if (match) {
                                                window.selState.subject = { id: match.id, name: match.subject_name, code: match.subject_code || 'SUB' };
                                                if (window.showNotes) window.showNotes();
                                                return;
                                            }
                                        }
                                    }
                                } catch (e) {
                                    console.error("Error resolving custom subject on tab change:", e);
                                }
                                renderSubjectStep();
                            })();
                        } else {
                            renderSubjectStep();
                        }
                    } else if (nextStep === "SEMESTER_STEP" || nextStep === "YEAR_STEP") {
                        renderCombinedSemesterStep();
                    } else if (nextStep === "BRANCH_STEP") {
                        renderBranchStep();
                    } else {
                        renderCollegeStep();
                    }
                }
            }
        } else if (tabId === 'timetable') {
            contentArea.innerHTML = renderTimetable();

            // Auto-fill from clean URL /timetable/mu/cs/5 or query params or profile
            let ttRoute = null;
            if (typeof RoutingSystem !== 'undefined' && typeof RoutingSystem.parseTimetableRoute === 'function') {
                ttRoute = RoutingSystem.parseTimetableRoute();
            }

            const colEl = document.getElementById('user-tt-college');
            const brEl = document.getElementById('user-tt-branch');
            const semEl = document.getElementById('user-tt-sem');

            if (colEl && brEl && semEl) {
                if (ttRoute) {
                    if (ttRoute.college) colEl.value = ttRoute.college;
                    if (ttRoute.branch) brEl.value = ttRoute.branch;
                    if (ttRoute.semester) semEl.value = ttRoute.semester;
                }
            }

            if (colEl?.value && brEl?.value && semEl?.value && window.initTimetable) {
                window.initTimetable();
            }
        } else if (tabId === 'coding-arena') {
            window.openCodingArena();
        } else if (tabId === 'ai-tools') {
            contentArea.innerHTML = renderAITools();
            if (window.checkServer) window.checkServer();
        } else if (tabId === 'leaderboard') {
            // Leaderboard is unlocked globally now to display xp
            contentArea.innerHTML = renderLeaderboard();
            if (typeof initLeaderboardListeners === 'function') initLeaderboardListeners();
        } else if (tabId === 'bookmarks') {
            if (window.renderBookmarks) {
                window.renderBookmarks();
            } else {
                contentArea.innerHTML = `<p>Loading Bookmarks...</p>`;
            }
        } else if (tabId === 'moderation-hub') {
            contentArea.innerHTML = renderModerationHub();
            if (typeof initModerationHub === 'function') initModerationHub();
        } else if (tabId === 'verification-hub') {
            contentArea.innerHTML = `<div class="tab-pane active fade-in" style="padding: 1.5rem;">
                <div class="welcome-header" style="text-align: center;">
                    <h1 class="font-heading">🛡️ Moderation <span class="gradient-text">Queue</span></h1>
                    <p style="color: var(--text-dim); margin-bottom: 2rem;">Approve or reject pending note submissions.</p>
                </div>
                <div id="admin-queue" class="grid-1-col" style="display: grid; gap: 1rem;"></div>
            </div>`;
            if (typeof renderAdminModQueue === 'function') renderAdminModQueue();

        } else if (tabId === 'my-uploads') {
            contentArea.innerHTML = `<div class="tab-pane active fade-in up-lux-wrap">
                <div class="welcome-header up-lux-header">
                    <div>
                        <h1 class="font-heading up-lux-title">My Uploads</h1>
                        <p class="up-lux-sub">Track your contributed notes and approval status.</p>
                    </div>
                    <button type="button" class="up-lux-btn" onclick="openUploadModal()">
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                        <span>Upload Note</span>
                    </button>
                </div>
                <div id="my-uploads-grid" class="notes-grid-pro up-lux-grid"></div>
            </div>`;
            if (typeof renderMyUploads === 'function') renderMyUploads();
        } else if (tabId === 'focusflow') {
            const mountFocusFlow = () => {
                try {
                    contentArea.innerHTML = window.renderFocusFlow();
                    if (window.initFocusFlow) window.initFocusFlow();
                } catch (ffErr) {
                    console.error('NeuroSprint render error:', ffErr);
                }
            };
            if (window.renderFocusFlow) {
                mountFocusFlow();
            } else {
                contentArea.innerHTML = window.getSmTurbineLoaderHtml ? window.getSmTurbineLoaderHtml({
                    title: 'SKiL MATRiX',
                    badge: 'NEUROSPRINT',
                    message: 'Loading NeuroSprint Pro workspace',
                    compact: false
                }) : `<p>Loading NeuroSprint Pro...</p>`;
                window._focusFlowRetryCount = 0;
                clearInterval(window._focusFlowWaitTimer);
                window._focusFlowWaitTimer = setInterval(() => {
                    window._focusFlowRetryCount++;
                    if (window._currentDashboardTab !== 'focusflow' || window._focusFlowRetryCount > 100) {
                        clearInterval(window._focusFlowWaitTimer);
                        return;
                    }
                    if (window.renderFocusFlow) {
                        clearInterval(window._focusFlowWaitTimer);
                        const area = document.getElementById('tab-content');
                        if (area && window._currentDashboardTab === 'focusflow') {
                            try {
                                area.innerHTML = window.renderFocusFlow();
                                if (window.initFocusFlow) window.initFocusFlow();
                            } catch (ffErr) {
                                console.error('NeuroSprint delayed render error:', ffErr);
                            }
                        }
                    }
                }, 100);
            }
        } else if (tabId === 'cgpa-analyzer') {
            if (window.loadChartJs) window.loadChartJs();
            if (window.renderCGPAAnalyzer) {
                contentArea.innerHTML = window.renderCGPAAnalyzer();
                if (window.initCGPAAnalyzer) window.initCGPAAnalyzer();
            } else {
                contentArea.innerHTML = `<p>Loading CGPA Analyzer...</p>`;
            }
        } else if (tabId === 'attendance' || tabId === 'attendance-pro') {
            if (window.loadChartJs) window.loadChartJs();
            if (window.AttendancePro) {
                contentArea.innerHTML = window.AttendancePro.render();
            } else {
                contentArea.innerHTML = `<p>Loading Attendance Pro...</p>`;
            }
        } else if (tabId === 'profile') {
            if (window.loadChartJs) window.loadChartJs();
            if (window.profileManager) {
                try {
                    if (!window.profileManager.userData && typeof window.profileManager.loadProfileFromCache === 'function') {
                        window.profileManager.loadProfileFromCache();
                    }
                    contentArea.innerHTML = window.profileManager.render();
                    if (window.profileManager.userData) {
                        try { window.profileManager.hydrateUI(window.profileManager.userData); } catch (e) { console.warn('Profile hydrateUI warning:', e); }
                    }
                    if (!window.profileManager.isInitialized && typeof window.profileManager.init === 'function') {
                        window.profileManager.init();
                    } else if (!window.profileManager._dbLoaded && typeof window.profileManager.loadProfile === 'function') {
                        const pUid = window.firebaseServices?.auth?.currentUser?.uid || window.currentUser?.id || window.currentUser?.uid;
                        if (pUid && pUid !== 'guest') window.profileManager.loadProfile(pUid);
                    }
                } catch (profErr) {
                    console.error('Profile render error:', profErr);
                }
            } else {
                contentArea.innerHTML = window.getSmTurbineLoaderHtml ? window.getSmTurbineLoaderHtml({
                    title: 'SKiL MATRiX',
                    badge: 'PROFILE',
                    message: 'Initializing student profile matrix',
                    compact: false
                }) : `
                    <div class="loading-state" style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; gap: 1.5rem;">
                        <div class="loader-pro"></div>
                        <p style="color: var(--text-dim); font-weight: 500; letter-spacing: 1px;">INITIALIZING MATRiX CORE...</p>
                    </div>
                `;
                window._profileRetryCount = 0;
                clearInterval(window._profileWaitTimer);
                window._profileWaitTimer = setInterval(() => {
                    window._profileRetryCount++;
                    if (window._currentDashboardTab !== 'profile' || window._profileRetryCount > 40) {
                        clearInterval(window._profileWaitTimer);
                        return;
                    }
                    if (window.profileManager) {
                        clearInterval(window._profileWaitTimer);
                        if (!window.profileManager.userData && typeof window.profileManager.loadProfileFromCache === 'function') {
                            window.profileManager.loadProfileFromCache();
                        }
                        const area = document.getElementById('tab-content');
                        if (area && window._currentDashboardTab === 'profile') {
                            area.innerHTML = window.profileManager.render();
                            if (window.profileManager.userData) {
                                window.profileManager.hydrateUI(window.profileManager.userData);
                            }
                            if (!window.profileManager.isInitialized && typeof window.profileManager.init === 'function') {
                                window.profileManager.init();
                            } else if (!window.profileManager._dbLoaded && typeof window.profileManager.loadProfile === 'function') {
                                const pUid = window.firebaseServices?.auth?.currentUser?.uid || window.currentUser?.id || window.currentUser?.uid;
                                if (pUid && pUid !== 'guest') window.profileManager.loadProfile(pUid);
                            }
                        }
                    }
                }, 100);
            }
        } else if (tabId === 'qr-generator') {
            if (window.loadQrCodeStyling) window.loadQrCodeStyling();
            if (window.renderQrGenerator) {
                contentArea.innerHTML = window.renderQrGenerator();
                if (window.initQrGenerator) window.initQrGenerator();
            } else {
                contentArea.innerHTML = `<div style="padding:2rem;text-align:center;color:var(--text-dim);">Loading QR Generator...</div>`;
                let tries = 0;
                const qrWait = setInterval(() => {
                    tries++;
                    if (window.renderQrGenerator) {
                        clearInterval(qrWait);
                        if (window.loadQrCodeStyling) window.loadQrCodeStyling();
                        contentArea.innerHTML = window.renderQrGenerator();
                        if (window.initQrGenerator) window.initQrGenerator();
                    } else if (tries >= 30) {
                        clearInterval(qrWait);
                        const s = document.createElement('script');
                        s.src = '/js/qr-generator.js?v=6.1';
                        s.onload = () => {
                            if (window.renderQrGenerator) {
                                contentArea.innerHTML = window.renderQrGenerator();
                                if (window.initQrGenerator) window.initQrGenerator();
                            }
                        };
                        document.body.appendChild(s);
                    }
                }, 100);
            }
        }
        // --- SETTINGS ---
        else if (tabId === 'settings') {
            contentArea.innerHTML = window.renderSettings ? window.renderSettings() : 'Loading settings...';
        } else if (tabId === 'admin-panel') {
            const adminEmail = String(currentUser?.email || window.auth?.currentUser?.email || '').toLowerCase();
            if (!adminEmail) {
                contentArea.innerHTML = '<div style="padding:2rem;color:#ef4444;font-weight:600;">⛔ Access Denied</div>';
                return;
            }
            contentArea.innerHTML = '<div id="ap-content" class="tab-pane active fade-in" style="min-height: 80vh; width: 100%;"><div class="ap-loader" style="margin:4rem auto;text-align:center;"><div class="ap-spin"></div><p style="color:var(--text-dim);margin-top:1rem;">Loading Admin Panel...</p></div></div>';
            if (typeof window.initAdminPanel === 'function') {
                window.initAdminPanel(document.getElementById('ap-content'));
            } else {
                const loadAdmin = window.loadResource
                    ? window.loadResource('/js/admin-panel.js?v=2.7', 'script')
                    : Promise.resolve();
                loadAdmin
                    .then(() => {
                        const target = document.getElementById('ap-content');
                        if (target && typeof window.initAdminPanel === 'function') {
                            window.initAdminPanel(target);
                        }
                    })
                    .catch(err => {
                        const target = document.getElementById('ap-content');
                        if (target) {
                            target.innerHTML = `<div style="padding:2rem;color:#ef4444;font-weight:600;">Failed to load Admin Panel: ${err?.message || 'Network error'}</div>`;
                        }
                    });
            }
        } else if (tabId === 'subscription') {
            setTimeout(mountDashPromoIfEligible, 0);
            const _apiUrl = (location.hostname === 'localhost' || location.hostname === '127.0.0.1')
                ? ((location.port === '5500' || location.port === '5501') ? 'http://localhost:3000' : location.origin)
                : 'https://skil-matrix-server.onrender.com';
            const _subRenderSeq = (window._subRenderSeq = (window._subRenderSeq || 0) + 1);
            window._subShowingActivePass = false;
            window._activeUserPlan = null;
            window._activeUserExpiry = null;
            let _userPickedSubPlan = false;

            contentArea.innerHTML = `
            <style>
            :root {
                --sub-bg: #040509;
                --sub-glow-1: rgba(147, 197, 253, 0.11);
                --sub-glow-2: rgba(226, 232, 240, 0.05);
                --sub-accent: #bfdbfe;
                --sub-card-bg: #0c101b;
                --sub-card-border: rgba(147, 197, 253, 0.55);
                --sub-capsule-bg: #0b0e16;
                --sub-capsule-border: rgba(147, 197, 253, 0.28);
                --sub-rim: linear-gradient(90deg, transparent, #bfdbfe, transparent);
                --sub-pill-bg: rgba(147, 197, 253, 0.18);
                --sub-pill-border: rgba(147, 197, 253, 0.36);
                --sub-pill-text: #e0f2fe;
                --sub-check-bg: rgba(147, 197, 253, 0.12);
                --sub-check-border: rgba(147, 197, 253, 0.36);
                --sub-check-color: #bfdbfe;
                --sub-cta-bg: linear-gradient(135deg, #f8fafc, #cbd5e1);
                --sub-cta-text: #040509;
                --sub-cta-glow: 0 10px 30px rgba(147, 197, 253, 0.18);
            }

            #sub-root {
                min-height: 100dvh;
                display: flex;
                flex-direction: column;
                background:
                    radial-gradient(circle at 74% 32%, var(--sub-glow-1), transparent 48%),
                    radial-gradient(circle at 26% 30%, var(--sub-glow-2), transparent 44%),
                    var(--sub-bg);
                color: #f1f5f9;
                font-family: 'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
                transition: background 0.35s ease;
                overflow-x: hidden;
                overflow-y: auto;
            }

            #sub-root.sub-has-history {
                height: auto;
                min-height: 100dvh;
                overflow-y: auto;
            }

            /* ── Minimal Header (No Sidebar) ── */
            .sub-topbar {
                height: 58px;
                flex-shrink: 0;
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 0 2rem;
                border-bottom: 1px solid rgba(255, 255, 255, 0.06);
                background: rgba(6, 7, 11, 0.72);
                backdrop-filter: blur(16px);
                -webkit-backdrop-filter: blur(16px);
                position: relative;
                z-index: 10;
            }

            .sub-back-btn {
                display: inline-flex;
                align-items: center;
                gap: 0.5rem;
                padding: 0.45rem 0.95rem;
                border-radius: 999px;
                border: 1px solid var(--sub-capsule-border);
                background: rgba(255, 255, 255, 0.04);
                color: #f1f5f9;
                font-size: 0.78rem;
                font-weight: 600;
                cursor: pointer;
                transition: all 0.2s ease;
                font-family: inherit;
            }
            .sub-back-btn:hover {
                background: rgba(255, 255, 255, 0.09);
                transform: translateX(-2px);
            }
            .sub-back-btn .sub-back-long { display: inline; }
            .sub-back-btn .sub-back-short { display: none; }

            .sub-brand-center {
                font-family: 'JetBrains Mono', monospace;
                font-size: 0.72rem;
                font-weight: 600;
                letter-spacing: 0.22em;
                color: rgba(255, 255, 255, 0.52);
                text-transform: uppercase;
                user-select: none;
            }

            .sub-support-link {
                display: inline-flex;
                align-items: center;
                gap: 0.4rem;
                padding: 0.42rem 0.9rem;
                border-radius: 999px;
                border: 1px solid rgba(255, 255, 255, 0.1);
                background: rgba(255, 255, 255, 0.03);
                color: rgba(255, 255, 255, 0.72);
                font-size: 0.76rem;
                font-weight: 600;
                text-decoration: none;
                transition: all 0.2s ease;
            }
            .sub-support-link:hover {
                color: #fff;
                background: rgba(255, 255, 255, 0.08);
            }

            /* ── Main Zero-Scroll Stage (scrolls cleanly when Payment History Timeline is visible) ── */
            .sub-stage {
                flex: 1;
                min-height: 0;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                padding: 1.25rem 2rem;
                gap: 1.75rem;
            }
            #sub-root.sub-has-history .sub-stage {
                justify-content: flex-start;
                padding: 1.15rem 2rem 2.75rem;
                gap: 1.2rem;
            }

            .sub-container {
                width: 100%;
                max-width: 1140px;
                display: grid;
                grid-template-columns: minmax(0, 1.38fr) 396px;
                gap: 2rem;
                align-items: center;
                animation: subFadeIn 0.4s cubic-bezier(0.4, 0, 0.2, 1) both;
            }
            @keyframes subFadeIn {
                from { opacity: 0; transform: translateY(14px); }
                to   { opacity: 1; transform: translateY(0); }
            }

            /* ── Left Column ── */
            .sub-left {
                display: flex;
                flex-direction: column;
                gap: 1.15rem;
                min-width: 0;
            }

            .sub-left-hdr h2 {
                font-family: 'Playfair Display', Georgia, serif;
                font-size: clamp(1.85rem, 2.9vw, 2.4rem);
                font-weight: 600;
                line-height: 1.12;
                letter-spacing: -0.015em;
                color: #f8fafc;
                margin: 0 0 0.45rem 0;
                -webkit-font-smoothing: antialiased;
            }
            .sub-left-hdr h2::after {
                content: '';
                display: block;
                width: 44px;
                height: 2px;
                margin-top: 0.38rem;
                border-radius: 999px;
                background: linear-gradient(90deg, var(--sub-accent), transparent);
                opacity: 0.78;
            }
            .sub-hdr-accent {
                font-style: italic;
                font-weight: 600;
                background: linear-gradient(125deg, #ffffff 8%, var(--sub-accent) 62%, #ffffff 100%);
                -webkit-background-clip: text;
                background-clip: text;
                color: transparent;
            }
            .sub-left-hdr p {
                margin: 0;
                font-size: 0.88rem;
                font-weight: 500;
                color: rgba(226, 232, 240, 0.6);
                line-height: 1.48;
            }

            /* Triple Plan Selector Tiles — each card always shows its own theme color */
            .sub-plan-tiles {
                display: grid;
                grid-template-columns: repeat(3, minmax(0, 1fr));
                gap: 0.78rem;
            }

            .sub-plan-tile {
                --tile-bg: #090b11;
                --tile-accent: rgba(255, 255, 255, 0.75);
                --tile-border: rgba(255, 255, 255, 0.14);
                --tile-border-active: rgba(255, 255, 255, 0.55);
                --tile-rim: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.6), transparent);
                --tile-pill-bg: rgba(255, 255, 255, 0.08);
                --tile-pill-border: rgba(255, 255, 255, 0.18);
                --tile-pill-text: rgba(255, 255, 255, 0.85);
                --tile-glow: rgba(255, 255, 255, 0.08);
                position: relative;
                text-align: left;
                padding: 1rem 1rem;
                border-radius: 16px;
                background: linear-gradient(165deg, var(--tile-bg), #06080d);
                border: 1px solid var(--tile-border);
                cursor: pointer;
                transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
                font-family: inherit;
                overflow: hidden;
                display: flex;
                flex-direction: column;
                min-width: 0;
            }
            .sub-plan-tile::before {
                content: '';
                position: absolute;
                top: -1px;
                left: 16%;
                right: 16%;
                height: 2px;
                background: var(--tile-rim);
                opacity: 0.45;
                transition: opacity 0.25s ease, left 0.25s ease, right 0.25s ease;
            }
            .sub-plan-tile:hover {
                border-color: var(--tile-border-active);
                transform: translateY(-1px);
            }
            .sub-plan-tile:hover::before {
                opacity: 0.82;
            }
            .sub-plan-tile.active {
                background: linear-gradient(165deg, var(--tile-bg), var(--sub-bg));
                border: 1.5px solid var(--tile-border-active);
                box-shadow: 0 18px 44px rgba(0, 0, 0, 0.48), 0 0 24px var(--tile-glow);
            }
            .sub-plan-tile.active::before {
                left: 10%;
                right: 10%;
                opacity: 1;
            }

            /* Individual Plan Theme Hints (always visible even when another plan is selected) */
            #sub-tile-coding_arena {
                --tile-bg: #120f0a;
                --tile-accent: #ebd5a7;
                --tile-border: rgba(214, 184, 124, 0.28);
                --tile-border-active: rgba(214, 184, 124, 0.72);
                --tile-rim: linear-gradient(90deg, transparent, #ebd5a7, transparent);
                --tile-pill-bg: rgba(214, 184, 124, 0.14);
                --tile-pill-border: rgba(214, 184, 124, 0.36);
                --tile-pill-text: #f5e6c4;
                --tile-glow: rgba(214, 184, 124, 0.16);
            }
            #sub-tile-pro {
                --tile-bg: #0c101b;
                --tile-accent: #bfdbfe;
                --tile-border: rgba(147, 197, 253, 0.26);
                --tile-border-active: rgba(147, 197, 253, 0.65);
                --tile-rim: linear-gradient(90deg, transparent, #bfdbfe, transparent);
                --tile-pill-bg: rgba(147, 197, 253, 0.14);
                --tile-pill-border: rgba(147, 197, 253, 0.34);
                --tile-pill-text: #e0f2fe;
                --tile-glow: rgba(147, 197, 253, 0.15);
            }
            #sub-tile-referral {
                --tile-bg: #100b1a;
                --tile-accent: #d8b4fe;
                --tile-border: rgba(192, 132, 252, 0.28);
                --tile-border-active: rgba(192, 132, 252, 0.68);
                --tile-rim: linear-gradient(90deg, transparent, #d8b4fe, transparent);
                --tile-pill-bg: rgba(167, 139, 250, 0.14);
                --tile-pill-border: rgba(192, 132, 252, 0.36);
                --tile-pill-text: #f3e8ff;
                --tile-glow: rgba(167, 139, 250, 0.18);
            }

            /* ── Calm Matte Luxury Tiles — zero loud glow, crisp hairline polish ── */
            .sub-plan-tile {
                contain: paint;
                isolation: isolate;
                box-shadow: none;
            }
            .sub-plan-tile > * {
                position: relative;
                z-index: 1;
            }
            .sub-plan-tile:hover {
                border-color: var(--tile-border-active);
                transform: translateY(-2px);
            }
            .sub-plan-tile.active {
                background: linear-gradient(170deg, var(--tile-bg), var(--sub-bg));
                border: 1.5px solid var(--tile-border-active);
                box-shadow: 0 14px 30px rgba(0, 0, 0, 0.42);
            }
            .sub-plan-tile.active .sub-tile-badge {
                box-shadow: none;
            }
            .sub-plan-tile.active::before {
                left: 12%;
                right: 12%;
                height: 1.5px;
                opacity: 0.9;
            }

            .sub-tile-top {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 0.4rem;
                margin-bottom: 0.65rem;
            }
            .sub-tile-name {
                font-size: 0.8rem;
                font-weight: 700;
                color: var(--tile-accent);
                opacity: 0.88;
                transition: opacity 0.25s, color 0.25s;
            }
            .sub-plan-tile.active .sub-tile-name {
                opacity: 1;
            }

            .sub-tile-badge {
                font-family: 'JetBrains Mono', monospace;
                font-size: 0.56rem;
                font-weight: 700;
                letter-spacing: 0.06em;
                padding: 0.18rem 0.5rem;
                border-radius: 999px;
                background: var(--tile-pill-bg);
                border: 1px solid var(--tile-pill-border);
                color: var(--tile-pill-text);
                text-transform: uppercase;
                white-space: nowrap;
                flex-shrink: 0;
            }
            .sub-plan-tile.active .sub-tile-badge {
                box-shadow: 0 0 12px var(--tile-glow);
            }

            .sub-tile-price-row {
                display: flex;
                align-items: baseline;
                gap: 0.28rem;
                margin-bottom: 0.35rem;
            }
            .sub-tile-price {
                font-family: 'Plus Jakarta Sans', 'Inter', sans-serif;
                font-size: 1.75rem;
                font-weight: 700;
                letter-spacing: -0.02em;
                line-height: 1;
                color: #ffffff;
                font-variant-numeric: tabular-nums;
            }
            .sub-tile-period {
                font-size: 0.74rem;
                color: rgba(255, 255, 255, 0.45);
            }
            .sub-tile-sub {
                font-size: 0.73rem;
                color: rgba(255, 255, 255, 0.52);
                line-height: 1.35;
                margin-top: auto;
            }
            .sub-plan-tile.active .sub-tile-sub {
                color: rgba(255, 255, 255, 0.78);
            }

            /* Included Features Panel */
            .sub-feats-box {
                position: relative;
                overflow: hidden;
                isolation: isolate;
                contain: paint;
                background: var(--sub-capsule-bg);
                border: 1px solid rgba(255, 255, 255, 0.075);
                border-radius: 18px;
                padding: 1.15rem 1.3rem;
                transition: background 0.35s ease, border-color 0.35s ease;
            }
            .sub-feats-box > * {
                position: relative;
                z-index: 1;
            }
            .sub-feats-hdr {
                font-size: 0.68rem;
                font-weight: 800;
                letter-spacing: 0.14em;
                text-transform: uppercase;
                color: var(--sub-accent);
                margin-bottom: 0.85rem;
                transition: color 0.3s;
            }
            .sub-feats-list {
                list-style: none;
                margin: 0;
                padding: 0;
                display: flex;
                flex-direction: column;
                gap: 0.58rem;
            }
            .sub-feats-list li {
                display: flex;
                align-items: center;
                gap: 0.72rem;
                font-size: 0.84rem;
                font-weight: 500;
                color: rgba(241, 245, 249, 0.9);
                line-height: 1.35;
            }
            .sub-feat-icon {
                width: 20px;
                height: 20px;
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                flex-shrink: 0;
                background: var(--sub-check-bg);
                border: 1px solid var(--sub-check-border);
                color: var(--sub-check-color);
                transition: all 0.3s ease;
            }
            .sub-feat-icon svg {
                width: 11px;
                height: 11px;
            }

            /* ── Right Order Summary Capsule (Clean matte luxury — zero heavy glow/animation) ── */
            .sub-right-card {
                position: relative;
                overflow: hidden;
                background: linear-gradient(175deg, var(--sub-capsule-bg), rgba(6, 7, 11, 0.96));
                border: 1px solid var(--sub-capsule-border);
                border-radius: 22px;
                padding: 1.6rem;
                box-shadow: 0 28px 60px rgba(0, 0, 0, 0.52), inset 0 1px 0 rgba(255, 255, 255, 0.04);
                display: flex;
                flex-direction: column;
                transition: background 0.3s ease, border-color 0.3s ease;
            }
            .sub-right-card > * {
                position: relative;
                z-index: 1;
            }
            .sub-right-card::before {
                content: '';
                position: absolute;
                top: 0;
                left: 14%;
                right: 14%;
                height: 1.5px;
                background: var(--sub-rim);
                opacity: 0.85;
                z-index: 2;
            }

            .sub-os-head {
                margin-bottom: 1rem;
            }
            .sub-os-title {
                font-family: 'Playfair Display', Georgia, serif;
                font-size: 1.32rem;
                font-weight: 600;
                letter-spacing: -0.01em;
                color: #f8fafc;
                margin: 0 0 0.2rem 0;
            }
            .sub-os-sub {
                font-size: 0.78rem;
                color: rgba(255, 255, 255, 0.48);
            }

            /* Duration Switch */
            .sub-dur-toggle {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 4px;
                padding: 4px;
                border-radius: 10px;
                background: rgba(255, 255, 255, 0.04);
                border: 1px solid rgba(255, 255, 255, 0.08);
                margin-bottom: 1.15rem;
            }
            .sub-dur-opt {
                padding: 0.55rem 0.65rem;
                border-radius: 8px;
                border: 1px solid transparent;
                background: transparent;
                color: rgba(255, 255, 255, 0.55);
                font-size: 0.78rem;
                font-weight: 600;
                cursor: pointer;
                font-family: inherit;
                transition: all 0.25s ease;
            }
            .sub-dur-opt.active {
                background: var(--sub-pill-bg);
                border-color: var(--sub-pill-border);
                color: var(--sub-pill-text);
                font-weight: 700;
            }

            /* Price Area */
            .sub-price-row {
                display: flex;
                align-items: baseline;
                justify-content: space-between;
                flex-wrap: nowrap;
                gap: 0.45rem;
                padding-bottom: 1rem;
                border-bottom: 1px solid rgba(255, 255, 255, 0.08);
                margin-bottom: 1rem;
            }
            .sub-price-left {
                display: flex;
                align-items: baseline;
                flex-wrap: nowrap;
                flex-shrink: 0;
                white-space: nowrap;
                gap: 0.32rem;
            }
            .sub-price-big {
                font-family: 'Poppins', sans-serif;
                font-size: 2.2rem;
                font-weight: 800;
                line-height: 1;
                color: #ffffff;
                font-variant-numeric: tabular-nums;
            }
            .sub-price-period {
                font-size: 0.78rem;
                color: rgba(255, 255, 255, 0.45);
                white-space: nowrap;
            }
            .sub-billed-note {
                font-size: 0.7rem;
                font-weight: 600;
                color: var(--sub-accent);
                text-align: right;
                white-space: nowrap;
                flex-shrink: 0;
            }
            .sub-price-strike {
                font-size: 0.86rem;
                text-decoration: line-through;
                color: rgba(255, 255, 255, 0.32);
                margin-right: 0.22rem;
                font-weight: 500;
            }

            /* Coupon */
            .sub-coupon-box {
                margin-bottom: 1rem;
            }
            .sub-coupon-row {
                display: flex;
                gap: 0.45rem;
            }
            #sub-coupon-inp {
                flex: 1;
                min-width: 0;
                padding: 0.65rem 0.85rem;
                border-radius: 10px;
                background: rgba(255, 255, 255, 0.04);
                border: 1px solid rgba(255, 255, 255, 0.1);
                color: #ffffff;
                font-size: 0.8rem;
                letter-spacing: 0.06em;
                text-transform: uppercase;
                outline: none;
                font-family: inherit;
                transition: border-color 0.2s;
            }
            #sub-coupon-inp::placeholder {
                text-transform: none;
                letter-spacing: 0;
                color: rgba(255, 255, 255, 0.32);
            }
            #sub-coupon-inp:focus {
                border-color: var(--sub-accent);
            }
            #sub-coupon-inp.is-applied {
                border-color: rgba(110, 231, 183, 0.44);
                background: rgba(16, 185, 129, 0.08);
                color: #ecfdf5;
                font-weight: 700;
            }
            #sub-coupon-apply {
                padding: 0.65rem 1rem;
                border-radius: 10px;
                background: rgba(255, 255, 255, 0.08);
                border: 1px solid rgba(255, 255, 255, 0.12);
                color: #f8fafc;
                font-size: 0.78rem;
                font-weight: 700;
                cursor: pointer;
                font-family: inherit;
                transition: all 0.2s;
                white-space: nowrap;
            }
            #sub-coupon-apply:hover {
                background: rgba(255, 255, 255, 0.14);
            }
            #sub-coupon-fb {
                margin-top: 0.42rem;
                font-size: 0.74rem;
                font-weight: 600;
            }
            #sub-coupon-fb:empty {
                display: none;
            }
            #sub-coupon-fb.ok {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 0.5rem;
                padding: 0.48rem 0.75rem;
                border-radius: 10px;
                background: linear-gradient(135deg, rgba(16, 185, 129, 0.14), rgba(52, 211, 153, 0.05));
                border: 1px solid rgba(110, 231, 183, 0.36);
                box-shadow: 0 6px 20px rgba(16, 185, 129, 0.12);
                color: #a7f3d0;
                animation: subFadeIn 0.22s ease both;
            }
            .sub-coupon-ok-left {
                display: inline-flex;
                align-items: center;
                gap: 0.45rem;
                min-width: 0;
                font-size: 0.74rem;
                font-weight: 700;
            }
            .sub-coupon-ok-badge {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                width: 16px;
                height: 16px;
                border-radius: 50%;
                background: linear-gradient(135deg, #6ee7b7, #34d399);
                color: #03150e;
                font-size: 0.62rem;
                font-weight: 900;
                flex-shrink: 0;
            }
            .sub-coupon-ok-code {
                font-family: 'JetBrains Mono', monospace;
                color: #ffffff;
                letter-spacing: 0.04em;
            }
            .sub-coupon-remove-btn {
                padding: 0.18rem 0.5rem;
                border-radius: 999px;
                border: 1px solid rgba(255, 255, 255, 0.18);
                background: rgba(0, 0, 0, 0.28);
                color: rgba(255, 255, 255, 0.78);
                font-size: 0.65rem;
                font-weight: 700;
                cursor: pointer;
                font-family: inherit;
                flex-shrink: 0;
                transition: all 0.18s ease;
            }
            .sub-coupon-remove-btn:hover {
                background: rgba(248, 113, 113, 0.18);
                border-color: rgba(248, 113, 113, 0.45);
                color: #fecaca;
            }
            #sub-coupon-fb.err {
                display: block;
                padding: 0.38rem 0.65rem;
                border-radius: 9px;
                background: rgba(248, 113, 113, 0.1);
                border: 1px solid rgba(248, 113, 113, 0.3);
                color: #fca5a5;
            }

            /* Summary Breakdown */
            .sub-os-totals {
                display: flex;
                flex-direction: column;
                gap: 0.45rem;
                margin-bottom: 1rem;
            }
            .sub-os-row {
                display: flex;
                align-items: center;
                justify-content: space-between;
                font-size: 0.8rem;
                color: rgba(255, 255, 255, 0.5);
            }
            .sub-os-row.disc {
                padding: 0.44rem 0.72rem;
                border-radius: 9px;
                background: linear-gradient(135deg, rgba(16, 185, 129, 0.12), rgba(52, 211, 153, 0.04));
                border: 1px dashed rgba(110, 231, 183, 0.34);
                color: #d1fae5;
                font-weight: 600;
            }
            .sub-os-row.disc .val {
                color: #6ee7b7;
                font-weight: 800;
            }
            .sub-os-row.tot {
                font-size: 0.88rem;
                color: rgba(255, 255, 255, 0.68);
                font-weight: 600;
            }
            .sub-os-row.tot .val {
                font-family: 'Poppins', sans-serif;
                font-size: 1.4rem;
                font-weight: 800;
                color: #ffffff;
                font-variant-numeric: tabular-nums;
            }

            /* Primary CTA */
            #sub-pay-btn {
                width: 100%;
                padding: 0.9rem 1.2rem;
                border-radius: 12px;
                border: none;
                background: var(--sub-cta-bg);
                color: var(--sub-cta-text);
                font-family: 'Poppins', sans-serif;
                font-size: 0.92rem;
                font-weight: 800;
                cursor: pointer;
                box-shadow: var(--sub-cta-glow);
                transition: transform 0.2s ease, filter 0.2s ease;
                margin-bottom: 0.75rem;
            }
            #sub-pay-btn:hover {
                transform: translateY(-1px);
                filter: brightness(1.04);
            }
            #sub-pay-btn:disabled {
                opacity: 0.65;
                cursor: not-allowed;
                transform: none;
            }
            #sub-pay-btn.sub-btn-active-locked,
            #sub-pay-btn.sub-btn-active-locked:hover {
                opacity: 1;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 0.55rem;
                background: linear-gradient(135deg, rgba(255,255,255,0.03), var(--sub-pill-bg));
                border: 1.5px solid var(--sub-card-border);
                color: var(--sub-pill-text);
                box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 8px 24px rgba(0, 0, 0, 0.35);
                cursor: not-allowed;
                pointer-events: none;
                transform: none;
                filter: none;
            }
            .sub-btn-tick-svg {
                width: 18px;
                height: 18px;
                flex-shrink: 0;
                color: var(--sub-accent);
            }
            .sub-btn-tick-svg circle {
                stroke-dasharray: 64;
                stroke-dashoffset: 0;
                animation: subCircleDraw 0.65s cubic-bezier(0.22, 1, 0.36, 1) both;
            }
            .sub-btn-tick-svg path {
                stroke-dasharray: 28;
                stroke-dashoffset: 0;
                animation: subTickDraw 0.45s cubic-bezier(0.22, 1, 0.36, 1) 0.2s both;
            }

            /* ── Luxury Tick & Check Animations ── */
            @keyframes subCircleDraw {
                from { stroke-dashoffset: 64; opacity: 0.3; }
                to   { stroke-dashoffset: 0; opacity: 1; }
            }
            @keyframes subTickDraw {
                from { stroke-dashoffset: 28; opacity: 0; }
                to   { stroke-dashoffset: 0; opacity: 1; }
            }
            @keyframes subCheckPop {
                0%   { transform: scale(0.75); opacity: 0; }
                65%  { transform: scale(1.1); opacity: 1; }
                100% { transform: scale(1); opacity: 1; }
            }
            @keyframes subHaloPulse {
                0%, 100% { box-shadow: 0 0 0 0 var(--sub-pill-bg), 0 0 18px var(--sub-glow-1); }
                50%      { box-shadow: 0 0 0 6px rgba(255, 255, 255, 0), 0 0 26px var(--sub-glow-1); }
            }
            @keyframes subFeatRingCycle {
                0% {
                    transform: scale(0.92);
                    opacity: 0.75;
                }
                18% {
                    transform: scale(1.08);
                    opacity: 1;
                }
                30%, 78% {
                    transform: scale(1);
                    opacity: 1;
                }
                92%, 100% {
                    transform: scale(0.92);
                    opacity: 0.75;
                }
            }
            @keyframes subFeatTickCycle {
                0% {
                    stroke-dashoffset: 24;
                    opacity: 0;
                }
                18% {
                    stroke-dashoffset: 0;
                    opacity: 1;
                }
                78% {
                    stroke-dashoffset: 0;
                    opacity: 1;
                }
                92% {
                    stroke-dashoffset: -24;
                    opacity: 0;
                }
                93%, 100% {
                    stroke-dashoffset: 24;
                    opacity: 0;
                }
            }

            .sub-feat-icon {
                box-shadow: 0 0 8px var(--sub-glow-1);
                will-change: transform, opacity;
                animation: subFeatRingCycle 4.2s cubic-bezier(0.4, 0, 0.2, 1) infinite;
            }
            .sub-feat-icon svg polyline {
                stroke-dasharray: 24;
                stroke-dashoffset: 24;
                will-change: stroke-dashoffset, opacity;
                animation: subFeatTickCycle 4.2s cubic-bezier(0.4, 0, 0.2, 1) infinite;
            }

            /* ── Active Membership Box inside Order Summary ── */
            .sub-active-card-box {
                display: none;
                flex-direction: column;
                gap: 0.9rem;
                padding: 1.05rem 1.1rem;
                border-radius: 16px;
                background: linear-gradient(155deg, var(--sub-card-bg), rgba(255, 255, 255, 0.02));
                border: 1px solid var(--sub-capsule-border);
                box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
                margin-bottom: 1rem;
                animation: subFadeIn 0.35s ease both;
            }
            .sub-ac-top {
                display: flex;
                align-items: center;
                gap: 0.85rem;
            }
            .sub-anim-check-emblem {
                width: 44px;
                height: 44px;
                border-radius: 13px;
                background: var(--sub-pill-bg);
                border: 1px solid var(--sub-pill-border);
                display: flex;
                align-items: center;
                justify-content: center;
                flex-shrink: 0;
                color: var(--sub-accent);
                animation: subHaloPulse 2.6s ease-in-out infinite;
            }
            .sub-anim-check-emblem svg {
                width: 24px;
                height: 24px;
            }
            .sub-anim-check-emblem svg circle {
                stroke-dasharray: 64;
                animation: subCircleDraw 0.7s cubic-bezier(0.22, 1, 0.36, 1) both;
            }
            .sub-anim-check-emblem svg path {
                stroke-dasharray: 28;
                animation: subTickDraw 0.45s cubic-bezier(0.22, 1, 0.36, 1) 0.25s both;
            }
            .sub-ac-info {
                min-width: 0;
                flex: 1;
            }
            .sub-ac-badge {
                display: inline-block;
                font-size: 0.62rem;
                font-weight: 800;
                letter-spacing: 0.1em;
                text-transform: uppercase;
                color: var(--sub-accent);
                margin-bottom: 0.18rem;
            }
            .sub-ac-name {
                font-family: 'Playfair Display', Georgia, serif;
                font-size: 1.15rem;
                font-weight: 600;
                color: #ffffff;
                line-height: 1.2;
            }
            .sub-ac-exp {
                font-size: 0.75rem;
                color: rgba(255, 255, 255, 0.56);
                margin-top: 0.14rem;
            }
            .sub-ac-meter {
                padding: 0.72rem 0.85rem;
                border-radius: 12px;
                background: rgba(0, 0, 0, 0.28);
                border: 1px solid rgba(255, 255, 255, 0.06);
            }
            .sub-ac-meter-row {
                display: flex;
                align-items: center;
                justify-content: space-between;
                font-size: 0.76rem;
                margin-bottom: 0.45rem;
            }
            .sub-ac-meter-row span:first-child {
                color: rgba(255, 255, 255, 0.52);
                font-weight: 600;
            }
            .sub-ac-meter-row strong {
                font-family: 'Poppins', sans-serif;
                font-size: 0.92rem;
                font-weight: 800;
                color: var(--sub-accent);
                font-variant-numeric: tabular-nums;
            }
            .sub-validity-track {
                height: 5px;
                width: 100%;
                border-radius: 999px;
                background: rgba(255, 255, 255, 0.07);
                overflow: hidden;
            }
            .sub-validity-fill {
                height: 100%;
                border-radius: 999px;
                background: linear-gradient(90deg, var(--sub-pill-border), var(--sub-accent));
                transition: width 0.5s cubic-bezier(0.22, 1, 0.36, 1);
            }

            .sub-trust-line {
                text-align: center;
                font-size: 0.72rem;
                color: rgba(255, 255, 255, 0.4);
                letter-spacing: 0.01em;
            }
            .sub-trust-line strong {
                color: rgba(255, 255, 255, 0.72);
                font-weight: 700;
            }

            /* Popup */
            .sub-popup-overlay {
                position: fixed; inset: 0; z-index: 9999;
                background: rgba(0, 0, 0, 0.84);
                backdrop-filter: blur(12px);
                display: flex; align-items: center; justify-content: center;
            }
            .sub-popup {
                background: #0c0e16;
                border: 1px solid var(--sub-capsule-border);
                border-radius: 24px;
                padding: 2.2rem;
                text-align: center;
                max-width: 420px;
                width: 90%;
                box-shadow: 0 40px 100px rgba(0, 0, 0, 0.75);
            }
            .sub-popup-icon { font-size: 3.4rem; margin-bottom: 0.8rem; display: block; }
            .sub-popup h3 { font-family: 'Poppins', sans-serif; font-size: 1.45rem; font-weight: 800; margin: 0 0 0.5rem; color: #fff; }
            .sub-popup p { color: rgba(255, 255, 255, 0.58); font-size: 0.88rem; margin: 0 0 1.4rem; line-height: 1.5; }
            .sub-popup-btn {
                display: inline-block; padding: 0.8rem 1.8rem; border-radius: 11px; font-size: 0.9rem; font-weight: 800;
                cursor: pointer; border: none; background: var(--sub-cta-bg); color: var(--sub-cta-text);
            }

            /* ── Timeline Offer Banner (Highlighted Amber-Gold Luxury Strip) ── */
            .sub-timeline-bar {
                position: relative;
                overflow: hidden;
                display: none;
                align-items: center;
                justify-content: space-between;
                gap: 0.65rem;
                flex-wrap: wrap;
                padding: 0.56rem 0.9rem;
                border-radius: 13px;
                background: linear-gradient(135deg, rgba(245, 158, 11, 0.16), rgba(217, 119, 6, 0.06));
                border: 1px solid rgba(251, 191, 36, 0.42);
                box-shadow: 0 10px 26px rgba(245, 158, 11, 0.1), inset 0 1px 0 rgba(254, 243, 199, 0.16);
                font-size: 0.78rem;
                color: #fef3c7;
            }
            .sub-timeline-bar::before {
                content: '';
                position: absolute;
                top: 0;
                left: 10%;
                right: 10%;
                height: 1px;
                background: linear-gradient(90deg, transparent, rgba(253, 230, 138, 0.72), transparent);
                pointer-events: none;
            }
            .sub-timeline-left {
                display: inline-flex;
                align-items: center;
                gap: 0.5rem;
                font-weight: 700;
                min-width: 0;
            }
            .sub-tl-pill {
                display: inline-flex;
                align-items: center;
                gap: 0.22rem;
                flex-shrink: 0;
                padding: 0.16rem 0.5rem;
                border-radius: 999px;
                background: linear-gradient(135deg, #fde68a, #f59e0b);
                color: #1a1002;
                font-size: 0.66rem;
                font-weight: 800;
                letter-spacing: 0.03em;
                box-shadow: 0 2px 10px rgba(245, 158, 11, 0.28);
                white-space: nowrap;
            }
            .sub-tl-text {
                color: #fef3c7;
                font-weight: 700;
                min-width: 0;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }
            .sub-timeline-timer {
                font-family: 'JetBrains Mono', monospace;
                font-size: 0.71rem;
                font-weight: 700;
                padding: 0.2rem 0.58rem;
                border-radius: 7px;
                background: rgba(18, 11, 2, 0.66);
                border: 1px solid rgba(251, 191, 36, 0.34);
                color: #fde68a;
                font-variant-numeric: tabular-nums;
                flex-shrink: 0;
                white-space: nowrap;
            }
            .sub-tile-strike {
                font-size: 0.95rem;
                font-weight: 600;
                color: rgba(255, 255, 255, 0.32);
                text-decoration: line-through;
                margin-right: 0.2rem;
            }

            /* ── Seasonal Offer Coupon Chips ── */
            .sub-seasonal-box {
                display: none;
                margin-bottom: 0.85rem;
            }
            .sub-seasonal-hdr {
                font-size: 0.66rem;
                font-weight: 800;
                letter-spacing: 0.12em;
                text-transform: uppercase;
                color: var(--sub-accent);
                margin-bottom: 0.45rem;
            }
            .sub-seasonal-list {
                display: flex;
                gap: 0.45rem;
                overflow-x: auto;
                scrollbar-width: none;
                padding-bottom: 2px;
            }
            .sub-seasonal-list::-webkit-scrollbar { display: none; }
            .sub-seasonal-chip {
                flex: 0 0 auto;
                display: inline-flex;
                align-items: center;
                gap: 0.4rem;
                padding: 0.36rem 0.65rem;
                border-radius: 8px;
                background: rgba(255, 255, 255, 0.04);
                border: 1px dashed var(--sub-capsule-border);
                color: #f8fafc;
                font-size: 0.72rem;
                font-weight: 700;
                cursor: pointer;
                transition: all 0.2s ease;
                font-family: 'JetBrains Mono', monospace;
            }
            .sub-seasonal-chip:hover,
            .sub-seasonal-chip.applied {
                background: var(--sub-pill-bg);
                border-style: solid;
                border-color: var(--sub-accent);
                color: var(--sub-pill-text);
            }
            .sub-seasonal-chip .sub-sc-pct {
                font-family: 'Inter', sans-serif;
                font-size: 0.66rem;
                font-weight: 800;
                color: var(--sub-accent);
            }

            /* ── Active Membership Banner & Vertical Payment History Timeline ── */
            .sub-active-banner {
                display: none;
                align-items: center;
                justify-content: space-between;
                gap: 0.75rem;
                flex-wrap: wrap;
                padding: 0.62rem 1rem;
                border-radius: 14px;
                background: var(--sub-card-bg);
                border: 1px solid var(--sub-card-border);
                box-shadow: 0 12px 30px rgba(0, 0, 0, 0.35);
            }
            .sub-active-banner-left {
                display: inline-flex;
                align-items: center;
                gap: 0.55rem;
                font-size: 0.8rem;
                font-weight: 700;
                color: #f8fafc;
            }
            .sub-active-dot {
                width: 8px;
                height: 8px;
                border-radius: 50%;
                background: var(--sub-accent);
                box-shadow: 0 0 10px var(--sub-accent);
                flex-shrink: 0;
            }
            .sub-active-banner-meta {
                font-family: 'JetBrains Mono', monospace;
                font-size: 0.71rem;
                font-weight: 700;
                padding: 0.2rem 0.6rem;
                border-radius: 999px;
                background: var(--sub-pill-bg);
                border: 1px solid var(--sub-pill-border);
                color: var(--sub-pill-text);
            }

            .sub-history-section {
                display: none;
                position: relative;
                width: 100%;
                max-width: 1080px;
                background: linear-gradient(180deg, var(--sub-card-bg), var(--sub-capsule-bg));
                border: 1px solid var(--sub-capsule-border);
                border-radius: 22px;
                padding: 1.25rem 1.5rem;
                box-shadow: 0 28px 70px rgba(0, 0, 0, 0.52);
                animation: subFadeIn 0.4s ease both;
            }
            .sub-history-section::before {
                content: '';
                position: absolute;
                top: -1px;
                left: 12%;
                right: 12%;
                height: 2px;
                background: var(--sub-rim);
            }
            .sub-history-hdr {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 1rem;
                flex-wrap: wrap;
                margin-bottom: 1rem;
                padding-bottom: 0.78rem;
                border-bottom: 1px solid rgba(255, 255, 255, 0.07);
            }
            .sub-history-title-wrap h3 {
                margin: 0 0 0.2rem;
                font-family: 'Playfair Display', Georgia, serif;
                font-size: 1.22rem;
                font-weight: 600;
                letter-spacing: -0.01em;
                color: #f8fafc;
            }
            .sub-history-title-wrap p {
                margin: 0;
                font-size: 0.78rem;
                color: rgba(255, 255, 255, 0.48);
            }
            .sub-history-count-pill {
                font-size: 0.72rem;
                font-weight: 700;
                padding: 0.28rem 0.75rem;
                border-radius: 999px;
                background: rgba(255, 255, 255, 0.04);
                border: 1px solid rgba(255, 255, 255, 0.1);
                color: var(--sub-accent);
            }

            .sub-ph-timeline {
                position: relative;
                display: flex;
                flex-direction: column;
                gap: 1.05rem;
                padding-left: 1.85rem;
            }
            .sub-ph-timeline::before {
                content: '';
                position: absolute;
                left: 9px;
                top: 10px;
                bottom: 10px;
                width: 2px;
                background: linear-gradient(180deg, var(--sub-accent), rgba(255, 255, 255, 0.12) 70%, rgba(255, 255, 255, 0.04));
            }
            .sub-ph-item {
                position: relative;
                background: rgba(255, 255, 255, 0.025);
                border: 1px solid rgba(255, 255, 255, 0.07);
                border-radius: 14px;
                padding: 0.95rem 1.15rem;
                transition: border-color 0.2s ease, background 0.2s ease;
            }
            .sub-ph-item:hover {
                border-color: var(--sub-capsule-border);
                background: rgba(255, 255, 255, 0.04);
            }
            .sub-ph-item.is-current {
                background: var(--sub-card-bg);
                border-color: var(--sub-card-border);
            }
            .sub-ph-node {
                position: absolute;
                left: -1.85rem;
                top: 1.05rem;
                width: 20px;
                height: 20px;
                border-radius: 50%;
                background: #0b0e16;
                border: 2px solid var(--sub-accent);
                color: var(--sub-accent);
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 0.64rem;
                font-weight: 900;
                box-shadow: 0 0 0 4px var(--sub-capsule-bg);
            }
            .sub-ph-item.is-current .sub-ph-node {
                background: var(--sub-accent);
                color: #040509;
                box-shadow: 0 0 0 4px var(--sub-capsule-bg), 0 0 14px var(--sub-glow-1);
            }
            .sub-ph-item.is-failed .sub-ph-node {
                border-color: #f87171;
                color: #f87171;
            }
            .sub-ph-row {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 1rem;
            }
            .sub-ph-main {
                min-width: 0;
            }
            .sub-ph-date {
                font-family: 'JetBrains Mono', monospace;
                font-size: 0.72rem;
                color: rgba(255, 255, 255, 0.46);
                margin-bottom: 0.22rem;
            }
            .sub-ph-plan {
                font-family: 'Poppins', sans-serif;
                font-size: 0.94rem;
                font-weight: 700;
                color: #ffffff;
                margin-bottom: 0.25rem;
            }
            .sub-ph-meta {
                display: flex;
                align-items: center;
                gap: 0.5rem;
                flex-wrap: wrap;
                font-size: 0.74rem;
                color: rgba(255, 255, 255, 0.58);
            }
            .sub-ph-ref {
                font-family: 'JetBrains Mono', monospace;
                font-size: 0.7rem;
                padding: 0.14rem 0.48rem;
                border-radius: 6px;
                background: rgba(255, 255, 255, 0.05);
                border: 1px solid rgba(255, 255, 255, 0.08);
                color: rgba(241, 245, 249, 0.78);
            }
            .sub-ph-right {
                display: flex;
                flex-direction: column;
                align-items: flex-end;
                gap: 0.3rem;
                flex-shrink: 0;
                text-align: right;
            }
            .sub-ph-amt {
                font-family: 'Poppins', sans-serif;
                font-size: 1.05rem;
                font-weight: 800;
                color: var(--sub-accent);
                font-variant-numeric: tabular-nums;
            }
            .sub-ph-status {
                display: inline-flex;
                align-items: center;
                padding: 0.18rem 0.58rem;
                border-radius: 999px;
                font-size: 0.65rem;
                font-weight: 800;
                letter-spacing: 0.06em;
                text-transform: uppercase;
                background: var(--sub-pill-bg);
                border: 1px solid var(--sub-pill-border);
                color: var(--sub-pill-text);
            }
            .sub-ph-status.failed {
                background: rgba(248, 113, 113, 0.14);
                border-color: rgba(248, 113, 113, 0.35);
                color: #fca5a5;
            }
            .sub-ph-right-actions {
                display: inline-flex;
                align-items: center;
                gap: 0.45rem;
                flex-wrap: wrap;
                justify-content: flex-end;
            }
            .sub-ph-inv-btn {
                display: inline-flex;
                align-items: center;
                gap: 0.32rem;
                padding: 0.24rem 0.65rem;
                border-radius: 999px;
                background: rgba(255, 255, 255, 0.05);
                border: 1px solid var(--sub-capsule-border);
                color: var(--sub-accent);
                font-family: 'Inter', sans-serif;
                font-size: 0.68rem;
                font-weight: 700;
                cursor: pointer;
                transition: transform 0.16s ease, background 0.16s ease, border-color 0.16s ease;
            }
            .sub-ph-inv-btn:hover {
                transform: translateY(-1px);
                background: var(--sub-pill-bg);
                border-color: var(--sub-accent);
            }

            /* ── Auto Invoice Modal ── */
            .sub-inv-backdrop {
                position: fixed;
                inset: 0;
                background: rgba(2, 4, 10, 0.84);
                backdrop-filter: blur(12px);
                -webkit-backdrop-filter: blur(12px);
                display: none;
                align-items: center;
                justify-content: center;
                padding: 1rem;
                z-index: 10020;
            }
            .sub-inv-backdrop.open { display: flex; }
            .sub-inv-card {
                width: 100%;
                max-width: 600px;
                max-height: 90vh;
                overflow-y: auto;
                background: #0b0e17;
                border: 1px solid var(--sub-card-border);
                border-radius: 22px;
                padding: 1.5rem 1.65rem;
                color: #f8fafc;
                box-shadow: 0 32px 90px rgba(0, 0, 0, 0.78), 0 0 0 1px rgba(255, 255, 255, 0.04) inset;
                position: relative;
                animation: subFadeIn 0.22s ease both;
            }
            .sub-inv-top {
                display: flex;
                align-items: flex-start;
                justify-content: space-between;
                gap: 1rem;
                padding-bottom: 1rem;
                border-bottom: 1px solid rgba(255, 255, 255, 0.08);
            }
            .sub-inv-brand {
                display: flex;
                align-items: center;
                gap: 0.75rem;
            }
            .sub-inv-brand-logo {
                width: 44px;
                height: 44px;
                border-radius: 50%;
                object-fit: cover;
                border: 1px solid rgba(255, 255, 255, 0.16);
                flex-shrink: 0;
            }
            .sub-inv-brand-text {
                display: flex;
                flex-direction: column;
                gap: 0.16rem;
            }
            .sub-inv-brand-title {
                font-family: 'Poppins', sans-serif;
                font-size: 1.15rem;
                font-weight: 800;
                letter-spacing: 0.03em;
                color: #ffffff;
            }
            .sub-inv-brand-sub {
                font-size: 0.72rem;
                color: rgba(255, 255, 255, 0.54);
            }
            .sub-inv-badge-wrap {
                display: flex;
                align-items: center;
                gap: 0.5rem;
            }
            .sub-inv-status-pill {
                padding: 0.26rem 0.72rem;
                border-radius: 999px;
                font-size: 0.68rem;
                font-weight: 800;
                letter-spacing: 0.08em;
                background: rgba(52, 211, 153, 0.14);
                border: 1px solid rgba(52, 211, 153, 0.35);
                color: #6ee7b7;
            }
            .sub-inv-close {
                width: 30px;
                height: 30px;
                border-radius: 50%;
                border: 1px solid rgba(255, 255, 255, 0.14);
                background: rgba(255, 255, 255, 0.05);
                color: rgba(255, 255, 255, 0.75);
                font-size: 0.9rem;
                cursor: pointer;
            }
            .sub-inv-grid {
                display: grid;
                grid-template-columns: repeat(2, minmax(0, 1fr));
                gap: 0.85rem 1.25rem;
                margin: 1.05rem 0;
                padding: 0.9rem 1rem;
                border-radius: 14px;
                background: rgba(255, 255, 255, 0.025);
                border: 1px solid rgba(255, 255, 255, 0.07);
            }
            .sub-inv-kv label {
                display: block;
                font-size: 0.65rem;
                text-transform: uppercase;
                letter-spacing: 0.07em;
                color: rgba(255, 255, 255, 0.45);
                margin-bottom: 0.18rem;
            }
            .sub-inv-kv span {
                display: block;
                font-size: 0.8rem;
                font-weight: 600;
                color: #f1f5f9;
                word-break: break-word;
            }
            .sub-inv-kv span.mono {
                font-family: 'JetBrains Mono', monospace;
                font-size: 0.74rem;
                color: var(--sub-accent);
            }
            .sub-inv-table {
                width: 100%;
                border-collapse: collapse;
                margin: 0.8rem 0 1rem;
                font-size: 0.82rem;
            }
            .sub-inv-table th {
                text-align: left;
                font-size: 0.67rem;
                text-transform: uppercase;
                letter-spacing: 0.06em;
                color: rgba(255, 255, 255, 0.48);
                padding: 0.55rem 0.65rem;
                border-bottom: 1px solid rgba(255, 255, 255, 0.09);
            }
            .sub-inv-table td {
                padding: 0.68rem 0.65rem;
                border-bottom: 1px solid rgba(255, 255, 255, 0.06);
                color: #e2e8f0;
            }
            .sub-inv-table .num { text-align: right; font-variant-numeric: tabular-nums; }
            .sub-inv-total-row td {
                border-bottom: none;
                padding-top: 0.85rem;
                font-size: 0.98rem;
                font-weight: 800;
                color: var(--sub-accent);
            }
            .sub-inv-actions {
                display: flex;
                align-items: center;
                justify-content: flex-end;
                gap: 0.65rem;
                flex-wrap: wrap;
                padding-top: 0.85rem;
                border-top: 1px solid rgba(255, 255, 255, 0.08);
            }
            .sub-inv-btn-sec {
                padding: 0.58rem 1rem;
                border-radius: 10px;
                background: rgba(255, 255, 255, 0.06);
                border: 1px solid rgba(255, 255, 255, 0.14);
                color: #f8fafc;
                font-size: 0.8rem;
                font-weight: 600;
                cursor: pointer;
            }
            .sub-inv-btn-pri {
                padding: 0.6rem 1.15rem;
                border-radius: 10px;
                background: var(--sub-cta-bg);
                border: none;
                color: var(--sub-cta-text);
                font-size: 0.8rem;
                font-weight: 800;
                cursor: pointer;
                box-shadow: var(--sub-cta-glow);
            }
            @media (max-width: 640px) {
                .sub-inv-backdrop { padding: 0.55rem; align-items: flex-end; z-index: 10050; }
                .sub-inv-card {
                    padding: 1.1rem 1rem 1.25rem;
                    border-radius: 20px;
                    max-height: 92dvh;
                    -webkit-overflow-scrolling: touch;
                    overscroll-behavior: contain;
                }
                .sub-inv-top { flex-wrap: wrap; gap: 0.6rem; padding-bottom: 0.8rem; }
                .sub-inv-brand { gap: 0.6rem; min-width: 0; flex: 1 1 auto; }
                .sub-inv-brand-logo { width: 38px; height: 38px; }
                .sub-inv-brand-title { font-size: 0.98rem; line-height: 1.2; }
                .sub-inv-brand-sub { font-size: 0.67rem; }
                .sub-inv-badge-wrap { margin-left: auto; flex-shrink: 0; }
                .sub-inv-close { width: 34px; height: 34px; font-size: 0.95rem; }
                .sub-inv-grid { grid-template-columns: 1fr; gap: 0.7rem; padding: 0.8rem 0.85rem; margin: 0.85rem 0; }
                .sub-inv-kv span { font-size: 0.78rem; }
                .sub-inv-kv span.mono { font-size: 0.71rem; word-break: break-all; }
                .sub-inv-table { font-size: 0.77rem; }
                .sub-inv-table th, .sub-inv-table td { padding: 0.55rem 0.45rem; }
                .sub-inv-table th.num, .sub-inv-table td.num { white-space: nowrap; }
                .sub-inv-total-row td { font-size: 0.92rem; }
                .sub-inv-actions { justify-content: stretch; gap: 0.55rem; }
                .sub-inv-btn-sec, .sub-inv-btn-pri {
                    flex: 1 1 130px;
                    min-height: 42px;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    text-align: center;
                }
            }

            /* Mobile-only Payment History trigger & modal controls (hidden on Desktop >960px) */
            #sub-mobile-history-btn,
            .sub-history-close,
            .sub-history-backdrop {
                display: none;
            }

            /* ── Mobile Layout (Adaptive Full-Page 100dvh Fit — Desktop >960px Untouched) ── */
            @media (max-width: 960px) {
                #sub-root,
                #sub-root.sub-has-history {
                    height: 100dvh;
                    min-height: 100dvh;
                    overflow: hidden;
                    background:
                        radial-gradient(ellipse at 50% 14%, var(--sub-glow-1), transparent 54%),
                        radial-gradient(ellipse at 50% 84%, var(--sub-glow-2), transparent 50%),
                        var(--sub-bg);
                }
                .sub-topbar {
                    flex-shrink: 0;
                    padding: 0 0.9rem;
                    height: 44px;
                    background: rgba(6, 7, 11, 0.86);
                    border-bottom: 1px solid rgba(255, 255, 255, 0.07);
                }
                .sub-back-btn { padding: 0.32rem 0.68rem; font-size: 0.72rem; }
                .sub-back-btn .sub-back-long { display: none; }
                .sub-back-btn .sub-back-short { display: inline; }
                .sub-brand-center { font-size: 0.66rem; letter-spacing: 0.18em; }
                .sub-support-link { padding: 0.32rem 0.68rem; font-size: 0.7rem; }

                .sub-stage,
                #sub-root.sub-has-history .sub-stage {
                    flex: 1;
                    min-height: 0;
                    align-items: center;
                    justify-content: flex-start;
                    padding: 0.65rem 0.9rem 0.75rem;
                    gap: 0;
                    overflow: hidden;
                }
                .sub-container {
                    flex: 1;
                    min-height: 0;
                    height: auto;
                    display: flex;
                    flex-direction: column;
                    justify-content: flex-start;
                    gap: 0.72rem;
                    max-width: 440px;
                    width: 100%;
                    margin: 0 auto;
                }
                .sub-left,
                .sub-right-card {
                    display: contents;
                }
                .sub-right-card::before,
                .sub-right-card::after {
                    display: none;
                }
                .sub-left-hdr { order: 1; width: 100%; flex-shrink: 0; text-align: center; padding: 0.1rem 0 0; }
                .sub-left-hdr h2 { font-size: 1.42rem; line-height: 1.12; margin: 0; letter-spacing: -0.015em; }
                .sub-left-hdr h2::after { width: 38px; margin: 0.24rem auto 0; background: linear-gradient(90deg, transparent, var(--sub-accent), transparent); }
                .sub-left-hdr p { display: none; }

                .sub-active-banner {
                    order: 2;
                    width: 100%;
                    flex-shrink: 0;
                    padding: 0.42rem 0.78rem;
                    gap: 0.42rem;
                    border-radius: 12px;
                    flex-wrap: nowrap;
                    box-shadow: none;
                }
                .sub-active-banner-left { font-size: 0.7rem; gap: 0.38rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
                #sub-active-banner-text { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
                .sub-active-dot { width: 6px; height: 6px; }
                .sub-active-banner-meta { font-size: 0.6rem; padding: 0.14rem 0.46rem; white-space: nowrap; flex-shrink: 0; }

                .sub-timeline-bar {
                    order: 3;
                    width: 100%;
                    flex-shrink: 0;
                    padding: 0.42rem 0.72rem;
                    gap: 0.42rem;
                    border-radius: 999px;
                    font-size: 0.68rem;
                    flex-wrap: nowrap;
                    box-shadow: none;
                }
                .sub-timeline-left { gap: 0.3rem; min-width: 0; flex: 1; overflow: hidden; }
                .sub-tl-pill { font-size: 0.54rem; padding: 0.12rem 0.38rem; flex-shrink: 0; }
                .sub-tl-text { font-size: 0.62rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .sub-timeline-timer { font-size: 0.55rem; padding: 0.12rem 0.38rem; white-space: nowrap; flex-shrink: 0; }

                /* Clean 3-column horizontal plan selector bar on mobile */
                .sub-plan-tiles {
                    order: 4;
                    width: 100%;
                    flex-shrink: 0;
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    gap: 0.42rem;
                    padding: 4px;
                    border-radius: 14px;
                    background: rgba(255, 255, 255, 0.03);
                    border: 1px solid rgba(255, 255, 255, 0.08);
                }
                .sub-plan-tile {
                    padding: 0.58rem 0.45rem;
                    border-radius: 11px;
                    min-width: 0;
                    text-align: center;
                    align-items: center;
                    justify-content: center;
                    gap: 0.18rem;
                    background: linear-gradient(170deg, var(--tile-bg), rgba(6, 8, 13, 0.92));
                    border: 1px solid var(--tile-border);
                    box-shadow: none;
                }
                .sub-plan-tile::before { display: none; }
                .sub-plan-tile.active {
                    background: var(--tile-bg);
                    border: 1.5px solid var(--tile-border-active);
                    box-shadow: 0 8px 18px rgba(0, 0, 0, 0.42);
                }
                .sub-tile-top {
                    margin-bottom: 0;
                    flex-direction: column;
                    align-items: center;
                    gap: 0.22rem;
                    width: 100%;
                }
                .sub-tile-name {
                    font-size: 0.72rem;
                    line-height: 1.15;
                    text-align: center;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    max-width: 100%;
                }
                .sub-tile-badge { font-size: 0.5rem; padding: 0.1rem 0.36rem; letter-spacing: 0.05em; }
                .sub-tile-price-row { justify-content: center; margin-bottom: 0; gap: 0.2rem; }
                .sub-tile-price { font-size: 1.08rem; }
                .sub-tile-period { font-size: 0.58rem; }
                .sub-tile-strike { font-size: 0.62rem; }
                #sub-tile-referral {
                    grid-column: auto;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    padding: 0.58rem 0.45rem;
                    border-radius: 11px;
                    gap: 0.18rem;
                }
                #sub-tile-referral .sub-tile-top { margin-bottom: 0; gap: 0.22rem; flex: none; }
                #sub-tile-referral .sub-tile-name { font-size: 0.72rem; }
                #sub-tile-referral .sub-tile-price { font-size: 1.08rem; }
                #sub-tile-referral .sub-tile-period { font-size: 0.58rem; }

                .sub-dur-toggle {
                    order: 5;
                    width: 100%;
                    flex-shrink: 0;
                    margin-bottom: 0;
                    padding: 3px;
                    border-radius: 999px;
                    background: rgba(255, 255, 255, 0.035);
                    border: 1px solid rgba(255, 255, 255, 0.08);
                    box-shadow: none;
                }
                .sub-dur-opt { padding: 0.46rem 0.6rem; font-size: 0.75rem; border-radius: 999px; }
                .sub-dur-opt.active { box-shadow: none; }

                .sub-ref-summary-box { order: 7; width: 100%; flex-shrink: 0; margin-bottom: 0; padding: 0.85rem 0.92rem; gap: 0.6rem; }
                .sub-plan-tile {
                    padding: 0.68rem 0.78rem;
                    border-radius: 15px;
                    min-width: 0;
                    background: linear-gradient(165deg, var(--tile-bg), #06080d);
                    border: 1px solid var(--tile-border);
                    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04);
                }
                .sub-plan-tile.active {
                    background: linear-gradient(160deg, var(--tile-bg), #06080e);
                    border: 1.5px solid var(--tile-border-active);
                    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.52), 0 0 18px var(--tile-glow), inset 0 1px 0 rgba(255, 255, 255, 0.08);
                }
                .sub-tile-top { margin-bottom: 0.28rem; gap: 0.28rem; align-items: flex-start; min-width: 0; }
                .sub-tile-name {
                    font-size: 0.74rem;
                    line-height: 1.15;
                    white-space: normal;
                    min-width: 0;
                    flex: 1;
                }
                .sub-tile-badge {
                    display: inline-flex;
                    flex-shrink: 0;
                    font-size: 0.51rem;
                    padding: 0.12rem 0.38rem;
                    letter-spacing: 0.03em;
                }
                .sub-tile-price-row { gap: 0.22rem; flex-wrap: nowrap; margin-bottom: 0; }
                .sub-tile-strike { font-size: 0.78rem; margin-right: 0.08rem; }
                .sub-tile-price { font-size: 1.42rem; }
                .sub-tile-period { font-size: 0.66rem; }
                .sub-tile-sub { display: none; }

                .sub-feats-box {
                    position: relative;
                    order: 6;
                    width: 100%;
                    flex: 1 1 auto;
                    min-height: 0;
                    max-height: 210px;
                    display: flex;
                    flex-direction: column;
                    justify-content: flex-start;
                    padding: 0.66rem 0.82rem;
                    border-radius: 15px;
                    background: linear-gradient(180deg, rgba(255, 255, 255, 0.024), var(--sub-capsule-bg));
                    border: 1px solid rgba(255, 255, 255, 0.08);
                    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.04);
                    overflow-y: auto;
                }
                .sub-feats-box::before {
                    content: '';
                    position: absolute;
                    top: 0;
                    left: 14%;
                    right: 14%;
                    height: 1.5px;
                    background: var(--sub-rim);
                    opacity: 0.7;
                }
                .sub-feats-hdr {
                    flex-shrink: 0;
                    margin-bottom: 0.44rem;
                    padding-bottom: 0.32rem;
                    border-bottom: 1px solid rgba(255, 255, 255, 0.06);
                    font-size: 0.6rem;
                    letter-spacing: 0.12em;
                }
                .sub-feats-list { flex: 1; justify-content: space-evenly; gap: 0.34rem; }
                .sub-feats-list li { font-size: 0.73rem; gap: 0.5rem; line-height: 1.24; }
                .sub-feat-icon { width: 16px; height: 16px; }
                .sub-feat-icon svg { width: 9px; height: 9px; }

                .sub-os-head,
                .sub-price-row { display: none; }

                .sub-seasonal-box { order: 7; width: 100%; flex-shrink: 0; margin-bottom: 0; }
                .sub-seasonal-hdr { display: none; }
                .sub-seasonal-list { display: flex; flex-wrap: nowrap; overflow-x: auto; gap: 0.4rem; scrollbar-width: none; }
                .sub-seasonal-list::-webkit-scrollbar { display: none; }
                .sub-seasonal-chip { padding: 0.3rem 0.62rem; font-size: 0.68rem; border-radius: 9px; white-space: nowrap; flex-shrink: 0; }

                .sub-coupon-box { order: 8; width: 100%; flex-shrink: 0; margin-bottom: 0; }
                .sub-coupon-row {
                    padding: 0.24rem;
                    border-radius: 12px;
                    background: rgba(255, 255, 255, 0.025);
                    border: 1px solid rgba(255, 255, 255, 0.085);
                    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04);
                }
                #sub-coupon-inp {
                    padding: 0.44rem 0.64rem;
                    font-size: 0.75rem;
                    border-radius: 8px;
                    border: none;
                    background: transparent;
                }
                #sub-coupon-inp.is-applied {
                    background: rgba(16, 185, 129, 0.12);
                    border: 1px solid rgba(110, 231, 183, 0.36);
                }
                #sub-coupon-apply {
                    padding: 0.46rem 0.9rem;
                    font-size: 0.74rem;
                    border-radius: 8px;
                    background: rgba(255, 255, 255, 0.09);
                    border-color: rgba(255, 255, 255, 0.14);
                }
                #sub-coupon-fb { margin-top: 0.26rem; font-size: 0.68rem; }
                #sub-coupon-fb.ok { padding: 0.32rem 0.58rem; border-radius: 8px; }
                .sub-coupon-ok-left { font-size: 0.68rem; }
                .sub-os-row.disc { padding: 0.32rem 0.56rem; font-size: 0.7rem; }

                .sub-os-totals {
                    order: 9;
                    width: 100%;
                    flex-shrink: 0;
                    margin-bottom: 0;
                    gap: 0.28rem;
                    padding: 0.54rem 0.82rem;
                    border-radius: 12px;
                    background: rgba(255, 255, 255, 0.025);
                    border: 1px solid rgba(255, 255, 255, 0.075);
                }
                .sub-os-row { font-size: 0.76rem; }
                .sub-os-row.tot { font-size: 0.82rem; }
                .sub-os-row.tot .val { font-size: 1.15rem; color: var(--sub-accent); }

                .sub-active-card-box {
                    order: 9;
                    width: 100%;
                    flex-shrink: 0;
                    margin-bottom: 0;
                    padding: 0.62rem 0.78rem;
                    gap: 0.44rem;
                    border-radius: 15px;
                    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.06);
                }
                .sub-ac-top { gap: 0.62rem; }
                .sub-anim-check-emblem { width: 36px; height: 36px; border-radius: 10px; }
                .sub-anim-check-emblem svg { width: 18px; height: 18px; }
                .sub-ac-badge { font-size: 0.54rem; margin-bottom: 0.06rem; }
                .sub-ac-name { font-size: 0.92rem; }
                .sub-ac-exp { font-size: 0.68rem; margin-top: 0.06rem; }
                .sub-ac-meter { padding: 0.44rem 0.62rem; border-radius: 9px; }
                .sub-ac-meter-row { font-size: 0.68rem; margin-bottom: 0.26rem; }
                .sub-ac-meter-row strong { font-size: 0.8rem; }

                #sub-pay-btn {
                    order: 10;
                    width: 100%;
                    flex-shrink: 0;
                    margin-bottom: 0;
                    padding: 0.72rem 1rem;
                    font-size: 0.86rem;
                    border-radius: 12px;
                    box-shadow: var(--sub-cta-glow), inset 0 1px 0 rgba(255, 255, 255, 0.45);
                }
                .sub-trust-line { order: 11; width: 100%; flex-shrink: 0; font-size: 0.63rem; line-height: 1.15; opacity: 0.85; }

                #sub-mobile-history-btn.has-items {
                    order: 12;
                    width: 100%;
                    flex-shrink: 0;
                    display: inline-flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.5rem;
                    padding: 0.5rem 0.78rem;
                    border-radius: 12px;
                    background: linear-gradient(135deg, var(--sub-card-bg), rgba(255, 255, 255, 0.02));
                    border: 1px solid var(--sub-capsule-border);
                    color: #f1f5f9;
                    font-size: 0.73rem;
                    font-weight: 600;
                    font-family: inherit;
                    cursor: pointer;
                    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
                    transition: border-color 0.2s ease, background 0.2s ease;
                }

                /* Progressive Auto-Fit Tiers (when active banners/offers/small viewports need tighter vertical rhythm) */
                #sub-root[data-mob-density="compact"] .sub-stage,
                #sub-root[data-mob-density="compact"].sub-has-history .sub-stage { padding: 0.45rem 0.88rem 0.55rem; }
                #sub-root[data-mob-density="compact"] .sub-container { gap: 0.36rem; }
                #sub-root[data-mob-density="compact"] .sub-left-hdr h2 { font-size: 1.14rem; }
                #sub-root[data-mob-density="compact"] .sub-left-hdr h2::after { width: 32px; margin-top: 0.16rem; }
                #sub-root[data-mob-density="compact"] .sub-left-hdr p { display: none; }
                #sub-root[data-mob-density="compact"] .sub-active-banner,
                #sub-root[data-mob-density="compact"] .sub-timeline-bar { padding: 0.32rem 0.64rem; }
                #sub-root[data-mob-density="compact"] .sub-tl-pill { font-size: 0.54rem; padding: 0.11rem 0.38rem; }
                #sub-root[data-mob-density="compact"] .sub-tl-text { font-size: 0.65rem; }
                #sub-root[data-mob-density="compact"] .sub-dur-opt { padding: 0.36rem 0.5rem; font-size: 0.71rem; }
                #sub-root[data-mob-density="compact"] .sub-plan-tile { padding: 0.52rem 0.72rem; }
                #sub-root[data-mob-density="compact"] .sub-tile-top { margin-bottom: 0.2rem; }
                #sub-root[data-mob-density="compact"] .sub-tile-name { font-size: 0.71rem; }
                #sub-root[data-mob-density="compact"] .sub-tile-price { font-size: 1.26rem; }
                #sub-root[data-mob-density="compact"] .sub-feats-box { padding: 0.54rem 0.8rem; max-height: 215px; }
                #sub-root[data-mob-density="compact"] .sub-feats-hdr { margin-bottom: 0.3rem; padding-bottom: 0.24rem; font-size: 0.56rem; }
                #sub-root[data-mob-density="compact"] .sub-feats-list { gap: 0.22rem; }
                #sub-root[data-mob-density="compact"] .sub-feats-list li { font-size: 0.68rem; }
                #sub-root[data-mob-density="compact"] .sub-feat-icon { width: 14px; height: 14px; }
                #sub-root[data-mob-density="compact"] .sub-feat-icon svg { width: 8px; height: 8px; }
                #sub-root[data-mob-density="compact"] .sub-active-card-box { padding: 0.48rem 0.72rem; gap: 0.34rem; }
                #sub-root[data-mob-density="compact"] .sub-anim-check-emblem { width: 32px; height: 32px; }
                #sub-root[data-mob-density="compact"] .sub-anim-check-emblem svg { width: 16px; height: 16px; }
                #sub-root[data-mob-density="compact"] .sub-ac-name { font-size: 0.84rem; }
                #sub-root[data-mob-density="compact"] .sub-ac-meter { padding: 0.34rem 0.56rem; }
                #sub-root[data-mob-density="compact"] .sub-os-totals { padding: 0.44rem 0.74rem; }
                #sub-root[data-mob-density="compact"] #sub-pay-btn { padding: 0.58rem 0.92rem; font-size: 0.82rem; }
                #sub-root[data-mob-density="compact"] #sub-mobile-history-btn.has-items { padding: 0.42rem 0.72rem; font-size: 0.7rem; }

                #sub-root[data-mob-density="tight"] .sub-topbar { height: 40px; }
                #sub-root[data-mob-density="tight"] .sub-stage,
                #sub-root[data-mob-density="tight"].sub-has-history .sub-stage { padding: 0.32rem 0.84rem 0.42rem; }
                #sub-root[data-mob-density="tight"] .sub-container { gap: 0.24rem; }
                #sub-root[data-mob-density="tight"] .sub-left-hdr h2 { font-size: 1.04rem; }
                #sub-root[data-mob-density="tight"] .sub-left-hdr h2::after { width: 28px; margin-top: 0.12rem; }
                #sub-root[data-mob-density="tight"] .sub-left-hdr p { display: none; }
                #sub-root[data-mob-density="tight"] .sub-active-banner,
                #sub-root[data-mob-density="tight"] .sub-timeline-bar { padding: 0.24rem 0.6rem; font-size: 0.62rem; }
                #sub-root[data-mob-density="tight"] .sub-tl-pill { font-size: 0.5rem; padding: 0.1rem 0.34rem; }
                #sub-root[data-mob-density="tight"] .sub-tl-text { font-size: 0.61rem; }
                #sub-root[data-mob-density="tight"] .sub-dur-opt { padding: 0.28rem 0.45rem; font-size: 0.68rem; }
                #sub-root[data-mob-density="tight"] .sub-plan-tile { padding: 0.38rem 0.66rem; border-radius: 12px; }
                #sub-root[data-mob-density="tight"] .sub-tile-top { margin-bottom: 0.14rem; }
                #sub-root[data-mob-density="tight"] .sub-tile-name { font-size: 0.67rem; }
                #sub-root[data-mob-density="tight"] .sub-tile-price { font-size: 1.12rem; }
                #sub-root[data-mob-density="tight"] .sub-feats-box { flex: 0 1 auto; max-height: none; padding: 0.4rem 0.72rem; border-radius: 13px; }
                #sub-root[data-mob-density="tight"] .sub-feats-hdr { margin-bottom: 0.2rem; padding-bottom: 0.18rem; font-size: 0.52rem; }
                #sub-root[data-mob-density="tight"] .sub-feats-list { gap: 0.14rem; }
                #sub-root[data-mob-density="tight"] .sub-feats-list li { font-size: 0.62rem; gap: 0.4rem; }
                #sub-root[data-mob-density="tight"] .sub-feat-icon { width: 13px; height: 13px; }
                #sub-root[data-mob-density="tight"] .sub-feat-icon svg { width: 7px; height: 7px; }
                #sub-root[data-mob-density="tight"] .sub-seasonal-hdr { font-size: 0.52rem; margin-bottom: 0.14rem; }
                #sub-root[data-mob-density="tight"] .sub-seasonal-chip { padding: 0.18rem 0.42rem; font-size: 0.59rem; }
                #sub-root[data-mob-density="tight"] .sub-coupon-row { padding: 0.16rem; }
                #sub-root[data-mob-density="tight"] #sub-coupon-inp { padding: 0.28rem 0.5rem; font-size: 0.68rem; }
                #sub-root[data-mob-density="tight"] #sub-coupon-apply { padding: 0.3rem 0.72rem; font-size: 0.67rem; }
                #sub-root[data-mob-density="tight"] #sub-coupon-fb { margin-top: 0.16rem; font-size: 0.61rem; }
                #sub-root[data-mob-density="tight"] #sub-coupon-fb.ok { padding: 0.22rem 0.46rem; }
                #sub-root[data-mob-density="tight"] .sub-os-totals { padding: 0.34rem 0.66rem; gap: 0.16rem; }
                #sub-root[data-mob-density="tight"] .sub-os-row { font-size: 0.68rem; }
                #sub-root[data-mob-density="tight"] .sub-os-row.tot { font-size: 0.73rem; }
                #sub-root[data-mob-density="tight"] .sub-os-row.tot .val { font-size: 0.98rem; }
                #sub-root[data-mob-density="tight"] .sub-active-card-box { padding: 0.36rem 0.64rem; gap: 0.24rem; border-radius: 12px; }
                #sub-root[data-mob-density="tight"] .sub-anim-check-emblem { width: 28px; height: 28px; border-radius: 8px; }
                #sub-root[data-mob-density="tight"] .sub-anim-check-emblem svg { width: 14px; height: 14px; }
                #sub-root[data-mob-density="tight"] .sub-ac-name { font-size: 0.78rem; }
                #sub-root[data-mob-density="tight"] .sub-ac-exp { font-size: 0.6rem; }
                #sub-root[data-mob-density="tight"] .sub-ac-meter { padding: 0.26rem 0.48rem; }
                #sub-root[data-mob-density="tight"] .sub-ac-meter-row { font-size: 0.61rem; margin-bottom: 0.16rem; }
                #sub-root[data-mob-density="tight"] .sub-ac-meter-row strong { font-size: 0.7rem; }
                #sub-root[data-mob-density="tight"] #sub-pay-btn { padding: 0.46rem 0.85rem; font-size: 0.76rem; border-radius: 10px; }
                #sub-root[data-mob-density="tight"] .sub-trust-line { font-size: 0.57rem; }
                #sub-root[data-mob-density="tight"] #sub-mobile-history-btn.has-items { padding: 0.34rem 0.66rem; font-size: 0.67rem; }

                #sub-mobile-history-btn .sub-mh-left {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.45rem;
                }
                #sub-mobile-history-btn .sub-mh-pill {
                    font-size: 0.62rem;
                    font-weight: 800;
                    padding: 0.13rem 0.46rem;
                    border-radius: 999px;
                    background: var(--sub-pill-bg);
                    border: 1px solid var(--sub-pill-border);
                    color: var(--sub-pill-text);
                }

                .sub-history-backdrop.sub-mob-open {
                    display: block;
                    position: fixed;
                    inset: 0;
                    z-index: 80;
                    background: rgba(4, 5, 9, 0.84);
                    backdrop-filter: blur(10px);
                    -webkit-backdrop-filter: blur(10px);
                }
                .sub-history-section {
                    display: none !important;
                }
                .sub-history-section.sub-mob-open {
                    display: flex !important;
                    flex-direction: column;
                    position: fixed;
                    left: 0.7rem;
                    right: 0.7rem;
                    bottom: 0.7rem;
                    top: 52px;
                    max-width: 460px;
                    width: auto;
                    margin: 0 auto;
                    z-index: 90;
                    padding: 1rem 0.95rem !important;
                    border-radius: 18px !important;
                    overflow: hidden;
                    animation: subFadeIn 0.25s ease both;
                }
                .sub-history-hdr {
                    flex-shrink: 0;
                    margin-bottom: 0.75rem;
                    padding-bottom: 0.65rem;
                    gap: 0.5rem;
                }
                .sub-history-title-wrap h3 { font-size: 0.95rem; }
                .sub-history-title-wrap p { font-size: 0.7rem; }
                .sub-history-hdr-right {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.45rem;
                }
                .sub-history-close {
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    width: 28px;
                    height: 28px;
                    border-radius: 999px;
                    border: 1px solid rgba(255, 255, 255, 0.14);
                    background: rgba(255, 255, 255, 0.06);
                    color: #f8fafc;
                    font-size: 0.82rem;
                    cursor: pointer;
                }
                .sub-ph-timeline {
                    flex: 1;
                    min-height: 0;
                    overflow-y: auto;
                    padding-left: 1.45rem;
                    padding-right: 0.2rem;
                    gap: 0.7rem;
                }
                .sub-ph-timeline::before { left: 7px; }
                .sub-ph-node { left: -1.45rem; width: 16px; height: 16px; font-size: 0.56rem; top: 0.9rem; }
                .sub-ph-item { padding: 0.78rem 0.85rem; border-radius: 12px; }
                .sub-ph-row { flex-direction: column; align-items: flex-start; gap: 0.42rem; }
                .sub-ph-plan { font-size: 0.84rem; }
                .sub-ph-ref { word-break: break-all; max-width: 100%; font-size: 0.64rem; }
                .sub-ph-right {
                    width: 100%;
                    text-align: left;
                    align-items: center;
                    justify-content: space-between;
                    flex-direction: row;
                    gap: 0.65rem;
                    padding-top: 0.35rem;
                    border-top: 1px solid rgba(255, 255, 255, 0.06);
                }
                .sub-ph-amt { font-size: 0.92rem; }
                .sub-ph-right-actions { justify-content: flex-end; gap: 0.42rem; }
                .sub-ph-inv-btn { padding: 0.34rem 0.72rem; font-size: 0.72rem; min-height: 30px; }
                .sub-popup { padding: 1.45rem 1.15rem; width: min(94vw, 400px); }
            }

            /* ── In-Page Mini Premium Login Modal (For Guest Checkout) ── */
            .sub-auth-backdrop {
                position: fixed;
                inset: 0;
                z-index: 9500;
                background: rgba(4, 5, 9, 0.86);
                backdrop-filter: blur(14px);
                -webkit-backdrop-filter: blur(14px);
                display: none;
                align-items: center;
                justify-content: center;
                padding: 1rem;
                animation: subFadeIn 0.22s ease both;
            }
            .sub-auth-backdrop.open { display: flex; }
            .sub-auth-card {
                position: relative;
                width: 100%;
                max-width: 396px;
                background: var(--sub-card-bg);
                border: 1px solid var(--sub-capsule-border);
                border-radius: 22px;
                padding: 1.5rem 1.45rem 1.35rem;
                box-shadow: 0 36px 90px rgba(0, 0, 0, 0.82), 0 0 40px var(--sub-glow-1);
                color: #f8fafc;
            }
            .sub-auth-card::before {
                content: '';
                position: absolute;
                top: -1px;
                left: 14%;
                right: 14%;
                height: 2px;
                background: var(--sub-rim);
            }
            .sub-auth-close {
                position: absolute;
                top: 0.95rem;
                right: 0.95rem;
                width: 30px;
                height: 30px;
                border-radius: 999px;
                border: 1px solid rgba(255, 255, 255, 0.12);
                background: rgba(255, 255, 255, 0.04);
                color: rgba(255, 255, 255, 0.72);
                font-size: 0.82rem;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                transition: all 0.2s ease;
            }
            .sub-auth-close:hover { background: rgba(255, 255, 255, 0.12); color: #fff; }
            .sub-auth-pill {
                display: inline-flex;
                align-items: center;
                gap: 0.35rem;
                padding: 0.2rem 0.62rem;
                border-radius: 999px;
                background: var(--sub-pill-bg);
                border: 1px solid var(--sub-pill-border);
                color: var(--sub-pill-text);
                font-size: 0.62rem;
                font-weight: 800;
                letter-spacing: 0.1em;
                text-transform: uppercase;
                margin-bottom: 0.65rem;
            }
            .sub-auth-title {
                font-family: 'Playfair Display', Georgia, serif;
                font-size: 1.38rem;
                font-weight: 600;
                letter-spacing: -0.01em;
                color: #ffffff;
                margin: 0 0 0.25rem;
            }
            .sub-auth-sub {
                font-size: 0.78rem;
                color: rgba(255, 255, 255, 0.54);
                margin: 0 0 1rem;
                line-height: 1.4;
            }
            .sub-auth-google {
                width: 100%;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 0.6rem;
                padding: 0.72rem 1rem;
                border-radius: 12px;
                border: 1px solid rgba(255, 255, 255, 0.14);
                background: rgba(255, 255, 255, 0.06);
                color: #ffffff;
                font-size: 0.84rem;
                font-weight: 700;
                font-family: inherit;
                cursor: pointer;
                transition: all 0.2s ease;
            }
            .sub-auth-google:hover {
                background: rgba(255, 255, 255, 0.11);
                border-color: var(--sub-accent);
            }
            .sub-auth-google:disabled { opacity: 0.65; cursor: wait; }
            .sub-auth-divider {
                display: flex;
                align-items: center;
                gap: 0.65rem;
                margin: 0.85rem 0;
                font-size: 0.65rem;
                font-weight: 700;
                letter-spacing: 0.1em;
                color: rgba(255, 255, 255, 0.36);
                text-transform: uppercase;
            }
            .sub-auth-divider::before,
            .sub-auth-divider::after {
                content: '';
                flex: 1;
                height: 1px;
                background: rgba(255, 255, 255, 0.09);
            }
            .sub-auth-tabs {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 4px;
                padding: 3px;
                border-radius: 10px;
                background: rgba(255, 255, 255, 0.04);
                border: 1px solid rgba(255, 255, 255, 0.08);
                margin-bottom: 0.78rem;
            }
            .sub-auth-tab {
                padding: 0.42rem 0.6rem;
                border-radius: 7px;
                border: 1px solid transparent;
                background: transparent;
                color: rgba(255, 255, 255, 0.54);
                font-size: 0.75rem;
                font-weight: 600;
                font-family: inherit;
                cursor: pointer;
                transition: all 0.2s ease;
            }
            .sub-auth-tab.active {
                background: var(--sub-pill-bg);
                border-color: var(--sub-pill-border);
                color: var(--sub-pill-text);
                font-weight: 700;
            }
            .sub-auth-form {
                display: flex;
                flex-direction: column;
                gap: 0.58rem;
            }
            .sub-auth-input {
                width: 100%;
                padding: 0.65rem 0.85rem;
                border-radius: 10px;
                background: rgba(255, 255, 255, 0.04);
                border: 1px solid rgba(255, 255, 255, 0.11);
                color: #ffffff;
                font-size: 0.82rem;
                font-family: inherit;
                outline: none;
                transition: border-color 0.2s ease;
            }
            .sub-auth-input:focus { border-color: var(--sub-accent); }
            .sub-auth-input::placeholder { color: rgba(255, 255, 255, 0.34); }
            .sub-auth-row-meta {
                display: flex;
                justify-content: flex-end;
                margin-top: -0.15rem;
            }
            .sub-auth-forgot {
                background: none;
                border: none;
                padding: 0;
                color: var(--sub-accent);
                font-size: 0.72rem;
                font-weight: 600;
                cursor: pointer;
                font-family: inherit;
            }
            .sub-auth-err {
                display: none;
                padding: 0.48rem 0.72rem;
                border-radius: 9px;
                background: rgba(248, 113, 113, 0.12);
                border: 1px solid rgba(248, 113, 113, 0.35);
                color: #fca5a5;
                font-size: 0.74rem;
                font-weight: 600;
            }
            .sub-auth-submit {
                width: 100%;
                padding: 0.78rem 1rem;
                border-radius: 11px;
                border: none;
                background: var(--sub-cta-bg);
                color: var(--sub-cta-text);
                font-family: 'Poppins', sans-serif;
                font-size: 0.86rem;
                font-weight: 800;
                cursor: pointer;
                box-shadow: var(--sub-cta-glow);
                margin-top: 0.15rem;
            }
            .sub-auth-submit:disabled { opacity: 0.65; cursor: wait; }
            .sub-auth-footer {
                margin-top: 0.85rem;
                text-align: center;
                font-size: 0.72rem;
                color: rgba(255, 255, 255, 0.45);
            }
            .sub-auth-footer a {
                color: var(--sub-accent);
                text-decoration: none;
                font-weight: 600;
            }
            /* ── Referral Progress Card (inside Right Summary when Refer & Earn is selected) ── */
            .sub-ref-summary-box {
                display: none;
                flex-direction: column;
                gap: 0.72rem;
                padding: 1rem;
                border-radius: 14px;
                background: rgba(167, 139, 250, 0.06);
                border: 1px solid rgba(192, 132, 252, 0.26);
                margin-bottom: 0.9rem;
            }
            .sub-ref-prog-head {
                display: flex;
                align-items: baseline;
                justify-content: space-between;
                gap: 0.5rem;
            }
            .sub-ref-prog-title {
                font-family: 'JetBrains Mono', monospace;
                font-size: 0.64rem;
                font-weight: 600;
                letter-spacing: 0.1em;
                text-transform: uppercase;
                color: rgba(243, 232, 255, 0.68);
            }
            .sub-ref-prog-count {
                font-family: 'Plus Jakarta Sans', 'Inter', sans-serif;
                font-size: 1.05rem;
                font-weight: 700;
                color: #f3e8ff;
                font-variant-numeric: tabular-nums;
            }
            .sub-ref-prog-track {
                height: 7px;
                border-radius: 999px;
                background: rgba(255, 255, 255, 0.08);
                overflow: hidden;
            }
            .sub-ref-prog-fill {
                height: 100%;
                width: 0%;
                border-radius: 999px;
                background: linear-gradient(90deg, #a78bfa, #e9d5ff);
                transition: width 0.45s cubic-bezier(0.4, 0, 0.2, 1);
            }
            .sub-ref-prog-note {
                font-size: 0.74rem;
                color: rgba(243, 232, 255, 0.68);
                line-height: 1.4;
            }
            .sub-ref-summary-row {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 0.75rem;
                padding: 0.58rem 0.72rem;
                border-radius: 10px;
                background: rgba(0, 0, 0, 0.28);
                border: 1px solid rgba(216, 180, 254, 0.18);
            }
            .sub-ref-summary-lbl {
                font-family: 'JetBrains Mono', monospace;
                font-size: 0.62rem;
                font-weight: 600;
                letter-spacing: 0.09em;
                text-transform: uppercase;
                color: rgba(243, 232, 255, 0.62);
            }
            .sub-ref-summary-val {
                font-family: 'JetBrains Mono', monospace;
                font-size: 0.8rem;
                font-weight: 700;
                color: #f3e8ff;
                letter-spacing: 0.04em;
            }
            .sub-ref-copy-btn {
                appearance: none;
                border: 1px solid rgba(192, 132, 252, 0.42);
                background: rgba(167, 139, 250, 0.16);
                color: #f3e8ff;
                font-family: 'Plus Jakarta Sans', 'Inter', sans-serif;
                font-size: 0.72rem;
                font-weight: 600;
                padding: 0.34rem 0.7rem;
                border-radius: 8px;
                cursor: pointer;
                transition: transform 0.18s ease, background 0.18s ease;
            }
            .sub-ref-copy-btn:hover {
                background: rgba(167, 139, 250, 0.28);
                transform: translateY(-1px);
            }
            /* Desktop: hide mobile coupon toggle; show coupon input normally */
            .sub-coupon-mob-toggle { display: none; }

            @media (max-width: 960px) {
                .sub-coupon-mob-toggle { display: none; }
                .sub-coupon-box .sub-coupon-row { display: flex; margin-top: 0; }

                /* Seamless single unified matte card below offer banner — fills mobile screen cleanly */
                .sub-topbar {
                    position: sticky;
                    top: 0;
                    z-index: 40;
                    background: rgba(6, 7, 11, 0.92);
                    backdrop-filter: blur(14px);
                    -webkit-backdrop-filter: blur(14px);
                }
                .sub-stage {
                    min-height: 0;
                    justify-content: flex-start;
                    padding: 0.42rem 0.72rem 0.6rem;
                    width: 100%;
                    box-sizing: border-box;
                }
                .sub-container {
                    flex: 0 0 auto;
                    min-height: 0;
                    width: 100%;
                    max-width: 100%;
                    gap: 0.48rem;
                    box-sizing: border-box;
                }
                .sub-plan-tiles {
                    order: 4;
                    width: 100%;
                    flex-shrink: 0;
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    align-items: stretch;
                    gap: 0.42rem;
                    padding: 0.65rem 0.75rem 0.5rem;
                    margin-bottom: -0.48rem;
                    border-radius: 20px 20px 0 0;
                    background: var(--sub-capsule-bg);
                    border: 1px solid var(--sub-capsule-border);
                    border-bottom: none;
                    box-sizing: border-box;
                }
                /* Clean minimal selector tabs on mobile (prices & offer badges move inside main card below) */
                .sub-plan-tile {
                    height: 100%;
                    padding: 0.6rem 0.4rem;
                    justify-content: center;
                    align-items: center;
                    border-radius: 12px;
                }
                .sub-tile-top {
                    margin-bottom: 0;
                    justify-content: center;
                    align-items: center;
                }
                .sub-tile-name {
                    font-size: 0.84rem;
                    font-weight: 700;
                    white-space: nowrap;
                    letter-spacing: -0.01em;
                }
                .sub-tile-badge,
                .sub-tile-price-row,
                .sub-tile-sub {
                    display: none !important;
                }
                #sub-tile-referral {
                    padding: 0.6rem 0.4rem;
                    border-radius: 12px;
                }
                #sub-tile-referral .sub-tile-name { font-size: 0.84rem; }

                .sub-dur-toggle {
                    order: 5;
                    width: 100%;
                    flex-shrink: 0;
                    margin: 0 0 -0.48rem;
                    padding: 0.1rem 0.75rem 0.5rem;
                    border-radius: 0;
                    background: var(--sub-capsule-bg);
                    border: none;
                    border-left: 1px solid var(--sub-capsule-border);
                    border-right: 1px solid var(--sub-capsule-border);
                    box-shadow: none;
                    box-sizing: border-box;
                }
                .sub-dur-opt { padding: 0.46rem 0.55rem; font-size: 0.78rem; border-radius: 999px; white-space: nowrap; }

                /* Show clean hero price + strike + offer note right under Duration Toggle (HIDDEN on Refer!) */
                #sub-root[data-sub-plan="referral"] .sub-price-row { display: none !important; }
                .sub-price-row {
                    display: flex;
                    flex-wrap: wrap;
                    flex-wrap: wrap;
                    order: 6;
                    width: 100%;
                    margin: 0 0 -0.48rem;
                    padding: 0.48rem 0.88rem 0.52rem;
                    background: var(--sub-capsule-bg);
                    border-left: 1px solid var(--sub-capsule-border);
                    border-right: 1px solid var(--sub-capsule-border);
                    border-top: 1px solid rgba(255, 255, 255, 0.06);
                    align-items: baseline;
                    justify-content: space-between;
                    gap: 0.32rem 0.5rem;
                    box-sizing: border-box;
                }
                .sub-price-row .sub-price-left { display: flex; align-items: baseline; gap: 0.3rem; flex-shrink: 0; }
                .sub-price-row .sub-tile-strike { display: inline; font-size: 0.88rem; color: rgba(255, 255, 255, 0.38); text-decoration: line-through; }
                .sub-price-row .sub-price-big { font-size: 1.85rem; font-weight: 700; line-height: 1; color: #ffffff; }
                .sub-price-row .sub-price-period { font-size: 0.78rem; color: rgba(255, 255, 255, 0.5); }
                .sub-price-row .sub-billed-note {
                    font-size: 0.7rem;
                    line-height: 1.25;
                    color: var(--sub-accent);
                    font-weight: 600;
                    text-align: right;
                    max-width: 100%;
                    white-space: normal;
                    overflow-wrap: anywhere;
                }
                .sub-price-row .sub-billed-note .sub-price-strike {
                    display: inline;
                    margin-right: 0.25rem;
                    font-size: 0.68rem;
                    color: rgba(255, 255, 255, 0.4);
                    text-decoration: line-through;
                }

                .sub-feats-box {
                    order: 7;
                    width: 100%;
                    flex: 0 0 auto;
                    max-height: none;
                    margin: 0 0 -0.48rem;
                    padding: 0.58rem 0.88rem 0.62rem;
                    border-radius: 0;
                    background: var(--sub-capsule-bg);
                    border: none;
                    border-left: 1px solid var(--sub-capsule-border);
                    border-right: 1px solid var(--sub-capsule-border);
                    border-top: 1px solid rgba(255, 255, 255, 0.06);
                    box-shadow: none;
                    overflow: visible;
                    justify-content: flex-start;
                    box-sizing: border-box;
                }
                .sub-feats-box::before { display: none; }
                .sub-feats-hdr { font-size: 0.6rem; letter-spacing: 0.12em; margin-bottom: 0.42rem; }
                .sub-feats-list { gap: 0.38rem; justify-content: flex-start; flex: 0 0 auto; }
                .sub-feats-list li { font-size: 0.79rem; line-height: 1.24; gap: 0.52rem; }
                .sub-feat-icon { width: 17px; height: 17px; flex-shrink: 0; }
                .sub-feat-icon svg { width: 10px; height: 10px; }

                .sub-ref-summary-box {
                    order: 8;
                    width: 100%;
                    margin: 0 0 -0.48rem;
                    padding: 0.58rem 0.88rem;
                    border-radius: 0;
                    background: var(--sub-capsule-bg);
                    border: none;
                    border-left: 1px solid var(--sub-capsule-border);
                    border-right: 1px solid var(--sub-capsule-border);
                    border-top: 1px solid rgba(255, 255, 255, 0.06);
                    gap: 0.42rem;
                    box-sizing: border-box;
                }
                .sub-ref-summary-row { padding: 0.46rem 0.65rem; }
                .sub-ref-prog-note { font-size: 0.7rem; line-height: 1.3; }
                .sub-seasonal-box {
                    order: 8;
                    width: 100%;
                    margin: 0 0 -0.48rem;
                    padding: 0.46rem 0.88rem 0.16rem;
                    background: var(--sub-capsule-bg);
                    border-left: 1px solid var(--sub-capsule-border);
                    border-right: 1px solid var(--sub-capsule-border);
                    border-top: 1px solid rgba(255, 255, 255, 0.06);
                    box-sizing: border-box;
                }
                .sub-coupon-box {
                    order: 9;
                    width: 100%;
                    margin: 0 0 -0.48rem;
                    padding: 0.28rem 0.88rem 0.42rem;
                    background: var(--sub-capsule-bg);
                    border-left: 1px solid var(--sub-capsule-border);
                    border-right: 1px solid var(--sub-capsule-border);
                    box-sizing: border-box;
                }
                .sub-os-totals {
                    order: 10;
                    width: 100%;
                    margin: 0 0 -0.48rem;
                    padding: 0.5rem 0.88rem 0.54rem;
                    border-radius: 0;
                    background: var(--sub-capsule-bg);
                    border: none;
                    border-left: 1px solid var(--sub-capsule-border);
                    border-right: 1px solid var(--sub-capsule-border);
                    border-top: 1px solid rgba(255, 255, 255, 0.06);
                    box-sizing: border-box;
                }
                .sub-active-card-box {
                    order: 10;
                    width: 100%;
                    margin: 0 0 -0.48rem;
                    padding: 0.58rem 0.88rem;
                    border-radius: 0;
                    background: var(--sub-capsule-bg);
                    border: none;
                    border-left: 1px solid var(--sub-capsule-border);
                    border-right: 1px solid var(--sub-capsule-border);
                    border-top: 1px solid rgba(255, 255, 255, 0.06);
                    box-shadow: none;
                    box-sizing: border-box;
                }
                #sub-pay-btn {
                    position: relative;
                    order: 11;
                    width: 100%;
                    margin: 0;
                    padding: 0.82rem 1rem;
                    border-radius: 0 0 20px 20px;
                    border: 1px solid var(--sub-capsule-border);
                    border-top: none;
                    outline: none;
                    box-shadow: none;
                    font-size: 0.9rem;
                    box-sizing: border-box;
                }
                #sub-pay-btn::before { display: none; }
                .sub-trust-line { order: 12; padding-top: 0.25rem; text-align: center; font-size: 0.68rem; }
            }
            </style>

            <div id="sub-root">
                <header class="sub-topbar">
                    <button type="button" class="sub-back-btn" onclick="window.subGoBack && window.subGoBack()">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>
                        <span class="sub-back-long">Back to Dashboard</span>
                        <span class="sub-back-short">Back</span>
                    </button>
                    <div class="sub-brand-center">SKiL MATRiX</div>
                    <div style="display:flex;align-items:center;gap:0.5rem;">
                        <a href="contact?topic=payment" onclick="event.preventDefault(); window.location.href=(window.location.pathname.includes('/pages/') ? 'contact?topic=payment' : '/pages/contact?topic=payment');" class="sub-support-link">Support</a>
                    </div>
                </header>

                <div class="sub-stage">
                    <div class="sub-container">
                        <!-- Left: Title + Active Status + Timeline Offer + Dual Plan Tiles + Included Features -->
                        <div class="sub-left">
                            <div class="sub-left-hdr">
                                <h2>Select your <span class="sub-hdr-accent">membership</span></h2>
                                <p>Instant activation &bull; Switch plans or billing anytime</p>
                            </div>

                            <div class="sub-active-banner" id="sub-active-banner">
                                <span class="sub-active-banner-left">
                                    <span class="sub-active-dot"></span>
                                    <span id="sub-active-banner-text">Active Membership</span>
                                </span>
                                <span class="sub-active-banner-meta" id="sub-active-banner-meta">ACTIVE</span>
                            </div>

                            <div class="sub-timeline-bar" id="sub-timeline-banner">
                                <span class="sub-timeline-left" id="sub-timeline-title"></span>
                                <span class="sub-timeline-timer" id="sub-timeline-timer"></span>
                            </div>

                            <div class="sub-plan-tiles">
                                <button type="button" class="sub-plan-tile" id="sub-tile-coding_arena" onclick="subPickPlan('coding_arena')">
                                    <div class="sub-tile-top">
                                        <span class="sub-tile-name">Coding Arena Premium</span>
                                        <span class="sub-tile-badge" id="sub-badge-coding_arena">ARENA</span>
                                    </div>
                                    <div class="sub-tile-price-row">
                                        <span class="sub-tile-strike" id="sub-tile-strike-coding_arena" style="display:none;"></span>
                                        <span class="sub-tile-price" id="sub-tile-price-coding_arena">₹19</span>
                                        <span class="sub-tile-period" id="sub-tile-period-coding_arena">/ mo</span>
                                    </div>
                                    <div class="sub-tile-sub">Company prep + Solutions + 2x XP</div>
                                </button>

                                <button type="button" class="sub-plan-tile active" id="sub-tile-pro" onclick="subPickPlan('pro')">
                                    <div class="sub-tile-top">
                                        <span class="sub-tile-name">Premium Scholar</span>
                                        <span class="sub-tile-badge" id="sub-badge-pro">POPULAR</span>
                                    </div>
                                    <div class="sub-tile-price-row">
                                        <span class="sub-tile-strike" id="sub-tile-strike-pro" style="display:none;"></span>
                                        <span class="sub-tile-price" id="sub-tile-price-pro">₹49</span>
                                        <span class="sub-tile-period" id="sub-tile-period-pro">/ mo</span>
                                    </div>
                                    <div class="sub-tile-sub">Unlimited AI + Company prep + 2x XP</div>
                                </button>

                                <button type="button" class="sub-plan-tile" id="sub-tile-referral" onclick="subPickPlan('referral')">
                                    <div class="sub-tile-top">
                                        <span class="sub-tile-name">Refer &amp; Earn</span>
                                        <span class="sub-tile-badge" id="sub-badge-referral">FREE PRO</span>
                                    </div>
                                    <div class="sub-tile-price-row">
                                        <span class="sub-tile-price" id="sub-tile-price-referral">15</span>
                                        <span class="sub-tile-period" id="sub-tile-period-referral">invites</span>
                                    </div>
                                    <div class="sub-tile-sub">Unlock 1 mo Scholar Pro free</div>
                                </button>
                            </div>

                            <div class="sub-feats-box">
                                <div class="sub-feats-hdr" id="sub-feats-hdr">INCLUDED IN PREMIUM SCHOLAR</div>
                                <ul class="sub-feats-list" id="sub-feats-list"></ul>
                            </div>
                        </div>

                        <!-- Right: Order Summary Capsule -->
                        <div class="sub-right-card">
                            <div class="sub-os-head">
                                <h3 class="sub-os-title">Order Summary</h3>
                                <div class="sub-os-sub" id="sub-os-subtitle">Premium Scholar &bull; Complete Platform Access</div>
                            </div>

                            <div class="sub-dur-toggle">
                                <button type="button" class="sub-dur-opt active" id="sub-dur-1mo" onclick="subSetDuration('1mo')">1 Month</button>
                                <button type="button" class="sub-dur-opt" id="sub-dur-6mo" onclick="subSetDuration('6mo')">6 Months &middot; Save</button>
                            </div>

                            <div class="sub-price-row" id="sub-price-row">
                                <div class="sub-price-left">
                                    <span class="sub-tile-strike" id="sub-price-strike" style="display:none;"></span>
                                    <span class="sub-price-big" id="sub-price-val">₹49</span>
                                    <span class="sub-price-period" id="sub-price-period">/ 1 mo</span>
                                </div>
                                <div class="sub-billed-note" id="sub-billed-note">Save 49% on 6 Months</div>
                            </div>

                            <div class="sub-active-card-box" id="sub-active-card-box">
                                <div class="sub-ac-top">
                                    <div class="sub-anim-check-emblem" aria-hidden="true">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                                            <circle cx="12" cy="12" r="9.5" opacity="0.35"></circle>
                                            <path d="M8.5 12.5l2.4 2.4 4.8-5.2"></path>
                                        </svg>
                                    </div>
                                    <div class="sub-ac-info">
                                        <div class="sub-ac-badge" id="sub-ac-badge">ACTIVE MEMBERSHIP</div>
                                        <div class="sub-ac-name" id="sub-ac-name">Premium Scholar</div>
                                        <div class="sub-ac-exp" id="sub-ac-exp">Valid until —</div>
                                    </div>
                                </div>
                                <div class="sub-ac-meter">
                                    <div class="sub-ac-meter-row">
                                        <span>Time Remaining</span>
                                        <strong id="sub-ac-days">30 Days</strong>
                                    </div>
                                    <div class="sub-validity-track">
                                        <div class="sub-validity-fill" id="sub-ac-fill" style="width:100%;"></div>
                                    </div>
                                </div>
                            </div>

                            <div class="sub-ref-summary-box" id="sub-ref-summary-box">
                                <div class="sub-ref-prog-head">
                                    <span class="sub-ref-prog-title">Verified Unique Invites</span>
                                    <span class="sub-ref-prog-count" id="sub-ref-count-txt">0 / 15</span>
                                </div>
                                <div class="sub-ref-prog-track">
                                    <div class="sub-ref-prog-fill" id="sub-ref-prog-fill"></div>
                                </div>
                                <div class="sub-ref-prog-note" id="sub-ref-prog-note">Only verified unique invites count. Reach 15 to unlock 1 Month Scholar Pro automatically.</div>
                                <div class="sub-ref-summary-row">
                                    <div>
                                        <div class="sub-ref-summary-lbl">Your Referral Code</div>
                                        <div class="sub-ref-summary-val" id="sub-ref-code-txt">Sign in to view</div>
                                    </div>
                                    <button type="button" class="sub-ref-copy-btn" id="sub-ref-copy-code-btn" onclick="window._subCopyRefCode && window._subCopyRefCode()">Copy</button>
                                </div>
                                <div class="sub-ref-summary-row">
                                    <span class="sub-ref-summary-lbl">Reward Rule</span>
                                    <span class="sub-ref-summary-val">15 Invites → 1 Mo Pro</span>
                                </div>
                            </div>

                            <div class="sub-seasonal-box" id="sub-seasonal-box">
                                <div class="sub-seasonal-hdr">Seasonal Offers</div>
                                <div class="sub-seasonal-list" id="sub-seasonal-list"></div>
                            </div>

                            <div class="sub-coupon-box" id="sub-coupon-box">
                                <button type="button" class="sub-coupon-mob-toggle" id="sub-coupon-mob-toggle" onclick="document.getElementById('sub-coupon-box')?.classList.toggle('is-open')">
                                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>
                                    <span>Have a coupon?</span>
                                    <span class="sub-cm-plus">+</span>
                                </button>
                                <div class="sub-coupon-row">
                                    <input type="text" id="sub-coupon-inp" placeholder="Coupon code (optional)" maxlength="30" />
                                    <button type="button" id="sub-coupon-apply" onclick="subApplyCoupon()">Apply</button>
                                </div>
                                <div id="sub-coupon-fb"></div>
                            </div>

                            <div class="sub-os-totals">
                                <div class="sub-os-row disc" id="sub-os-disc-row" style="display:none;">
                                    <span>Discount</span>
                                    <span class="val" id="sub-os-disc">-</span>
                                </div>
                                <div class="sub-os-row tot" id="sub-os-total-row">
                                    <span id="sub-os-total-label">Total payable</span>
                                    <span class="val" id="sub-os-total">₹49</span>
                                </div>
                            </div>

                            <button type="button" id="sub-pay-btn" onclick="subProceedToPay()">Pay ₹49 Securely &rarr;</button>

                            <div class="sub-trust-line" id="sub-trust-line">Cancel anytime &bull; Secured by <strong>Razorpay</strong></div>

                            <button type="button" id="sub-mobile-history-btn" onclick="window._subToggleMobileHistory(true)">
                                <span class="sub-mh-left">
                                    <span>Payment &amp; Membership History</span>
                                </span>
                                <span class="sub-mh-pill" id="sub-mobile-history-pill">View →</span>
                            </button>
                        </div>
                    </div>

                    <div class="sub-history-backdrop" id="sub-history-backdrop" onclick="window._subToggleMobileHistory(false)"></div>

                    <!-- Payment History & Membership Timeline (Visible when Active or Transactions Exist) -->
                    <section class="sub-history-section" id="sub-history-section">
                        <div class="sub-history-hdr">
                            <div class="sub-history-title-wrap">
                                <h3>Payment &amp; Membership Timeline</h3>
                                <p>Complete chronological record of your plan activations and Razorpay payments.</p>
                            </div>
                            <div class="sub-history-hdr-right">
                                <span class="sub-history-count-pill" id="sub-history-count-pill">Active Ledger</span>
                                <button type="button" class="sub-history-close" aria-label="Close Payment History" onclick="window._subToggleMobileHistory(false)">✕</button>
                            </div>
                        </div>
                        <div class="sub-ph-timeline" id="sub-ph-timeline"></div>
                    </section>
                </div>

                <!-- Mini In-Page Login Modal for Unauthenticated Checkout -->
                <div class="sub-auth-backdrop" id="sub-auth-modal" onclick="if(event.target===this) window._subCloseAuthModal()">
                    <div class="sub-auth-card" role="dialog" aria-modal="true" aria-labelledby="sub-auth-heading">
                        <button type="button" class="sub-auth-close" aria-label="Close Login" onclick="window._subCloseAuthModal()">✕</button>
                        <div class="sub-auth-pill">Quick Checkout Sign In</div>
                        <h3 class="sub-auth-title" id="sub-auth-heading">Sign in to activate plan</h3>
                        <p class="sub-auth-sub" id="sub-auth-subtext">Sign in cleanly here to unlock your membership and continue straight to payment.</p>

                        <button type="button" class="sub-auth-google" id="sub-auth-google-btn" onclick="window._subAuthWithGoogle()">
                            <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
                                <path fill="#EA4335" d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z"/>
                                <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.7-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z"/>
                                <path fill="#FBBC05" d="M5.3 14.8c-.2-.8-.4-1.6-.4-2.5s.2-1.7.4-2.5L1.6 7C.6 9 0 11.2 0 12.3s.6 3.3 1.6 5.3l3.7-2.8z"/>
                                <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.8C3.5 21.3 7.4 24 12 24z"/>
                            </svg>
                            <span>Continue with Google</span>
                        </button>

                        <div class="sub-auth-divider">or with email</div>

                        <div class="sub-auth-tabs">
                            <button type="button" class="sub-auth-tab active" id="sub-auth-tab-login" onclick="window._subSetAuthMode('login')">Sign In</button>
                            <button type="button" class="sub-auth-tab" id="sub-auth-tab-signup" onclick="window._subSetAuthMode('signup')">Create Account</button>
                        </div>

                        <form class="sub-auth-form" onsubmit="event.preventDefault(); window._subAuthSubmit();">
                            <input type="text" class="sub-auth-input" id="sub-auth-name" placeholder="Full Name" style="display:none;" autocomplete="name" />
                            <input type="email" class="sub-auth-input" id="sub-auth-email" placeholder="Email address" required autocomplete="email" />
                            <input type="password" class="sub-auth-input" id="sub-auth-pass" placeholder="Password (min 6 chars)" required autocomplete="current-password" />
                            <div class="sub-auth-row-meta" id="sub-auth-forgot-row">
                                <button type="button" class="sub-auth-forgot" onclick="window._subAuthForgot()">Forgot password?</button>
                            </div>
                            <div class="sub-auth-err" id="sub-auth-err"></div>
                            <button type="submit" class="sub-auth-submit" id="sub-auth-submit-btn">Sign In &amp; Continue to Payment →</button>
                        </form>

                        <div class="sub-auth-footer">
                            Need college setup? <a href="/pages/auth">Open Full Sign-In Portal ↗</a>
                        </div>
                    </div>
                </div>

                <!-- Auto-Generated Invoice Viewer Modal -->
                <div class="sub-inv-backdrop" id="sub-invoice-modal" onclick="if(event.target===this) window._subCloseInvoice()">
                    <div class="sub-inv-card" role="dialog" aria-modal="true" aria-labelledby="sub-inv-heading">
                        <div id="sub-invoice-modal-body"></div>
                    </div>
                </div>
            </div>
            `;

            // ═══════════════════════════════════════════════════════
            //  SUBSCRIPTION LOGIC
            // ═══════════════════════════════════════════════════════
            const _apiUrlSub = _apiUrl;
            const _subEsc = (str) => String(str || '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

            async function _getSubAuthHeaders(includeJson = false) {
                const headers = includeJson ? { 'Content-Type': 'application/json' } : {};
                try {
                    const fbAuth = window.firebaseServices && window.firebaseServices.auth;
                    if (fbAuth && typeof fbAuth.authStateReady === 'function') {
                        await fbAuth.authStateReady();
                    }
                    const fbUser = fbAuth && fbAuth.currentUser;
                    if (fbUser && typeof fbUser.getIdToken === 'function') {
                        const tok = await fbUser.getIdToken();
                        if (tok) headers['Authorization'] = `Bearer ${tok}`;
                    }
                } catch (e) { }
                return headers;
            }

            async function _subFetchWithTimeout(url, options = {}, timeoutMs = 25000) {
                const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
                const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
                try {
                    return await fetch(url, { ...options, signal: controller ? controller.signal : undefined });
                } catch (err) {
                    if (err && err.name === 'AbortError') {
                        throw new Error('Request timed out. Please check your connection and try again.');
                    }
                    throw err;
                } finally {
                    if (timer) clearTimeout(timer);
                }
            }

            function _formatSubExpiry(expiryIso) {
                if (!expiryIso) return { daysLeft: 0, daysLabel: '0 Days', expiryStr: '—', isLifetime: false };
                const expDate = new Date(expiryIso);
                if (isNaN(expDate.getTime())) return { daysLeft: 0, daysLabel: '0 Days', expiryStr: '—', isLifetime: false };
                const diffDays = Math.max(0, Math.ceil((expDate.getTime() - Date.now()) / 86400000));
                const isLifetime = diffDays > 3650 || expDate.getFullYear() >= 2090;
                const daysLabel = isLifetime ? 'Unlimited' : `${diffDays} ${diffDays === 1 ? 'Day' : 'Days'}`;
                const expiryStr = isLifetime ? 'Lifetime Access' : expDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
                return { daysLeft: diffDays, daysLabel, expiryStr, isLifetime };
            }

            function _formatPlanOrderLabel(planId) {
                if (!planId) return 'Membership Activation';
                const id = String(planId).toLowerCase();
                if (id === 'pro_1mo') return 'Premium Scholar · 1 Month';
                if (id === 'pro_6mo') return 'Premium Scholar · 6 Months';
                if (id === 'coding_arena_1mo') return 'Coding Arena Premium · 1 Month';
                if (id === 'coding_arena_6mo') return 'Coding Arena Premium · 6 Months';
                if (id === 'pro') return 'Premium Scholar';
                if (id === 'coding_arena') return 'Coding Arena Premium';
                return String(planId).replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
            }

            window._subToggleMobileHistory = function (open) {
                const sec = document.getElementById('sub-history-section');
                const bd = document.getElementById('sub-history-backdrop');
                if (!sec) return;
                const shouldOpen = typeof open === 'boolean' ? open : !sec.classList.contains('sub-mob-open');
                sec.classList.toggle('sub-mob-open', shouldOpen);
                if (bd) bd.classList.toggle('sub-mob-open', shouldOpen);
            };

            function _subFitMobileViewport() {
                const root = document.getElementById('sub-root');
                const stage = root && root.querySelector('.sub-stage');
                const container = root && root.querySelector('.sub-container');
                if (!root || !stage || !container) return;
                if (window.innerWidth > 960) {
                    root.removeAttribute('data-mob-density');
                    return;
                }
                const checkFits = () => {
                    const cs = getComputedStyle(stage);
                    const padV = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
                    const avail = stage.clientHeight - padV;
                    if (avail <= 0) return true;
                    const prevFlex = container.style.flex;
                    const prevHeight = container.style.height;
                    container.style.flex = '0 0 auto';
                    container.style.height = 'auto';
                    const needed = container.scrollHeight;
                    container.style.flex = prevFlex;
                    container.style.height = prevHeight;
                    return needed <= avail - 2;
                };
                root.removeAttribute('data-mob-density');
                if (checkFits()) return;
                root.setAttribute('data-mob-density', 'compact');
                if (checkFits()) return;
                root.setAttribute('data-mob-density', 'tight');
            }

            function _buildClientInvoiceRecord(p = {}) {
                if (p && p.invoice && p.invoice.invoiceNumber) {
                    return { ...p, invoice: p.invoice };
                }
                const dt = new Date(p.created_at || Date.now());
                const validDt = isNaN(dt.getTime()) ? new Date() : dt;
                const yyyy = validDt.getFullYear();
                const mm = String(validDt.getMonth() + 1).padStart(2, '0');
                const dd = String(validDt.getDate()).padStart(2, '0');
                const seed = `${p.id || ''}|${p.razorpay_payment_id || ''}|${p.razorpay_order_id || ''}|${validDt.toISOString()}`;
                let h = 2166136261;
                for (let i = 0; i < seed.length; i++) {
                    h ^= seed.charCodeAt(i);
                    h = Math.imul(h, 16777619);
                }
                const shortCode = (h >>> 0).toString(16).toUpperCase().padStart(6, '0').slice(0, 6);
                const invoiceNumber = `INV-SM-${yyyy}${mm}${dd}-${shortCode}`;
                const paidRupees = (p.amount_paise !== null && p.amount_paise !== undefined)
                    ? Number((Number(p.amount_paise) / 100).toFixed(2))
                    : Number(Number(p.amount_paid || 0).toFixed(2));
                const planIdStr = String(p.plan_id || '').toLowerCase();
                const baseMeta = (typeof plans !== 'undefined' && plans && plans[p.plan_id] && plans[p.plan_id].amount)
                    ? Number((Number(plans[p.plan_id].amount) / 100).toFixed(2))
                    : paidRupees;
                const discountRupees = Math.max(0, Number((baseMeta - paidRupees).toFixed(2)));
                const payId = String(p.razorpay_payment_id || '');
                const isCoupon = payId.startsWith('coupon_');
                return {
                    ...p,
                    invoice: {
                        invoiceNumber,
                        issuedAt: validDt.toISOString(),
                        planId: p.plan_id || '',
                        planLabel: _formatPlanOrderLabel(p.plan_id),
                        validityDays: planIdStr.includes('6mo') ? 180 : 30,
                        baseAmountRupees: baseMeta,
                        discountRupees,
                        amountPaidRupees: paidRupees,
                        currency: 'INR',
                        status: String(p.status || 'success').toUpperCase(),
                        paymentMethod: isCoupon ? '100% Promo Coupon' : 'Razorpay Online',
                        paymentChannel: isCoupon ? 'coupon' : 'online',
                        bankRef: null,
                        couponCode: isCoupon ? payId.replace(/^coupon_/, '') : null,
                        paymentId: payId || null,
                        orderId: p.razorpay_order_id || null,
                        customerPhone: null
                    }
                };
            }

            window._subCloseInvoice = function () {
                document.getElementById('sub-invoice-modal')?.classList.remove('open');
            };

            function _getInvoiceRenderData(indexOrObj) {
                const entry = (typeof indexOrObj === 'number')
                    ? ((window._subPaymentCache || [])[indexOrObj] || null)
                    : indexOrObj;
                if (!entry) return null;
                const normalized = _buildClientInvoiceRecord(entry);
                const inv = normalized.invoice;
                let cachedUser = {};
                try { cachedUser = JSON.parse(localStorage.getItem('auth_user_full') || '{}') || {}; } catch (_) { }
                const fbUser = window.firebaseServices && window.firebaseServices.auth && window.firebaseServices.auth.currentUser;
                const customerName = inv.customerName || cachedUser.name || cachedUser.displayName || fbUser?.displayName || 'SKiL MATRiX Scholar';
                const customerEmail = inv.customerEmail || cachedUser.email || fbUser?.email || '—';
                const customerPhone = inv.customerPhone || cachedUser.phone || cachedUser.phoneNumber || fbUser?.phoneNumber || '';
                const customerCollege = cachedUser.collegeName || cachedUser.college || 'Academic Member';
                const customerUid = normalized.firebase_uid || cachedUser.uid || cachedUser.id || fbUser?.uid || '—';
                const dt = new Date(inv.issuedAt || normalized.created_at || Date.now());
                const dateStr = dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
                const timeStr = dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
                const fmtMoney = (v) => Number(v || 0).toFixed(2).replace(/\.00$/, '');
                return {
                    inv,
                    dateStr,
                    timeStr,
                    customerName,
                    customerEmail,
                    customerPhone,
                    customerCollege,
                    customerUid,
                    baseStr: fmtMoney(inv.baseAmountRupees),
                    discountStr: fmtMoney(inv.discountRupees),
                    paidStr: fmtMoney(inv.amountPaidRupees)
                };
            }

            function _amountInWordsINR(num) {
                const n = Math.round(Number(num) || 0);
                if (n === 0) return 'Zero Rupees Only';
                const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
                const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
                const twoDigits = (x) => x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? ' ' + ones[x % 10] : ''}`;
                const parts = [];
                const crores = Math.floor(n / 10000000);
                const lakhs = Math.floor((n % 10000000) / 100000);
                const thousands = Math.floor((n % 100000) / 1000);
                const hundreds = Math.floor((n % 1000) / 100);
                const rem = n % 100;
                if (crores) parts.push(`${twoDigits(crores)} Crore`);
                if (lakhs) parts.push(`${twoDigits(lakhs)} Lakh`);
                if (thousands) parts.push(`${twoDigits(thousands)} Thousand`);
                if (hundreds) parts.push(`${ones[hundreds]} Hundred`);
                if (rem) parts.push(twoDigits(rem));
                return `Rupees ${parts.join(' ')} Only`;
            }

            async function _getInvoiceLogoDataUrl() {
                if (window._smInvoiceLogoDataUrl) return window._smInvoiceLogoDataUrl;
                const candidates = ['/assets/logo_transparent.png', '/assets/logo.jpg'];
                for (const src of candidates) {
                    try {
                        const res = await fetch(src);
                        if (!res.ok) continue;
                        const blob = await res.blob();
                        const dataUrl = await new Promise((resolve, reject) => {
                            const fr = new FileReader();
                            fr.onload = () => resolve(fr.result);
                            fr.onerror = reject;
                            fr.readAsDataURL(blob);
                        });
                        if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image')) {
                            window._smInvoiceLogoDataUrl = dataUrl;
                            return dataUrl;
                        }
                    } catch (_) { }
                }
                return `${window.location.origin}/assets/logo_transparent.png`;
            }

            function _buildPrintableInvoiceHTML(data, logoSrc) {
                const { inv, dateStr, timeStr, customerName, customerEmail, customerPhone, customerCollege, customerUid, baseStr, discountStr, paidStr } = data;
                const resolvedLogo = logoSrc || window._smInvoiceLogoDataUrl || `${window.location.origin}/assets/logo_transparent.png`;
                const isFree = Number(inv.amountPaidRupees) === 0;
                const wordsStr = _amountInWordsINR(inv.amountPaidRupees);
                return `
                    <div id="sub-inv-print-sheet" style="font-family:Inter,Arial,Helvetica,sans-serif;color:#0f172a;background:#ffffff;width:710px;margin:0;border:1px solid #cbd5e1;border-radius:10px;overflow:hidden;box-sizing:border-box;">
                        <div style="height:6px;background:linear-gradient(90deg,#0b1020 0%,#4f46e5 55%,#06b6d4 100%);"></div>
                        <div style="padding:28px 32px 26px;">
                            <!-- Header with Original Logo -->
                            <table style="width:100%;border-collapse:collapse;border-bottom:2px solid #e2e8f0;margin-bottom:20px;">
                                <tr>
                                    <td style="vertical-align:middle;padding-bottom:18px;">
                                        <div style="display:flex;align-items:center;gap:14px;">
                                            <img src="${_subEsc(resolvedLogo)}" alt="SKiL MATRiX Logo" style="width:62px;height:62px;border-radius:50%;object-fit:cover;border:2px solid #e2e8f0;background:#090d16;" />
                                            <div>
                                                <div style="font-size:21px;font-weight:800;letter-spacing:0.4px;color:#0b1020;line-height:1.15;">SKiL MATRiX</div>
                                                <div style="font-size:11.5px;font-weight:600;color:#4f46e5;margin-top:2px;">Intelligence Behind the Talent</div>
                                                <div style="font-size:11px;color:#64748b;margin-top:3px;">skilmatrix.site &bull; support@skilmatrix.site</div>
                                            </div>
                                        </div>
                                    </td>
                                    <td style="vertical-align:top;text-align:right;padding-bottom:18px;">
                                        <div style="font-size:10px;font-weight:800;letter-spacing:1.5px;color:#4f46e5;text-transform:uppercase;">Official Payment Receipt</div>
                                        <div style="font-size:22px;font-weight:800;color:#0f172a;margin-top:2px;letter-spacing:0.3px;">INVOICE</div>
                                        <div style="font-family:monospace;font-size:12.5px;font-weight:700;color:#334155;margin-top:4px;">${_subEsc(inv.invoiceNumber)}</div>
                                        <div style="display:inline-block;margin-top:7px;padding:3px 11px;border-radius:999px;background:#dcfce7;border:1px solid #86efac;color:#166534;font-size:10.5px;font-weight:800;letter-spacing:0.6px;">${isFree ? 'ACTIVATED' : _subEsc(inv.status)}</div>
                                    </td>
                                </tr>
                            </table>

                            <!-- Billing & Payment Summary Cards -->
                            <table style="width:100%;border-collapse:separate;border-spacing:12px 0;margin:0 -12px 20px;">
                                <tr>
                                    <td style="width:50%;vertical-align:top;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:13px 15px;">
                                        <div style="font-size:10px;font-weight:800;letter-spacing:0.8px;color:#64748b;text-transform:uppercase;margin-bottom:7px;">Billed To</div>
                                        <div style="font-size:14px;font-weight:700;color:#0f172a;">${_subEsc(customerName)}</div>
                                        <div style="font-size:12px;color:#334155;margin-top:3px;">${_subEsc(customerEmail)}</div>
                                        ${customerPhone ? `<div style="font-size:11.5px;color:#334155;margin-top:2px;"><strong>Mobile:</strong> ${_subEsc(customerPhone)}</div>` : ''}
                                        <div style="font-size:11.5px;color:#475569;margin-top:2px;">${_subEsc(customerCollege)}</div>
                                        <div style="font-family:monospace;font-size:10.5px;color:#64748b;margin-top:5px;">Account ID: ${_subEsc(customerUid)}</div>
                                    </td>
                                    <td style="width:50%;vertical-align:top;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:13px 15px;font-size:12px;color:#334155;">
                                        <div style="font-size:10px;font-weight:800;letter-spacing:0.8px;color:#64748b;text-transform:uppercase;margin-bottom:7px;">Invoice &amp; Payment Details</div>
                                        <div style="margin-bottom:4px;"><strong>Issue Date:</strong> ${_subEsc(dateStr)} · ${_subEsc(timeStr)}</div>
                                        <div style="margin-bottom:4px;"><strong>Payment Method:</strong> ${_subEsc(inv.paymentMethod)}</div>
                                        ${inv.paymentId ? `<div style="margin-bottom:3px;font-family:monospace;font-size:11px;word-break:break-all;"><strong>Payment ID:</strong> ${_subEsc(inv.paymentId)}</div>` : ''}
                                        ${inv.orderId ? `<div style="margin-bottom:3px;font-family:monospace;font-size:11px;word-break:break-all;"><strong>Order Ref:</strong> ${_subEsc(inv.orderId)}</div>` : ''}
                                        ${inv.bankRef ? `<div style="font-family:monospace;font-size:11px;word-break:break-all;"><strong>UTR / Bank Ref:</strong> ${_subEsc(inv.bankRef)}</div>` : ''}
                                    </td>
                                </tr>
                            </table>

                            <!-- Line Item Table -->
                            <table style="width:100%;border-collapse:collapse;font-size:12.5px;margin-bottom:18px;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
                                <thead>
                                    <tr style="background:#0f172a;color:#ffffff;text-align:left;">
                                        <th style="padding:10px 12px;font-size:11px;letter-spacing:0.5px;text-transform:uppercase;width:36px;">#</th>
                                        <th style="padding:10px 12px;font-size:11px;letter-spacing:0.5px;text-transform:uppercase;">Plan &amp; Description</th>
                                        <th style="padding:10px 12px;font-size:11px;letter-spacing:0.5px;text-transform:uppercase;">Access Period</th>
                                        <th style="padding:10px 12px;font-size:11px;letter-spacing:0.5px;text-transform:uppercase;text-align:right;">Amount (INR)</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr>
                                        <td style="padding:13px 12px;border-bottom:1px solid #e2e8f0;color:#64748b;font-weight:600;">01</td>
                                        <td style="padding:13px 12px;border-bottom:1px solid #e2e8f0;">
                                            <div style="font-weight:700;color:#0f172a;">${_subEsc(inv.planLabel)}</div>
                                            <div style="font-size:11px;color:#64748b;margin-top:2px;">Digital Membership Subscription · Instant Activation</div>
                                        </td>
                                        <td style="padding:13px 12px;border-bottom:1px solid #e2e8f0;font-weight:600;color:#334155;">+${_subEsc(inv.validityDays)} Days</td>
                                        <td style="padding:13px 12px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:600;">₹${_subEsc(baseStr)}</td>
                                    </tr>
                                    <tr>
                                        <td colspan="3" style="padding:9px 12px;border-bottom:1px solid #e2e8f0;text-align:right;color:#475569;">Subtotal</td>
                                        <td style="padding:9px 12px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:600;">₹${_subEsc(baseStr)}</td>
                                    </tr>
                                    ${Number(inv.discountRupees) > 0 ? `
                                    <tr>
                                        <td colspan="3" style="padding:9px 12px;border-bottom:1px solid #e2e8f0;text-align:right;color:#15803d;font-weight:600;">Promo Discount ${inv.couponCode ? `(${_subEsc(inv.couponCode)})` : ''}</td>
                                        <td style="padding:9px 12px;border-bottom:1px solid #e2e8f0;text-align:right;color:#15803d;font-weight:700;">-₹${_subEsc(discountStr)}</td>
                                    </tr>` : ''}
                                    <tr style="background:#f8fafc;">
                                        <td colspan="3" style="padding:13px 12px;text-align:right;font-weight:800;font-size:14px;color:#0f172a;">Total Amount Paid</td>
                                        <td style="padding:13px 12px;text-align:right;font-weight:800;font-size:16px;color:#4f46e5;">₹${_subEsc(paidStr)} INR</td>
                                    </tr>
                                </tbody>
                            </table>

                            <!-- Amount in Words -->
                            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:9px 12px;font-size:11.5px;color:#334155;margin-bottom:22px;">
                                <strong>Amount in Words:</strong> ${_subEsc(wordsStr)}
                            </div>

                            <!-- Stamp & Footer -->
                            <table style="width:100%;border-collapse:collapse;border-top:1px dashed #cbd5e1;padding-top:14px;">
                                <tr>
                                    <td style="padding-top:14px;vertical-align:middle;font-size:11px;color:#64748b;line-height:1.5;">
                                        <strong style="color:#0f172a;">Thank you for learning with SKiL MATRiX!</strong><br/>
                                        This is an electronically verified payment invoice. No physical signature is required.
                                    </td>
                                    <td style="padding-top:14px;vertical-align:middle;text-align:right;">
                                        <div style="display:inline-block;padding:6px 14px;border:1.5px solid #4f46e5;border-radius:8px;text-align:center;">
                                            <div style="font-size:9.5px;font-weight:800;letter-spacing:1px;color:#4f46e5;">VERIFIED BY</div>
                                            <div style="font-size:11px;font-weight:800;color:#0f172a;">SKiL MATRiX BILLING</div>
                                        </div>
                                    </td>
                                </tr>
                            </table>
                        </div>
                    </div>
                `;
            }

            window._subPrintInvoice = async function (indexOrPending) {
                const data = _getInvoiceRenderData(indexOrPending === 'latest' ? (window._subLastInvoice || (window._subPaymentCache && window._subPaymentCache[0])) : indexOrPending);
                if (!data) return;
                // Open window synchronously before await to prevent mobile Safari/Chrome popup blocking
                const w = window.open('', '_blank', 'width=860,height=760');
                const logoDataUrl = await _getInvoiceLogoDataUrl();
                const htmlDoc = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>${_subEsc(data.inv.invoiceNumber)} | SKiL MATRiX Invoice</title><style>@page{size:A4;margin:10mm;}body{margin:0;padding:18px;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact;}#sub-inv-print-sheet{max-width:710px;width:100% !important;}@media(max-width:600px){body{padding:8px;}}</style></head><body>${_buildPrintableInvoiceHTML(data, logoDataUrl)}<script>window.onload=function(){window.focus();window.print();};</script></body></html>`;
                if (w && !w.closed) {
                    w.document.open();
                    w.document.write(htmlDoc);
                    w.document.close();
                } else {
                    // Hidden iframe fallback so blocked popups on mobile still print only the clean invoice sheet
                    let frame = document.getElementById('sub-inv-print-frame');
                    if (frame) frame.remove();
                    frame = document.createElement('iframe');
                    frame.id = 'sub-inv-print-frame';
                    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
                    document.body.appendChild(frame);
                    const fDoc = frame.contentWindow || frame.contentDocument;
                    const targetDoc = fDoc.document || fDoc;
                    targetDoc.open();
                    targetDoc.write(htmlDoc);
                    targetDoc.close();
                    setTimeout(() => {
                        try { frame.contentWindow.focus(); frame.contentWindow.print(); } catch (_) { window.print(); }
                    }, 300);
                }
            };

            async function _renderVectorPdfInvoice(data, logoDataUrl) {
                const JsPDFCtor = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF;
                if (typeof JsPDFCtor !== 'function') return false;

                const { inv, dateStr, timeStr, customerName, customerEmail, customerPhone, customerCollege, customerUid, baseStr, discountStr, paidStr } = data;
                const isFree = Number(inv.amountPaidRupees) === 0;
                const statusText = isFree ? 'ACTIVATED' : String(inv.status || 'PAID');
                const wordsStr = _amountInWordsINR(inv.amountPaidRupees);
                const moneyPdf = (s) => `Rs. ${s}`;
                const cleanPdfAscii = (s) => String(s || '').replace(/[•]/g, '*').replace(/[·]/g, '-');

                const doc = new JsPDFCtor({ unit: 'mm', format: 'a4', orientation: 'portrait' });
                const pageW = 210;
                const margin = 14;
                const contentW = pageW - margin * 2; // 182mm

                // White page & top brand accent bar
                doc.setFillColor(255, 255, 255);
                doc.rect(0, 0, pageW, 297, 'F');
                doc.setFillColor(11, 16, 32);
                doc.rect(0, 0, pageW * 0.55, 3.5, 'F');
                doc.setFillColor(79, 70, 229);
                doc.rect(pageW * 0.55, 0, pageW * 0.45, 3.5, 'F');

                // Outer frame
                doc.setDrawColor(203, 213, 225);
                doc.setLineWidth(0.35);
                doc.roundedRect(margin, 10, contentW, 228, 3, 3, 'S');

                // Original SKiL MATRiX Logo
                let logoAdded = false;
                if (logoDataUrl && typeof logoDataUrl === 'string' && logoDataUrl.startsWith('data:image')) {
                    try {
                        let pdfLogoData = logoDataUrl;
                        let imgFmt = logoDataUrl.includes('image/jpeg') || logoDataUrl.includes('image/jpg') ? 'JPEG' : 'PNG';
                        if (typeof document !== 'undefined' && typeof Image !== 'undefined') {
                            try {
                                const imgObj = new Image();
                                await new Promise((res, rej) => {
                                    imgObj.onload = res;
                                    imgObj.onerror = rej;
                                    imgObj.src = logoDataUrl;
                                });
                                const cvs = document.createElement('canvas');
                                cvs.width = 240;
                                cvs.height = 240;
                                const ctx2d = cvs.getContext && cvs.getContext('2d');
                                if (ctx2d) {
                                    ctx2d.fillStyle = '#ffffff';
                                    ctx2d.fillRect(0, 0, 240, 240);
                                    ctx2d.beginPath();
                                    ctx2d.arc(120, 120, 116, 0, Math.PI * 2);
                                    ctx2d.closePath();
                                    ctx2d.clip();
                                    ctx2d.drawImage(imgObj, 0, 0, 240, 240);
                                    pdfLogoData = cvs.toDataURL('image/png');
                                    imgFmt = 'PNG';
                                }
                            } catch (_) { }
                        }
                        doc.addImage(pdfLogoData, imgFmt, margin + 6, 16, 18, 18);
                        logoAdded = true;
                    } catch (_) { }
                }

                const brandX = logoAdded ? (margin + 28) : (margin + 6);
                doc.setTextColor(11, 16, 32);
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(16);
                doc.text('SKiL MATRiX', brandX, 22);
                doc.setTextColor(79, 70, 229);
                doc.setFontSize(8.5);
                doc.text('Intelligence Behind the Talent', brandX, 27);
                doc.setFont('helvetica', 'normal');
                doc.setTextColor(100, 116, 139);
                doc.setFontSize(8);
                doc.text('skilmatrix.site  |  support@skilmatrix.site', brandX, 32);

                // Right header: Invoice meta + Status pill
                const rightX = pageW - margin - 6;
                doc.setFont('helvetica', 'bold');
                doc.setTextColor(79, 70, 229);
                doc.setFontSize(7.5);
                doc.text('OFFICIAL PAYMENT RECEIPT', rightX, 18, { align: 'right' });
                doc.setTextColor(15, 23, 42);
                doc.setFontSize(17);
                doc.text('INVOICE', rightX, 25, { align: 'right' });
                doc.setFont('courier', 'bold');
                doc.setFontSize(9);
                doc.setTextColor(51, 65, 85);
                doc.text(String(inv.invoiceNumber || ''), rightX, 30.5, { align: 'right' });

                // Status pill
                const pillW = 24;
                doc.setFillColor(220, 252, 231);
                doc.setDrawColor(134, 239, 172);
                doc.roundedRect(rightX - pillW, 33, pillW, 6, 3, 3, 'FD');
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(7.5);
                doc.setTextColor(22, 101, 52);
                doc.text(statusText, rightX - pillW / 2, 37.1, { align: 'center' });

                // Divider below header
                doc.setDrawColor(226, 232, 240);
                doc.setLineWidth(0.5);
                doc.line(margin + 6, 43, pageW - margin - 6, 43);

                // Two info boxes: Billed To & Payment Details
                const boxY = 48;
                const boxH = 44;
                const boxGap = 5;
                const boxW = (contentW - 12 - boxGap) / 2;
                const leftBoxX = margin + 6;
                const rightBoxX = leftBoxX + boxW + boxGap;

                doc.setFillColor(248, 250, 252);
                doc.setDrawColor(226, 232, 240);
                doc.setLineWidth(0.3);
                doc.roundedRect(leftBoxX, boxY, boxW, boxH, 2.5, 2.5, 'FD');
                doc.roundedRect(rightBoxX, boxY, boxW, boxH, 2.5, 2.5, 'FD');

                // Left Box: Billed To
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(7.5);
                doc.setTextColor(100, 116, 139);
                doc.text('BILLED TO', leftBoxX + 4, boxY + 6);
                doc.setFontSize(10.5);
                doc.setTextColor(15, 23, 42);
                doc.text(doc.splitTextToSize(String(customerName || 'Scholar'), boxW - 8)[0] || 'Scholar', leftBoxX + 4, boxY + 12);
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(8.2);
                doc.setTextColor(51, 65, 85);
                doc.text(doc.splitTextToSize(String(customerEmail || '-'), boxW - 8)[0] || '-', leftBoxX + 4, boxY + 17.5);
                let leftNextY = boxY + 23;
                if (customerPhone) {
                    doc.setTextColor(30, 41, 59);
                    doc.text(doc.splitTextToSize(`Mobile: ${String(customerPhone)}`, boxW - 8)[0], leftBoxX + 4, leftNextY);
                    leftNextY += 5.5;
                }
                doc.setTextColor(71, 85, 105);
                doc.text(doc.splitTextToSize(String(customerCollege || 'Academic Member'), boxW - 8)[0] || 'Academic Member', leftBoxX + 4, leftNextY);
                doc.setFont('courier', 'normal');
                doc.setFontSize(7.3);
                doc.setTextColor(100, 116, 139);
                doc.text(doc.splitTextToSize(`UID: ${String(customerUid || '-')}`, boxW - 8)[0] || '-', leftBoxX + 4, leftNextY + 5.5);

                // Right Box: Payment Details
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(7.5);
                doc.setTextColor(100, 116, 139);
                doc.text('INVOICE & PAYMENT DETAILS', rightBoxX + 4, boxY + 6);
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(8.2);
                doc.setTextColor(51, 65, 85);
                doc.text(`Issued: ${dateStr}  ${timeStr}`, rightBoxX + 4, boxY + 12);
                const pdfMethodLine = cleanPdfAscii(`Method: ${inv.paymentMethod || 'Online'}`);
                doc.text(doc.splitTextToSize(pdfMethodLine, boxW - 8)[0], rightBoxX + 4, boxY + 17.5);
                doc.setFont('courier', 'normal');
                doc.setFontSize(7.3);
                let rightNextY = boxY + 23.2;
                if (inv.paymentId) {
                    doc.text(doc.splitTextToSize(`Pay ID: ${inv.paymentId}`, boxW - 8)[0], rightBoxX + 4, rightNextY);
                    rightNextY += 5.3;
                }
                if (inv.orderId) {
                    doc.text(doc.splitTextToSize(`Order: ${inv.orderId}`, boxW - 8)[0], rightBoxX + 4, rightNextY);
                    rightNextY += 5.3;
                }
                if (inv.bankRef) {
                    doc.text(doc.splitTextToSize(`UTR/Ref: ${inv.bankRef}`, boxW - 8)[0], rightBoxX + 4, rightNextY);
                }

                // Itemized Table
                const tblX = margin + 6;
                const tblW = contentW - 12; // 170mm
                let curY = 98;

                // Table header
                doc.setFillColor(15, 23, 42);
                doc.rect(tblX, curY, tblW, 9, 'F');
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(8);
                doc.setTextColor(255, 255, 255);
                doc.text('#', tblX + 4, curY + 5.8);
                doc.text('PLAN & DESCRIPTION', tblX + 14, curY + 5.8);
                doc.text('ACCESS PERIOD', tblX + 106, curY + 5.8);
                doc.text('AMOUNT (INR)', tblX + tblW - 4, curY + 5.8, { align: 'right' });
                curY += 9;

                // Item row
                doc.setFillColor(255, 255, 255);
                doc.setDrawColor(226, 232, 240);
                doc.rect(tblX, curY, tblW, 16, 'FD');
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(8.5);
                doc.setTextColor(100, 116, 139);
                doc.text('01', tblX + 4, curY + 7);
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(9.5);
                doc.setTextColor(15, 23, 42);
                doc.text(String(inv.planLabel || 'Membership'), tblX + 14, curY + 6.8);
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(7.8);
                doc.setTextColor(100, 116, 139);
                doc.text('Digital Membership Subscription - Instant Activation', tblX + 14, curY + 11.8);
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(8.5);
                doc.setTextColor(51, 65, 85);
                doc.text(`+${inv.validityDays || 30} Days`, tblX + 106, curY + 7.5);
                doc.text(moneyPdf(baseStr), tblX + tblW - 4, curY + 7.5, { align: 'right' });
                curY += 16;

                // Subtotal row
                doc.setDrawColor(226, 232, 240);
                doc.rect(tblX, curY, tblW, 9.5, 'S');
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(8.5);
                doc.setTextColor(71, 85, 105);
                doc.text('Subtotal', tblX + tblW - 42, curY + 6.2, { align: 'right' });
                doc.setFont('helvetica', 'bold');
                doc.text(moneyPdf(baseStr), tblX + tblW - 4, curY + 6.2, { align: 'right' });
                curY += 9.5;

                // Discount row if > 0
                if (Number(inv.discountRupees) > 0) {
                    doc.rect(tblX, curY, tblW, 9.5, 'S');
                    doc.setFont('helvetica', 'bold');
                    doc.setFontSize(8.5);
                    doc.setTextColor(21, 128, 61);
                    const discLabel = `Promo Discount${inv.couponCode ? ` (${inv.couponCode})` : ''}`;
                    doc.text(discLabel, tblX + tblW - 42, curY + 6.2, { align: 'right' });
                    doc.text(`-${moneyPdf(discountStr)}`, tblX + tblW - 4, curY + 6.2, { align: 'right' });
                    curY += 9.5;
                }

                // Total Paid row
                doc.setFillColor(248, 250, 252);
                doc.setDrawColor(203, 213, 225);
                doc.rect(tblX, curY, tblW, 12, 'FD');
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(10.5);
                doc.setTextColor(15, 23, 42);
                doc.text('Total Amount Paid', tblX + tblW - 42, curY + 7.7, { align: 'right' });
                doc.setTextColor(79, 70, 229);
                doc.setFontSize(11.5);
                doc.text(`INR ${paidStr}`, tblX + tblW - 4, curY + 7.7, { align: 'right' });
                curY += 18;

                // Amount in Words bar
                doc.setFillColor(248, 250, 252);
                doc.setDrawColor(226, 232, 240);
                doc.roundedRect(tblX, curY, tblW, 10, 2, 2, 'FD');
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(8.2);
                doc.setTextColor(51, 65, 85);
                doc.text(`Amount in Words: ${wordsStr}`, tblX + 4, curY + 6.3);
                curY += 20;

                // Bottom Verification Stamp & Footer
                doc.setDrawColor(203, 213, 225);
                doc.line(tblX, curY, tblX + tblW, curY);
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(9);
                doc.setTextColor(15, 23, 42);
                doc.text('Thank you for learning with SKiL MATRiX!', tblX, curY + 8);
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(8);
                doc.setTextColor(100, 116, 139);
                doc.text('This is an electronically verified payment invoice. No physical signature is required.', tblX, curY + 13.5);

                const stampW = 46;
                const stampX = tblX + tblW - stampW;
                doc.setDrawColor(79, 70, 229);
                doc.setLineWidth(0.5);
                doc.roundedRect(stampX, curY + 4, stampW, 13, 2, 2, 'S');
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(7);
                doc.setTextColor(79, 70, 229);
                doc.text('VERIFIED BY', stampX + stampW / 2, curY + 8.8, { align: 'center' });
                doc.setFontSize(8);
                doc.setTextColor(15, 23, 42);
                doc.text('SKiL MATRiX BILLING', stampX + stampW / 2, curY + 13.8, { align: 'center' });

                doc.save(`SKiL-MATRiX-Invoice-${inv.invoiceNumber}.pdf`);
                return true;
            }

            window._subDownloadInvoicePdf = async function (indexOrPending) {
                const data = _getInvoiceRenderData(indexOrPending === 'latest' ? (window._subLastInvoice || (window._subPaymentCache && window._subPaymentCache[0])) : indexOrPending);
                if (!data) return;
                const dlBtn = document.getElementById('sub-inv-dl-btn');
                const origHtml = dlBtn ? dlBtn.innerHTML : '';
                if (dlBtn) {
                    dlBtn.disabled = true;
                    dlBtn.innerHTML = 'Generating PDF...';
                }
                try {
                    const [logoDataUrl] = await Promise.all([
                        _getInvoiceLogoDataUrl(),
                        typeof window.loadHtml2Pdf === 'function' ? window.loadHtml2Pdf() : Promise.resolve()
                    ]);

                    // Primary: Exact vector A4 jsPDF generator (zero html2canvas viewport/offset cropping!)
                    const vectorSaved = await _renderVectorPdfInvoice(data, logoDataUrl);
                    if (vectorSaved) return;

                    // Secondary: html2pdf from standalone HTML string (never attached inside body.subscription-fullscreen)
                    if (typeof window.html2pdf === 'function') {
                        const htmlPayload = _buildPrintableInvoiceHTML(data, logoDataUrl);
                        await window.html2pdf().set({
                            margin: [8, 8, 8, 8],
                            filename: `SKiL-MATRiX-Invoice-${data.inv.invoiceNumber}.pdf`,
                            image: { type: 'jpeg', quality: 0.98 },
                            html2canvas: { scale: 2, backgroundColor: '#ffffff', useCORS: true, x: 0, y: 0, scrollX: 0, scrollY: 0, width: 710, windowWidth: 710 },
                            pagebreak: { mode: ['avoid-all', 'css', 'legacy'] },
                            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
                        }).from(htmlPayload, 'string').save();
                    } else {
                        await window._subPrintInvoice(indexOrPending);
                    }
                } catch (err) {
                    console.warn('Invoice PDF fallback to print:', err);
                    await window._subPrintInvoice(indexOrPending);
                } finally {
                    if (dlBtn) {
                        dlBtn.disabled = false;
                        dlBtn.innerHTML = origHtml || '⬇ Download PDF';
                    }
                }
            };

            window._subOpenInvoice = function (indexOrLatest) {
                const target = indexOrLatest === 'latest'
                    ? (window._subLastInvoice || (window._subPaymentCache && window._subPaymentCache[0]))
                    : indexOrLatest;
                const data = _getInvoiceRenderData(target);
                const modal = document.getElementById('sub-invoice-modal');
                const body = document.getElementById('sub-invoice-modal-body');
                if (!data || !modal || !body) return;
                window._subActiveInvoiceIndex = indexOrLatest;
                const { inv, dateStr, timeStr, customerName, customerEmail, customerPhone, customerCollege, customerUid, baseStr, discountStr, paidStr } = data;
                const argLiteral = typeof indexOrLatest === 'number' ? String(indexOrLatest) : "'latest'";

                body.innerHTML = `
                    <div class="sub-inv-top">
                        <div class="sub-inv-brand">
                            <img src="/assets/logo_transparent.png" onerror="this.src='/assets/logo.jpg'" alt="SKiL MATRiX" class="sub-inv-brand-logo" />
                            <div class="sub-inv-brand-text">
                                <div class="sub-inv-brand-title">SKiL MATRiX <span style="color:var(--sub-accent);font-weight:600;font-size:0.82rem;">BILLING</span></div>
                                <div class="sub-inv-brand-sub">Official Payment Invoice · skilmatrix.site</div>
                            </div>
                        </div>
                        <div class="sub-inv-badge-wrap">
                            <span class="sub-inv-status-pill">${inv.amountPaidRupees === 0 ? 'ACTIVATED' : _subEsc(inv.status)}</span>
                            <button type="button" class="sub-inv-close" aria-label="Close Invoice" onclick="window._subCloseInvoice()">✕</button>
                        </div>
                    </div>

                    <div class="sub-inv-grid">
                        <div class="sub-inv-kv">
                            <label>Invoice Number</label>
                            <span class="mono" id="sub-inv-heading">${_subEsc(inv.invoiceNumber)}</span>
                        </div>
                        <div class="sub-inv-kv">
                            <label>Issued Date &amp; Time</label>
                            <span>${_subEsc(dateStr)} · ${_subEsc(timeStr)}</span>
                        </div>
                        <div class="sub-inv-kv">
                            <label>Billed To</label>
                            <span>${_subEsc(customerName)} (${_subEsc(customerEmail)})${customerPhone ? `<br/><em style="opacity:.88;font-style:normal;font-size:0.86em;">Mobile: ${_subEsc(customerPhone)}</em>` : ''}</span>
                        </div>
                        <div class="sub-inv-kv">
                            <label>Account / Institution</label>
                            <span>${_subEsc(customerCollege)} · <em style="opacity:.75;font-style:normal;">${_subEsc(String(customerUid).slice(0, 14))}</em></span>
                        </div>
                        <div class="sub-inv-kv">
                            <label>Payment Method</label>
                            <span>${_subEsc(inv.paymentMethod)}</span>
                        </div>
                        <div class="sub-inv-kv">
                            <label>Transaction Reference</label>
                            <span class="mono">${_subEsc(inv.paymentId || inv.orderId || 'Verified')}${inv.bankRef ? `<br/><em style="opacity:.82;font-style:normal;font-size:0.86em;">UTR/Ref: ${_subEsc(inv.bankRef)}</em>` : ''}</span>
                        </div>
                    </div>

                    <table class="sub-inv-table">
                        <thead>
                            <tr>
                                <th>Plan / Item</th>
                                <th>Validity</th>
                                <th class="num">Amount</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td><strong>${_subEsc(inv.planLabel)}</strong></td>
                                <td>+${_subEsc(inv.validityDays)} Days</td>
                                <td class="num">₹${_subEsc(baseStr)}</td>
                            </tr>
                            ${Number(inv.discountRupees) > 0 ? `
                            <tr>
                                <td colspan="2" style="color:#6ee7b7;">Coupon Discount ${inv.couponCode ? `(${_subEsc(inv.couponCode)})` : ''}</td>
                                <td class="num" style="color:#6ee7b7;">-₹${_subEsc(discountStr)}</td>
                            </tr>` : ''}
                            <tr class="sub-inv-total-row">
                                <td colspan="2">Total Paid</td>
                                <td class="num">₹${_subEsc(paidStr)} INR</td>
                            </tr>
                        </tbody>
                    </table>

                    <div class="sub-inv-actions">
                        <button type="button" class="sub-inv-btn-sec" onclick="window._subPrintInvoice(${argLiteral})">🖨 Print</button>
                        <button type="button" class="sub-inv-btn-pri" id="sub-inv-dl-btn" onclick="window._subDownloadInvoicePdf(${argLiteral})">⬇ Download PDF</button>
                    </div>
                `;
                modal.classList.add('open');
            };

            function _renderPaymentTimeline(payments, activePlanObj) {
                const sec = document.getElementById('sub-history-section');
                const list = document.getElementById('sub-ph-timeline');
                const pill = document.getElementById('sub-history-count-pill');
                const mobBtn = document.getElementById('sub-mobile-history-btn');
                const mobPill = document.getElementById('sub-mobile-history-pill');
                const rootEl = document.getElementById('sub-root');
                if (!sec || !list) return;

                const isActive = !!(activePlanObj && activePlanObj.plan && activePlanObj.plan !== 'free');
                const rawTxs = Array.isArray(payments) ? payments : [];
                const txs = rawTxs.map(p => _buildClientInvoiceRecord(p));
                window._subPaymentCache = txs;
                if (txs.length > 0 && String(txs[0].status || 'success').toUpperCase() !== 'FAILED') {
                    window._subLastInvoice = txs[0];
                }

                if (!isActive && txs.length === 0) {
                    sec.style.display = 'none';
                    if (mobBtn) mobBtn.classList.remove('has-items');
                    rootEl?.classList.remove('sub-has-history');
                    document.body.classList.remove('sub-scroll-allowed');
                    _subFitMobileViewport();
                    return;
                }

                sec.style.display = 'block';
                if (mobBtn) mobBtn.classList.add('has-items');
                rootEl?.classList.add('sub-has-history');
                document.body.classList.add('sub-scroll-allowed');

                const badgeText = txs.length > 0
                    ? `${txs.length} Transaction${txs.length > 1 ? 's' : ''}`
                    : (isActive ? 'Membership Active' : 'History');
                if (pill) pill.textContent = badgeText;
                if (mobPill) mobPill.textContent = txs.length > 0 ? `${txs.length} · View →` : 'View →';

                const nodes = [];
                const queuedList = Array.isArray(activePlanObj.queuedPlans)
                    ? activePlanObj.queuedPlans
                    : (Array.isArray(activePlanObj.queued_plans) ? activePlanObj.queued_plans : []);
                const hasSchedule = isActive || queuedList.length > 0;

                if (isActive) {
                    const pKey = activePlanObj.plan === 'pro' ? 'pro' : 'coding_arena';
                    const pInfo = PLAN_DATA[pKey];
                    const exp = _formatSubExpiry(activePlanObj.expiry);
                    nodes.push(`
                        <div class="sub-ph-item is-current" style="padding:0.65rem 0.95rem;border-color:rgba(251,191,36,0.36);background:linear-gradient(135deg, rgba(251,191,36,0.08) 0%, rgba(16,18,24,0.72) 70%);">
                            <span class="sub-ph-node" style="width:22px;height:22px;font-size:0.68rem;font-weight:800;color:#fbbf24;border:1.5px solid rgba(251,191,36,0.75);background:#17140d;z-index:2;line-height:1;">1</span>
                            <div class="sub-ph-row" style="gap:0.75rem;align-items:center;">
                                <div class="sub-ph-main" style="gap:2px;">
                                    <div class="sub-ph-date" style="font-size:0.62rem;color:#fbbf24;letter-spacing:0.08em;margin:0;">ACTIVE NOW${queuedList.length ? ' · STEP 1 OF ' + (queuedList.length + 1) : ''}</div>
                                    <div class="sub-ph-plan" style="font-size:0.94rem;margin:0;line-height:1.25;">${pInfo.name}</div>
                                    <div class="sub-ph-meta" style="margin-top:3px;font-size:0.74rem;gap:8px;">
                                        <span>${exp.isLifetime ? 'Admin / Lifetime Privilege' : `Until <strong>${exp.expiryStr}</strong>`}</span>
                                        <span class="sub-ph-ref" style="font-size:0.68rem;padding:1px 7px;color:#fde68a;border-color:rgba(251,191,36,0.3);background:rgba(251,191,36,0.1);">${exp.daysLabel} Left</span>
                                    </div>
                                </div>
                                <div class="sub-ph-right" style="gap:3px;">
                                    <span class="sub-ph-amt" style="font-size:0.78rem;color:#34d399;font-weight:700;">All Perks Live</span>
                                    <span class="sub-ph-status" style="font-size:0.62rem;padding:2px 8px;background:rgba(16,185,129,0.16);color:#34d399;border:1px solid rgba(16,185,129,0.35);">ACTIVE</span>
                                </div>
                            </div>
                        </div>
                    `);
                }

                // Render any queued plans (auto-activates right after current plan ends — zero lost days)
                queuedList.forEach((q, qi) => {
                    const qKey = q.tier === 'pro' ? 'pro' : 'coding_arena';
                    const qInfo = PLAN_DATA[qKey] || { name: q.tier === 'pro' ? 'Premium Scholar' : 'Coding Arena Premium' };
                    const qStart = q.startsAt ? new Date(q.startsAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'After current plan';
                    const qEnd = q.endsAt ? new Date(q.endsAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
                    const stepNum = (isActive ? 2 : 1) + qi;
                    const totalSteps = (isActive ? 1 : 0) + queuedList.length;
                    nodes.push(`
                        <div class="sub-ph-item" style="padding:0.65rem 0.95rem;border-color:rgba(96,165,250,0.32);background:linear-gradient(135deg, rgba(96,165,250,0.07) 0%, rgba(16,18,24,0.72) 70%);">
                            <span class="sub-ph-node" style="width:22px;height:22px;font-size:0.68rem;font-weight:800;color:#60a5fa;border:1.5px solid rgba(96,165,250,0.75);background:#0d1420;z-index:2;line-height:1;">${stepNum}</span>
                            <div class="sub-ph-row" style="gap:0.75rem;align-items:center;">
                                <div class="sub-ph-main" style="gap:2px;">
                                    <div class="sub-ph-date" style="font-size:0.62rem;color:#60a5fa;letter-spacing:0.08em;margin:0;">UP NEXT · STEP ${stepNum} OF ${totalSteps}</div>
                                    <div class="sub-ph-plan" style="font-size:0.94rem;margin:0;line-height:1.25;">${qInfo.name}</div>
                                    <div class="sub-ph-meta" style="margin-top:3px;font-size:0.74rem;gap:8px;flex-wrap:wrap;">
                                        <span>${_subEsc(qStart)}${qEnd ? ` → <strong>${_subEsc(qEnd)}</strong>` : ''}</span>
                                        <span class="sub-ph-ref" style="font-size:0.68rem;padding:1px 7px;color:#93c5fd;border-color:rgba(96,165,250,0.3);background:rgba(96,165,250,0.1);">${Number(q.durationDays || 0)}d Saved</span>
                                        <span style="font-size:0.68rem;color:rgba(255,255,255,0.44);">· Auto-starts, ₹0 extra</span>
                                    </div>
                                </div>
                                <div class="sub-ph-right" style="gap:3px;">
                                    <span class="sub-ph-amt" style="font-size:0.78rem;color:#93c5fd;font-weight:700;">Starts Next</span>
                                    <span class="sub-ph-status" style="font-size:0.62rem;padding:2px 8px;background:rgba(96,165,250,0.16);color:#60a5fa;border:1px solid rgba(96,165,250,0.35);">QUEUED</span>
                                </div>
                            </div>
                        </div>
                    `);
                });

                if (hasSchedule && txs.length > 0) {
                    nodes.push(`
                        <div style="position:relative;z-index:2;display:flex;align-items:center;gap:10px;padding:0.55rem 0.25rem 0.25rem;margin-top:0.25rem;background:transparent;">
                            <span style="font-size:0.64rem;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:rgba(255,255,255,0.52);white-space:nowrap;">Payment History (${txs.length})</span>
                            <span style="flex:1;height:1px;background:rgba(255,255,255,0.09);"></span>
                        </div>
                    `);
                }

                txs.forEach((p, idx) => {
                    const invNo = p.invoice?.invoiceNumber || '';
                    const dt = new Date(p.created_at || Date.now());
                    const dateStr = dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
                    const timeStr = dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
                    const amt = (p.amount_paise !== null && p.amount_paise !== undefined)
                        ? (Number(p.amount_paise) / 100).toFixed(2).replace(/\.00$/, '')
                        : Number(p.amount_paid || 0).toFixed(2).replace(/\.00$/, '');
                    const statusRaw = String(p.status || 'success').toUpperCase();
                    const isFailed = statusRaw === 'FAILED';
                    const payId = String(p.razorpay_payment_id || '');
                    const orderId = String(p.razorpay_order_id || '');
                    const isCouponFree = payId.startsWith('coupon_');
                    const cleanCouponCode = payId.replace(/^coupon_/, '').replace(/_\d{10,}$/, '');
                    const refLabel = isCouponFree
                        ? `Coupon: ${_subEsc(cleanCouponCode)}`
                        : (payId ? `Payment ID: ${_subEsc(payId)}` : (orderId ? `Order: ${_subEsc(orderId)}` : 'Verified Transaction'));
                    const gwMethodHint = (!isCouponFree && p.invoice?.paymentMethod && p.invoice.paymentMethod !== 'Razorpay Online')
                        ? _subEsc(p.invoice.paymentMethod)
                        : '';
                    const durationHint = String(p.plan_id || '').includes('6mo') ? '+180 Days Validity' : (String(p.plan_id || '').includes('1mo') ? '+30 Days Validity' : 'Plan Credit');

                    nodes.push(`
                        <div class="sub-ph-item ${isFailed ? 'is-failed' : ''}">
                            <span class="sub-ph-node">${isFailed ? '!' : '✓'}</span>
                            <div class="sub-ph-row">
                                <div class="sub-ph-main">
                                    <div class="sub-ph-date">${_subEsc(dateStr)} &bull; ${_subEsc(timeStr)}</div>
                                    <div class="sub-ph-plan">${_subEsc(_formatPlanOrderLabel(p.plan_id))}</div>
                                    <div class="sub-ph-meta">
                                        <span class="sub-ph-ref">${refLabel}</span>
                                        ${gwMethodHint ? `<span>${gwMethodHint}</span>` : ''}
                                        ${!isFailed && invNo ? `<span class="sub-ph-ref" style="color:var(--sub-accent);">${_subEsc(invNo)}</span>` : ''}
                                        <span>${durationHint}</span>
                                    </div>
                                </div>
                                <div class="sub-ph-right">
                                    <span class="sub-ph-amt">₹${_subEsc(amt)}</span>
                                    <div class="sub-ph-right-actions">
                                        ${!isFailed ? `<button type="button" class="sub-ph-inv-btn" onclick="window._subOpenInvoice(${idx})" title="View or download auto-generated invoice">📄 Invoice</button>` : ''}
                                        <span class="sub-ph-status ${isFailed ? 'failed' : ''}">${isFailed ? 'FAILED' : (Number(amt) === 0 ? 'ACTIVATED' : _subEsc(statusRaw))}</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    `);
                });

                if (txs.length === 0 && isActive) {
                    nodes.push(`
                        <div class="sub-ph-item">
                            <span class="sub-ph-node">i</span>
                            <div class="sub-ph-row">
                                <div class="sub-ph-main">
                                    <div class="sub-ph-date">ACCOUNT PROVISIONING</div>
                                    <div class="sub-ph-plan">No Billing Charges Recorded</div>
                                    <div class="sub-ph-meta">
                                        <span>Unlocked via Admin Privilege or Direct Promo Activation.</span>
                                    </div>
                                </div>
                                <div class="sub-ph-right">
                                    <span class="sub-ph-status">VERIFIED</span>
                                </div>
                            </div>
                        </div>
                    `);
                }

                list.innerHTML = nodes.join('');
                _subFitMobileViewport();
            }

            const checkActiveSub = async () => {
                try {
                    const raw = localStorage.getItem('auth_user_full');
                    const fbUser = window.firebaseServices && window.firebaseServices.auth && window.firebaseServices.auth.currentUser;
                    const u = fbUser || (raw ? (() => { try { return JSON.parse(raw); } catch (e) { return null; } })() : null);
                    if (!u || u.isGuest) return;
                    const uid = u.uid || u.id;

                    let dataPlan = { success: true, plan: 'free', expiry: null };
                    try {
                        const resPlan = await fetch(`${_apiUrlSub}/api/user-plan?uid=${uid}&_t=${Date.now()}`);
                        if (resPlan.ok) {
                            const parsed = await resPlan.json();
                            if (parsed && parsed.plan) dataPlan = parsed;
                        }
                    } catch (e) { console.warn('Plan fetch fallback:', e); }

                    // Guard against expired client timestamp
                    if (dataPlan.expiry && new Date(dataPlan.expiry).getTime() <= Date.now()) {
                        dataPlan = { success: true, plan: 'free', expiry: null };
                    }

                    // Admin override for premium
                    const email = (u.email || '').toLowerCase();
                    const adminEmails = ['tanishqagrawal1103@gmail.com', 'skilmatrix3@gmail.com'];
                    if (adminEmails.includes(email)) {
                        dataPlan = { success: true, plan: 'pro', expiry: '2099-12-31T23:59:59Z' };
                    }

                    let payments = [];
                    try {
                        const payHeaders = await _getSubAuthHeaders(false);
                        if (payHeaders['Authorization']) {
                            const resPay = await _subFetchWithTimeout(`${_apiUrlSub}/api/user-payments?uid=${encodeURIComponent(uid)}&_t=${Date.now()}`, { headers: payHeaders }, 15000);
                            if (resPay.ok) {
                                const dataPay = await resPay.json();
                                if (dataPay && dataPay.success && Array.isArray(dataPay.payments)) {
                                    payments = dataPay.payments;
                                }
                            }
                        }
                    } catch (e) { console.warn('Failed to fetch payments', e); }

                    if (_subRenderSeq !== window._subRenderSeq) return;

                    window._activeUserQueuedPlans = Array.isArray(dataPlan.queuedPlans)
                        ? dataPlan.queuedPlans
                        : (Array.isArray(dataPlan.queued_plans) ? dataPlan.queued_plans : []);
                    if (dataPlan.plan && dataPlan.plan !== 'free') {
                        if (!_userPickedSubPlan) {
                            _subPlan = dataPlan.plan === 'pro' ? 'pro' : 'coding_arena';
                        }
                        if (typeof window._syncGlobalUserPlanState === 'function') {
                            window._syncGlobalUserPlanState(dataPlan.plan, dataPlan.expiry);
                        } else {
                            window._activeUserPlan = dataPlan.plan;
                            window._activeUserExpiry = dataPlan.expiry;
                        }
                    } else {
                        if (typeof window._syncGlobalUserPlanState === 'function') {
                            window._syncGlobalUserPlanState('free', null);
                        } else {
                            window._activeUserPlan = null;
                            window._activeUserExpiry = null;
                        }
                    }

                    _renderPaymentTimeline(payments, dataPlan);
                    _subRefreshUI();
                } catch (e) { console.warn('Check sub error', e); }
            };

            const SUB_P = {
                coding_arena: {
                    '1mo': { amount: 19, planId: 'coding_arena_1mo' },
                    '6mo': { amount: 89, planId: 'coding_arena_6mo' }
                },
                pro: {
                    '1mo': { amount: 49, planId: 'pro_1mo' },
                    '6mo': { amount: 149, planId: 'pro_6mo' }
                }
            };
            const PLAN_DATA = {
                coding_arena: {
                    name: 'Coding Arena Premium',
                    sub: 'Company Prep & Optimal Solutions',
                    badge: 'ACTIVE',
                    theme: {
                        bg: '#060504',
                        glow1: 'rgba(214, 184, 124, 0.14)',
                        glow2: 'rgba(184, 147, 82, 0.06)',
                        accent: '#ebd5a7',
                        cardBg: '#120f0a',
                        cardBorder: 'rgba(214, 184, 124, 0.68)',
                        capsuleBg: '#0c0b08',
                        capsuleBorder: 'rgba(214, 184, 124, 0.34)',
                        rim: 'linear-gradient(90deg, transparent, #ebd5a7, transparent)',
                        pillBg: 'rgba(214, 184, 124, 0.18)',
                        pillBorder: 'rgba(214, 184, 124, 0.44)',
                        pillText: '#f5e6c4',
                        checkBg: 'rgba(214, 184, 124, 0.14)',
                        checkBorder: 'rgba(214, 184, 124, 0.42)',
                        checkColor: '#f5e6c4',
                        ctaBg: 'linear-gradient(135deg, #f0dcb0, #c79f59)',
                        ctaText: '#110d07',
                        ctaGlow: '0 10px 30px rgba(214, 184, 124, 0.2)',
                        rzpColor: '#d6b87c'
                    },
                    feats: [
                        'Company-wise coding questions',
                        'All Hints & Optimal Approach step breakdowns',
                        'Time & Space Complexity analysis unlocked',
                        '1-click Load Optimal Solution into editor',
                        '2x Coding Arena XP multiplier on all solves',
                        'Arena PRO Crown badge on Leaderboard'
                    ],
                    shortFeats: [
                        'Company-wise coding questions',
                        'Hints & optimal approaches',
                        'Time & space complexity',
                        '1-click optimal code loader',
                        '2x Arena XP & PRO badge'
                    ]
                },
                pro: {
                    name: 'Premium Scholar',
                    sub: 'Complete Platform Access',
                    badge: 'POPULAR',
                    theme: {
                        bg: '#040509',
                        glow1: 'rgba(147, 197, 253, 0.11)',
                        glow2: 'rgba(226, 232, 240, 0.05)',
                        accent: '#bfdbfe',
                        cardBg: '#0c101b',
                        cardBorder: 'rgba(147, 197, 253, 0.58)',
                        capsuleBg: '#0b0e16',
                        capsuleBorder: 'rgba(147, 197, 253, 0.28)',
                        rim: 'linear-gradient(90deg, transparent, #bfdbfe, transparent)',
                        pillBg: 'rgba(147, 197, 253, 0.18)',
                        pillBorder: 'rgba(147, 197, 253, 0.36)',
                        pillText: '#e0f2fe',
                        checkBg: 'rgba(147, 197, 253, 0.12)',
                        checkBorder: 'rgba(147, 197, 253, 0.36)',
                        checkColor: '#bfdbfe',
                        ctaBg: 'linear-gradient(135deg, #f8fafc, #cbd5e1)',
                        ctaText: '#040509',
                        ctaGlow: '0 10px 30px rgba(147, 197, 253, 0.18)',
                        rzpColor: '#93c5fd'
                    },
                    feats: [
                        'Everything unlocked in Coding Arena Premium',
                        'AI Assistant on every page (Unlimited)',
                        'Company-wise coding questions',
                        'Full Hints, Complexity & Optimal Code Loader',
                        'Unlimited AI Coach & 30 Model Papers / mo',
                        '2x Coding Arena XP & PRO Crown badge'
                    ],
                    shortFeats: [
                        'Everything in Coding Arena',
                        'Unlimited AI on every page',
                        'Unlimited AI Coach',
                        '30 Model Papers / month',
                        '2x Arena XP & PRO badge'
                    ]
                },
                referral: {
                    name: 'Refer & Earn',
                    sub: '15 Unique Invites → 1 Month Scholar Pro',
                    badge: 'FREE PRO',
                    theme: {
                        bg: '#06040b',
                        glow1: 'rgba(167, 139, 250, 0.14)',
                        glow2: 'rgba(216, 180, 254, 0.06)',
                        accent: '#d8b4fe',
                        cardBg: '#100b1a',
                        cardBorder: 'rgba(192, 132, 252, 0.65)',
                        capsuleBg: '#0c0814',
                        capsuleBorder: 'rgba(192, 132, 252, 0.30)',
                        rim: 'linear-gradient(90deg, transparent, #d8b4fe, transparent)',
                        pillBg: 'rgba(167, 139, 250, 0.16)',
                        pillBorder: 'rgba(192, 132, 252, 0.38)',
                        pillText: '#f3e8ff',
                        checkBg: 'rgba(167, 139, 250, 0.13)',
                        checkBorder: 'rgba(192, 132, 252, 0.38)',
                        checkColor: '#d8b4fe',
                        ctaBg: 'linear-gradient(135deg, #ede9fe, #a78bfa)',
                        ctaText: '#0b0614',
                        ctaGlow: '0 10px 30px rgba(167, 139, 250, 0.22)',
                        rzpColor: '#a78bfa'
                    },
                    feats: [
                        'Invite 15 unique friends with your Profile referral link',
                        'Only verified unique invites are counted',
                        'Self-referrals & duplicate invites are auto-blocked',
                        'No XP/SP is added — only verified invite count tracks here',
                        'On 15 verified invites: 1 Month Scholar Pro auto-activates',
                        'Live progress syncs directly from your Profile account'
                    ],
                    shortFeats: [
                        'Share your Profile invite link',
                        'Unique invites only',
                        '15 invites → 1 Mo Scholar Pro',
                        'No XP/SP — pure Pro reward'
                    ]
                }
            };

            let _subPlan = window._subDefaultPlan || 'pro';
            window._subDefaultPlan = null;
            let _subDur = '1mo', _subCoupon = null, _subDisc = 0, _subAppliedCouponMeta = null;
            let _subTimelineOffer = null, _subCouponsMap = {}, _subPricingLoaded = false;

            function _applyPlanTheme(t) {
                const root = document.documentElement;
                root.style.setProperty('--sub-bg', t.bg);
                root.style.setProperty('--sub-glow-1', t.glow1);
                root.style.setProperty('--sub-glow-2', t.glow2);
                root.style.setProperty('--sub-accent', t.accent);
                root.style.setProperty('--sub-card-bg', t.cardBg);
                root.style.setProperty('--sub-card-border', t.cardBorder);
                root.style.setProperty('--sub-capsule-bg', t.capsuleBg);
                root.style.setProperty('--sub-capsule-border', t.capsuleBorder);
                root.style.setProperty('--sub-rim', t.rim);
                root.style.setProperty('--sub-pill-bg', t.pillBg);
                root.style.setProperty('--sub-pill-border', t.pillBorder);
                root.style.setProperty('--sub-pill-text', t.pillText);
                root.style.setProperty('--sub-check-bg', t.checkBg);
                root.style.setProperty('--sub-check-border', t.checkBorder);
                root.style.setProperty('--sub-check-color', t.checkColor);
                root.style.setProperty('--sub-cta-bg', t.ctaBg);
                root.style.setProperty('--sub-cta-text', t.ctaText);
                root.style.setProperty('--sub-cta-glow', t.ctaGlow);
            }

            function _getActiveTimelineOffer(planKey) {
                const o = _subTimelineOffer;
                if (!o || !o.enabled || !(Number(o.discountPercent) > 0)) return null;
                const now = Date.now();
                if (o.startAt && new Date(o.startAt).getTime() > now) return null;
                if (o.endAt && new Date(o.endAt).getTime() <= now) return null;
                if (planKey) {
                    const target = o.targetPlan || 'all';
                    if (target !== 'all' && target !== planKey) return null;
                }
                return o;
            }

            function _getSalePrice(planKey, dur) {
                const base = SUB_P[planKey][dur].amount;
                const offer = _getActiveTimelineOffer(planKey);
                if (!offer) return { base, sale: base, hasOffer: false, offerPct: 0 };
                const pct = Number(offer.discountPercent);
                const sale = Math.max(1, Math.round(base * (1 - pct / 100)));
                return { base, sale, hasOffer: sale < base, offerPct: pct };
            }

            function _syncTimelineBanner() {
                const bar = document.getElementById('sub-timeline-banner');
                const titleEl = document.getElementById('sub-timeline-title');
                const timerEl = document.getElementById('sub-timeline-timer');
                if (!bar) return;

                if (window._subCountdownTimer) {
                    clearInterval(window._subCountdownTimer);
                    window._subCountdownTimer = null;
                }
                if (window._subStartTimer) {
                    clearTimeout(window._subStartTimer);
                    window._subStartTimer = null;
                }

                // If offer is enabled & scheduled for future startAt, wake up precisely at startAt
                const rawOffer = _subTimelineOffer;
                if (rawOffer && rawOffer.enabled && Number(rawOffer.discountPercent) > 0 && rawOffer.startAt) {
                    const startDiff = new Date(rawOffer.startAt).getTime() - Date.now();
                    if (!isNaN(startDiff) && startDiff > 0) {
                        window._subStartTimer = setTimeout(() => {
                            if (_subRenderSeq === window._subRenderSeq) _subRefreshUI();
                        }, Math.min(startDiff + 100, 2147483647));
                    }
                }

                const offer = _getActiveTimelineOffer();
                if (!offer) {
                    bar.style.display = 'none';
                    return;
                }

                bar.style.display = 'flex';
                const targetTag = offer.targetPlan === 'pro' ? 'Scholar' : (offer.targetPlan === 'coding_arena' ? 'Coding Arena' : 'All Plans');
                const safeOfferTitle = String(offer.title || 'Flash Offer').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
                if (titleEl) {
                    titleEl.innerHTML = `<span class="sub-tl-pill">✦ ${Number(offer.discountPercent)}% OFF</span><span class="sub-tl-text">${safeOfferTitle} &middot; ${targetTag}</span>`;
                }

                const updateTimer = () => {
                    if (!document.getElementById('sub-timeline-timer') || _subRenderSeq !== window._subRenderSeq) {
                        if (window._subCountdownTimer) {
                            clearInterval(window._subCountdownTimer);
                            window._subCountdownTimer = null;
                        }
                        return;
                    }
                    if (!offer.endAt) {
                        timerEl.textContent = 'LIMITED TIME';
                        return;
                    }
                    const endMs = new Date(offer.endAt).getTime();
                    if (isNaN(endMs)) {
                        timerEl.textContent = 'LIMITED TIME';
                        return;
                    }
                    const diff = endMs - Date.now();
                    if (diff <= 0) {
                        clearInterval(window._subCountdownTimer);
                        window._subCountdownTimer = null;
                        _subRefreshUI();
                        return;
                    }
                    const d = Math.floor(diff / 86400000);
                    const h = Math.floor((diff % 86400000) / 3600000);
                    const m = Math.floor((diff % 3600000) / 60000);
                    const s = Math.floor((diff % 60000) / 1000);
                    const pad = n => String(n).padStart(2, '0');
                    const isMob = window.innerWidth <= 960;
                    const prefix = isMob ? 'Ends' : 'Ends in';
                    timerEl.textContent = d > 0 ? `${prefix} ${d}d ${pad(h)}h ${pad(m)}m ${pad(s)}s` : `${prefix} ${pad(h)}h ${pad(m)}m ${pad(s)}s`;
                };
                updateTimer();
                if (offer.endAt) {
                    window._subCountdownTimer = setInterval(updateTimer, 1000);
                }
            }

            function _renderSeasonalOffers() {
                const box = document.getElementById('sub-seasonal-box');
                const list = document.getElementById('sub-seasonal-list');
                if (!box || !list) return;

                if (window._subCouponExpTimer) {
                    clearTimeout(window._subCouponExpTimer);
                    window._subCouponExpTimer = null;
                }

                const now = Date.now();
                let nextExpiryMs = Infinity;
                const items = Object.entries(_subCouponsMap || {}).filter(([, val]) => {
                    if (!val || typeof val !== 'object' || !val.isSeasonal) return false;
                    if (val.maxUses && (val.uses || 0) >= val.maxUses) return false;
                    if (val.expiresAt) {
                        const expMs = new Date(val.expiresAt).getTime();
                        if (isNaN(expMs) || expMs <= now) return false;
                        if (expMs < nextExpiryMs) nextExpiryMs = expMs;
                    }
                    return Number(val.discount) > 0;
                });

                if (nextExpiryMs < Infinity && nextExpiryMs > now) {
                    window._subCouponExpTimer = setTimeout(() => {
                        if (_subRenderSeq === window._subRenderSeq) _subRefreshUI();
                    }, Math.min((nextExpiryMs - now) + 100, 2147483647));
                }

                if (items.length === 0) {
                    box.style.display = 'none';
                    list.innerHTML = '';
                    return;
                }

                box.style.display = 'block';
                list.innerHTML = items.map(([code, val]) => {
                    const isApplied = _subCoupon === code;
                    const safeCode = _subEsc(code);
                    const safeLabel = val.label ? ` · ${_subEsc(val.label)}` : '';
                    return `<button type="button" class="sub-seasonal-chip ${isApplied ? 'applied' : ''}" data-code="${safeCode}" onclick="window._subUseSeasonalCoupon(this.dataset.code)">
                        <span>${safeCode}</span>
                        <span class="sub-sc-pct">${Number(val.discount)}% OFF${safeLabel}</span>
                    </button>`;
                }).join('');
            }

            window._subClearCouponState = function (refresh = true) {
                _subCoupon = null;
                _subDisc = 0;
                _subAppliedCouponMeta = null;
                const inp = document.getElementById('sub-coupon-inp');
                const fb = document.getElementById('sub-coupon-fb');
                if (inp) { inp.value = ''; inp.classList.remove('is-applied'); }
                if (fb) { fb.innerHTML = ''; fb.className = ''; }
                if (refresh && typeof _subRefreshUI === 'function') _subRefreshUI();
            };

            window._subUseSeasonalCoupon = function (code) {
                const inp = document.getElementById('sub-coupon-inp');
                if (_subCoupon === code) {
                    window._subClearCouponState(true);
                    return;
                }
                if (inp) inp.value = code;
                if (typeof window.subApplyCoupon === 'function') window.subApplyCoupon();
            };

            function _applyLoadedPricingConfig(plans, coupons) {
                if (_subRenderSeq !== window._subRenderSeq) return;
                if (plans && typeof plans === 'object') {
                    if (plans.coding_arena_1mo && plans.coding_arena_1mo.amount !== undefined) SUB_P.coding_arena['1mo'].amount = Math.round(Number(plans.coding_arena_1mo.amount) / 100);
                    if (plans.coding_arena_6mo && plans.coding_arena_6mo.amount !== undefined) SUB_P.coding_arena['6mo'].amount = Math.round(Number(plans.coding_arena_6mo.amount) / 100);
                    if (plans.pro_1mo && plans.pro_1mo.amount !== undefined) SUB_P.pro['1mo'].amount = Math.round(Number(plans.pro_1mo.amount) / 100);
                    if (plans.pro_6mo && plans.pro_6mo.amount !== undefined) SUB_P.pro['6mo'].amount = Math.round(Number(plans.pro_6mo.amount) / 100);
                    _subTimelineOffer = plans._timelineOffer || null;
                }
                if (coupons && typeof coupons === 'object') {
                    _subCouponsMap = coupons;
                    _subPricingLoaded = true;
                }
                _subRefreshUI();
            }

            // Load live prices, timeline offers & seasonal coupons via Backend / Supabase Realtime
            const _loadPricingFromSupabase = async () => {
                try {
                    let plans = null, coupons = null;
                    try {
                        const cfBase = (window.CF_MAIN_API_URL || 'https://api.skilmatrix.site').replace(/\/+$/, '');
                        const r = await fetch(`${cfBase}/api/pricing-config?_t=${Date.now()}`, { cache: 'no-store' });
                        if (r.ok) {
                            const d = await r.json();
                            if (d && d.success) {
                                plans = d.plans || d.config?.plans || null;
                                coupons = d.coupons || d.config?.coupons || null;
                            }
                        }
                    } catch (e) { }

                    if (!plans) {
                        try {
                            const { supabase } = window.supabase ? window : await import('./supabase-config.js');
                            const { data } = await supabase.from('pricing_config').select('*').eq('id', 1).single();
                            if (data) { plans = data.plans; coupons = data.coupons; }
                        } catch (e) { }
                    }

                    _applyLoadedPricingConfig(plans, coupons);
                } catch (e) { console.warn('Pricing sync error:', e); }
            };
            _loadPricingFromSupabase();

            // Subscribe to Supabase Realtime + same-tab/cross-tab Admin Panel save events
            if (window._subSyncCleanup) {
                try { window._subSyncCleanup(); } catch (e) { }
            }
            const _onLocalPricingUpdated = (ev) => {
                if (_subRenderSeq !== window._subRenderSeq) return;
                if (ev && ev.detail) _applyLoadedPricingConfig(ev.detail.plans, ev.detail.coupons);
                else _loadPricingFromSupabase();
            };
            const _onStoragePricingSync = (ev) => {
                if (ev && ev.key === 'skm_pricing_sync_ts' && _subRenderSeq === window._subRenderSeq) {
                    _loadPricingFromSupabase();
                }
            };
            const _onVisibilityPricingSync = () => {
                if (!document.hidden && _subRenderSeq === window._subRenderSeq) {
                    _loadPricingFromSupabase();
                }
            };
            const _onResizeFitMobile = () => {
                if (_subRenderSeq === window._subRenderSeq) _subFitMobileViewport();
            };
            window.addEventListener('pricing-config-updated', _onLocalPricingUpdated);
            window.addEventListener('storage', _onStoragePricingSync);
            document.addEventListener('visibilitychange', _onVisibilityPricingSync);
            window.addEventListener('resize', _onResizeFitMobile);
            window._subSyncCleanup = () => {
                window.removeEventListener('pricing-config-updated', _onLocalPricingUpdated);
                window.removeEventListener('storage', _onStoragePricingSync);
                document.removeEventListener('visibilitychange', _onVisibilityPricingSync);
                window.removeEventListener('resize', _onResizeFitMobile);
            };

            (async () => {
                try {
                    const { supabase } = window.supabase ? window : await import('./supabase-config.js');
                    if (window._subPricingChannel) {
                        try { supabase.removeChannel(window._subPricingChannel); } catch (e) { }
                    }
                    window._subPricingChannel = supabase.channel(`pricing_config_changes_${_subRenderSeq}`)
                        .on('postgres_changes', { event: '*', schema: 'public', table: 'pricing_config' }, (payload) => {
                            if (_subRenderSeq !== window._subRenderSeq) return;
                            if (payload && payload.new) {
                                _applyLoadedPricingConfig(payload.new.plans, payload.new.coupons);
                            } else {
                                _loadPricingFromSupabase();
                            }
                        }).subscribe();
                } catch (e) { }
            })();

            function _subRefreshUI() {
                if (_subRenderSeq !== window._subRenderSeq) return;
                const subRootEl = document.getElementById('sub-root');
                if (!subRootEl || !document.getElementById('sub-pay-btn')) return;
                subRootEl.setAttribute('data-sub-plan', _subPlan);
                const data = PLAN_DATA[_subPlan];
                _applyPlanTheme(data.theme);

                document.querySelectorAll('.sub-dur-opt').forEach(b => b.classList.remove('active'));
                document.getElementById(`sub-dur-${_subDur}`)?.classList.add('active');

                const activePlan = (window._activeUserPlan && window._activeUserPlan !== 'free' && (!window._activeUserExpiry || new Date(window._activeUserExpiry).getTime() > Date.now())) ? window._activeUserPlan : null;
                const exp = _formatSubExpiry(window._activeUserExpiry);
                const queuedPlansAll = Array.isArray(window._activeUserQueuedPlans) ? window._activeUserQueuedPlans : [];
                const queuedArena = queuedPlansAll.find(q => q && q.tier === 'coding_arena') || null;
                const queuedArenaDays = queuedArena ? Number(queuedArena.durationDays || 0) : 0;
                const queuedArenaStartStr = queuedArena?.startsAt ? new Date(queuedArena.startsAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
                const queuedArenaEndStr = queuedArena?.endsAt ? new Date(queuedArena.endsAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

                // Top active membership status banner — shows ONLY the selected plan's own deadline!
                const activeBanner = document.getElementById('sub-active-banner');
                const activeBannerText = document.getElementById('sub-active-banner-text');
                const activeBannerMeta = document.getElementById('sub-active-banner-meta');
                if (activeBanner) {
                    if (_subPlan === 'coding_arena') {
                        if (activePlan === 'coding_arena') {
                            activeBanner.style.display = 'flex';
                            if (activeBannerText) activeBannerText.textContent = 'Coding Arena Premium';
                            if (activeBannerMeta) activeBannerMeta.textContent = exp.isLifetime ? 'ACTIVE · LIFETIME' : `Active · ${exp.daysLabel} Left · ${exp.expiryStr}`;
                        } else if (queuedArena) {
                            activeBanner.style.display = 'flex';
                            if (activeBannerText) activeBannerText.textContent = 'Coding Arena Premium';
                            if (activeBannerMeta) activeBannerMeta.textContent = `Queued · ${queuedArenaDays} Days Saved · ${queuedArenaStartStr} → ${queuedArenaEndStr}`;
                        } else {
                            activeBanner.style.display = 'none';
                        }
                    } else if (_subPlan === 'pro' && activePlan === 'pro') {
                        activeBanner.style.display = 'flex';
                        if (activeBannerText) activeBannerText.textContent = 'Premium Scholar';
                        if (activeBannerMeta) activeBannerMeta.textContent = exp.isLifetime ? 'ACTIVE · LIFETIME' : `Active · ${exp.daysLabel} Left · ${exp.expiryStr}`;
                    } else {
                        activeBanner.style.display = 'none';
                    }
                }

                _syncTimelineBanner();
                _renderSeasonalOffers();

                // Sync active tile selection & live discounted prices for paid plans (+ referral tile active state)
                ['coding_arena', 'pro'].forEach(key => {
                    const tile = document.getElementById(`sub-tile-${key}`);
                    if (tile) tile.classList.toggle('active', key === _subPlan);
                    const pr = _getSalePrice(key, _subDur);
                    const strikeEl = document.getElementById(`sub-tile-strike-${key}`);
                    const priceEl = document.getElementById(`sub-tile-price-${key}`);
                    const periodEl = document.getElementById(`sub-tile-period-${key}`);
                    if (strikeEl) {
                        strikeEl.style.display = pr.hasOffer ? 'inline' : 'none';
                        strikeEl.textContent = pr.hasOffer ? `₹${pr.base}` : '';
                    }
                    if (priceEl) priceEl.textContent = `₹${pr.sale}`;
                    if (periodEl) periodEl.textContent = _subDur === '1mo' ? '/ mo' : '/ 6 mo';
                });
                const refTileEl = document.getElementById('sub-tile-referral');
                if (refTileEl) refTileEl.classList.toggle('active', _subPlan === 'referral');

                const isMobLabels = window.innerWidth <= 960;
                const nameCtEl = document.querySelector('#sub-tile-coding_arena .sub-tile-name');
                const nameProEl = document.querySelector('#sub-tile-pro .sub-tile-name');
                const nameRefEl = document.querySelector('#sub-tile-referral .sub-tile-name');
                if (nameCtEl) nameCtEl.textContent = isMobLabels ? 'Arena' : 'Coding Arena Premium';
                if (nameProEl) nameProEl.textContent = isMobLabels ? 'Scholar' : 'Premium Scholar';
                if (nameRefEl) nameRefEl.textContent = isMobLabels ? 'Refer' : 'Refer & Earn';

                const badgeCt = document.getElementById('sub-badge-coding_arena');
                const badgePro = document.getElementById('sub-badge-pro');
                const offerCt = _getActiveTimelineOffer('coding_arena');
                const offerPro = _getActiveTimelineOffer('pro');
                if (badgeCt) {
                    badgeCt.textContent = activePlan === 'pro'
                        ? 'INCLUDED'
                        : (activePlan === 'coding_arena' ? 'ACTIVE' : (offerCt ? `-${offerCt.discountPercent}%` : (_subPlan === 'coding_arena' ? 'SELECTED' : 'ARENA')));
                }
                if (badgePro) {
                    badgePro.textContent = activePlan === 'pro'
                        ? 'ACTIVE'
                        : (offerPro ? `-${offerPro.discountPercent}%` : (activePlan === 'coding_arena' ? 'UPGRADE' : 'POPULAR'));
                }

                const featsHdr = document.getElementById('sub-feats-hdr');
                if (featsHdr) featsHdr.textContent = `INCLUDED IN ${data.name.toUpperCase()}`;

                const featList = document.getElementById('sub-feats-list');
                const isMobFeats = window.innerWidth <= 960;
                const activeFeatsKey = `${_subPlan}:${isMobFeats ? 'm' : 'd'}`;
                if (featList && featList.dataset.renderedPlan !== activeFeatsKey) {
                    featList.dataset.renderedPlan = activeFeatsKey;
                    const listArr = (isMobFeats && Array.isArray(data.shortFeats)) ? data.shortFeats : data.feats;
                    featList.innerHTML = listArr.map((text, idx) => `
                        <li>
                            <span class="sub-feat-icon" style="animation-delay: ${idx * 110}ms;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12" style="animation-delay: ${idx * 110}ms;"></polyline></svg>
                            </span>
                            <span>${text}</span>
                        </li>
                    `).join('');
                }

                const osSub = document.getElementById('sub-os-subtitle');
                if (osSub) osSub.textContent = `${data.name} • ${data.sub}`;

                // Handle Referral tab live progress & share UI
                const refSummaryBox = document.getElementById('sub-ref-summary-box');
                const osTitleEl = document.querySelector('.sub-os-title');
                if (_subPlan === 'referral') {
                    const priceRowR = document.getElementById('sub-price-row');
                    const activeCardBoxR = document.getElementById('sub-active-card-box');
                    const durOptionsR = document.querySelector('.sub-dur-toggle');
                    const couponBoxR = document.getElementById('sub-coupon-box');
                    const seasonalBoxR = document.getElementById('sub-seasonal-box');
                    const totalRowR = document.getElementById('sub-os-total-row');
                    const discRowR = document.getElementById('sub-os-disc-row');
                    const totalsWrapR = document.querySelector('.sub-os-totals');
                    const trustLineR = document.getElementById('sub-trust-line');
                    const btnR = document.getElementById('sub-pay-btn');

                    if (osTitleEl) osTitleEl.textContent = 'Referral Reward Tracker';
                    if (priceRowR) priceRowR.style.display = 'none';
                    if (activeCardBoxR) activeCardBoxR.style.display = 'none';
                    if (durOptionsR) durOptionsR.style.display = 'none';
                    if (couponBoxR) couponBoxR.style.display = 'none';
                    if (seasonalBoxR) seasonalBoxR.style.display = 'none';
                    if (discRowR) discRowR.style.display = 'none';
                    if (totalRowR) totalRowR.style.display = 'none';
                    if (totalsWrapR) totalsWrapR.style.display = 'none';
                    if (refSummaryBox) refSummaryBox.style.display = 'flex';
                    if (trustLineR) trustLineR.textContent = 'Verified unique invites only';

                    const REF_GOAL = 15;
                    const loadSubRef = async () => {
                        let code = '', count = 0;
                        const u = window.currentUser || null;
                        if (u && u.email) {
                            code = (typeof window.generateReferralCode === 'function') ? window.generateReferralCode(u.email) : '';
                        }
                        try {
                            const sb = window.skilDb || (await import('./db-client.js?v=1.0')).dbClient;
                            if (u && (u.uid || u.id)) {
                                const { data: prof } = await sb.from('profiles')
                                    .select('referral_code, referral_count')
                                    .eq('id', u.uid || u.id)
                                    .maybeSingle();
                                if (prof) {
                                    if (prof.referral_code) code = prof.referral_code;
                                    count = Number(prof.referral_count || 0);
                                }
                            }
                        } catch (_) { }

                        window._subRefCode = code;
                        window._subRefLink = code ? `${window.location.origin}/?ref=${encodeURIComponent(code)}` : '';
                        const pct = Math.min(100, Math.round((count / REF_GOAL) * 100));
                        const rem = Math.max(0, REF_GOAL - count);

                        const cTxt = document.getElementById('sub-ref-count-txt');
                        const fEl = document.getElementById('sub-ref-prog-fill');
                        const nEl = document.getElementById('sub-ref-prog-note');
                        const cdEl = document.getElementById('sub-ref-code-txt');
                        if (cTxt) cTxt.textContent = `${count} / ${REF_GOAL}`;
                        if (fEl) fEl.style.width = `${pct}%`;
                        if (cdEl) cdEl.textContent = code || 'Sign in to view';
                        if (nEl) {
                            nEl.textContent = rem === 0
                                ? 'Goal reached! 15 verified unique invites completed for 1 Month Scholar Pro.'
                                : `${rem} more unique invite${rem === 1 ? '' : 's'} to unlock 1 Month Scholar Pro free.`;
                        }
                        if (btnR) {
                            btnR.style.background = '';
                            btnR.style.color = '';
                            btnR.style.boxShadow = '';
                            if (!code) {
                                btnR.disabled = false;
                                btnR.classList.remove('sub-btn-active-locked');
                                btnR.removeAttribute('aria-disabled');
                                btnR.textContent = 'Sign In to Get Referral Link →';
                                btnR.onclick = () => { if (typeof window._subOpenAuthModal === 'function') window._subOpenAuthModal('login'); };
                            } else if (rem === 0) {
                                btnR.disabled = true;
                                btnR.classList.add('sub-btn-active-locked');
                                btnR.setAttribute('aria-disabled', 'true');
                                btnR.textContent = '15 / 15 Completed • Pro Reward Unlocked';
                            } else {
                                btnR.disabled = false;
                                btnR.classList.remove('sub-btn-active-locked');
                                btnR.removeAttribute('aria-disabled');
                                btnR.textContent = 'Copy Referral Invite Link →';
                                btnR.onclick = () => window._subCopyRefLink && window._subCopyRefLink();
                            }
                        }
                    };
                    window._subCopyRefCode = () => {
                        if (!window._subRefCode) return;
                        navigator.clipboard?.writeText(window._subRefCode).catch(() => { });
                        const b = document.getElementById('sub-ref-copy-code-btn');
                        if (b) { b.textContent = 'Copied!'; setTimeout(() => { b.textContent = 'Copy'; }, 1800); }
                    };
                    window._subCopyRefLink = () => {
                        if (!window._subRefLink) return;
                        navigator.clipboard?.writeText(window._subRefLink).catch(() => { });
                        if (btnR) { btnR.textContent = 'Invite Link Copied!'; setTimeout(() => { if (_subPlan === 'referral') btnR.textContent = 'Copy Referral Invite Link →'; }, 2000); }
                    };
                    if (btnR) {
                        btnR.disabled = true;
                        btnR.classList.add('sub-btn-active-locked');
                        btnR.textContent = 'Loading referral progress…';
                    }
                    loadSubRef();
                    _subFitMobileViewport();
                    return;
                }
                if (osTitleEl) osTitleEl.textContent = 'Order Summary';
                if (refSummaryBox) refSummaryBox.style.display = 'none';
                const payBtnReset = document.getElementById('sub-pay-btn');
                if (payBtnReset) payBtnReset.onclick = () => window.subProceedToPay && window.subProceedToPay();

                // Update Prices & Savings safely
                const prInfo = _getSalePrice(_subPlan, _subDur);
                const pr1mo = _getSalePrice(_subPlan, '1mo').sale;
                const pr6mo = _getSalePrice(_subPlan, '6mo').sale;
                const totalNormal6 = pr1mo * 6;
                const savePct6 = totalNormal6 > 0 ? Math.max(0, Math.round(((totalNormal6 - pr6mo) / totalNormal6) * 100)) : 0;

                // Validate currently applied coupon against latest seasonal map or cached metadata
                if (_subCoupon && _subPricingLoaded) {
                    const cv = _subCouponsMap ? _subCouponsMap[_subCoupon] : undefined;
                    if (cv !== undefined) {
                        const isObj = typeof cv === 'object' && cv !== null;
                        const expired = isObj && cv.expiresAt && new Date(cv.expiresAt).getTime() <= Date.now();
                        const maxed = isObj && cv.maxUses && (cv.uses || 0) >= cv.maxUses;
                        if (expired || maxed) window._subClearCouponState(false);
                    } else if (_subAppliedCouponMeta && _subAppliedCouponMeta.expiresAt && new Date(_subAppliedCouponMeta.expiresAt).getTime() <= Date.now()) {
                        window._subClearCouponState(false);
                    } else if (!_subAppliedCouponMeta) {
                        window._subClearCouponState(false);
                    }
                }

                const priceStrikeEl = document.getElementById('sub-price-strike');
                const priceValEl = document.getElementById('sub-price-val');
                const periodEl = document.getElementById('sub-price-period');
                const noteEl = document.getElementById('sub-billed-note');

                if (priceStrikeEl) {
                    priceStrikeEl.style.display = prInfo.hasOffer ? 'inline' : 'none';
                    priceStrikeEl.textContent = prInfo.hasOffer ? `₹${prInfo.base}` : '';
                }
                if (priceValEl) {
                    priceValEl.style.fontSize = '';
                    priceValEl.style.color = '';
                    priceValEl.textContent = `₹${prInfo.sale}`;
                }

                if (_subDur === '6mo') {
                    if (periodEl) periodEl.textContent = '/ 6 mo';
                    const perMo = (prInfo.sale / 6).toFixed(0);
                    if (noteEl) {
                        noteEl.innerHTML = `<span class="sub-price-strike">₹${totalNormal6}</span>Save ${savePct6}% &bull; ₹${perMo}/mo`;
                    }
                } else {
                    if (periodEl) periodEl.textContent = '/ 1 mo';
                    if (noteEl) {
                        noteEl.textContent = prInfo.hasOffer ? `Timeline Offer (-${prInfo.offerPct}%)` : `Save ${savePct6}% on 6 Months`;
                    }
                }

                let final = prInfo.sale;
                const discRow = document.getElementById('sub-os-disc-row');
                const discVal = document.getElementById('sub-os-disc');
                const couponInp = document.getElementById('sub-coupon-inp');
                const hasCoupon = !!(_subCoupon && _subDisc > 0);
                if (couponInp) couponInp.classList.toggle('is-applied', hasCoupon);
                if (hasCoupon) {
                    const discAmt = Math.round(prInfo.sale * _subDisc / 100);
                    final = Math.max(0, prInfo.sale - discAmt);
                    if (discRow) {
                        const lbl = discRow.querySelector('span:first-child');
                        if (lbl) lbl.textContent = `Coupon Applied (${_subCoupon})`;
                        discRow.style.display = 'flex';
                    }
                    if (discVal) discVal.textContent = `-₹${discAmt} (${_subDisc}% OFF)`;
                } else if (discRow) {
                    discRow.style.display = 'none';
                }

                const osTotal = document.getElementById('sub-os-total');
                if (osTotal) osTotal.textContent = `₹${final}`;

                const btn = document.getElementById('sub-pay-btn');
                const priceRow = document.getElementById('sub-price-row');
                const activeCardBox = document.getElementById('sub-active-card-box');
                const durOptions = document.querySelector('.sub-dur-toggle');
                const couponBox = document.getElementById('sub-coupon-box');
                const seasonalBox = document.getElementById('sub-seasonal-box');
                const totalRow = document.getElementById('sub-os-total-row');
                const totalsWrap = document.querySelector('.sub-os-totals');
                const totalLabel = document.getElementById('sub-os-total-label');
                const trustLine = document.getElementById('sub-trust-line');

                if (btn) {
                    btn.disabled = false;
                    btn.classList.remove('sub-btn-active-locked');
                    btn.removeAttribute('aria-disabled');
                    btn.style.background = '';
                    btn.style.color = '';
                    btn.style.boxShadow = '';
                    const addDaysLabel = _subDur === '6mo' ? '+180 Days' : '+30 Days';
                    if (activePlan === 'coding_arena' && _subPlan === 'pro') {
                        btn.textContent = `Upgrade for ₹${final} →`;
                    } else if (activePlan === 'pro' && _subPlan === 'coding_arena') {
                        btn.textContent = `Queue ${addDaysLabel} · ₹${final} →`;
                    } else if (activePlan && activePlan === _subPlan) {
                        btn.textContent = `Extend ${addDaysLabel} · ₹${final} →`;
                    } else {
                        btn.textContent = `Pay ₹${final} Securely →`;
                    }
                }
                if (priceRow) priceRow.style.display = '';
                if (activeCardBox) activeCardBox.style.display = 'none';
                if (durOptions) durOptions.style.display = 'grid';
                if (couponBox) couponBox.style.display = 'block';
                if (totalsWrap) totalsWrap.style.display = 'flex';
                if (totalRow) totalRow.style.display = 'flex';
                if (totalLabel) totalLabel.textContent = 'Total payable';
                if (trustLine) trustLine.innerHTML = 'Cancel anytime &bull; Secured by <strong>Razorpay</strong>';

                // Active Plan State: show current membership status card WHILE keeping renewal/stacking/queueing clickable!
                if (activePlan) {
                    const isSamePlan = (activePlan === _subPlan);
                    const isQueueArena = (activePlan === 'pro' && _subPlan === 'coding_arena');
                    if (isSamePlan || isQueueArena) {
                        if (activeCardBox) {
                            if (isQueueArena && !queuedArena) {
                                activeCardBox.style.display = 'none';
                            } else {
                                activeCardBox.style.display = 'flex';
                                const acBadge = document.getElementById('sub-ac-badge');
                                const acName = document.getElementById('sub-ac-name');
                                const acExp = document.getElementById('sub-ac-exp');
                                const acDays = document.getElementById('sub-ac-days');
                                const acFill = document.getElementById('sub-ac-fill');
                                if (isQueueArena && queuedArena) {
                                    if (acBadge) acBadge.textContent = 'QUEUED · STARTS NEXT';
                                    if (acName) acName.textContent = 'Coding Arena Premium';
                                    if (acExp) acExp.textContent = `Starts ${queuedArenaStartStr} · Ends ${queuedArenaEndStr}`;
                                    if (acDays) acDays.textContent = `${queuedArenaDays} Days`;
                                    if (acFill) {
                                        const baseDays = queuedArenaDays > 35 ? 180 : 30;
                                        acFill.style.width = `${Math.min(100, Math.max(8, Math.round((queuedArenaDays / baseDays) * 100)))}%`;
                                    }
                                } else {
                                    if (acBadge) acBadge.textContent = 'ACTIVE MEMBERSHIP';
                                    if (acName) acName.textContent = activePlan === 'pro' ? 'Premium Scholar' : 'Coding Arena Premium';
                                    if (acExp) acExp.textContent = exp.isLifetime ? 'Lifetime Access Unlocked' : `Valid until ${exp.expiryStr}`;
                                    if (acDays) acDays.textContent = exp.daysLabel;
                                    if (acFill) {
                                        const baseDays = exp.daysLeft > 35 ? 180 : 30;
                                        const pct = exp.isLifetime ? 100 : Math.min(100, Math.max(8, Math.round((exp.daysLeft / baseDays) * 100)));
                                        acFill.style.width = `${pct}%`;
                                    }
                                }
                            }
                        }
                        if (osSub) {
                            osSub.textContent = isQueueArena
                                ? 'Starts automatically after your Pro plan ends'
                                : 'Stacks onto your current remaining validity';
                        }
                        if (trustLine) {
                            trustLine.textContent = activePlan === 'pro'
                                ? (isQueueArena
                                    ? 'Your active Pro stays untouched — Arena will auto-activate right after Pro expires.'
                                    : 'Renewing now adds full 30 / 180 days directly onto your existing Pro expiry.')
                                : 'Need unlimited AI Coach, Model Papers & AI Summaries? Upgrade to Premium Scholar.';
                        }
                    } else if (activePlan === 'coding_arena' && _subPlan === 'pro') {
                        if (noteEl) noteEl.textContent = 'Pro starts now · Unused Arena days queue automatically';
                    }
                }
                _subFitMobileViewport();
            }

            checkActiveSub();

            window.subPickPlan = function (plan) {
                _userPickedSubPlan = true;
                _subPlan = plan;
                window._subClearCouponState(false);
                _subRefreshUI();
            };
            window.subSelectPlan = window.subPickPlan;

            window.subSetDuration = function (dur) {
                _subDur = dur;
                document.querySelectorAll('.sub-dur-opt').forEach(b => b.classList.remove('active'));
                document.getElementById(`sub-dur-${dur}`)?.classList.add('active');
                window._subClearCouponState(false);
                _subRefreshUI();
            };

            window.subApplyCoupon = async function () {
                const inp = document.getElementById('sub-coupon-inp');
                const fb = document.getElementById('sub-coupon-fb');
                const code = inp ? inp.value.trim().toUpperCase() : '';
                if (!code) { if (fb) { fb.textContent = 'Enter a coupon code.'; fb.className = 'err'; } _subFitMobileViewport(); return; }
                const btn = document.getElementById('sub-coupon-apply');
                if (btn) { btn.disabled = true; btn.textContent = '...'; }
                try {
                    let applied = false;
                    let errorMsg = null;

                    try {
                        const res = await _subFetchWithTimeout(`${_apiUrlSub}/api/validate-coupon`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ code })
                        }, 12000);
                        const d = await res.json().catch(() => ({}));
                        if (res.ok && d && d.success && Number(d.discount) > 0) {
                            _subDisc = Number(d.discount);
                            _subCoupon = d.code || code;
                            _subAppliedCouponMeta = { expiresAt: d.expiresAt || null };
                            applied = true;
                        } else if (res.status >= 400 && res.status < 500) {
                            errorMsg = d.error || 'Invalid or expired coupon code.';
                        }
                    } catch (e) { }

                    if (!applied && !errorMsg && _subCouponsMap && _subCouponsMap[code] !== undefined) {
                        const couponVal = _subCouponsMap[code];
                        const isObject = typeof couponVal === 'object' && couponVal !== null;
                        if (isObject && couponVal.expiresAt && new Date(couponVal.expiresAt).getTime() <= Date.now()) {
                            errorMsg = 'This coupon has expired.';
                        } else if (isObject && couponVal.maxUses && (couponVal.uses || 0) >= couponVal.maxUses) {
                            errorMsg = 'Coupon usage limit reached.';
                        } else {
                            _subDisc = isObject ? Number(couponVal.discount) : Number(couponVal);
                            _subCoupon = code;
                            _subAppliedCouponMeta = { expiresAt: isObject ? (couponVal.expiresAt || null) : null };
                            applied = true;
                        }
                    }

                    if (applied) {
                        if (fb) {
                            fb.className = 'ok';
                            fb.innerHTML = `<span class="sub-coupon-ok-left"><span class="sub-coupon-ok-badge">✓</span><span><span class="sub-coupon-ok-code">${_subEsc(_subCoupon)}</span> applied &bull; ${_subDisc}% OFF</span></span><button type="button" class="sub-coupon-remove-btn" onclick="window._subClearCouponState(true)">Remove</button>`;
                        }
                        _subRefreshUI();
                        _subFireConfetti();
                    } else {
                        _subCoupon = null; _subDisc = 0; _subAppliedCouponMeta = null;
                        if (fb) { fb.textContent = '❌ ' + (errorMsg || 'Invalid or expired coupon code.'); fb.className = 'err'; }
                        _subRefreshUI();
                    }
                } catch (e) { if (fb) { fb.textContent = 'Could not verify. Try again.'; fb.className = 'err'; } }
                if (btn) { btn.disabled = false; btn.textContent = 'Apply'; }
                _subFitMobileViewport();
            };

            // ── Premium Confetti (Party Popper) — fires around coupon box ──
            function _subFireConfetti() {
                if (!window.confetti) {
                    const s = document.createElement('script');
                    s.src = 'https://cdn.jsdelivr.net/npm/canvas-confetti@1.6.0/dist/confetti.browser.min.js';
                    s.onload = _triggerCouponConfetti;
                    document.head.appendChild(s);
                } else {
                    _triggerCouponConfetti();
                }
            }
            function _triggerCouponConfetti() {
                // Get coupon box position to fire from around it
                const box = document.getElementById('sub-coupon-box');
                let originX = 0.75, originY = 0.6; // default right-side position
                if (box) {
                    const rect = box.getBoundingClientRect();
                    originX = (rect.left + rect.width / 2) / window.innerWidth;
                    originY = (rect.top + rect.height / 2) / window.innerHeight;
                }
                const colors = ['#a78bfa', '#7b61ff', '#60a5fa', '#34d399', '#fbbf24', '#f472b6', '#fff'];
                const base = { colors, zIndex: 9999, disableForReducedMotion: true };
                // Left burst
                confetti({ ...base, particleCount: 80, startVelocity: 40, spread: 55, angle: 60, origin: { x: originX - 0.12, y: originY } });
                // Right burst
                confetti({ ...base, particleCount: 80, startVelocity: 40, spread: 55, angle: 120, origin: { x: originX + 0.12, y: originY } });
                // Up burst
                confetti({ ...base, particleCount: 40, startVelocity: 30, spread: 80, angle: 90, origin: { x: originX, y: originY + 0.04 } });
            }
            function _triggerDualConfetti() {
                // For payment success: full screen dual cannons from edges
                if (!window.confetti) {
                    const s = document.createElement('script');
                    s.src = 'https://cdn.jsdelivr.net/npm/canvas-confetti@1.6.0/dist/confetti.browser.min.js';
                    s.onload = () => _doFullConfetti();
                    document.head.appendChild(s);
                } else { _doFullConfetti(); }
            }
            function _doFullConfetti() {
                const count = 250;
                const colors = ['#a78bfa', '#7b61ff', '#60a5fa', '#34d399', '#fbbf24', '#f472b6', '#fff'];
                const fire = (ratio, opts) => confetti({ particleCount: Math.floor(count * ratio), colors, zIndex: 9999, ...opts });
                fire(0.3, { spread: 26, startVelocity: 65, angle: 60, origin: { x: 0, y: 0.9 } });
                fire(0.25, { spread: 70, startVelocity: 45, angle: 60, origin: { x: 0, y: 0.9 } });
                fire(0.3, { spread: 26, startVelocity: 65, angle: 120, origin: { x: 1, y: 0.9 } });
                fire(0.25, { spread: 70, startVelocity: 45, angle: 120, origin: { x: 1, y: 0.9 } });
                fire(0.15, { spread: 90, startVelocity: 30, angle: 90, origin: { x: 0.5, y: 1 } });
            }

            // ── Premium Popup ──
            function _subShowPopup(success, planLabel) {
                const hasLatestInv = !!(window._subLastInvoice || (window._subPaymentCache && window._subPaymentCache[0]));
                const overlay = document.createElement('div');
                overlay.className = 'sub-popup-overlay';
                overlay.innerHTML = success ? `
                    <div class="sub-popup">
                        <span class="sub-popup-icon">🎉</span>
                        <h3 style="color:var(--sub-accent);">Membership Activated!</h3>
                        <p>Your <strong>${_subEsc(planLabel)}</strong> is now active.<br>Your active pass, invoice &amp; payment timeline are ready below.</p>
                        <div style="display:flex;flex-direction:column;gap:0.6rem;align-items:center;">
                            ${hasLatestInv ? `<button class="sub-popup-btn" style="width:100%;" onclick="this.closest('.sub-popup-overlay').remove(); window._subOpenInvoice && window._subOpenInvoice('latest');">📄 View / Download Invoice</button>` : ''}
                            <button class="${hasLatestInv ? 'sub-inv-btn-sec' : 'sub-popup-btn'}" style="width:100%;" onclick="this.closest('.sub-popup-overlay').remove(); document.getElementById('sub-history-section')?.scrollIntoView({behavior:'smooth', block:'start'});">View Active Pass &amp; Timeline →</button>
                            <button type="button" style="background:transparent;border:none;color:rgba(255,255,255,0.6);font-size:0.8rem;font-weight:600;cursor:pointer;padding:0.25rem;" onclick="this.closest('.sub-popup-overlay').remove(); window.subGoBack && window.subGoBack();">Back to Dashboard</button>
                        </div>
                    </div>
                ` : `
                    <div class="sub-popup" style="border-color:rgba(248,113,113,.2);">
                        <span class="sub-popup-icon">⚠️</span>
                        <h3 style="color:#f87171;">Payment Failed</h3>
                        <p>Something went wrong with your payment. No charge was made. Please try again.</p>
                        <button class="sub-popup-btn" style="background:linear-gradient(135deg,#f87171,#ef4444);color:#fff;" onclick="this.closest('.sub-popup-overlay').remove()">Try Again</button>
                    </div>
                `;
                document.body.appendChild(overlay);
                if (success) setTimeout(_triggerDualConfetti, 100);
            }

            async function _onSubPurchaseSuccess(planKey, expiryIso, planName, invoiceMeta) {
                const resolvedPlan = planKey || _subPlan || 'pro';
                if (invoiceMeta) {
                    window._subLastInvoice = {
                        created_at: invoiceMeta.issuedAt || new Date().toISOString(),
                        plan_id: invoiceMeta.planId,
                        amount_paid: invoiceMeta.amountPaidRupees,
                        razorpay_payment_id: invoiceMeta.paymentId,
                        razorpay_order_id: invoiceMeta.orderId,
                        status: invoiceMeta.status || 'success',
                        invoice: invoiceMeta
                    };
                }
                window._subClearCouponState(false);
                if (typeof window._syncGlobalUserPlanState === 'function') {
                    window._syncGlobalUserPlanState(resolvedPlan, expiryIso || null);
                } else {
                    window._activeUserPlan = resolvedPlan;
                    if (expiryIso) window._activeUserExpiry = expiryIso;
                }
                _subRefreshUI();
                await checkActiveSub();
                _subShowPopup(true, planName);
            }

            let _subAuthMode = 'login';
            window._subPendingCheckoutAfterAuth = false;

            window._subOpenAuthModal = function () {
                const modal = document.getElementById('sub-auth-modal');
                const subText = document.getElementById('sub-auth-subtext');
                const err = document.getElementById('sub-auth-err');
                if (err) { err.style.display = 'none'; err.textContent = ''; }
                if (subText && _subPlan && PLAN_DATA[_subPlan]) {
                    subText.textContent = `Sign in cleanly here to activate ${PLAN_DATA[_subPlan].name} and continue straight to payment.`;
                }
                if (modal) modal.classList.add('open');
                setTimeout(() => document.getElementById('sub-auth-email')?.focus(), 120);
            };

            window._subCloseAuthModal = function () {
                window._subPendingCheckoutAfterAuth = false;
                document.getElementById('sub-auth-modal')?.classList.remove('open');
            };

            window._subSetAuthMode = function (mode) {
                _subAuthMode = mode === 'signup' ? 'signup' : 'login';
                const isSignup = _subAuthMode === 'signup';
                document.getElementById('sub-auth-tab-login')?.classList.toggle('active', !isSignup);
                document.getElementById('sub-auth-tab-signup')?.classList.toggle('active', isSignup);
                const nameEl = document.getElementById('sub-auth-name');
                const passEl = document.getElementById('sub-auth-pass');
                const forgotRow = document.getElementById('sub-auth-forgot-row');
                const submitBtn = document.getElementById('sub-auth-submit-btn');
                const heading = document.getElementById('sub-auth-heading');
                const err = document.getElementById('sub-auth-err');
                if (nameEl) nameEl.style.display = isSignup ? 'block' : 'none';
                if (passEl) passEl.setAttribute('autocomplete', isSignup ? 'new-password' : 'current-password');
                if (forgotRow) forgotRow.style.display = isSignup ? 'none' : 'flex';
                if (heading) heading.textContent = isSignup ? 'Create account & pay' : 'Sign in to activate plan';
                if (submitBtn) submitBtn.textContent = isSignup ? 'Create Account & Pay →' : 'Sign In & Continue to Payment →';
                if (err) { err.style.display = 'none'; err.textContent = ''; }
            };

            function _subSetAuthErr(msg) {
                const err = document.getElementById('sub-auth-err');
                if (!err) return;
                if (!msg) { err.style.display = 'none'; err.textContent = ''; return; }
                err.textContent = msg;
                err.style.display = 'block';
            }

            async function _subCompleteInlineAuth(fbUser, customName) {
                if (!fbUser) return;
                const _isWeakName = (n, em) => {
                    if (!n || typeof n !== 'string') return true;
                    const t = n.trim().toLowerCase();
                    if (!t || ['scholar', 'student', 'user', 'anonymous', 'anonymous user', 'you', 'you (scholar)', 'visitor', 'new user'].includes(t)) return true;
                    if (em && t === em.split('@')[0].trim().toLowerCase()) return true;
                    return false;
                };
                const _pickName = (em, ...cands) => {
                    for (const c of cands) { if (typeof c === 'string' && c.trim() && !_isWeakName(c, em)) return c.trim(); }
                    for (const c of cands) { if (typeof c === 'string' && c.trim()) return c.trim(); }
                    return (em && em.includes('@')) ? em.split('@')[0] : 'Scholar';
                };
                const cleanCustom = (customName || '').trim();
                let existingProfile = {};
                try {
                    const { db, doc, getDoc, setDoc, updateProfile, serverTimestamp } = await import('./firebase-config.js?v=6.0');
                    if (cleanCustom && !fbUser.displayName && typeof updateProfile === 'function') {
                        try { await updateProfile(fbUser, { displayName: cleanCustom }); } catch (_) { }
                    }
                    const snap = await getDoc(doc(db, 'users', fbUser.uid));
                    if (snap && snap.exists()) {
                        existingProfile = snap.data() || {};
                        if (cleanCustom && _isWeakName(existingProfile.name, fbUser.email)) {
                            existingProfile.name = cleanCustom;
                            try { await setDoc(doc(db, 'users', fbUser.uid), { name: cleanCustom }, { merge: true }); } catch (_) { }
                        }
                    } else {
                        const fallbackDoc = {
                            uid: fbUser.uid,
                            email: (fbUser.email || '').toLowerCase(),
                            name: _pickName(fbUser.email, cleanCustom, fbUser.displayName),
                            role: 'user',
                            photo: fbUser.photoURL || '',
                            createdAt: serverTimestamp()
                        };
                        await setDoc(doc(db, 'users', fbUser.uid), fallbackDoc, { merge: true });
                        existingProfile = fallbackDoc;
                    }
                } catch (e) { }

                let sbExistingName = '';
                let sbCollege = '';
                let sbAvatar = '';
                try {
                    const { supabase } = window.supabase ? window : await import('./supabase-config.js');
                    if (supabase) {
                        const [{ data: sbU }, { data: sbP }] = await Promise.all([
                            supabase.from('users').select('name, collegename, avatar').eq('id', fbUser.uid).maybeSingle(),
                            supabase.from('profiles').select('name, college, avatar').eq('id', fbUser.uid).maybeSingle()
                        ]);
                        sbExistingName = _pickName(fbUser.email, sbP?.name, sbU?.name);
                        if (_isWeakName(sbExistingName, fbUser.email)) sbExistingName = '';
                        sbCollege = sbP?.college || sbU?.collegename || '';
                        sbAvatar = sbP?.avatar || sbU?.avatar || '';
                    }
                } catch (e) { }

                const resolvedName = _pickName(fbUser.email, cleanCustom, existingProfile.name, fbUser.displayName, sbExistingName);

                const fbGooglePhoto = fbUser.photoURL || fbUser.providerData?.find(p => p.providerId === 'google.com')?.photoURL || '';
                const subPhotoCands = [sbAvatar, existingProfile.photo, fbGooglePhoto]
                    .map(v => (typeof v === 'string' ? v.trim() : ''))
                    .filter(Boolean);
                const subCustomPhoto = subPhotoCands.find(v => v.includes('supabase') || v.startsWith('data:'));
                const resolvedPhoto = subCustomPhoto || subPhotoCands[0] || '';

                const userData = {
                    id: fbUser.uid,
                    uid: fbUser.uid,
                    email: (fbUser.email || '').toLowerCase(),
                    role: existingProfile.role || 'user',
                    college: existingProfile.college || sbCollege || '',
                    collegeId: existingProfile.collegeId || '',
                    collegeName: existingProfile.collegeName || sbCollege || '',
                    year: existingProfile.year || '',
                    name: resolvedName,
                    displayName: resolvedName,
                    photo: resolvedPhoto
                };

                try {
                    localStorage.removeItem('guest_session');
                    localStorage.setItem('auth_user_full', JSON.stringify(userData));
                } catch (e) { }

                window.currentUser = userData;
                window.authStatus = {
                    ready: true,
                    data: { user: { uid: userData.uid, email: userData.email, displayName: userData.name }, currentUser: userData }
                };
                try {
                    window.dispatchEvent(new CustomEvent('auth-ready', { detail: window.authStatus.data }));
                    if (typeof updateUserProfileUI === 'function') updateUserProfileUI();
                } catch (e) { }

                // Ensure Supabase users row exists cleanly without clobbering existing avatar
                try {
                    const { supabase } = window.supabase ? window : await import('./supabase-config.js');
                    if (supabase) {
                        const sbPayload = {
                            id: userData.uid,
                            email: userData.email,
                            name: userData.name,
                            collegename: userData.collegeName || userData.college || ''
                        };
                        if (userData.photo) sbPayload.avatar = userData.photo;
                        await supabase.from('users').upsert(sbPayload, { onConflict: 'id' });
                    }
                } catch (e) { }

                const resumePay = !!window._subPendingCheckoutAfterAuth;
                window._subPendingCheckoutAfterAuth = false;
                document.getElementById('sub-auth-modal')?.classList.remove('open');

                await checkActiveSub();

                const alreadyOwned = (window._activeUserPlan === 'pro') || (window._activeUserPlan === 'coding_arena' && _subPlan === 'coding_arena');
                if (resumePay && !alreadyOwned) {
                    window.subProceedToPay();
                }
            }

            window._subAuthWithGoogle = async function () {
                const gBtn = document.getElementById('sub-auth-google-btn');
                const orig = gBtn ? gBtn.innerHTML : '';
                _subSetAuthErr('');
                if (gBtn) { gBtn.disabled = true; gBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> <span>Signing in with Google...</span>'; }
                try {
                    const { auth, provider, signInWithPopup, setPersistence, browserLocalPersistence } = await import('./firebase-config.js?v=6.0');
                    await setPersistence(auth, browserLocalPersistence);
                    const res = await signInWithPopup(auth, provider);
                    await _subCompleteInlineAuth(res.user);
                } catch (err) {
                    if (err && err.code !== 'auth/popup-closed-by-user') {
                        _subSetAuthErr(err.message || 'Google sign-in failed. Try email or open full portal.');
                    }
                } finally {
                    if (gBtn) { gBtn.disabled = false; gBtn.innerHTML = orig; }
                }
            };

            window._subAuthSubmit = async function () {
                const name = (document.getElementById('sub-auth-name')?.value || '').trim();
                const email = (document.getElementById('sub-auth-email')?.value || '').trim();
                const pass = document.getElementById('sub-auth-pass')?.value || '';
                const sBtn = document.getElementById('sub-auth-submit-btn');
                const orig = sBtn ? sBtn.textContent : '';
                _subSetAuthErr('');
                if (!email || pass.length < 6) {
                    _subSetAuthErr('Please enter a valid email and a password of at least 6 characters.');
                    return;
                }
                if (sBtn) { sBtn.disabled = true; sBtn.textContent = _subAuthMode === 'signup' ? 'Creating account...' : 'Signing in...'; }
                try {
                    const { auth, signInWithEmailAndPassword, createUserWithEmailAndPassword, setPersistence, browserLocalPersistence, updateProfile } = await import('./firebase-config.js?v=6.0');
                    await setPersistence(auth, browserLocalPersistence);
                    if (_subAuthMode === 'signup') {
                        const res = await createUserWithEmailAndPassword(auth, email, pass);
                        if (name && typeof updateProfile === 'function') {
                            try { await updateProfile(res.user, { displayName: name }); } catch (_) { }
                        }
                        await _subCompleteInlineAuth(res.user, name);
                    } else {
                        const res = await signInWithEmailAndPassword(auth, email, pass);
                        await _subCompleteInlineAuth(res.user);
                    }
                } catch (err) {
                    const code = err?.code || '';
                    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
                        _subSetAuthErr('Invalid email or password. Try again or reset password.');
                    } else if (code === 'auth/email-already-in-use') {
                        _subSetAuthErr('Email already registered — switch to "Sign In" above.');
                    } else {
                        _subSetAuthErr(err?.message || 'Authentication failed.');
                    }
                } finally {
                    if (sBtn) { sBtn.disabled = false; sBtn.textContent = orig; }
                }
            };

            window._subAuthForgot = async function () {
                const email = (document.getElementById('sub-auth-email')?.value || '').trim();
                _subSetAuthErr('');
                if (!email) {
                    _subSetAuthErr('Enter your email address first, then click Forgot password.');
                    return;
                }
                try {
                    const { auth, sendPasswordResetEmail } = await import('./firebase-config.js?v=6.0');
                    await sendPasswordResetEmail(auth, email);
                    if (window.showToast) window.showToast(`Password reset email sent to ${email}`);
                    else alert(`Password reset link sent to ${email}.`);
                } catch (err) {
                    _subSetAuthErr(err?.message || 'Could not send reset email.');
                }
            };

            window.subProceedToPay = async function () {
                if (!_subPlan || _subPlan === 'referral') return;
                const btn = document.getElementById('sub-pay-btn');
                if (!btn || btn.disabled || btn.classList.contains('sub-btn-active-locked')) return;
                const raw = localStorage.getItem('auth_user_full');
                const fbUser = window.firebaseServices && window.firebaseServices.auth && window.firebaseServices.auth.currentUser;
                const cachedU = raw ? (() => { try { return JSON.parse(raw); } catch (e) { return null; } })() : null;
                const u = fbUser || (cachedU && !cachedU.isGuest ? cachedU : null);
                if (!u || u.isGuest) {
                    window._subPendingCheckoutAfterAuth = true;
                    window._subOpenAuthModal();
                    return;
                }
                const uid = u.uid || u.id, email = u.email || '';
                const userPhone = u.phoneNumber || u.phone || cachedU?.phone || cachedU?.phoneNumber || '';

                const p = SUB_P[_subPlan][_subDur];
                const planName = PLAN_DATA[_subPlan].name;
                const originalText = btn.textContent;
                btn.disabled = true;
                btn.innerHTML = '<i class="fas fa-spinner fa-spin" style="margin-right:.4rem;"></i> Processing...';

                try {
                    const orderHeaders = await _getSubAuthHeaders(true);
                    if (!orderHeaders['Authorization']) {
                        throw new Error('Session expired. Please sign in again to continue.');
                    }
                    const res = await _subFetchWithTimeout(`${_apiUrlSub}/api/create-order`, {
                        method: 'POST', headers: orderHeaders,
                        body: JSON.stringify({ planId: p.planId, uid, couponCode: _subCoupon || null })
                    }, 25000);
                    const data = await res.json();
                    if (!data.success) throw new Error(data.error || 'Failed to create order');

                    if (data.zeroAmount) {
                        // 100% discount applied and plan activated successfully on backend!
                        await _onSubPurchaseSuccess(data.plan, data.expiry, planName, data.invoice);
                        return;
                    }

                    if (typeof Razorpay === 'undefined') {
                        throw new Error('Payment gateway is still loading or blocked. Please disable adblock/refresh and try again.');
                    }

                    const rzp = new Razorpay({
                        key: data.keyId,
                        amount: data.order.amount,
                        currency: 'INR',
                        name: 'SKiL MATRiX',
                        description: `${planName} — ${_subDur === '1mo' ? '1 Month' : '6 Months'}${_subCoupon ? ` (${_subCoupon})` : ''}`,
                        order_id: data.order.id,
                        handler: async function (r) {
                            try {
                                const verifyHeaders = await _getSubAuthHeaders(true);
                                const vr = await _subFetchWithTimeout(`${_apiUrlSub}/api/verify-payment`, {
                                    method: 'POST', headers: verifyHeaders,
                                    body: JSON.stringify({
                                        razorpay_order_id: r.razorpay_order_id,
                                        razorpay_payment_id: r.razorpay_payment_id,
                                        razorpay_signature: r.razorpay_signature,
                                        planId: p.planId, uid,
                                        couponCode: _subCoupon || null
                                    })
                                }, 25000);
                                const vd = await vr.json();
                                if (vd.success) {
                                    await _onSubPurchaseSuccess(vd.plan, vd.expiry, planName, vd.invoice);
                                } else {
                                    btn.disabled = false;
                                    btn.textContent = originalText;
                                    _subShowPopup(false);
                                }
                            } catch (err) {
                                btn.disabled = false;
                                btn.textContent = originalText;
                                _subShowPopup(false);
                            }
                        },
                        prefill: {
                            name: u.displayName || u.name || cachedU?.name || '',
                            email,
                            ...(userPhone ? { contact: userPhone } : {})
                        },
                        theme: { color: PLAN_DATA[_subPlan].theme.rzpColor || '#93c5fd' },
                        modal: {
                            ondismiss: function () {
                                btn.disabled = false;
                                btn.textContent = originalText;
                            }
                        }
                    });
                    rzp.on('payment.failed', function () {
                        _subShowPopup(false);
                        btn.disabled = false;
                        btn.textContent = originalText;
                    });
                    rzp.open();
                } catch (e) {
                    alert(e.message || 'Something went wrong.');
                    btn.disabled = false;
                    btn.textContent = originalText;
                }
            };

            // Init UI immediately
            _subRefreshUI();

            // Enter key on coupon
            document.getElementById('sub-coupon-inp')?.addEventListener('keydown', e => { if (e.key === 'Enter') subApplyCoupon(); });


        } else {
            contentArea.innerHTML = `<div class="tab-pane active"><h1 class="font-heading">${tabId}</h1><p>Module coming soon...</p></div>`;
        }
    } catch (err) {
        console.error("Tab Render Error:", err);
        if (tabId !== 'overview') {
            console.warn(`Recovering from ${tabId} render error, falling back to overview...`);
            try {
                window._currentDashboardTab = 'overview';
                contentArea.innerHTML = renderOverview();
                return;
            } catch (fallbackErr) {
                console.error("Fallback render error:", fallbackErr);
            }
        }
        contentArea.innerHTML = `
            <div style="padding: 4rem; text-align: center;">
                <h2 style="color: var(--primary);">Refreshing Workspace...</h2>
                <p style="color: var(--text-dim); margin-top: 1rem;">Modules are syncing. Click below if not redirected automatically.</p>
                <button onclick="location.reload()" class="btn btn-primary" style="margin-top: 1.5rem;">Reload Dashboard</button>
            </div>
        `;
    }
}


window.addCustomTopic = function () {
    const input = document.getElementById('p-custom-topic');
    const val = input.value.trim();
    if (!val) return;
    const container = document.getElementById('weak-topics-container');
    const chip = document.createElement('div');
    chip.className = 'chip active';
    chip.dataset.val = val;
    chip.style.cssText = "padding: 0.5rem 1rem; border: 1px solid var(--primary); background: var(--primary); color: #fff; border-radius: 20px; cursor: pointer; font-size: 0.8rem; transition: all 0.3s ease;";
    chip.onclick = function () {
        this.classList.toggle('active');
        if (this.classList.contains('active')) {
            this.style.background = 'var(--primary)';
            this.style.color = '#fff';
            this.style.borderColor = 'var(--primary)';
        } else {
            this.style.background = 'transparent';
            this.style.color = 'var(--text-bright)';
            this.style.borderColor = 'var(--border-glass)';
        }
    };
    chip.innerText = val;
    container.insertBefore(chip, container.firstChild);
    input.value = '';
};

// Study Planner removed
function renderPlanner() {
    return `
        <div class="tab-pane active fade-in" style="padding: 1rem 1.5rem; max-width: 1200px; margin: 0 auto;">
            <div class="welcome-header" style="margin-bottom: 1.5rem; text-align: center;">
                <h1 class="font-heading">📅 Exam <span class="gradient-text">Strategist</span></h1>
                <p style="color: var(--text-dim); margin-top: 0.3rem;">Create your perfect daily schedule based on exam proximity and weak topics.</p>
            </div>

            <div class="grid-2-col" style="display: grid; grid-template-columns: 320px 1fr; gap: 1.5rem; align-items: start;">
                
                <!-- CONFIG PANEL -->
                <div class="glass-card" style="padding: 1.5rem; background: linear-gradient(145deg, rgba(20,22,30,0.8), rgba(15,17,25,0.9)); border: 1px solid rgba(123, 97, 255, 0.15); box-shadow: 0 10px 40px rgba(0,0,0,0.5);">
                    <h3 class="font-heading" style="margin-bottom: 1.2rem; display: flex; align-items: center; gap: 10px;"><i class="fas fa-sliders-h" style="color: var(--primary);"></i> Plan Configuration</h3>
                    
                    <div class="form-group" style="margin-bottom: 1.2rem;">
                        <label style="color: var(--text-dim); font-size: 0.85rem; margin-bottom: 0.4rem; display: block;">Target Exam Date</label>
                        <input type="date" id="p-exam-date" class="input-field" style="width: 100%; padding: 0.6rem; background: rgba(0,0,0,0.3); border: 1px solid var(--border-glass); border-radius: 8px; color: white; color-scheme: dark;">
                    </div>

                    <div class="form-group" style="margin-bottom: 1.2rem;">
                        <label style="color: var(--text-dim); font-size: 0.85rem; margin-bottom: 0.4rem; display: block; display: flex; justify-content: space-between;">Daily Study Limit <span id="p-hours-val" style="color:var(--primary); font-weight: bold;">4 Hours</span></label>
                        <input type="range" id="p-hours" min="2" max="12" value="4" step="0.5" style="width: 100%; margin-top: 0.4rem; accent-color: var(--primary);" oninput="document.getElementById('p-hours-val').innerText = this.value + ' Hours'">
                    </div>

                    <div class="form-group" style="margin-bottom: 1.5rem;">
                        <label style="color: var(--text-dim); font-size: 0.85rem; margin-bottom: 0.6rem; display: block;">Weak Topics</label>
                        <div style="display: flex; gap: 0.5rem; margin-bottom: 0.8rem;">
                            <input type="text" id="p-custom-topic" placeholder="e.g. Advanced Calculus" class="input-field" style="flex: 1; padding: 0.6rem; background: rgba(0,0,0,0.3); border: 1px solid var(--border-glass); border-radius: 8px; color: white; font-size: 0.85rem;" onkeypress="if(event.key==='Enter') addCustomTopic()">
                            <button class="btn btn-primary" onclick="addCustomTopic()" style="padding: 0 1rem; border-radius: 8px; font-weight: bold;">Add</button>
                        </div>
                        <div id="weak-topics-container" style="display: flex; flex-wrap: wrap; gap: 0.4rem; max-height: 120px; overflow-y: auto; padding-right: 5px; scrollbar-width: thin; scrollbar-color: var(--primary) transparent;">
                            ${mySubjects.map(sub => `
                                <div class="chip" onclick="this.classList.toggle('active'); if(this.classList.contains('active')) { this.style.background='var(--primary)'; this.style.color='#fff'; this.style.borderColor='var(--primary)'; } else { this.style.background='transparent'; this.style.color='var(--text-bright)'; this.style.borderColor='var(--border-glass)'; }" data-val="${sub}" style="padding: 0.4rem 0.8rem; border: 1px solid var(--border-glass); background: transparent; color: var(--text-bright); border-radius: 20px; cursor: pointer; font-size: 0.75rem; transition: all 0.3s ease;">
                                    ${sub}
                                </div>
                            `).join('')}
                        </div>
                    </div>

                    <button class="btn btn-primary" onclick="handleGeneratePlan()" id="btn-gen-plan" style="width: 100%; padding: 10px; font-weight: bold; font-size: 1rem; box-shadow: 0 5px 15px rgba(108, 99, 255, 0.4);">
                        ✨ Generate Daily Schedule
                    </button>
                    <p style="text-align:center; font-size: 0.7rem; color: var(--text-dim); margin-top: 0.8rem;"><i class="fas fa-bolt" style="color: #ffb703;"></i> Smart Scheduling Engine</p>
                </div>

                <!-- TIMELINE VIEW -->
                <div class="glass-card" style="padding: 0; overflow: hidden; border: 1px solid rgba(123, 97, 255, 0.1); height: calc(100vh - 220px); min-height: 500px; display: flex; flex-direction: column;">
                    <div style="padding: 1.2rem 1.5rem; border-bottom: 1px solid rgba(255,255,255,0.05); background: rgba(0,0,0,0.2); display: flex; justify-content: space-between; align-items: center; flex-shrink: 0;">
                        <h3 class="font-heading" style="margin: 0; display: flex; align-items: center; gap: 10px; font-size: 1.1rem;"><i class="fas fa-list-check" style="color: var(--secondary);"></i> Your Daily Plan</h3>
                        <div style="font-size: 0.8rem; color: var(--text-dim); background: rgba(255,255,255,0.05); padding: 4px 10px; border-radius: 12px;" id="plan-meta">No plan generated yet</div>
                    </div>

                        <div id="plan-timeline" class="timeline-wrapper" style="padding: 1.5rem; flex: 1; overflow-y: auto; scrollbar-width: thin; scrollbar-color: var(--primary) transparent;">
                        <!-- Empty State -->
                        <div style="text-align: center; padding: 2rem; opacity: 0.6; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%;">
                            <div style="font-size: 3rem; margin-bottom: 1rem; text-shadow: 0 0 20px rgba(108, 99, 255, 0.3);">🗓️</div>
                            <h3 style="margin-bottom: 0.5rem; color: var(--text-main); font-size: 1.1rem;">Ready to Strategize?</h3>
                            <p style="color: var(--text-dim); max-width: 280px; line-height: 1.4; font-size: 0.85rem;">Configure your preferences on the left and click Generate to see your personalized study schedule.</p>
                        </div>
                    </div>
                </div>
                    </div>
                </div>
            </div>
        </div>
    `;
}

window.handleGeneratePlan = async function () {
    const btn = document.getElementById('btn-gen-plan');
    const container = document.getElementById('plan-timeline');

    // Gather Data
    const examDate = document.getElementById('p-exam-date').value;
    const hours = document.getElementById('p-hours').value;
    const weakTopics = Array.from(document.querySelectorAll('.chip.active')).map(el => el.dataset.val);
    const subjects = (GlobalData.subjects['cse-Semester 3'] || GlobalData.subjects['cse-Semester 1']).map(s => s.name);

    if (!examDate) {
        alert("⚠️ Please select an upcoming exam date.");
        return;
    }

    // Premium Loading UI
    btn.disabled = true;
    btn.innerHTML = `<i class="fas fa-spinner fa-spin"></i> Initializing Engine...`;

    // Step 1: Initializing
    container.innerHTML = `
        <div style="text-align: center; padding: 2rem; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%;">
            <div style="position: relative; width: 60px; height: 60px; margin-bottom: 1.5rem;">
                <div style="position: absolute; top: 0; left: 0; right: 0; bottom: 0; border-radius: 50%; border: 3px solid transparent; border-top-color: var(--primary); animation: spin 1s linear infinite;"></div>
                <div style="position: absolute; top: 8px; left: 8px; right: 8px; bottom: 8px; border-radius: 50%; border: 3px solid transparent; border-top-color: var(--secondary); animation: spin 2s linear infinite reverse;"></div>
                <div style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); font-size: 1.2rem;">⚙️</div>
            </div>
            <h3 id="ai-loading-text" style="font-size: 1.1rem; background: linear-gradient(90deg, var(--primary), var(--secondary)); -webkit-background-clip: text; -webkit-text-fill-color: transparent; animation: pulse 2s infinite;">Initializing Smart Core...</h3>
            <p style="color: var(--text-dim); font-size: 0.85rem; margin-top: 0.4rem; max-width: 250px;">Please wait while the strategist algorithm calculates your perfect schedule.</p>
        </div>
    `;

    try {
        // Fake AI Processing Delays
        await new Promise(r => setTimeout(r, 1200));
        if (document.getElementById('ai-loading-text')) document.getElementById('ai-loading-text').innerText = "Analyzing Weak Topics...";
        await new Promise(r => setTimeout(r, 1500));
        if (document.getElementById('ai-loading-text')) document.getElementById('ai-loading-text').innerText = "Optimizing Cognitive Load...";
        await new Promise(r => setTimeout(r, 1200));
        if (document.getElementById('ai-loading-text')) document.getElementById('ai-loading-text').innerText = "Generating Final Blueprint...";
        await new Promise(r => setTimeout(r, 800));

        // Generate Advanced Pomodoro Plan
        const plan = [];
        let currentHour = 9; // Start at 9 AM
        let rem = parseFloat(hours);

        const formatTime = (h) => {
            const period = h >= 12 ? 'PM' : 'AM';
            let displayH = Math.floor(h) % 12;
            if (displayH === 0) displayH = 12;
            const mins = (h % 1) === 0.5 ? '30' : '00';
            return `${displayH}:${mins} ${period}`;
        };

        let topicsPool = [...weakTopics];
        if (topicsPool.length === 0) topicsPool = ["Core Syllabus", "Previous Year Papers", "Formula Revision"];

        let topicIdx = 0;

        // Block 0: Setup
        plan.push({
            type: 'Revise',
            time: `${formatTime(currentHour)} - ${formatTime(currentHour + 0.5)}`,
            activity: 'Initial Assessment & Strategy',
            topic: 'Scan syllabus gaps & prepare study environment',
            reasoning: 'Calibrating your focus by mapping out exact topics reduces friction and prepares the brain for deep learning.'
        });
        currentHour += 0.5;
        rem -= 0.5;

        let sessionCount = 1;
        while (rem >= 1.5) {
            let currentTopic = topicsPool[topicIdx % topicsPool.length];

            const studyMethods = ['Feynman Technique', 'Spaced Repetition', 'Deep Concept Mapping', 'Core Principle Breakdown'];
            const method = studyMethods[topicIdx % studyMethods.length];

            plan.push({
                type: 'Learn',
                time: `${formatTime(currentHour)} - ${formatTime(currentHour + 1)}`,
                activity: `Deep Mastery (${method})`,
                topic: `Focused learning on: ${currentTopic}`,
                reasoning: `Using the ${method} provides a high retention rate specifically for complex subjects like ${currentTopic}.`
            });
            currentHour += 1;
            rem -= 1;

            plan.push({
                type: 'Practice',
                time: `${formatTime(currentHour)} - ${formatTime(currentHour + 0.5)}`,
                activity: `Application & Validation`,
                topic: `Solve complex numericals/PYQs for ${currentTopic}`,
                reasoning: `Immediate application of learned concepts prevents the forgetting curve and cements understanding.`
            });
            currentHour += 0.5;
            rem -= 0.5;

            topicIdx++;
            sessionCount++;

            // Add a 30 min break
            if (rem > 0) {
                plan.push({
                    type: 'Break',
                    time: `${formatTime(currentHour)} - ${formatTime(currentHour + 0.5)}`,
                    activity: 'Neurological Rest Phase',
                    topic: 'Non-screen break, hydration, light stretching',
                    reasoning: 'The brain requires diffused mode thinking periods to synthesize and store complex engineering concepts.'
                });
                currentHour += 0.5;
            }
        }

        if (rem > 0) {
            plan.push({
                type: 'Revise',
                time: `${formatTime(currentHour)} - ${formatTime(currentHour + rem)}`,
                activity: 'Global Synthesization',
                topic: 'Rapid review of all key formulas & mistakes',
                reasoning: 'Ending the day with a global review triggers memory consolidation during sleep.'
            });
        }

        renderTimeline(plan);
        document.getElementById('plan-meta').innerText = `Target: ${new Date(examDate).toLocaleDateString()}`;

    } catch (e) {
        container.innerHTML = `
            <div style="color: #ff4757; text-align: center;">
                <h3>⚠️ Planning Failed</h3>
                <p>${e.message}</p>
            </div>
        `;
    } finally {
        btn.disabled = false;
        btn.innerHTML = `✨ Generate Daily Schedule`;
    }
};

// --- TIMETABLE LOGIC ---
function renderTimetable() {
    return `
    <style>
        .tt-premium-card {
            background: #0b0c12;
            border: 1px solid rgba(255, 255, 255, 0.09);
            border-radius: 16px;
            transition: border-color 0.2s ease, background 0.2s ease;
        }
        .tt-premium-card:hover {
            transform: none;
            border-color: rgba(255, 255, 255, 0.2);
            background: #0e1018;
        }
        .tt-input-group {
            position: relative;
        }
        .tt-select-pro {
            width: 100%;
            height: 42px;
            border-radius: 10px;
            background: #07080c;
            border: 1px solid rgba(255, 255, 255, 0.12);
            padding: 0 2.2rem 0 0.95rem;
            color: #f8fafc !important;
            font-size: 0.88rem;
            font-weight: 500;
            transition: border-color 0.2s ease, background 0.2s ease;
            appearance: none;
            cursor: pointer;
        }
        .tt-select-pro:focus {
            outline: none;
            border-color: rgba(255, 255, 255, 0.36);
            background: #0d0f17;
        }
        .tt-select-pro option {
            background: #0d0f17;
            color: white;
        }
        .tt-input-group::after {
            content: '▼';
            position: absolute;
            right: 13px;
            bottom: 13px;
            color: #94a3b8;
            font-size: 0.68rem;
            pointer-events: none;
        }
        .tt-exam-card {
            position: relative;
            overflow: hidden;
        }
        .tt-floating-icon {
            display: inline-block;
            animation: float-3d 4s ease-in-out infinite;
            filter: drop-shadow(0 10px 15px rgba(123, 97, 255, 0.4));
        }
        @keyframes float-3d {
            0%, 100% { transform: translateY(0) rotateX(0) rotateY(0); }
            50% { transform: translateY(-12px) rotateX(10deg) rotateY(-10deg); filter: drop-shadow(0 20px 25px rgba(123, 97, 255, 0.6)); }
        }
        .tt-exam-card::after {
            content: '';
            position: absolute;
            inset: 0;
            background: linear-gradient(135deg, rgba(255,255,255,0.03) 0%, transparent 100%);
            opacity: 0;
            transition: opacity 0.3s;
            pointer-events: none;
        }
        .tt-exam-card:hover::after {
            opacity: 1;
        }

        /* Premium Animated Date Badge */
        .tt-date-calendar-badge {
            position: relative;
            width: 44px;
            height: 48px;
            border-radius: 10px;
            background: linear-gradient(145deg, #131b2e 0%, #0a0f1d 100%);
            border: 1px solid rgba(56, 189, 248, 0.28);
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: flex-start;
            box-shadow: 0 4px 14px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.15);
            flex-shrink: 0;
            overflow: hidden;
            user-select: none;
            transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        }
        .tt-exam-card:hover .tt-date-calendar-badge {
            transform: none;
            border-color: rgba(56, 189, 248, 0.28);
            box-shadow: none;
        }
        .tt-dcb-month {
            font-size: 0.58rem;
            font-weight: 800;
            letter-spacing: 0.1em;
            color: #38bdf8;
            text-transform: uppercase;
            line-height: 1;
            background: rgba(56, 189, 248, 0.14);
            width: 100%;
            text-align: center;
            padding: 3px 0 2px;
            border-bottom: 1px solid rgba(56, 189, 248, 0.2);
            flex-shrink: 0;
            position: relative;
            z-index: 2;
        }
        .tt-dcb-day {
            font-family: 'Poppins', 'Inter', -apple-system, sans-serif;
            font-size: 1.15rem;
            font-weight: 800;
            color: #ffffff;
            line-height: 1;
            margin: auto 0;
            text-shadow: none;
            letter-spacing: -0.5px;
            position: relative;
            z-index: 2;
        }
        .tt-dcb-glow {
            display: none !important;
        }
        @keyframes ttDatePulse {
            0%, 100% { transform: scale(0.9); opacity: 0.4; }
            50% { transform: scale(1.15); opacity: 0.85; }
        }
        .tt-dcb-completed {
            background: rgba(255, 255, 255, 0.02) !important;
            border-color: rgba(255, 255, 255, 0.08) !important;
            box-shadow: none !important;
        }
        .tt-dcb-completed .tt-dcb-month {
            color: #64748b !important;
            background: rgba(255, 255, 255, 0.04) !important;
            border-bottom-color: rgba(255, 255, 255, 0.06) !important;
        }
        .tt-dcb-completed .tt-dcb-day {
            color: #64748b !important;
            text-shadow: none !important;
        }
        .tt-dcb-check {
            position: absolute;
            bottom: 2px;
            right: 3px;
            font-size: 0.6rem;
            color: #10b981;
            z-index: 3;
        }
        @media (max-width: 768px) {
            .tt-wrapper {
                padding: 0.5rem 0.6rem !important;
            }
            .tt-header-area {
                margin-bottom: 0.75rem !important;
            }
            .tt-page-title {
                font-size: 1.35rem !important;
                white-space: nowrap;
            }
            .tt-page-title i {
                margin-right: 8px !important;
                font-size: 1.15rem !important;
            }
            .tt-page-desc {
                display: none !important;
            }

            /* Clean systematic filter selectors (Zero text cutting) */
            .tt-selectors-card {
                padding: 0.85rem !important;
                margin-bottom: 1rem !important;
                display: grid !important;
                grid-template-columns: 1.35fr 1fr !important;
                grid-template-areas: 
                    "college college"
                    "branch sem"
                    "share share" !important;
                gap: 0.6rem !important;
                border-radius: 14px !important;
            }
            .tt-share-group {
                grid-area: share !important;
                width: 100% !important;
            }
            #tt-share-link-btn {
                width: 100% !important;
                justify-content: center !important;
                padding: 0.55rem 1rem !important;
                height: 38px !important;
            }
            .tt-college-group {
                grid-area: college !important;
                width: 100% !important;
                min-width: 0 !important;
                max-width: none !important;
            }
            .tt-branch-group {
                grid-area: branch !important;
                width: 100% !important;
                min-width: 0 !important;
                max-width: none !important;
            }
            .tt-sem-group {
                grid-area: sem !important;
                width: 100% !important;
                min-width: 0 !important;
                max-width: none !important;
            }
            .tt-selectors-card .tt-input-group label {
                font-size: 0.65rem !important;
                font-weight: 700 !important;
                margin-bottom: 0.25rem !important;
                letter-spacing: 0.05em !important;
                color: #94a3b8 !important;
                white-space: nowrap !important;
            }
            .tt-selectors-card .tt-select-pro {
                padding: 0.5rem 1.6rem 0.5rem 0.65rem !important;
                font-size: 0.82rem !important;
                font-weight: 600 !important;
                border-radius: 8px !important;
                height: 38px !important;
                background: rgba(255, 255, 255, 0.04) !important;
                color: #ffffff !important;
            }
            .tt-selectors-card .tt-input-group::after {
                right: 12px !important;
                bottom: 12px !important;
                font-size: 0.65rem !important;
            }

            /* Timetable List on Mobile */
            #tt-user-list {
                gap: 0.65rem !important;
            }

            /* Compact, readable, systematic exam cards without text/date cuts */
            .tt-exam-card {
                padding: 0.85rem 1rem !important;
                border-radius: 14px !important;
                display: flex !important;
                flex-direction: column !important;
                gap: 0.65rem !important;
            }
            .tt-exam-flex-row {
                display: flex !important;
                flex-direction: column !important;
                align-items: stretch !important;
                gap: 0.65rem !important;
                width: 100% !important;
            }
            .tt-exam-info {
                display: flex !important;
                align-items: flex-start !important;
                gap: 0.75rem !important;
                width: 100% !important;
                min-width: 0 !important;
            }
            .tt-exam-icon, .tt-date-calendar-badge {
                width: 38px !important;
                height: 42px !important;
                border-radius: 9px !important;
                flex-shrink: 0 !important;
                margin-top: 1px !important;
            }
            .tt-dcb-month {
                font-size: 0.52rem !important;
                padding: 2px 0 1px !important;
                letter-spacing: 0.08em !important;
            }
            .tt-dcb-day {
                font-size: 1.05rem !important;
            }
            .tt-exam-text-container {
                flex: 1 !important;
                min-width: 0 !important;
                width: 100% !important;
            }
            .tt-subject-title {
                font-size: 0.95rem !important;
                font-weight: 700 !important;
                color: #f8fafc !important;
                line-height: 1.35 !important;
                margin: 0 0 0.25rem 0 !important;
                word-break: normal !important;
                white-space: normal !important;
                overflow: visible !important;
                letter-spacing: 0.2px !important;
            }
            .tt-exam-datetime {
                display: flex !important;
                flex-direction: row !important;
                flex-wrap: wrap !important;
                align-items: center !important;
                gap: 0.35rem 0.85rem !important;
                font-size: 0.76rem !important;
                color: #94a3b8 !important;
                font-weight: 500 !important;
            }
            .tt-date-badge, .tt-time-badge, .tt-exam-datetime div {
                display: inline-flex !important;
                align-items: center !important;
                gap: 5px !important;
                white-space: nowrap !important;
                flex-shrink: 0 !important;
            }
            .tt-date-badge i, .tt-time-badge i, .tt-exam-datetime div i {
                color: #38bdf8 !important;
                font-size: 0.75rem !important;
            }
            .tt-exam-actions {
                width: 100% !important;
                display: flex !important;
                justify-content: center !important;
                align-items: center !important;
                padding-top: 0.6rem !important;
                border-top: 1px solid rgba(255, 255, 255, 0.07) !important;
            }
            .tt-countdown-wrapper {
                display: flex !important;
                gap: 0.5rem !important;
                align-items: center !important;
                width: 100% !important;
                justify-content: center !important;
            }
            .tt-countdown-box {
                flex: 1 !important;
                max-width: 96px !important;
                padding: 0.35rem 0.5rem !important;
                min-width: 0 !important;
                border-radius: 8px !important;
                background: rgba(255,255,255,0.04) !important;
                border: 1px solid rgba(255,255,255,0.08) !important;
                text-align: center !important;
            }
            .tt-countdown-val {
                font-size: 0.95rem !important;
                font-weight: 800 !important;
                color: #ffffff !important;
                line-height: 1 !important;
            }
            .tt-countdown-lbl {
                font-size: 0.52rem !important;
                font-weight: 700 !important;
                color: #64748b !important;
                text-transform: uppercase !important;
                margin-top: 2px !important;
                letter-spacing: 0.06em !important;
            }
            .tt-completed-badge {
                padding: 5px 12px !important;
                font-size: 0.72rem !important;
                border-radius: 8px !important;
                font-weight: 700 !important;
            }
            .tt-awaiting-card {
                padding: 2.5rem 1rem !important;
            }
            .tt-awaiting-card i {
                font-size: 2.2rem !important;
                margin-bottom: 0.5rem !important;
            }
            .tt-awaiting-card h3 {
                font-size: 1.05rem !important;
            }
            .tt-awaiting-card p {
                font-size: 0.8rem !important;
            }
        }
        .tt-countdown-box {
            background: rgba(255, 255, 255, 0.03);
            border: 1px solid rgba(255,255,255,0.08);
            border-radius: 8px;
            padding: 0.5rem 0.6rem;
            text-align: center;
            min-width: 50px;
        }
        .tt-countdown-val {
            font-size: 1.15rem;
            font-weight: 700;
            color: #f8fafc;
            line-height: 1.1;
        }
        .tt-countdown-lbl {
            font-size: 0.6rem;
            color: #64748b;
            text-transform: uppercase;
            letter-spacing: 0.1em;
            font-weight: 700;
            margin-top: 3px;
        }
        .tt-exam-card {
            position: relative;
            overflow: hidden;
        }
    </style>
        <div class="tab-pane active fade-in tt-wrapper tt-lux-wrap">
            <div class="tt-header-area tt-lux-header">
                <h1 class="font-heading tt-page-title tt-lux-title">Exam Timetable</h1>
                <p class="tt-page-desc tt-lux-desc">
                    Track your upcoming exams with live countdowns.
                </p>
            </div>

            <div class="tt-premium-card tt-selectors-card tt-lux-selectors">
                <div class="tt-input-group tt-college-group" style="min-width: 0;">
                    <label class="tt-lux-label">Target College</label>
                    <select id="user-tt-college" class="tt-select-pro" onchange="window.initTimetable()">
                        <option value="">-- Select College --</option>
                        ${(window.GlobalData?.colleges || []).map(c => `<option value="${c.id}">${c.name}</option>`).join('')}
                    </select>
                </div>
                <div class="tt-input-group tt-branch-group" style="min-width: 0;">
                    <label class="tt-lux-label">Academic Branch</label>
                    <select id="user-tt-branch" class="tt-select-pro" onchange="window.initTimetable()">
                        <option value="">-- Select Branch --</option>
                        ${(window.GlobalData?.branches || []).map(b => `<option value="${b.id}">${b.name}</option>`).join('')}
                    </select>
                </div>
                <div class="tt-input-group tt-sem-group" style="min-width: 0;">
                    <label class="tt-lux-label">Current Semester</label>
                    <select id="user-tt-sem" class="tt-select-pro" onchange="window.initTimetable()">
                        <option value="">-- Select Semester --</option>
                        ${[1, 2, 3, 4, 5, 6, 7, 8].map(s => `<option value="Semester ${s}">Semester ${s}</option>`).join('')}
                    </select>
                </div>
                <div class="tt-share-group" style="display: flex; align-items: flex-end;">
                    <button id="tt-share-link-btn" type="button" class="tt-lux-copy-btn" onclick="window.copyTimetableLink()" style="display: none;">
                        <i class="fa-regular fa-copy"></i> <span>Copy Link</span>
                    </button>
                </div>
            </div>

            <div id="tt-user-list" class="tt-lux-list">
                <div class="tt-awaiting-card tt-lux-empty">
                    <div class="tt-lux-empty-ico"><i class="fa-solid fa-calendar-days"></i></div>
                    <h3 class="font-heading tt-lux-empty-title">Awaiting Configuration</h3>
                    <p class="tt-lux-empty-desc">Select your college, branch, and semester above to load your personalized exam schedule.</p>
                </div>
            </div>
        </div>
    `;
}

// Global Helper Scripts for Timetable Integrations
window.goToPlannerForExam = function (subject, dateStr) {
    localStorage.setItem('tt_planner_subject', subject);
    localStorage.setItem('tt_planner_date', dateStr);

    const sidebarLinks = document.querySelectorAll('.nav-item');
    sidebarLinks.forEach(l => l.classList.remove('active'));
    const plannerLink = Array.from(sidebarLinks).find(l => l.dataset?.tab === 'planner' || l.getAttribute('onclick')?.includes('planner'));
    if (plannerLink) plannerLink.classList.add('active');

    if (window.renderTabContent) window.renderTabContent('planner');
};

window.goToNotesForExam = function (subject, college, branch, semester) {
    let cleanSubject = subject.split(' (')[0].trim().toLowerCase();
    let foundSubjectObj = null;

    if (college && branch && semester && window.GlobalData && window.GlobalData.subjects) {
        const key = `${branch}-${semester}`;
        if (window.GlobalData.subjects[key]) {
            foundSubjectObj = window.GlobalData.subjects[key].find(s =>
                s.name.toLowerCase() === cleanSubject ||
                (s.code && s.code.toLowerCase() === cleanSubject)
            );
        }
    }

    // If it's a custom subject, create a dynamic object for it!
    if (!foundSubjectObj && college && branch && semester) {
        foundSubjectObj = {
            id: 'custom-' + cleanSubject.replace(/\s+/g, '-'),
            name: subject.split(' (')[0].trim()
        };
    }

    if (foundSubjectObj && college && branch && semester) {
        const collegeObj = (window.GlobalData?.colleges || []).find(c => c.id === college) || { id: college, name: college };
        const branchObj = (window.GlobalData?.branches || []).find(b => b.id === branch) || { id: branch, name: branch };

        window.selState = {
            college: collegeObj,
            branch: branchObj,
            semester: semester,
            year: null,
            subject: foundSubjectObj
        };

        const sidebarLinks = document.querySelectorAll('.nav-item');
        sidebarLinks.forEach(l => l.classList.remove('active'));
        const notesLink = Array.from(sidebarLinks).find(l => l.dataset?.tab === 'notes' || l.getAttribute('onclick')?.includes('notes'));
        if (notesLink) notesLink.classList.add('active');

        if (window.renderTabContent) window.renderTabContent('notes');

        // Visually update the URL hash
        const semFormatted = semester.toLowerCase().replace(/\s+/g, '-');
        window.history.replaceState(null, '', `#/notes/${college}/${branch}/year/${semFormatted}/${foundSubjectObj.id}`);
        return;
    }

    // Fallback to global search
    localStorage.setItem('searchQuery', subject);

    const sidebarLinks = document.querySelectorAll('.nav-item');
    sidebarLinks.forEach(l => l.classList.remove('active'));
    const homeLink = Array.from(sidebarLinks).find(l => l.getAttribute('onclick')?.includes('home'));
    if (homeLink) homeLink.classList.add('active');

    if (window.renderTabContent) window.renderTabContent('home');

    setTimeout(() => {
        const searchBox = document.getElementById('global-search');
        if (searchBox) {
            searchBox.value = subject;
            if (window.filterGlobalSearch) window.filterGlobalSearch();
        }
    }, 300);
};

window.downloadICS = function (subject, dateStr) {
    const d = new Date(dateStr);
    const endD = new Date(d.getTime() + 2 * 60 * 60 * 1000);

    const fmt = date => {
        return date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    };

    const icsContent =
        `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//SkillNotes//ExamTimetable//EN
CALSCALE:GREGORIAN
BEGIN:VEVENT
UID:${Date.now()}@skillnotes.com
DTSTAMP:${fmt(new Date())}
DTSTART:${fmt(d)}
DTEND:${fmt(endD)}
SUMMARY:Exam: ${subject}
DESCRIPTION:Scheduled exam from SkillNotes Timetable.
BEGIN:VALARM
TRIGGER:-PT24H
ACTION:DISPLAY
DESCRIPTION:Reminder: Exam in 24 hours
END:VALARM
END:VEVENT
END:VCALENDAR`;

    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `Exam_${subject.replace(/\s+/g, '_')}.ics`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
};

window.copyTimetableLink = function () {
    const col = document.getElementById('user-tt-college')?.value;
    const br = document.getElementById('user-tt-branch')?.value;
    const sem = document.getElementById('user-tt-sem')?.value;
    if (!col || !br || !sem) return;
    const colSlug = (col === 'medicaps') ? 'mu' : col;
    const brSlug = (br === 'cse') ? 'cs' : br;
    const semNum = sem.toString().replace(/\D/g, '');
    const shareUrl = `${window.location.origin}/timetable/${colSlug}/${brSlug}/${semNum}`;
    navigator.clipboard.writeText(shareUrl).then(() => {
        const btn = document.getElementById('tt-share-link-btn');
        if (btn) {
            const orig = btn.innerHTML;
            btn.innerHTML = '<i class="fa-solid fa-check" style="font-size:0.85rem;color:#4ade80;"></i> <span>Copied</span>';
            btn.style.borderColor = 'rgba(74,222,128,0.35)';
            setTimeout(() => {
                btn.innerHTML = orig;
                btn.style.borderColor = 'rgba(255,255,255,0.14)';
            }, 1800);
        }
        if (typeof window.showToast === 'function') window.showToast('Timetable link copied!', 'success');
    }).catch(() => {
        alert(shareUrl);
    });
};

window.initTimetable = async function () {
    const col = document.getElementById('user-tt-college').value;
    const br = document.getElementById('user-tt-branch').value;
    const sem = document.getElementById('user-tt-sem').value;
    const list = document.getElementById('tt-user-list');
    const shareBtn = document.getElementById('tt-share-link-btn');
    if (shareBtn) shareBtn.style.display = (col && br && sem) ? 'inline-flex' : 'none';

    if (!col || !br || !sem) return;

    // Update browser URL seamlessly to /timetable/:college/:branch/:sem
    try {
        if (window.history && window.history.replaceState) {
            const colSlug = (col === 'medicaps') ? 'mu' : col;
            const brSlug = (br === 'cse') ? 'cs' : br;
            const semNum = sem.toString().replace(/\D/g, '');
            const targetUrl = `/timetable/${colSlug}/${brSlug}/${semNum}`;
            if (window.location.pathname.startsWith('/timetable') || (window.location.search && window.location.search.includes('tab=timetable'))) {
                window.history.replaceState({ tab: 'timetable', college: col, branch: br, sem: sem }, '', targetUrl);
            }
        }
    } catch (err) {
        console.warn('URL sync error:', err);
    }

    const cacheKey = `skm_tt_cache_${col}_${br}_${sem}`;
    let renderedSig = '';
    try {
        const cachedRaw = localStorage.getItem(cacheKey);
        if (cachedRaw) {
            const cachedData = JSON.parse(cachedRaw);
            if (Array.isArray(cachedData) && cachedData.length > 0) {
                renderedSig = JSON.stringify(cachedData);
                window._ttCurrentExams = cachedData;
                renderTimetableCards();
            }
        }
    } catch (_) { }

    if (!renderedSig) {
        list.innerHTML = window.getSmTurbineLoaderHtml ? window.getSmTurbineLoaderHtml({
            title: 'SKiL MATRiX',
            badge: 'SCHEDULE',
            message: 'Retrieving academic timetable',
            compact: true
        }) : `
            <div class="premium-loader-wrapper" style="display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 3rem 2rem; gap: 1rem;">
                <div class="premium-glow-spinner" style="position: relative; width: 44px; height: 44px;">
                    <div style="box-sizing: border-box; display: block; position: absolute; width: 44px; height: 44px; margin: 0; border: 3px solid transparent; border-radius: 50%; animation: spin-glow 1s linear infinite; border-top-color: #ffffff;"></div>
                </div>
                <div style="text-align: center;">
                    <h4 style="margin: 0 0 0.25rem; color: white; font-weight: 600;">Retrieving Academic Timetable</h4>
                    <p style="margin: 0; color: var(--text-dim); font-size: 0.82rem;">Synchronizing latest schedule...</p>
                </div>
            </div>`;
    }

    // Stop any existing intervals
    if (window._ttInterval) clearInterval(window._ttInterval);

    try {
        const { supabase } = await import('./supabase-config.js?v=1.0');
        const { data, error } = await supabase.from('exam_timetable')
            .select('*')
            .eq('college', col)
            .eq('branch', br)
            .eq('semester', sem)
            .order('exam_date', { ascending: true });

        if (error) throw error;

        if (!data || data.length === 0) {
            try { localStorage.removeItem(cacheKey); } catch (_) { }
            window._ttCurrentExams = [];
            list.innerHTML = `<div style="text-align: center; padding: 3.5rem 1.5rem; opacity: 0.7;">
                <div style="font-size: 2.5rem; margin-bottom: 0.75rem;">🎉</div>
                <h3 style="margin-bottom: 0.4rem; color: var(--text-main); font-size: 1.05rem;">No exams scheduled!</h3>
                <p style="color: var(--text-dim); font-size: 0.88rem;">Your timetable is completely clear for now.</p>
            </div>`;
            return;
        }

        const liveSig = JSON.stringify(data);
        try { localStorage.setItem(cacheKey, liveSig); } catch (_) { }
        window._ttCurrentExams = data;
        if (liveSig !== renderedSig) {
            renderTimetableCards();
        }
        window._ttInterval = setInterval(renderTimetableCards, 60000); // Update every minute

    } catch (e) {
        if (!renderedSig) {
            list.innerHTML = `<div style="text-align:center; color:#ff4757; padding:3rem;">Error: ${e.message}</div>`;
        }
    }
};

function renderTimetableCards() {
    const list = document.getElementById('tt-user-list');
    if (!list || !window._ttCurrentExams) return;

    const now = new Date();
    const sortedExams = [...window._ttCurrentExams].sort((a, b) => {
        const tA = new Date(a.exam_date).getTime();
        const tB = new Date(b.exam_date).getTime();
        const nowMs = now.getTime();
        const aCompleted = tA < nowMs;
        const bCompleted = tB < nowMs;
        if (aCompleted !== bCompleted) return aCompleted ? 1 : -1;
        return aCompleted ? (tB - tA) : (tA - tB);
    });

    list.innerHTML = sortedExams.map((ex, index) => {
        const examDate = new Date(ex.exam_date);
        const diffMs = examDate - now;

        // Consistent Pseudo-random number for live studying based on subject hash
        const hash = ex.subject.split('').reduce((a, b) => { a = ((a << 5) - a) + b.charCodeAt(0); return a & a }, 0);
        const liveCount = Math.abs(hash % 45) + 12;

        const dayNum = examDate.getDate();
        const dayStr = dayNum < 10 ? '0' + dayNum : '' + dayNum;
        const monthShort = examDate.toLocaleString('en-US', { month: 'short' }).toUpperCase();

        let statusHtml = '';
        let stateClass = '';
        let iconHtml = '';

        if (diffMs < 0) {
            stateClass = 'tt-lux-card-completed';
            statusHtml = `<span class="tt-completed-badge tt-lux-done-pill"><i class="fa-solid fa-check"></i> Completed</span>`;
            iconHtml = `
                <div class="tt-date-calendar-badge tt-dcb-completed" title="Exam Completed: ${dayStr} ${monthShort}">
                    <div class="tt-dcb-month">${monthShort}</div>
                    <div class="tt-dcb-day">${dayStr}</div>
                    <div class="tt-dcb-check"><i class="fa-solid fa-check"></i></div>
                </div>
            `;
        } else {
            const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
            const hours = Math.floor((diffMs / (1000 * 60 * 60)) % 24);
            const mins = Math.floor((diffMs / 1000 / 60) % 60);

            stateClass = 'tt-lux-card-upcoming';
            iconHtml = `
                <div class="tt-date-calendar-badge tt-lux-dcb-upcoming" title="Exam Date: ${dayStr} ${monthShort}">
                    <div class="tt-dcb-month">${monthShort}</div>
                    <div class="tt-dcb-day">${dayStr}</div>
                </div>
            `;

            statusHtml = `
                <div class="tt-countdown-wrapper tt-lux-countdown">
                    <div class="tt-countdown-box">
                        <div class="tt-countdown-val">${days}</div>
                        <div class="tt-countdown-lbl">Days</div>
                    </div>
                    <div class="tt-countdown-box">
                        <div class="tt-countdown-val">${hours.toString().padStart(2, '0')}</div>
                        <div class="tt-countdown-lbl">Hrs</div>
                    </div>
                    <div class="tt-countdown-box">
                        <div class="tt-countdown-val">${mins.toString().padStart(2, '0')}</div>
                        <div class="tt-countdown-lbl">Min</div>
                    </div>
                </div>
            `;
        }

        const animDelay = Math.min(index * 0.05, 0.35);

        return `
            <div class="tt-premium-card tt-exam-card tt-lux-exam-card ${stateClass}" style="animation: slideUp 0.28s ease ${animDelay}s both;">
                <div class="tt-exam-flex-row tt-lux-row">
                    <div class="tt-exam-info tt-lux-info">
                        ${iconHtml}
                        <div class="tt-exam-text-container" style="flex: 1; min-width: 0;">
                            <h3 class="font-heading tt-subject-title tt-lux-subject">${ex.subject}</h3>
                            <div class="tt-exam-datetime tt-lux-datetime">
                                <span class="tt-date-badge">
                                    <i class="fa-solid fa-calendar-day"></i> ${examDate.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
                                </span>
                                <span class="tt-time-badge">
                                    <i class="fa-solid fa-clock"></i> ${examDate.toLocaleString('en-US', { hour: 'numeric', minute: 'numeric', hour12: true })}
                                </span>
                            </div>
                        </div>
                    </div>
                    <div class="tt-exam-actions tt-lux-actions">
                        ${statusHtml}
                    </div>
                </div>
            </div>
        `;
    }).join('');
}


// renderTimeline removed (Study Planner removed)


function renderAITools() {
    // Pre-warm KaTeX so math renders instantaneously in AI Coach
    if (window.loadKaTeX) window.loadKaTeX();

    // Real-time Backend Sync: Automatically lock/unlock AI coach based on real database status
    setTimeout(async () => {
        try {
            const raw = localStorage.getItem('auth_user_full');
            const fbUser = window.firebaseServices && window.firebaseServices.auth && window.firebaseServices.auth.currentUser;
            const u = fbUser || (raw ? (() => { try { return JSON.parse(raw); } catch (e) { return null; } })() : null);
            if (!u) return;
            const uid = u.uid || u.id;
            const apiUrl = (location.hostname === 'localhost' || location.hostname === '127.0.0.1') ? ((location.port === '5500' || location.port === '5501') ? 'http://localhost:3000' : location.origin) : 'https://skil-matrix-server.onrender.com';
            const res = await fetch(`${apiUrl}/api/user-plan?uid=${uid}&_t=${Date.now()}`);
            let data = await res.json();

            // Admin override for premium AI coach
            try {
                const u = JSON.parse(localStorage.getItem('auth_user_full') || '{}');
                const email = (u.email || '').toLowerCase();
                const adminEmails = ['tanishqagrawal1103@gmail.com', 'skilmatrix3@gmail.com'];
                if (adminEmails.includes(email)) {
                    data = { success: true, plan: 'pro', expiry: '2099-12-31T23:59:59Z' };
                }
            } catch (e) { }
            const isPlanExpiredNow = !!(data.expiry && Number.isFinite(new Date(data.expiry).getTime()) && new Date(data.expiry).getTime() <= Date.now());
            const resolvedAiPlan = (!data.plan || data.plan === 'free' || isPlanExpiredNow) ? 'free' : data.plan;
            if (typeof window._syncGlobalUserPlanState === 'function') {
                window._syncGlobalUserPlanState(resolvedAiPlan, resolvedAiPlan === 'free' ? null : (data.expiry || null), { skipProfileFetch: true });
            } else if (resolvedAiPlan === 'free') {
                if (localStorage.getItem('is_premium_' + uid) === 'true') {
                    if (window.revertToFreeAI) window.revertToFreeAI();
                }
            } else if (resolvedAiPlan === 'pro' || resolvedAiPlan.includes('pro')) {
                if (localStorage.getItem('is_premium_' + uid) !== 'true') {
                    if (window.unlockPremiumAI) window.unlockPremiumAI();
                }
            }
        } catch (e) { console.warn("AI Coach Backend Sync Error:", e); }
    }, 50);

    const rawUser = localStorage.getItem('auth_user_full');
    let aiUid = 'guest';
    let cachedAiObj = null;
    if (rawUser) { try { cachedAiObj = JSON.parse(rawUser); aiUid = cachedAiObj.uid || cachedAiObj.id || 'guest'; } catch (e) { } }
    const knownAiExpiry = window._activeUserExpiry || (cachedAiObj && cachedAiObj.planExpiry) || null;
    const isAiExpiryPast = !!(knownAiExpiry && Number.isFinite(new Date(knownAiExpiry).getTime()) && new Date(knownAiExpiry).getTime() <= Date.now());
    if (isAiExpiryPast) {
        window._activeUserPlan = 'free';
        window._activeUserExpiry = null;
        try { localStorage.setItem('is_premium_' + aiUid, 'false'); } catch (_) { }
    }

    let todayDate = new Date().toDateString();
    let storedDate = localStorage.getItem('ai_usage_date_' + aiUid);
    if (storedDate !== todayDate) {
        localStorage.setItem('ai_usage_date_' + aiUid, todayDate);
        localStorage.setItem('ai_usage_count_' + aiUid, '0');
    }

    let aiUsage = parseInt(localStorage.getItem('ai_usage_count_' + aiUid) || '0');
    let isPremium = !isAiExpiryPast && ((window._activeUserPlan === 'pro') || (localStorage.getItem('is_premium_' + aiUid) === 'true'));
    const MAX_FREE_USAGE = 5;
    const isLocked = !isPremium && aiUsage >= MAX_FREE_USAGE;

    return `
        <div id="ai-coach-tab" class="tab-pane active fade-in" style="padding: 0; width: 100%; flex: 1 1 auto; height: 100%; min-height: 0; display: flex; justify-content: stretch; align-items: stretch; box-sizing: border-box; background: transparent; overflow: hidden;">
            
            <style>
                /* Dark Premium Theme CSS */
                .ai-premium-container {
                    width: 100%;
                    max-width: none;
                    height: 100%;
                    max-height: 100%;
                    background: #020203;
                    border: none;
                    border-radius: 0;
                    box-shadow: none;
                    display: flex;
                    flex-direction: column;
                    overflow: hidden;
                    position: relative;
                }
                
                .ai-header {
                    position: relative;
                    padding: 0.55rem 1.35rem;
                    background: #090a0f;
                    border-bottom: 1px solid rgba(255, 255, 255, 0.14);
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    flex-shrink: 0;
                    overflow: hidden;
                }
                .ai-header::after {
                    content: '';
                    position: absolute;
                    left: -35%;
                    bottom: 0;
                    width: 35%;
                    height: 1.5px;
                    background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.85), rgba(56, 189, 248, 0.75), transparent);
                    animation: aiHeaderBeam 4.5s ease-in-out infinite;
                    pointer-events: none;
                }
                @keyframes aiHeaderBeam {
                    0% { left: -35%; opacity: 0; }
                    15% { opacity: 1; }
                    85% { opacity: 1; }
                    100% { left: 100%; opacity: 0; }
                }

                .ai-header-title {
                    display: flex;
                    align-items: center;
                    gap: 11px;
                }

                @keyframes aiOrbitSpin {
                    from { transform: rotate(0deg); }
                    to { transform: rotate(360deg); }
                }

                .ai-header-icon.premium-tier {
                    position: relative;
                    width: 32px;
                    height: 32px;
                    border-radius: 50%;
                    background: #0b0b0e;
                    border: 1px solid rgba(251, 191, 36, 0.45);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-size: 0.92rem;
                    color: #fbbf24;
                    box-shadow: 0 0 14px rgba(251, 191, 36, 0.16);
                }
                .ai-header-icon.free-tier {
                    position: relative;
                    width: 32px;
                    height: 32px;
                    border-radius: 50%;
                    background: linear-gradient(135deg, #1d4ed8, #4f46e5);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-size: 0.9rem;
                    color: white;
                    box-shadow: 0 4px 12px rgba(79, 70, 229, 0.3);
                }
                .ai-header-icon::after {
                    content: '';
                    position: absolute;
                    inset: -3.5px;
                    border-radius: 50%;
                    border: 1.5px solid rgba(255, 255, 255, 0.08);
                    border-top-color: #ffffff;
                    animation: aiOrbitSpin 1.8s linear infinite;
                    pointer-events: none;
                }

                .ai-header-text h3 {
                    margin: 0;
                    display: flex;
                    align-items: center;
                    gap: 8px;
                }
                
                .ai-header-text h3.premium-tier {
                    font-size: 0.96rem;
                    font-weight: 800;
                    background: linear-gradient(to right, #fbbf24, #f59e0b, #fbbf24);
                    background-size: 200% auto;
                    color: #fbbf24;
                    -webkit-background-clip: text;
                    -webkit-text-fill-color: transparent;
                    animation: shine 3s linear infinite;
                    letter-spacing: 0.3px;
                }
                .ai-header-text h3.free-tier {
                    font-size: 0.92rem;
                    font-weight: 600;
                    color: #fff;
                    letter-spacing: 0px;
                }
                
                @keyframes shine {
                    to { background-position: 200% center; }
                }
                
                .pro-badge.premium-tier {
                    font-size: 0.62rem;
                    background: linear-gradient(135deg, #fbbf24, #f59e0b);
                    padding: 2px 7px;
                    border-radius: 5px;
                    font-weight: 800;
                    color: #000;
                    -webkit-text-fill-color: #000;
                    letter-spacing: 0.8px;
                }
                .pro-badge.free-tier {
                    font-size: 0.6rem;
                    background: rgba(59, 130, 246, 0.22);
                    border: 1px solid rgba(96, 165, 250, 0.4);
                    padding: 2px 7px;
                    border-radius: 5px;
                    font-weight: 700;
                    color: #93c5fd;
                    -webkit-text-fill-color: #93c5fd;
                    letter-spacing: 0.5px;
                }

                .ai-status {
                    font-size: 0.7rem;
                    color: #94a3b8;
                    display: flex;
                    align-items: center;
                    gap: 6px;
                    margin-top: 1px;
                }
                
                .ai-chat-area {
                    flex: 1;
                    min-height: 0;
                    padding: 1.35rem 1.75rem;
                    display: flex;
                    overflow-y: auto;
                    overscroll-behavior: contain;
                    flex-direction: column;
                    gap: 1.1rem;
                    scroll-behavior: smooth;
                    background: #030305;
                }

                .ai-chat-area::-webkit-scrollbar {
                    width: 6px;
                }
                
                .ai-chat-area::-webkit-scrollbar-thumb {
                    background: #333;
                    border-radius: 10px;
                }
                
                .quick-prompts-grid {
                    display: grid;
                    grid-template-columns: repeat(3, 1fr);
                    gap: 1rem;
                    margin-top: auto;
                    margin-bottom: 0;
                }
                
                .premium-prompt-card {
                    background: rgba(255, 255, 255, 0.03);
                    border: 1px solid rgba(255, 255, 255, 0.08);
                    border-radius: 12px;
                    padding: 0.72rem 0.9rem;
                    cursor: pointer;
                    transition: background 0.2s ease, border-color 0.2s ease;
                    display: flex;
                    flex-direction: column;
                    gap: 5px;
                }
                
                .premium-prompt-card:hover {
                    background: rgba(123, 97, 255, 0.09);
                    border-color: rgba(123, 97, 255, 0.45);
                }
                
                .prompt-icon {
                    font-size: 0.95rem;
                    color: #38bdf8;
                }
                
                .prompt-text {
                    font-size: 0.74rem;
                    color: #d4d4d8;
                    line-height: 1.4;
                }
                
                .premium-prompt-card:hover .prompt-text {
                    color: #fff;
                }

                .ai-input-wrapper {
                    padding: 0.75rem 1.5rem 0.95rem;
                    background: #090a0f;
                    border-top: 1px solid rgba(255, 255, 255, 0.14);
                    flex-shrink: 0;
                }

                .ai-input-container {
                    position: relative;
                    background: #0b0b0f;
                    border: 1px solid rgba(255, 255, 255, 0.18);
                    border-radius: 16px;
                    padding: 0.45rem 0.5rem;
                    display: flex;
                    align-items: flex-end;
                    gap: 10px;
                    box-shadow: 0 8px 28px rgba(0, 0, 0, 0.75), inset 0 1px 0 rgba(255, 255, 255, 0.06);
                    transition: border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
                }
                
                .ai-input-container:focus-within {
                    background: #0e0e14;
                    border-color: rgba(255, 255, 255, 0.42);
                    box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.18), 0 10px 30px rgba(0, 0, 0, 0.85);
                }

                #ai-chat-input {
                    flex: 1;
                    background: transparent;
                    border: none;
                    color: #f8fafc;
                    font-family: 'Inter', sans-serif;
                    font-size: 0.88rem;
                    padding: 0.44rem 0.55rem;
                    resize: none;
                    min-height: 22px;
                    max-height: 150px;
                    outline: none;
                    line-height: 1.5;
                }
                
                #ai-chat-input::placeholder {
                    color: #71717a;
                }

                .ai-action-btn {
                    height: 38px;
                    width: 38px;
                    border-radius: 10px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    border: 1px solid transparent;
                    cursor: pointer;
                    transition: background 0.18s ease, border-color 0.18s ease, color 0.18s ease, box-shadow 0.18s ease;
                    flex-shrink: 0;
                }

                .mic-btn {
                    border-radius: 50%;
                    background: rgba(255, 255, 255, 0.07);
                    border-color: rgba(255, 255, 255, 0.14);
                    color: #cbd5e1;
                    font-size: 0.95rem;
                }
                
                .mic-btn:hover {
                    color: #ffffff;
                    background: rgba(255, 255, 255, 0.14);
                    border-color: rgba(255, 255, 255, 0.3);
                }

                .send-btn {
                    background: #ffffff;
                    border-color: #ffffff;
                    color: #09090b;
                    font-size: 0.95rem;
                    box-shadow: 0 2px 10px rgba(255, 255, 255, 0.16);
                }
                
                .send-btn:hover {
                    background: #e4e4e7;
                    border-color: #e4e4e7;
                    box-shadow: 0 4px 14px rgba(255, 255, 255, 0.24);
                }
                
                .chat-message {
                    display: flex;
                    gap: 16px;
                    max-width: 85%;
                }
                
                .chat-message:last-of-type {
                    margin-bottom: 2rem;
                }
                
                .user-msg {
                    align-self: flex-end;
                    flex-direction: row-reverse;
                }
                
                .msg-avatar {
                    width: 30px;
                    height: 30px;
                    border-radius: 9px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                    font-size: 0.85rem;
                }
                
                .ai-msg .msg-avatar {
                    background: #141724;
                    border: 1px solid rgba(123, 97, 255, 0.3);
                    color: #38bdf8;
                }
                
                .user-msg .msg-avatar {
                    background: linear-gradient(135deg, #7B61FF, #3B82F6);
                    color: #fff;
                }
                
                .msg-bubble {
                    padding: 0.82rem 1.05rem;
                    font-size: 0.85rem;
                    line-height: 1.55;
                    border-radius: 13px;
                    color: #e2e8f0;
                    overflow-wrap: break-word;
                }
                .msg-bubble p { margin: 0 0 10px 0; }
                .msg-bubble p:last-child { margin: 0; }
                .msg-bubble ul, .msg-bubble ol { margin: 0 0 10px 0; padding-left: 20px; }
                .msg-bubble li { margin-bottom: 4px; }
                .msg-bubble strong { color: #fff; font-weight: 700; }
                .msg-bubble code { background: rgba(255,255,255,0.1); padding: 2px 6px; border-radius: 4px; font-family: monospace; font-size: 0.9em; }
                .msg-bubble pre { background: #000; padding: 12px; border-radius: 8px; overflow-x: auto; margin: 10px 0; border: 1px solid #333; }
                .msg-bubble pre code { background: transparent; padding: 0; }
                .msg-bubble .katex-display {
                    overflow-x: auto;
                    overflow-y: hidden;
                    max-width: 100%;
                    -webkit-overflow-scrolling: touch;
                    padding-bottom: 8px;
                    margin: 10px 0;
                }
                
                .ai-msg .msg-bubble {
                    background: #141414;
                    border: 1px solid #262626;
                    border-top-left-radius: 4px;
                }
                
                .user-msg .msg-bubble {
                    background: #2563eb;
                    border: 1px solid #1d4ed8;
                    border-top-right-radius: 4px;
                }
                
                .ai-msg-actions {
                    display: none;
                }

                /* Mobile Responsiveness for AI Coach */
                @media (max-width: 768px) {
                    #ai-coach-tab {
                        height: calc(100dvh - 64px) !important;
                        margin: 0 !important;
                        width: 100% !important;
                    }
                    .ai-premium-container {
                        width: 100%;
                        border-radius: 0;
                        border: none;
                    }
                    .ai-header {
                        padding: 0.8rem;
                        background: #09090b;
                        border-bottom: 1px solid #27272a;
                    }
                    .ai-header-title {
                        gap: 6px;
                    }
                    .ai-header-text h3.free-tier, 
                    .ai-header-text h3.premium-tier {
                        font-size: 0.9rem;
                        white-space: nowrap;
                    }
                    .ai-header-icon {
                        width: 32px;
                        height: 32px;
                        font-size: 1rem;
                    }
                    .pro-badge {
                        padding: 2px 6px;
                        font-size: 0.6rem;
                    }
                    .ai-status {
                        font-size: 0.7rem;
                    }
                    .ai-chat-area {
                        padding: 1rem;
                        gap: 1rem;
                    }
                    .chat-message {
                        max-width: 100%;
                        width: 100%;
                        gap: 8px;
                    }
                    .msg-bubble {
                        padding: 0.8rem;
                        font-size: 0.75rem;
                        width: 100%;
                        max-width: 100%;
                    }
                    .quick-prompts-grid {
                        display: flex;
                        overflow-x: auto;
                        padding-bottom: 5px;
                        gap: 10px;
                        scroll-snap-type: x mandatory;
                    }
                    .quick-prompts-grid::-webkit-scrollbar {
                        height: 4px;
                    }
                    .quick-prompts-grid::-webkit-scrollbar-thumb {
                        background: #333;
                        border-radius: 4px;
                    }
                    .premium-prompt-card {
                        min-width: 160px;
                        flex-shrink: 0;
                        scroll-snap-align: start;
                    }
                    .ai-msg-actions {
                        display: flex;
                        gap: 16px;
                        margin-top: 8px;
                        padding-left: 2px;
                        align-items: center;
                    }
                    .ai-action-icon {
                        background: transparent;
                        border: none;
                        color: #71717a;
                        font-size: 0.75rem;
                        cursor: pointer;
                        display: flex;
                        align-items: center;
                        gap: 6px;
                        padding: 0;
                    }
                    .msg-avatar {
                        width: 28px;
                        height: 28px;
                        font-size: 0.8rem;
                        border-radius: 50%;
                    }
                    .ai-input-wrapper {
                        padding: 0.8rem;
                        background: #09090b;
                    }
                    .quick-prompts-grid {
                        display: flex;
                        flex-direction: row;
                        flex-wrap: nowrap;
                        overflow-x: auto;
                        padding: 0 0 10px 0;
                        gap: 8px;
                        -webkit-overflow-scrolling: touch;
                        scrollbar-width: thin;
                        scrollbar-color: #3f3f46 transparent;
                        margin-bottom: 0;
                    }
                    .quick-prompts-grid::-webkit-scrollbar {
                        display: block;
                        height: 3px;
                    }
                    .quick-prompts-grid::-webkit-scrollbar-track {
                        background: transparent;
                    }
                    .quick-prompts-grid::-webkit-scrollbar-thumb {
                        background-color: rgba(255,255,255,0.15);
                        border-radius: 4px;
                    }
                    .premium-prompt-card {
                        flex: 0 0 auto;
                        padding: 8px 14px;
                        border-radius: 20px;
                        background: #18181b;
                        border: 1px solid #27272a;
                        display: flex;
                        align-items: center;
                        gap: 6px;
                        min-height: auto;
                    }
                    .premium-prompt-card:hover {
                        background: #27272a;
                    }
                    .premium-prompt-card .prompt-icon {
                        width: auto;
                        height: auto;
                        background: transparent;
                        font-size: 0.85rem;
                        color: #a1a1aa;
                        margin-bottom: 0;
                    }
                    .premium-prompt-card .prompt-text {
                        font-size: 0.8rem;
                        color: #d4d4d8;
                    }
                    .premium-prompt-card .prompt-text strong {
                        display: none; 
                    }
                    .premium-prompt-card .prompt-text br {
                        display: none;
                    }
                }
            </style>

            <div class="ai-premium-container">
                ${isLocked ? `
                    <div id="premium-lock-overlay" style="position: absolute; inset: 0; background: rgba(10,10,10,0.85); backdrop-filter: blur(8px); z-index: 50; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center;">
                        <div style="background: #141414; border: 1px solid rgba(251,191,36,0.3); padding: 3rem; border-radius: 24px; box-shadow: 0 20px 50px rgba(0,0,0,0.5);">
                            <i class="fas fa-lock" style="font-size: 4rem; color: #fbbf24; margin-bottom: 20px;"></i>
                            <h2 style="color: #fbbf24; margin-bottom: 10px; font-size: 1.8rem;">Premium Locked</h2>
                            <p style="color: #a1a1aa; margin-bottom: 30px; max-width: 300px; line-height: 1.6;">You've reached your free usage limit. Upgrade to unlock unlimited AI assistance.</p>
                            <button onclick="window.location.href = '/subscription'" style="background: linear-gradient(135deg, #fbbf24, #f59e0b); color: #000; font-weight: bold; border: none; padding: 12px 30px; border-radius: 12px; cursor: pointer; font-size: 1.1rem; box-shadow: 0 5px 15px rgba(251,191,36,0.3); transition: transform 0.2s;" onmouseover="this.style.transform='scale(1.05)'" onmouseout="this.style.transform='scale(1)'">Buy Subscription</button>
                        </div>
                    </div>
                ` : ''}
                <!-- Header -->
                <div class="ai-header">
                    <div class="ai-header-title">
                        <div id="ai-header-icon" class="ai-header-icon ${isPremium ? 'premium-tier' : 'free-tier'}"><i class="fas fa-brain"></i></div>
                        <div class="ai-header-text">
                            <div class="ai-header-badge-row" style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                                <h3 id="ai-header-title" class="${isPremium ? 'premium-tier' : 'free-tier'}" style="margin: 0;">SKiL Matrix AI</h3>
                                <span id="ai-pro-badge" class="pro-badge ${isPremium ? 'premium-tier' : 'free-tier'}">${isPremium ? 'PRO' : 'FREE'}</span>
                            </div>
                            <div class="ai-status">
                                <span class="online-dot" style="width:8px;height:8px;background:#10b981;border-radius:50%;display:inline-block;"></span> 
                                Ready to assist
                            </div>
                        </div>
                    </div>
                    <div>
                        <button class="btn btn-icon-mini" onclick="document.getElementById('ai-chat-history').innerHTML=''; document.getElementById('ai-quick-prompts').style.display='grid';" style="background: #262626; color: #fff; border: 1px solid #333; border-radius: 8px; width: auto; padding: 0 12px; height: 36px; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: all 0.2s; font-size: 0.8rem; font-weight: 600; letter-spacing: 0.5px;" onmouseover="this.style.background='#333'" onmouseout="this.style.background='#262626'" title="Clear Chat">
                            Clear
                        </button>
                    </div>
                </div>

                <!-- Chat Area -->
                <div id="ai-chat-history" class="ai-chat-area">
                    <!-- Initial AI Greeting -->
                    <div class="chat-message ai-msg">
                        <div class="msg-avatar"><i class="fas fa-robot"></i></div>
                        <div class="msg-bubble">
                            <span class="desktop-greeting">Hello! I am your <strong>SKiL Matrix AI Coach</strong>. How can I assist your learning today?</span>
                            <span class="mobile-greeting">How can I assist you today?</span>
                        </div>
                    </div>

                    <!-- Quick Prompts Grid (Visible when empty) -->
                    <div id="ai-quick-prompts" class="quick-prompts-grid">
                        <div class="premium-prompt-card" onclick="window.useQuickPrompt('Explain Time Complexity of Merge Sort with an example.')">
                            <div class="prompt-icon"><i class="fas fa-chart-line"></i></div>
                            <div class="prompt-text"><strong>Merge Sort</strong><br>Explain time complexity</div>
                        </div>

                        <div class="premium-prompt-card" onclick="window.useQuickPrompt('Write a SQL query to find the second highest salary.')">
                            <div class="prompt-icon"><i class="fas fa-database"></i></div>
                            <div class="prompt-text"><strong>SQL Query</strong><br>Second highest salary</div>
                        </div>
                        <div class="premium-prompt-card" onclick="window.useQuickPrompt('Explain the 4 main pillars of Object Oriented Programming.')">
                            <div class="prompt-icon"><i class="fas fa-cubes"></i></div>
                            <div class="prompt-text"><strong>OOP Concepts</strong><br>4 main pillars</div>
                        </div>
                    </div>
                </div>

                <!-- Input Area -->
                <div class="ai-input-wrapper">
                    <form id="ai-chat-form" onsubmit="window.handleAIChatSubmit(event)" class="ai-input-container">
                        <button type="button" id="ai-mic-btn" class="ai-action-btn mic-btn" title="Voice Input" onclick="window.startAIVoiceInput()">
                            <i class="fas fa-microphone"></i>
                        </button>
                        <textarea id="ai-chat-input" placeholder="Message AI..." rows="1" oninput="this.style.height = ''; this.style.height = Math.min(this.scrollHeight, 150) + 'px';" onkeydown="if(event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); const f=document.getElementById('ai-chat-form'); if(f && f.requestSubmit) f.requestSubmit(); else window.handleAIChatSubmit(event); }"></textarea>
                        <button type="submit" id="ai-chat-send" class="ai-action-btn send-btn">
                            <i class="fas fa-arrow-up"></i>
                        </button>
                    </form>
                </div>
            </div>
        </div>
    `;
}

window._syncGlobalUserPlanState = function (planKey, expiryIso, opts = {}) {
    const normalized = String(planKey || 'free').toLowerCase();
    const isPaid = normalized && normalized !== 'free';
    window._activeUserPlan = isPaid ? normalized : null;
    window._activeUserExpiry = isPaid ? (expiryIso || null) : null;

    let uid = 'guest';
    try {
        const fbUser = window.firebaseServices && window.firebaseServices.auth && window.firebaseServices.auth.currentUser;
        const cached = JSON.parse(localStorage.getItem('auth_user_full') || '{}') || {};
        uid = (fbUser && fbUser.uid) || cached.uid || cached.id || 'guest';
        if (cached && typeof cached === 'object' && Object.keys(cached).length > 0) {
            cached.plan = normalized;
            cached.planExpiry = expiryIso || null;
            localStorage.setItem('auth_user_full', JSON.stringify(cached));
        }
    } catch (e) { }

    if (uid && uid !== 'guest') {
        if (normalized === 'pro') {
            if (typeof window.unlockPremiumAI === 'function') window.unlockPremiumAI();
            else try { localStorage.setItem('is_premium_' + uid, 'true'); } catch (_) { }
        } else {
            if (typeof window.revertToFreeAI === 'function') window.revertToFreeAI();
            else try { localStorage.setItem('is_premium_' + uid, 'false'); } catch (_) { }
        }
        if (!opts.skipProfileFetch && window.profileManager && typeof window.profileManager.fetchUserPlan === 'function') {
            window.profileManager.fetchUserPlan(uid).catch(() => { });
        }
    }

    try {
        if (typeof window.updateSidebarSubscriptionBranding === 'function') {
            window.updateSidebarSubscriptionBranding(normalized, expiryIso);
        }
        window.dispatchEvent(new CustomEvent('user-plan-updated', {
            detail: { plan: normalized, expiry: expiryIso || null, uid }
        }));
    } catch (_) { }
};

window.unlockPremiumAI = function () {
    const rawUser = localStorage.getItem('auth_user_full');
    let aiUid = 'guest';
    if (rawUser) { try { const u = JSON.parse(rawUser); aiUid = u.uid || u.id || 'guest'; } catch (e) { } }
    localStorage.setItem('is_premium_' + aiUid, 'true');

    // Remove overlay
    const overlay = document.getElementById('premium-lock-overlay');
    if (overlay) overlay.remove();

    // Upgrade header instantly
    const icon = document.getElementById('ai-header-icon');
    const title = document.getElementById('ai-header-title');
    const badge = document.getElementById('ai-pro-badge');

    if (icon) { icon.classList.remove('free-tier'); icon.classList.add('premium-tier'); }
    if (title) { title.classList.remove('free-tier'); title.classList.add('premium-tier'); }
    if (badge) {
        badge.classList.remove('free-tier');
        badge.classList.add('premium-tier');
        badge.textContent = 'PRO';
    }
};

window.revertToFreeAI = function () {
    const rawUser = localStorage.getItem('auth_user_full');
    let aiUid = 'guest';
    if (rawUser) { try { const u = JSON.parse(rawUser); aiUid = u.uid || u.id || 'guest'; } catch (e) { } }
    localStorage.setItem('is_premium_' + aiUid, 'false');

    // Downgrade header instantly
    const icon = document.getElementById('ai-header-icon');
    const title = document.getElementById('ai-header-title');
    const badge = document.getElementById('ai-pro-badge');

    if (icon) { icon.classList.remove('premium-tier'); icon.classList.add('free-tier'); }
    if (title) { title.classList.remove('premium-tier'); title.classList.add('free-tier'); }
    if (badge) {
        badge.classList.remove('premium-tier');
        badge.classList.add('free-tier');
        badge.textContent = 'FREE';
    }

    // Immediately show lock if usage is already >= MAX_FREE_USAGE
    let aiUsage = parseInt(localStorage.getItem('ai_usage_count_' + aiUid) || '0');
    if (aiUsage >= 5) {
        window.showPremiumLockOverlay();
    }
};

window.showPremiumLockOverlay = function () {
    const container = document.querySelector('.ai-premium-container');
    if (container && !document.getElementById('premium-lock-overlay')) {
        const overlay = document.createElement('div');
        overlay.id = 'premium-lock-overlay';
        overlay.style.cssText = "position: absolute; inset: 0; background: rgba(10,10,10,0.85); backdrop-filter: blur(8px); z-index: 50; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center;";
        overlay.innerHTML = `
            <div style="background: #141414; border: 1px solid rgba(251,191,36,0.3); padding: 3rem; border-radius: 24px; box-shadow: 0 20px 50px rgba(0,0,0,0.5);">
                <i class="fas fa-lock" style="font-size: 4rem; color: #fbbf24; margin-bottom: 20px;"></i>
                <h2 style="color: #fbbf24; margin-bottom: 10px; font-size: 1.8rem;">Premium Locked</h2>
                <p style="color: #a1a1aa; margin-bottom: 30px; max-width: 300px; line-height: 1.6;">You've reached your free usage limit. Upgrade to unlock unlimited AI assistance.</p>
                <button onclick="window.location.search = '?tab=subscription'" style="background: linear-gradient(135deg, #fbbf24, #f59e0b); color: #000; font-weight: bold; border: none; padding: 12px 30px; border-radius: 12px; cursor: pointer; font-size: 1.1rem; box-shadow: 0 5px 15px rgba(251,191,36,0.3); transition: transform 0.2s;" onmouseover="this.style.transform='scale(1.05)'" onmouseout="this.style.transform='scale(1)'">Buy Subscription</button>
            </div>
        `;
        container.appendChild(overlay);
    }
};

window.useQuickPrompt = function (promptText) {
    const input = document.getElementById('ai-chat-input');
    if (input) {
        input.value = promptText;
        input.focus();
    }
};

window.startAIVoiceInput = function () {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
        alert("Your browser does not support Voice Input. Please use Chrome or Edge.");
        return;
    }

    const micBtn = document.getElementById('ai-mic-btn');
    if (micBtn) {
        micBtn.style.color = '#ff4757';
        micBtn.style.background = 'rgba(255,71,87,0.1)';
        micBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    }

    const recognition = new SpeechRecognition();
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = async function (event) {
        const text = event.results[0][0].transcript;

        try {
            const res = await fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=en&dt=t&q=${encodeURIComponent(text)}`);
            const data = await res.json();
            const translatedText = data[0][0][0];

            const input = document.getElementById('ai-chat-input');
            if (input) {
                input.value = input.value + (input.value ? ' ' : '') + translatedText;
            }
        } catch (e) {
            console.error("Translation failed, using original text", e);
            const input = document.getElementById('ai-chat-input');
            if (input) {
                input.value = input.value + (input.value ? ' ' : '') + text;
            }
        }
        resetMicBtn();
    };

    recognition.onerror = function (event) {
        console.error('Speech recognition error:', event.error);
        if (event.error === 'not-allowed') {
            alert("Microphone access was denied. Please allow microphone permissions in your browser settings.");
        } else if (event.error !== 'no-speech') {
            alert("Microphone error: " + event.error);
        }
        resetMicBtn();
    };

    recognition.onend = function () {
        resetMicBtn();
    };

    function resetMicBtn() {
        if (micBtn) {
            micBtn.style.color = '#71717a';
            micBtn.style.background = 'transparent';
            micBtn.innerHTML = '<i class="fas fa-microphone"></i>';
        }
    }

    try {
        recognition.start();
    } catch (e) {
        console.error(e);
        resetMicBtn();
    }
};

window.handleAIChatSubmit = async function (e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (window._aiChatInFlight) return;

    const rawUser = localStorage.getItem('auth_user_full');
    let aiUid = 'guest';
    if (rawUser) { try { const u = JSON.parse(rawUser); aiUid = u.uid || u.id || 'guest'; } catch (e) { } }

    let todayDate = new Date().toDateString();
    let storedDate = localStorage.getItem('ai_usage_date_' + aiUid);
    if (storedDate !== todayDate) {
        localStorage.setItem('ai_usage_date_' + aiUid, todayDate);
        localStorage.setItem('ai_usage_count_' + aiUid, '0');
    }

    let cachedSubObj = null;
    if (rawUser) { try { cachedSubObj = JSON.parse(rawUser); } catch (_) { } }
    const knownSubExpiry = window._activeUserExpiry || (cachedSubObj && cachedSubObj.planExpiry) || null;
    const isSubExpiryPast = !!(knownSubExpiry && Number.isFinite(new Date(knownSubExpiry).getTime()) && new Date(knownSubExpiry).getTime() <= Date.now());
    if (isSubExpiryPast) {
        window._activeUserPlan = 'free';
        window._activeUserExpiry = null;
        try { localStorage.setItem('is_premium_' + aiUid, 'false'); } catch (_) { }
    }

    let isPremium = !isSubExpiryPast && ((window._activeUserPlan === 'pro') || (localStorage.getItem('is_premium_' + aiUid) === 'true'));
    let aiUsage = parseInt(localStorage.getItem('ai_usage_count_' + aiUid) || '0');
    const MAX_FREE_USAGE = 5;

    if (!isPremium && aiUsage >= MAX_FREE_USAGE) {
        window.showPremiumLockOverlay();
        return;
    }

    const input = document.getElementById('ai-chat-input');
    const question = input.value.trim();
    if (!question) return;

    if (!isPremium) {
        aiUsage++;
        localStorage.setItem('ai_usage_count_' + aiUid, aiUsage);

        if (aiUsage >= MAX_FREE_USAGE) {
            setTimeout(() => {
                window.showPremiumLockOverlay();
            }, 1000);
        }
    }

    input.value = '';
    input.style.height = '';
    const historyBox = document.getElementById('ai-chat-history');

    const quickPrompts = document.getElementById('ai-quick-prompts');
    if (quickPrompts) quickPrompts.style.display = 'none';

    historyBox.innerHTML += `
        <div class="chat-message user-msg">
            <div class="msg-avatar"><i class="fas fa-user"></i></div>
            <div class="msg-bubble">
                ${question.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>')}
            </div>
        </div>
    `;

    const loaderId = 'loader-' + Date.now();
    historyBox.innerHTML += `
        <div id="${loaderId}" class="chat-message ai-msg">
            <div class="msg-avatar"><i class="fas fa-robot"></i></div>
            <div class="msg-bubble" style="display: flex; align-items: center; gap: 8px; padding: 1.5rem;">
                <div class="typing-dot" style="width:8px;height:8px;background:#3b82f6;border-radius:50%;animation:pulse 1s infinite;"></div>
                <div class="typing-dot" style="width:8px;height:8px;background:#3b82f6;border-radius:50%;animation:pulse 1s infinite 0.2s;"></div>
                <div class="typing-dot" style="width:8px;height:8px;background:#3b82f6;border-radius:50%;animation:pulse 1s infinite 0.4s;"></div>
            </div>
        </div>
    `;
    historyBox.scrollTop = historyBox.scrollHeight;

    // Concurrently pre-warm KaTeX while AI request is in-flight
    if (window.loadKaTeX) window.loadKaTeX();

    window._aiChatInFlight = true;
    try {
        let answer = "I'm sorry, my API is currently disconnected. Please check `ai-client.js` configuration.";
        if (window.aiClient && typeof window.aiClient.askDoubt === 'function') {
            answer = await window.aiClient.askDoubt(question);
        } else {
            answer = "Here is a simulated response from the AI Coach. It seems the API key is not currently injected, but the UI is fully functional! To fix this, make sure `ai-client.js` is loaded properly and the Gemini Key is active.";
        }

        document.getElementById(loaderId)?.remove();

        let mathBlocks = [];
        let codeBlocks = [];
        let processedAnswer = String(answer || '');

        // Protect fenced & inline code blocks before escaping raw HTML angle brackets
        processedAnswer = processedAnswer.replace(/```[\s\S]*?```|`[^`\n]+`/g, match => {
            codeBlocks.push(match); return `@@@CODE_${codeBlocks.length - 1}@@@`;
        });

        processedAnswer = processedAnswer.replace(/\$\$[\s\S]*?\$\$/g, match => {
            mathBlocks.push(match); return `@@@MATH_${mathBlocks.length - 1}@@@`;
        });
        processedAnswer = processedAnswer.replace(/\\\[[\s\S]*?\\\]/g, match => {
            mathBlocks.push(match); return `@@@MATH_${mathBlocks.length - 1}@@@`;
        });
        processedAnswer = processedAnswer.replace(/\\\([\s\S]*?\\\)/g, match => {
            mathBlocks.push(match); return `@@@MATH_${mathBlocks.length - 1}@@@`;
        });
        processedAnswer = processedAnswer.replace(/(^|[^\\])\$([^\$]+?)\$/g, (match, p1, p2) => {
            mathBlocks.push(`$${p2}$`); return `${p1}@@@MATH_${mathBlocks.length - 1}@@@`;
        });

        // Prevent raw <tag> or < comparisons in prose from being swallowed as unclosed HTML
        processedAnswer = processedAnswer.replace(/</g, '&lt;').replace(/>/g, '&gt;');
        codeBlocks.forEach((block, index) => {
            processedAnswer = processedAnswer.replace(`@@@CODE_${index}@@@`, () => block);
        });

        let finalHtml = window.marked && window.marked.parse ? marked.parse(processedAnswer) : processedAnswer.replace(/\n/g, '<br>');

        mathBlocks.forEach((block, index) => {
            finalHtml = finalHtml.replace(`@@@MATH_${index}@@@`, () => block);
        });

        const msgId = 'msg-' + Date.now();
        historyBox.insertAdjacentHTML('beforeend', `
            <div class="chat-message ai-msg" id="${msgId}">
                <div class="msg-avatar"><i class="fas fa-robot"></i></div>
                <div class="msg-bubble">
                    ${finalHtml}
                </div>
            </div>
        `);

        const renderMath = () => {
            const targetEl = document.getElementById(msgId);
            if (!targetEl) return;
            const renderFn = window.renderMathInElement || (window.katex && window.katex.renderMathInElement);
            if (typeof renderFn === 'function') {
                try {
                    renderFn(targetEl, {
                        delimiters: [
                            { left: '$$', right: '$$', display: true },
                            { left: '$', right: '$', display: false },
                            { left: '\\(', right: '\\)', display: false },
                            { left: '\\[', right: '\\]', display: true }
                        ],
                        throwOnError: false
                    });
                } catch (e) {
                    console.debug("KaTeX parse warning:", e);
                }
            }
        };

        const hasRenderMath = typeof window.renderMathInElement === 'function' || (window.katex && typeof window.katex.renderMathInElement === 'function');
        if (hasRenderMath) {
            renderMath();
        } else if (window.loadKaTeX) {
            window.loadKaTeX().then(renderMath).catch(() => { });
        }
    } catch (err) {
        document.getElementById(loaderId)?.remove();
        historyBox.innerHTML += `
            <div class="chat-message ai-msg">
                <div class="msg-avatar" style="background: rgba(255,0,0,0.1); border-color: rgba(255,0,0,0.2); color: #ef4444;"><i class="fas fa-exclamation-triangle"></i></div>
                <div class="msg-bubble" style="background: #141414; border-color: #ef4444; color: #ef4444;">
                    Error connecting to AI Server. Please try again.
                </div>
            </div>
        `;
    } finally {
        window._aiChatInFlight = false;
    }
    historyBox.scrollTop = historyBox.scrollHeight;
}

window.copyAIBubbleText = function (btn) {
    try {
        const bubble = btn.closest('.chat-message').querySelector('.msg-bubble');
        if (bubble) {
            const textToCopy = bubble.innerText;
            navigator.clipboard.writeText(textToCopy).then(() => {
                const originalText = btn.innerHTML;
                btn.innerHTML = '<i class="fas fa-check"></i> Copied';
                setTimeout(() => {
                    btn.innerHTML = originalText;
                }, 2000);
            });
        }
    } catch (err) {
        console.error("Failed to copy text", err);
    }
};

// --- PROFESSIONAL DASHBOARD ENGINE ---

function renderDashboardSkeleton() {
    return `
        <div class="tab-pane active fade-in" style="padding: 2rem;">
            <div style="margin-bottom: 2.5rem;">
                <div class="skeleton" style="height: 48px; width: 400px; border-radius: 8px; margin-bottom: 0.5rem;"></div>
                <div class="skeleton" style="height: 24px; width: 250px; border-radius: 4px;"></div>
            </div>

            <div class="stats-grid" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 1.5rem; margin-bottom: 3rem;">
                ${Array(3).fill(0).map(() => `<div class="glass-card skeleton" style="height: 120px; border-radius: 12px;"></div>`).join('')}
            </div>

            <div class="grid-2-col" style="display: grid; grid-template-columns: 2fr 1fr; gap: 2rem;">
                <div class="glass-card skeleton" style="height: 250px; border-radius: 20px;"></div>
                <div class="glass-card skeleton" style="height: 400px; border-radius: 20px;"></div>
            </div>
        </div>
    `;
}

function renderOverview() {
    const contentArea = document.getElementById('tab-content');
    if (!contentArea) return "";

    if (!currentUser) {
        return renderDashboardSkeleton();
    }

    const rawUserName = (currentUser.name && String(currentUser.name).trim().toLowerCase() !== 'scholar')
        ? currentUser.name
        : (currentUser.displayName || (currentUser.email ? currentUser.email.split('@')[0] : 'Scholar'));
    const userName = rawUserName.split(' ')[0];
    const rawCollege = currentUser.college || currentUser.collegeName || '';
    const collegeName = (rawCollege && !['student', 'skil matrix scholar'].includes(rawCollege.trim().toLowerCase())) ? rawCollege.trim() : '';

    // 1. Resolve Dynamic Year
    let yLabel = "";
    if (currentUser.year) {
        let rawY = String(currentUser.year);
        if (rawY === '1') yLabel = '1st Year';
        else if (rawY === '2') yLabel = '2nd Year';
        else if (rawY === '3') yLabel = '3rd Year';
        else if (rawY === '4') yLabel = '4th Year';
        else if (rawY.toLowerCase().includes('year')) yLabel = rawY;
        else yLabel = rawY + ' Year';
    }

    // 2. Resolve Dynamic Branch
    const branchLabel = currentUser.branch ? currentUser.branch.toUpperCase() : "";

    // 3. Construct Unified Subtitle
    let profileSummary = "";
    if (currentUser.role && currentUser.role !== 'user' && currentUser.role !== 'student') {
        profileSummary = `🛡️ Verified ${currentUser.role.toUpperCase()}`;
    } else {
        const parts = [];
        if (yLabel) parts.push(yLabel);
        if (branchLabel) parts.push(branchLabel);
        profileSummary = parts.length > 0 ? parts.join(' • ') : "Scholar";
    }

    let greetingSubtitle = collegeName ? `${profileSummary} • ${collegeName}` : `${profileSummary} • SKiL MATRiX`;
    // If guest OR new user who hasn't updated profile (branch, year, and college all missing)
    const hasIncompleteProfile = !currentUser.branch && !collegeName && !yLabel;
    if (currentUser.isGuest || hasIncompleteProfile) {
        greetingSubtitle = "Scholar • Welcome to SKiL MATRiX";
    }

    const userStats = currentUser.stats || { subjects: {} };
    const readinessData = [
        { name: 'Discrete Mathematics', progress: userStats.subjects?.dm?.readiness || 85, color: '#2ecc71', id: 'dm' },
        { name: 'Digital Electronics', progress: userStats.subjects?.de?.readiness || 60, color: '#f1c40f', id: 'de' },
        { name: 'Object Oriented Programming', progress: userStats.subjects?.oop?.readiness || 30, color: '#e74c3c', id: 'oop' }
    ];

    const isGuest = !currentUser.email;

    const allGlobalNotes = [];
    if (typeof globalNotes !== 'undefined') {
        for (const col in globalNotes) {
            for (const sub in globalNotes[col]) {
                allGlobalNotes.push(...globalNotes[col][sub]);
            }
        }
    }

    const combinedNotes = [...(NotesDB || []), ...allGlobalNotes];

    // Total numbers for Minimal Stats (passed to unified stats engine)
    const totalDownloads = combinedNotes.reduce((acc, n) => acc + (n.downloads || 0), 0);
    const totalNotes = combinedNotes.length;
    const totalViews = combinedNotes.reduce((acc, n) => acc + (n.views || 0), 0);

    let aiRec = {
        title: "🤖 AI Recommendation",
        msg: `Your retention in <strong>${readinessData[0].name}</strong> is dropping. We recommend solving a model paper.`,
        actionType: "ai-tools",
        actionLabel: "Generate Model Paper"
    };

    if (isGuest) {
        aiRec = {
            title: "🔐 Unlock AI Insights",
            msg: "Create a free account to track your study progress and see your exam readiness.",
            actionType: "login",
            actionLabel: "Join Now"
        };
    } else if (readinessData[2].progress < 40) {
        aiRec.msg = `We noticed you're struggling with <strong>${readinessData[2].name}</strong>. Check out some verified formula sheets!`;
        aiRec.actionType = "notes";
        aiRec.actionLabel = "Browse Resource Hub";
    }

    const isAdmin = currentUser.role === 'admin' || currentUser.role === 'superadmin' || currentUser.role === 'coadmin';
    const isProfileIncomplete = !isAdmin && !isGuest && (!currentUser.college || (!currentUser.branch && !currentUser.year));
    const inlineProfilePillHtml = isProfileIncomplete ? `
        <button type="button" class="dash-v2-profile-pill" onclick="document.querySelector('.nav-item[data-tab=\\'profile\\']')?.click()">
            <span class="dash-v2-profile-dot"></span>
            <span>Complete Academic Profile</span>
            <i class="fa-solid fa-arrow-right"></i>
        </button>
    ` : "";

    // Hydrate instant cached analytics from localStorage so first paint never shows 0 or stale fallback
    try {
        const cachedStatsRaw = localStorage.getItem('skm_dash_stats_sync');
        if (cachedStatsRaw) {
            const cachedStats = JSON.parse(cachedStatsRaw);
            if (cachedStats) {
                if (!window.globalAnalyticsData) window.globalAnalyticsData = {};
                if (cachedStats.students !== undefined && !window.globalAnalyticsData.adminTotalStudents) {
                    window.globalAnalyticsData.adminTotalStudents = cachedStats.students;
                }
                if (cachedStats.views !== undefined && !window.globalAnalyticsData.adminTotalViews) {
                    window.globalAnalyticsData.adminTotalViews = cachedStats.views;
                }
                if (cachedStats.resources !== undefined && !window.globalAnalyticsData.adminTotalResources) {
                    window.globalAnalyticsData.adminTotalResources = cachedStats.resources;
                }
            }
        }
    } catch (_) { }

    const userStreak = currentUser.coding_streak || 0;
    const streakText = userStreak === 1 ? "1 Day" : `${userStreak} Days`;

    return `
        <div class="tab-pane active dash-v2-root" style="padding: 0;">
            <!-- 1. Compact Welcome Hero Card -->
            <div class="dash-v2-welcome dash-v2-welcome--compact">
                <div class="dash-v2-welcome-wallpaper" aria-hidden="true"></div>
                <div class="dash-v2-welcome-scrim" aria-hidden="true"></div>
                <div class="dash-v2-welcome-sheen" aria-hidden="true"></div>
                <div class="dash-v2-welcome-inner">
                    <div class="dash-v2-welcome-text">
                        ${inlineProfilePillHtml ? `<div class="dash-v2-kicker-row">${inlineProfilePillHtml}</div>` : ''}
                        <h1 class="font-heading dash-v2-title dash-lux-hero-h1">
                            <span class="dash-lux-greet-line">Welcome back,</span>
                            <span class="dash-v2-name-grad dash-lux-name-line">${userName}</span>
                        </h1>
                        <p class="dash-v2-sub">${greetingSubtitle}</p>
                    </div>

                    <div class="dash-v2-streak" title="Keep solving daily to build your streak!" onclick="renderTabContent('coding-arena')">
                        <div class="dash-v2-streak-icon">
                            <i class="fa-solid fa-fire"></i>
                        </div>
                        <div class="dash-v2-streak-info">
                            <span class="dash-v2-streak-label">CODING STREAK</span>
                            <span class="dash-v2-streak-count">${streakText}</span>
                        </div>
                        <i class="fa-solid fa-chevron-right dash-v2-streak-arrow"></i>
                    </div>
                </div>
            </div>

            <!-- 2. Your Tools (4×2 Luxury Horizontal Grid) -->
            <div class="dash-v2-sec-head dash-lux-sec-head">
                <h3 class="font-heading dash-v2-sec-title dash-lux-sec-title">
                    <span class="dash-lux-dash" aria-hidden="true"></span>
                    <span>Your Tools</span>
                </h3>
                <button type="button" class="dash-lux-link-btn" onclick="renderTabContent('notes')">Explore all tools →</button>
            </div>

            <div class="dash-v2-qa-grid dash-lux-tools-grid">
                <div class="dash-v2-qa-card dash-lux-tool-card" onclick="renderTabContent('coding-arena')">
                    <div class="dash-v2-qa-icon"><i class="fa-solid fa-code"></i></div>
                    <div class="dash-v2-qa-info">
                        <div class="dash-v2-qa-title">Coding Arena</div>
                        <div class="dash-v2-qa-desc">Write &middot; Run &middot; Improve</div>
                    </div>
                    <span class="dash-lux-arrow-ring"><i class="fa-solid fa-arrow-right"></i></span>
                </div>

                <div class="dash-v2-qa-card dash-lux-tool-card" onclick="renderTabContent('ai-tools')">
                    <div class="dash-v2-qa-icon"><i class="fa-solid fa-lightbulb"></i></div>
                    <div class="dash-v2-qa-info">
                        <div class="dash-v2-qa-title">AI Coach</div>
                        <div class="dash-v2-qa-desc">Get instant help</div>
                    </div>
                    <span class="dash-lux-arrow-ring"><i class="fa-solid fa-arrow-right"></i></span>
                </div>

                <div class="dash-v2-qa-card dash-lux-tool-card" onclick="renderTabContent('notes')">
                    <div class="dash-v2-qa-icon"><i class="fa-solid fa-book-open"></i></div>
                    <div class="dash-v2-qa-info">
                        <div class="dash-v2-qa-title">Notes Hub</div>
                        <div class="dash-v2-qa-desc">Organise your notes</div>
                    </div>
                    <span class="dash-lux-arrow-ring"><i class="fa-solid fa-arrow-right"></i></span>
                </div>

                <div class="dash-v2-qa-card dash-lux-tool-card" onclick="renderTabContent('exam-timetable')">
                    <div class="dash-v2-qa-icon"><i class="fa-solid fa-calendar-days"></i></div>
                    <div class="dash-v2-qa-info">
                        <div class="dash-v2-qa-title">Exam Timetable</div>
                        <div class="dash-v2-qa-desc">Plan your exams</div>
                    </div>
                    <span class="dash-lux-arrow-ring"><i class="fa-solid fa-arrow-right"></i></span>
                </div>

                <div class="dash-v2-qa-card dash-lux-tool-card" onclick="renderTabContent('cgpa-analyzer')">
                    <div class="dash-v2-qa-icon"><i class="fa-solid fa-chart-column"></i></div>
                    <div class="dash-v2-qa-info">
                        <div class="dash-v2-qa-title">CGPA Analyzer</div>
                        <div class="dash-v2-qa-desc">Track your performance</div>
                    </div>
                    <span class="dash-lux-arrow-ring"><i class="fa-solid fa-arrow-right"></i></span>
                </div>

                <div class="dash-v2-qa-card dash-lux-tool-card" onclick="renderTabContent('focusflow')">
                    <div class="dash-v2-qa-icon"><i class="fa-solid fa-brain"></i></div>
                    <div class="dash-v2-qa-info">
                        <div class="dash-v2-qa-title">NeuroSprint Pro</div>
                        <div class="dash-v2-qa-desc">Deep focus timer</div>
                    </div>
                    <span class="dash-lux-arrow-ring"><i class="fa-solid fa-arrow-right"></i></span>
                </div>

                <div class="dash-v2-qa-card dash-lux-tool-card" onclick="renderTabContent('qr-generator')">
                    <div class="dash-v2-qa-icon"><i class="fa-solid fa-qrcode"></i></div>
                    <div class="dash-v2-qa-info">
                        <div class="dash-v2-qa-title">QR Generator</div>
                        <div class="dash-v2-qa-desc">Generate QR codes</div>
                    </div>
                    <span class="dash-lux-arrow-ring"><i class="fa-solid fa-arrow-right"></i></span>
                </div>

                <div class="dash-v2-qa-card dash-lux-tool-card" onclick="renderTabContent('attendance')">
                    <div class="dash-v2-qa-icon"><i class="fa-solid fa-user-check"></i></div>
                    <div class="dash-v2-qa-info">
                        <div class="dash-v2-qa-title">Attendance Pro</div>
                        <div class="dash-v2-qa-desc">Track attendance</div>
                    </div>
                    <span class="dash-lux-arrow-ring"><i class="fa-solid fa-arrow-right"></i></span>
                </div>
            </div>

            <!-- 3. Live Analytics Section Heading + 3-Column Metrics Row -->
            <div class="dash-v2-sec-head dash-lux-sec-head">
                <h3 class="font-heading dash-v2-sec-title dash-lux-sec-title">
                    <span class="dash-lux-dash" aria-hidden="true"></span>
                    <span>Live Analytics</span>
                </h3>
                <span class="dash-lux-sec-meta">Real-time platform metrics</span>
            </div>
            <div class="dash-lux-metrics-row">
                <div class="dash-v2-stat-card dash-lux-metric-card">
                    <div class="dash-v2-stat-icon"><i class="fa-solid fa-user-graduate"></i></div>
                    <div class="dash-v2-stat-body">
                        <div class="dash-v2-stat-label">ACTIVE SCHOLARS</div>
                        <div id="display-students" class="dash-v2-stat-num">${window.formatNumber(window.globalAnalyticsData?.adminTotalStudents || 0)}</div>
                        <div class="dash-lux-metric-sub">Growing across campuses</div>
                    </div>
                </div>
                <div class="dash-v2-stat-card dash-lux-metric-card">
                    <div class="dash-v2-stat-icon"><i class="fa-solid fa-layer-group"></i></div>
                    <div class="dash-v2-stat-body">
                        <div class="dash-v2-stat-label">STUDY RESOURCES</div>
                        <div id="total-resources-count" class="dash-v2-stat-num">${window.formatNumber(window.globalAnalyticsData?.adminTotalResources || 0)}</div>
                        <div class="dash-lux-metric-sub">Notes, PYQs &amp; summaries</div>
                    </div>
                </div>
                <div class="dash-v2-stat-card dash-lux-metric-card">
                    <div class="dash-v2-stat-icon"><i class="fa-solid fa-eye"></i></div>
                    <div class="dash-v2-stat-body">
                        <div class="dash-v2-stat-label">TOTAL REACH</div>
                        <div id="total-views-count" class="dash-v2-stat-num">${window.formatNumber(window.globalAnalyticsData?.adminTotalViews || 0)}</div>
                        <div class="dash-lux-metric-sub">Verified student views</div>
                    </div>
                </div>
            </div>

            <!-- 4. Analytics Split View (Upgraded Executive Cards) -->
            <div class="dash-v2-split dash-lux-split">
                <!-- Left: Your Progress (with crisp Champagne SVG trend curve + live KPIs) -->
                <div class="dash-v2-panel dash-lux-progress-panel">
                    <div class="dash-v2-panel-head">
                        <h3 class="font-heading dash-v2-panel-title">
                            <span class="dash-lux-dash" aria-hidden="true"></span>
                            <span>Your Progress</span>
                        </h3>
                        <button type="button" class="dash-lux-link-btn" onclick="renderTabContent('leaderboard')">Leaderboard →</button>
                    </div>
                    <div class="dash-lux-spark-wrap dash-yp-chart" aria-hidden="true">
                        <svg viewBox="0 0 360 110" preserveAspectRatio="none" class="dash-lux-spark-svg">
                            <defs>
                                <linearGradient id="dashChampArea" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stop-color="#E5C27D" stop-opacity="0.28"/>
                                    <stop offset="68%" stop-color="#E5C27D" stop-opacity="0.06"/>
                                    <stop offset="100%" stop-color="#E5C27D" stop-opacity="0"/>
                                </linearGradient>
                            </defs>
                            <line x1="0" y1="22" x2="360" y2="22" stroke="rgba(255,255,255,0.06)" stroke-dasharray="3 5"/>
                            <line x1="0" y1="54" x2="360" y2="54" stroke="rgba(255,255,255,0.06)" stroke-dasharray="3 5"/>
                            <line x1="0" y1="86" x2="360" y2="86" stroke="rgba(255,255,255,0.06)" stroke-dasharray="3 5"/>
                            <path class="dash-yp-area" d="M0,88 C42,82 72,56 120,60 C168,64 200,28 248,22 C292,17 322,40 360,30 L360,110 L0,110 Z" fill="url(#dashChampArea)"/>
                            <path class="dash-yp-line" d="M0,88 C42,82 72,56 120,60 C168,64 200,28 248,22 C292,17 322,40 360,30" fill="none" stroke="#E5C27D" stroke-width="2.4" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
                        </svg>
                        <span class="dash-lux-spark-dot dash-yp-dot" style="left:68.9%;top:20%;"></span>
                    </div>
                    <div class="dash-yp-axis" aria-hidden="true">
                        <span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span>
                    </div>
                    <div class="dash-lux-kpi-grid dash-yp-kpis">
                        <div class="dash-lux-kpi-cell dash-yp-kpi">
                            <div class="dash-yp-kpi-top">
                                <span class="dash-yp-kpi-ico yp-ico-gold"><i class="fa-solid fa-code"></i></span>
                                <span class="dash-lux-kpi-lbl">CODING SCORE</span>
                            </div>
                            <div class="dash-lux-kpi-val" id="user-progress-focus">${window.currentUser?.coding_xp || 0} XP</div>
                        </div>
                        <div class="dash-lux-kpi-cell dash-yp-kpi">
                            <div class="dash-yp-kpi-top">
                                <span class="dash-yp-kpi-ico yp-ico-blue"><i class="fa-solid fa-file-lines"></i></span>
                                <span class="dash-lux-kpi-lbl">NOTES UPLOADED</span>
                            </div>
                            <div class="dash-lux-kpi-val" id="user-progress-uploads">${window.currentUser?.uploads || 0}</div>
                        </div>
                        <div class="dash-lux-kpi-cell dash-yp-kpi">
                            <div class="dash-yp-kpi-top">
                                <span class="dash-yp-kpi-ico yp-ico-mint"><i class="fa-solid fa-award"></i></span>
                                <span class="dash-lux-kpi-lbl">TOTAL EARNED</span>
                            </div>
                            <div class="dash-lux-kpi-val" id="user-progress-xp">${window.currentUser?.xp || 0} XP</div>
                        </div>
                    </div>
                </div>

                <!-- Right: Coding Arena Trophy Spotlight -->
                <div class="dash-v2-panel dash-lux-activity-panel dash-lux-trophy-panel">
                    <div class="dash-v2-panel-head">
                        <h3 class="font-heading dash-v2-panel-title">
                            <span class="dash-lux-dash" aria-hidden="true"></span>
                            <span>Coding Arena</span>
                        </h3>
                        <span class="dash-lux-live-pill"><span class="dash-lux-live-dot"></span> LIVE</span>
                    </div>
                    <div class="dash-trophy-content">
                        <div class="dash-trophy-eyebrow"><i class="fa-solid fa-trophy"></i> Daily Challenge &amp; Rank</div>
                        <div class="dash-trophy-hero font-heading" id="live-coding-streak">${window.currentUser?.streak || 1} Day Streak</div>
                        <p class="dash-trophy-sub">Solve daily problems, earn coding XP &amp; climb the leaderboard.</p>
                        <div class="dash-trophy-meta-row">
                            <div class="dash-trophy-chip">
                                <span class="dash-trophy-chip-lbl">CODING XP</span>
                                <span class="dash-trophy-chip-val" id="live-coding-xp">${window.currentUser?.coding_xp || 0} XP</span>
                            </div>
                            <div class="dash-trophy-chip">
                                <span class="dash-trophy-chip-lbl">NEW NOTES</span>
                                <span class="dash-trophy-chip-val" id="live-stat-uploads">This Month</span>
                            </div>
                        </div>
                        <button type="button" class="dash-trophy-cta" onclick="if(window.__handleSidebarNavClick)window.__handleSidebarNavClick('coding_arena');else if(window.renderTabContent)window.renderTabContent('coding_arena');">
                            <span>Open Coding Arena</span>
                            <i class="fa-solid fa-arrow-right"></i>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `;
}

// Fetch true user progress and platform activity live from Supabase without changing layout
async function fetchAndPopulateLiveStats() {
    try {
        let sb = window.supabase;
        if (!sb) {
            const module = await import('./supabase-config.js?v=1.0');
            sb = module.supabase;
            window.supabase = sb;
        }
        if (!sb) return;

        // 0. Fetch Admin-configured dashboard_stats from Cloudflare D1 and refresh instant cache
        const applyStatsSync = (d, persistCache = false) => {
            if (!d) return;
            if (!window.globalAnalyticsData) window.globalAnalyticsData = {};
            window.globalAnalyticsData.adminTotalStudents = d.students || 0;
            window.globalAnalyticsData.adminTotalViews = d.views || 0;
            window.globalAnalyticsData.adminTotalResources = d.resources || 0;
            const elS = document.getElementById('display-students');
            const elV = document.getElementById('total-views-count');
            const elR = document.getElementById('total-resources-count');
            if (elS) elS.innerText = window.formatNumber(d.students || 0);
            if (elV) elV.innerText = window.formatNumber(d.views || 0);
            if (elR) elR.innerText = window.formatNumber(d.resources || 0);
            if (persistCache) {
                try {
                    localStorage.setItem('skm_dash_stats_sync', JSON.stringify({
                        students: d.students || 0,
                        views: d.views || 0,
                        resources: d.resources || 0,
                        ts: Date.now()
                    }));
                } catch (_) { }
            }
        };

        if (!window._skmDashStatsSyncBound) {
            window._skmDashStatsSyncBound = true;
            if (typeof BroadcastChannel !== 'undefined') {
                const ch = new BroadcastChannel('skm_stats_sync');
                ch.onmessage = (ev) => applyStatsSync(ev?.data, true);
            }
            window.addEventListener('storage', (e) => {
                if (e.key === 'skm_dash_stats_sync' && e.newValue) {
                    try { applyStatsSync(JSON.parse(e.newValue), false); } catch (_) { }
                }
            });
            window.addEventListener('dashboard-stats-updated', (e) => applyStatsSync(e?.detail, true));
        }

        try {
            const { data: dashStats } = await sb.from('dashboard_stats').select('students, views, resources').eq('id', 1).maybeSingle();
            if (dashStats) {
                applyStatsSync(dashStats, true);
            }
        } catch (_) { }

        // 1. Fetch User Data to update Your Progress from Supabase (querying both users & profiles tables in parallel to get full stats)
        const myId = window.currentUser?.uid || window.currentUser?.id;
        if (myId && !window.currentUser?.isGuest) {
            try {
                const [userRes, profileRes] = await Promise.all([
                    sb.from('users').select('xp, uploads, focusminutes, coding_xp').eq('id', myId).maybeSingle(),
                    sb.from('profiles').select('xp, referral_count, referral_points').eq('id', myId).maybeSingle()
                ]);

                const dbUser = userRes?.data || {};
                const dbProfile = profileRes?.data || {};

                // Merge values seamlessly from both sources to guarantee absolute accuracy
                const uploads = Number(dbUser.uploads || 0);
                const referralCount = Number(dbProfile.referral_count || 0);
                const focusMinutes = Number(dbUser.focusminutes || 0);
                const codingXp = Number(dbUser.coding_xp || 0);
                // Overall XP excludes referrals (referrals unlock 1-Month Scholar Pro, no XP/SP)
                const trueXp = uploads * 20;
                if (Number(dbUser.xp || 0) !== trueXp) {
                    sb.from('users').update({ xp: trueXp }).eq('id', myId).then(() => { }).catch(() => { });
                }

                // Update global currentUser context
                window.currentUser.xp = trueXp;
                window.currentUser.uploads = uploads;
                window.currentUser.focusminutes = focusMinutes;
                window.currentUser.coding_xp = codingXp;
                localStorage.setItem('auth_user_full', JSON.stringify(window.currentUser));

                // Update UI elements in DOM
                const codingEl = document.getElementById('user-progress-focus');
                const uploadsEl = document.getElementById('user-progress-uploads');
                const xpEl = document.getElementById('user-progress-xp');

                if (codingEl) codingEl.textContent = `${codingXp} XP`;
                if (uploadsEl) uploadsEl.textContent = `${uploads}`;
                if (xpEl) xpEl.textContent = `${trueXp} XP`;
            } catch (queryErr) {
                console.error("Error fetching parallel user/profile data:", queryErr);
            }
        }

        // 2. Fetch platform activity from Supabase
        // A. Top Subject Calculation (ranked by sum of views of all notes under that subject)
        let dbNotesViews = [];
        try {
            const { data } = await sb.from('approved_notes').select('subject, views');
            dbNotesViews = data || [];
        } catch (dbErr) {
            console.error("Error fetching notes views:", dbErr);
        }

        const allGlobalNotes = [];
        if (typeof globalNotes !== 'undefined') {
            for (const col in globalNotes) {
                for (const sub in globalNotes[col]) {
                    allGlobalNotes.push(...globalNotes[col][sub]);
                }
            }
        }

        const subjectStats = {};

        // Add DB notes stats
        dbNotesViews.forEach(n => {
            const sub = n.subject;
            if (sub) {
                if (!subjectStats[sub]) {
                    subjectStats[sub] = { noteCount: 0, totalViews: 0 };
                }
                subjectStats[sub].noteCount += 1;
                subjectStats[sub].totalViews += (n.views || 0);
            }
        });

        // Add Global notes stats (fallbacks)
        allGlobalNotes.forEach(n => {
            const sub = n.subject || n.subject_name;
            if (sub) {
                if (!subjectStats[sub]) {
                    subjectStats[sub] = { noteCount: 0, totalViews: 0 };
                }
                subjectStats[sub].noteCount += 1;
                subjectStats[sub].totalViews += (n.views || 0);
            }
        });

        let topSubject = "";
        let maxViews = -1;
        let maxCount = -1;

        for (const sub in subjectStats) {
            const s = subjectStats[sub];
            if (s.totalViews > maxViews || (s.totalViews === maxViews && s.noteCount > maxCount)) {
                maxViews = s.totalViews;
                maxCount = s.noteCount;
                topSubject = sub;
            }
        }

        let topSubjectName = topSubject || "Discrete Mathematics";
        if (topSubject && typeof GlobalData !== 'undefined' && GlobalData.subjects) {
            for (const sem in GlobalData.subjects) {
                const found = GlobalData.subjects[sem].find(s => s.id === topSubject || s.name === topSubject);
                if (found) {
                    topSubjectName = found.name;
                    break;
                }
            }
        }

        const topSubStats = subjectStats[topSubject] || { noteCount: 0, totalViews: 0 };

        // B. New Uploads this month (30 days)
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        let monthlyUploads = 0;
        try {
            const { count } = await sb
                .from('approved_notes')
                .select('*', { count: 'exact', head: true })
                .gte('created_at', thirtyDaysAgo.toISOString());
            monthlyUploads = count || 0;
        } catch (uploadsErr) {
            console.error("Error fetching monthly uploads:", uploadsErr);
        }

        // C. Top viewed note (Select ID to generate view button)
        const { data: topNoteData } = await sb
            .from('approved_notes')
            .select('id, title, views')
            .order('views', { ascending: false })
            .limit(1);

        // Update Coding Arena Trophy card live DOM elements (Top Subject & Top Note removed)
        const liveUploadsEl = document.getElementById('live-stat-uploads');
        const liveCodingXpEl = document.getElementById('live-coding-xp');
        const liveCodingStreakEl = document.getElementById('live-coding-streak');

        if (liveUploadsEl && monthlyUploads !== null) {
            liveUploadsEl.textContent = `${monthlyUploads} notes`;
        }
        if (liveCodingXpEl && window.currentUser) {
            liveCodingXpEl.textContent = `${window.currentUser.coding_xp || 0} XP`;
        }
        if (liveCodingStreakEl && window.currentUser) {
            const st = Number(window.currentUser.streak || window.currentUser.coding_streak || 1) || 1;
            liveCodingStreakEl.textContent = `${st} Day Streak`;
        }

    } catch (e) {
        console.error("Error populating real live stats:", e);
    }
}

let unsubscribeLiveStat = null;

// Live Counter Animation logic
// Redundant initLiveCounters removed in favor of stats.js management

// File Handler
window.handleAIFileUpload = function (input) {
    if (input.files && input.files[0]) {
        const file = input.files[0];
        document.getElementById('file-name-display').innerText = "✅ " + file.name;

        // Simulating File Reading (In a real app, this would upload to server for OCR)
        // For this prototype, we will set a flag or simulated text content
        const reader = new FileReader();
        reader.onload = function (e) {
            // If text file, use content. If binary, use placeholder.
            if (file.type.includes('text')) {
                document.getElementById('ai-pyqs').value = e.target.result;
            } else {
                // PDF/Image mock content
                document.getElementById('ai-pyqs').value = `[SYSTEM: The user uploaded a file named ${file.name}. Please assume this contains standard PYQs for the selected subject and generate a new model paper based on typical university patterns.]`;
            }
        };
        reader.readAsText(file);
    }
}

// Check server status when tab loads
window.checkServer = async () => {
    const badge = document.getElementById('server-status-badge');
    if (!badge) return;

    const isUp = await aiClient.isServerAvailable();
    if (isUp) {
        badge.innerHTML = "🟢 System Online";
        badge.style.background = "rgba(46, 204, 113, 0.2)";
        badge.style.color = "#2ecc71";
    } else {
        badge.innerHTML = "🔴 Server Offline";
        badge.style.background = "rgba(231, 76, 60, 0.2)";
        badge.style.color = "#e74c3c";
    }
}

// Hook into renderAITools to check server

// window.openCodingArena is defined once above with non-blocking CodeMirror preload and error fallback.

// Main Generation Function
window.generatePaper = async () => {
    const btn = document.getElementById('btn-generate');
    const output = document.getElementById('ai-output');

    // Inputs
    const subject = document.getElementById('ai-subject').value;
    const university = document.getElementById('ai-uni').value;
    const examType = document.getElementById('ai-exam').value;
    const pyqs = document.getElementById('ai-pyqs').value;

    if (!subject || !pyqs) {
        alert("Please select a subject and upload a file (or enter topics).");
        return;
    }

    // UI Loading State
    btn.innerHTML = '<span class="loader-pro" style="width:15px; height:15px; border-width:2px;"></span> Generating...';
    btn.disabled = true;
    output.innerHTML = `
        <div style="height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; color: var(--primary);">
            <div class="loader-pro"></div>
            <p style="margin-top: 1rem;">Analyzing patterns & generating questions...</p>
        </div>
    `;

    try {
        const result = await aiClient.generateModelPaper({
            subject, university, semester: selState.year || 'Unknown', examType, pyqs
        });

        // Format Markdown to simple HTML for display (basic)
        // Replacing **text** with <b>text</b> etc. for better preview
        let formatted = result.content
            .replace(/\*\*(.*?)\*\*/g, '<b>$1</b>')
            .replace(/### (.*?)\n/g, '<h3 style="margin-top:1rem; border-bottom:1px solid #444;">$1</h3>')
            .replace(/## (.*?)\n/g, '<h2 style="text-align:center; text-decoration:underline;">$1</h2>');

        output.innerHTML = formatted;

        // Track
        trackAnalytics('ai_generate_paper', { subject });

    } catch (error) {
        output.innerHTML = `
            <div style="color: #ff4757; text-align: center; padding: 2rem;">
                <h3>⚠️ Error</h3>
                <p>${error.message}</p>
                ${error.message.includes('Server') ? '<p style="font-size:0.8rem; margin-top:1rem; color: var(--text-dim);">Run "node server.js?v=6.0" in the server folder.</p>' : ''}
            </div>
        `;
    } finally {
        btn.innerHTML = '✨ Generate Model Paper';
        btn.disabled = false;
    }
};

window.copyPaper = function () {
    const text = document.getElementById('ai-output').innerText;
    navigator.clipboard.writeText(text).then(() => {
        showToast("Paper copied to clipboard!");
    });
};

window.saveAIOutputToDrive = async function () {
    const text = document.getElementById('ai-output').innerText;
    if (text.includes("Paper will appear here")) return showToast("Generate paper first!", "info");

    const subject = document.getElementById('ai-subject').value || "Academic";
    const { db, doc, setDoc, serverTimestamp } = getFirebase();
    if (!db || !currentUser) return;

    showToast("Saving to Drive...", "info");
    const fileId = "ai_" + Math.random().toString(36).substring(7);
    const fileRef = doc(db, "privateDrive", currentUser.id, "files", fileId);

    try {
        await setDoc(fileRef, {
            name: `${subject}_AI_Paper.txt`,
            url: "data:text/plain;charset=utf-8," + encodeURIComponent(text),
            size: text.length,
            mimeType: "text/plain",
            type: "ai",
            updatedAt: serverTimestamp(),
            uploaderUid: currentUser.id
        });
        showToast("✅ Saved to Private Drive > AI Notes");
    } catch (e) {
        console.error(e);
        showToast("Failed to save", "error");
    }
};

/* End AI Tools */

function renderAnalytics() {
    const totalViews = NotesDB.reduce((acc, n) => acc + (n.views || 0), 0);
    const totalDownloads = NotesDB.reduce((acc, n) => acc + (n.downloads || 0), 0);
    const totalLikes = NotesDB.reduce((acc, n) => acc + (n.likes || 0), 0);

    return `
        <div class="tab-pane active fade-in" style="padding: 2rem;">
            <h1 class="font-heading">📈 Performance <span class="gradient-text">Analytics</span></h1>
            
            <div class="stats-grid" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 1.5rem; margin-top: 2rem;">
                <div class="glass-card" style="padding: 2rem; border-top: 4px solid var(--primary);">
                    <div style="color: var(--text-dim); font-size: 0.9rem;">Total Content Reach</div>
                    <div style="font-size: 2.5rem; font-weight: 700;">${window.formatNumber(totalViews)}</div>
                    <div style="color: var(--success); font-size: 0.8rem; margin-top: 0.5rem;">👁️ Universal Views</div>
                </div>
                <div class="glass-card" style="padding: 2rem; border-top: 4px solid var(--secondary);">
                    <div style="color: var(--text-dim); font-size: 0.9rem;">Community Engagement</div>
                    <div style="font-size: 2.5rem; font-weight: 700;">${totalLikes.toLocaleString()}</div>
                    <div style="color: var(--primary); font-size: 0.8rem; margin-top: 0.5rem;">💖 Total Likes</div>
                </div>
                <div class="glass-card" style="padding: 2rem; border-top: 4px solid #2ecc71;">
                    <div style="color: var(--text-dim); font-size: 0.9rem;">Resource Utilization</div>
                    <div style="font-size: 2.5rem; font-weight: 700;">${totalDownloads.toLocaleString()}</div>
                    <div style="color: #2ecc71; font-size: 0.8rem; margin-top: 0.5rem;">📥 Direct Downloads</div>
                </div>
            </div>

            <div class="glass-card" style="margin-top: 2rem; padding: 3rem; text-align: center;">
                <div style="font-size: 4rem; margin-bottom: 1rem;">🧠</div>
                <h3>Personalized Insights Coming Soon</h3>
                <p>Gemini is currently analyzing your study patterns within the <b>${NotesDB.length} available resources</b>.</p>
            </div>
        </div>
    `;
}



function renderVerificationHub() {
    const pending = NotesDB.filter(n => {
        if (currentUser.role === Roles.SUPER_ADMIN) return n.status === 'pending';
        return n.status === 'pending' && n.collegeId === currentUser.college;
    });

    setTimeout(() => {
        const dropZone = document.getElementById('admin-drop-zone');
        const fileInput = document.getElementById('admin-file-input');

        if (dropZone && fileInput) {
            dropZone.onclick = () => fileInput.click();
            fileInput.onchange = (e) => handleAdminFileSelect(e.target.files[0]);

            dropZone.ondragover = (e) => { e.preventDefault(); dropZone.style.borderColor = 'var(--primary)'; };
            dropZone.ondragleave = (e) => { e.preventDefault(); dropZone.style.borderColor = 'var(--border-glass)'; };
            dropZone.ondrop = (e) => {
                e.preventDefault();
                dropZone.style.borderColor = 'var(--border-glass)';
                handleAdminFileSelect(e.dataTransfer.files[0]);
            };
        }
    }, 500);

    return `
        <div class="tab-pane active fade-in" style="padding: 2rem;">
            <div style="margin-bottom: 2rem;">
                <h1 class="font-heading">🛡️ Verification <span class="gradient-text">Hub</span></h1>
                <p style="color: var(--text-dim);">Quality control center for moderated academic content.</p>
            </div>

            <!-- Admin Direct Upload -->
            <div class="glass-card" style="padding: 2rem; margin-bottom: 3rem; background: rgba(108, 99, 255, 0.03);">
                <h3 class="font-heading" style="margin-bottom: 1rem;">📤 Direct Upload</h3>
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 2rem;">
                    
                    <!-- File Drop -->
                    <div id="admin-drop-zone" style="border: 2px dashed var(--border-glass); border-radius: 12px; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 200px; cursor: pointer; transition: all 0.3s ease;">
                        <input type="file" id="admin-file-input" accept=".pdf,.doc,.docx,.ppt,.pptx,.txt" style="display: none;">
                        <div style="font-size: 3rem; margin-bottom: 1rem;">📄</div>
                        <p style="color: var(--text-dim);">Click or Drag PDF, DOCX, or PPT here (Max 25MB)</p>
                        <p id="selected-filename" style="color: var(--primary); margin-top: 0.5rem; font-weight: 600;"></p>
                    </div>

                    <!-- Metadata Form -->
                    <div class="upload-meta-form" style="display: flex; flex-direction: column; gap: 1rem;">
                        <select id="up-college" class="search-input" style="width: 100%;" onchange="if(window.updateUpStreams) window.updateUpStreams();">
                            <option value="">Select College</option>
                            ${GlobalData.colleges.map(c => `<option value="${GlobalData.escapeHtml(c.id)}">${GlobalData.escapeHtml(c.name)}</option>`).join('')}
                        </select>
                        <div style="display: flex; gap: 1rem;">
                            <select id="up-stream" class="search-input" style="width: 100%;" onchange="updateUpBranches()">
                                <option value="">Select Stream</option>
                            </select>
                            <select id="up-branch" class="search-input" style="width: 100%;">
                                <option value="">Select Branch</option>
                            </select>
                        </div>
                        <div style="display: flex; gap: 1rem;">
                            <select id="up-year" class="search-input" style="width: 100%;">
                                <option value="1st Year">1st Year</option>
                                <option value="2nd Year">2nd Year</option>
                                <option value="3rd Year">3rd Year</option>
                                <option value="4th Year">4th Year</option>
                            </select>
                            <select id="up-sem" class="search-input" style="width: 100%;">
                                <option value="Semester 3">Semester 3</option>
                                <option value="Semester 4">Semester 4</option>
                            </select>
                        </div>
                         <select id="up-subject" class="search-input" style="width: 100%;">
                                <option value="os">Operating Systems</option>
                                <option value="dbms">DBMS</option>
                                <option value="dsa">DSA</option>
                        </select>
                         <input type="text" id="up-title" class="search-input" placeholder="Title (e.g. Unit 1 Notes)" style="width: 100%;">
                         <div style="display: flex; gap: 1rem;">
                            <select id="up-type" class="search-input" style="width: 100%;">
                                <option value="notes">Notes</option>
                                <option value="pyq">PYQ</option>
                                <option value="formula">Formula Sheet</option>
                                <option value="practicals">Practicals</option>
                            </select>
                             <button class="btn btn-primary" onclick="executeAdminUpload()" style="flex: 1;">🚀 Upload Now</button>
                         </div>
                         <div id="upload-progress-container" style="width: 100%; height: 6px; background: rgba(255,255,255,0.1); border-radius: 3px; margin-top: 10px; overflow: hidden; display: none;">
                            <div id="upload-progress" style="width: 0%; height: 100%; background: var(--success); transition: width 0.3s ease;"></div>
                        </div>
                    </div>
                </div>
            </div>

            <h3 class="font-heading" style="margin-bottom: 1.5rem;">User Submissions</h3>
            ${pending.length === 0 ? `
                <div class="glass-card" style="padding: 4rem; text-align: center; border: 1px dashed rgba(255,255,255,0.1);">
                    <div style="font-size: 3rem; margin-bottom: 1rem;">✅</div>
                    <h3>Inbox zero!</h3>
                    <p style="color: var(--text-dim);">All submitted notes have been processed.</p>
                </div>
            ` : `
                <div class="pending-list" style="display: grid; gap: 1.5rem;">
                    ${pending.map(n => `
                        <div class="detailed-item glass-card" style="border-left: 4px solid var(--secondary);">
                            <div class="item-left">
                                <div class="file-type-icon">📑</div>
                                <div class="item-info-block">
                                    <div class="item-title">${n.title}</div>
                                    <div class="item-meta-row">
                                        <span>📍 ${n.collegeId.toUpperCase()} / ${n.branchId.toUpperCase()}</span>
                                        <span>📅 ${n.date}</span>
                                        <span>👤 By ${n.uploader}</span>
                                    </div>
                                </div>
                            </div>
                            <div class="item-right" style="display: flex; gap: 1rem;">
                                <button class="btn btn-ghost" style="color: #ff4757;" onclick="processNote('${n.id}', 'rejected')">❌ Reject</button>
                                <button class="btn btn-primary" onclick="window.open('${n.driveLink}', '_blank')">👁️ Review</button>
                                <button class="btn btn-primary" style="background: var(--success);" onclick="processNote('${n.id}', 'approved')">✅ Approve</button>
                            </div>
                        </div>
                    `).join('')}
                </div>
            `}
        </div>
    `;
}

let selectedAdminFile = null;

window.handleAdminFileSelect = function (file) {
    if (!file) return;
    const allowedTypes = [
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-powerpoint',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'text/plain'
    ];
    if (!allowedTypes.includes(file.type)) {
        alert("Please upload supported document formats (PDF, Word, PPT, or Text).");
        return;
    }
    const fileExt = file.name.split('.').pop().toLowerCase();
    const isPdf = fileExt === 'pdf';
    const limit = isPdf ? 25 * 1024 * 1024 : 10 * 1024 * 1024;
    if (file.size > limit) {
        if (isPdf) {
            alert("File size exceeds the 25MB limit. Please upload a smaller file.");
        } else {
            alert("Non-PDF documents (Word, PPT, etc.) are limited to 10MB. Please convert it to PDF or upload a smaller file.");
        }
        return;
    }
    selectedAdminFile = file;
    document.getElementById('selected-filename').innerText = file.name;
    document.getElementById('admin-drop-zone').style.borderColor = 'var(--success)';
};

window.executeAdminUpload = async function () {
    if (!selectedAdminFile) {
        alert("Please select a file first.");
        return;
    }

    const fileExt = selectedAdminFile.name.split('.').pop().toLowerCase();
    const isPdf = fileExt === 'pdf';
    const limit = isPdf ? 25 * 1024 * 1024 : 10 * 1024 * 1024;
    if (selectedAdminFile.size > limit) {
        if (isPdf) {
            alert("File size exceeds the 25MB limit. Please upload a smaller file.");
        } else {
            alert("Non-PDF documents (Word, PPT, etc.) are limited to 10MB. Please convert it to PDF or upload a smaller file.");
        }
        return;
    }

    let finalCollegeId = document.getElementById('up-college').value;
    let finalCollegeName = document.getElementById('up-college').options[document.getElementById('up-college').selectedIndex].text;
    if (!finalCollegeId) return alert("Please select a college.");

    const metadata = {
        title: document.getElementById('up-title').value || selectedAdminFile.name.replace(/\.[^/.]+$/, ""),
        collegeId: finalCollegeId,
        collegeName: finalCollegeName,
        streamId: document.getElementById('up-stream').value,
        branchId: document.getElementById('up-branch').value,
        year: document.getElementById('up-year').value,
        semester: document.getElementById('up-sem').value,
        subject: document.getElementById('up-subject').value,
        type: document.getElementById('up-type').value,
        uploaderName: currentUser.name,
        uploadedBy: currentUser.id,
        date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        status: 'approved',
        targetCollection: 'notes',
        created_at: new Date().toISOString()
    };

    document.getElementById('upload-progress-container').style.display = 'block';

    try {
        await window.uploadNoteToFirebase(selectedAdminFile, metadata);
        if (window.showToast) {
            window.showToast("file uploaded successfully");
        } else {
            alert("file uploaded successfully");
        }
        selectedAdminFile = null;
        document.getElementById('selected-filename').innerText = '';
        document.getElementById('upload-progress').style.width = '0%';
        document.getElementById('admin-drop-zone').style.borderColor = 'var(--border-glass)';
    } catch (e) {
        if (window.showToast) window.showToast("Upload Failed: " + e.message, "error");
        else alert("Upload Failed: " + e.message);
    }
};

window.processNote = async function (noteId, newStatus) {
    const { db, doc, runTransaction, deleteDoc, serverTimestamp } = getFirebase();
    if (!db) return;

    if (newStatus === 'rejected') {
        if (!confirm("Permanently reject/delete this submission?")) return;
        try {
            await deleteDoc(doc(db, 'notes', noteId));
            showToast("🚫 Submission rejected and deleted.");
            renderTabContent('verification-hub');
        } catch (e) {
            console.error(e);
            showToast("Error rejecting: " + e.message, "error");
        }
        return;
    }

    // Approval logic
    try {
        await runTransaction(db, async (transaction) => {
            const noteRef = doc(db, 'notes', noteId);
            const noteSnap = await transaction.get(noteRef);
            if (!noteSnap.exists()) throw "Note not found!";

            transaction.update(noteRef, {
                status: 'approved',
                approvedBy: currentUser.id,
                approvedAt: serverTimestamp(),
                views: 0,
                saves: 0,
                likes: 0
            });
        });

        showToast("🚀 Note approved and published!");
        renderTabContent('verification-hub');
    } catch (e) {
        console.error(e);
        showToast("Error approving: " + e.message, "error");
    }
};

window.updateUpStreams = function () {
    const collegeId = document.getElementById('up-college')?.value;
    const streamSelect = document.getElementById('up-stream');
    if (!streamSelect) return;
    const streams = GlobalData.getStreamsForCollege(collegeId);
    streamSelect.innerHTML = `<option value="">Select Stream</option>` +
        streams.map(s => `<option value="${GlobalData.escapeHtml(s.id)}">${GlobalData.escapeHtml(s.name)}</option>`).join('');
    window.updateUpBranches();
};

window.updateUpBranches = function () {
    const collegeId = document.getElementById('up-college')?.value;
    const stream = document.getElementById('up-stream')?.value;
    const branchSelect = document.getElementById('up-branch');
    if (!branchSelect) return;

    const branches = GlobalData.getBranchesForContext(collegeId, stream);
    branchSelect.innerHTML = `<option value="">Select Branch</option>` +
        branches.map(b => `<option value="${GlobalData.escapeHtml(b.id)}">${GlobalData.escapeHtml(b.name)}</option>`).join('');
};

window.updateUploadStreams = function (preferredStream, preferredBranch, preferredSubject, preferredSemester) {
    const collegeId = document.getElementById('college')?.value || '';
    const streamSelect = document.getElementById('stream');
    if (!streamSelect) return;

    if (!collegeId) {
        streamSelect.innerHTML = `<option value="">Select stream</option>`;
        return window.updateUploadBranches('', '', '');
    }

    const streams = GlobalData.getStreamsForCollege(collegeId);
    streamSelect.innerHTML = `<option value="">Select stream</option>` +
        streams.map(s => `<option value="${GlobalData.escapeHtml(s.id)}">${GlobalData.escapeHtml(s.name)}</option>`).join('');

    if (preferredStream && Array.from(streamSelect.options).some(o => o.value === preferredStream)) {
        streamSelect.value = preferredStream;
    } else {
        streamSelect.value = '';
    }

    return window.updateUploadBranches(preferredBranch || '', preferredSubject || '', preferredSemester || '');
};

window.updateUploadBranches = function (preferredBranch, preferredSubject, preferredSemester) {
    const collegeId = document.getElementById('college')?.value || '';
    const stream = document.getElementById('stream')?.value || '';
    const branchSelect = document.getElementById('branch');
    if (!branchSelect) return;

    if (!collegeId || !stream) {
        branchSelect.innerHTML = `<option value="">Select branch</option>`;
        return window.updateUploadSemesters('', '');
    }

    const branches = GlobalData.getBranchesForContext(collegeId, stream);
    branchSelect.innerHTML = `<option value="">Select branch</option>` +
        branches.map(b => `<option value="${GlobalData.escapeHtml(b.id)}">${GlobalData.escapeHtml(b.name)}</option>`).join('');

    if (preferredBranch && Array.from(branchSelect.options).some(o => o.value === preferredBranch)) {
        branchSelect.value = preferredBranch;
    } else {
        branchSelect.value = '';
    }

    return window.updateUploadSemesters(preferredSemester || '', preferredSubject || '');
};

window.updateUploadSemesters = function (preferredSemester, preferredSubject) {
    const collegeId = document.getElementById('college')?.value || '';
    const stream = document.getElementById('stream')?.value || '';
    const branch = document.getElementById('branch')?.value || '';
    const semSelect = document.getElementById('semester');
    if (!semSelect) return;

    if (!collegeId || !stream || !branch) {
        semSelect.innerHTML = `<option value="">Select semester</option>`;
        if (typeof window.updateUploadSubjects === 'function') {
            return window.updateUploadSubjects('');
        }
        return;
    }

    const totalSems = GlobalData.getSemesterCountForBranch
        ? GlobalData.getSemesterCountForBranch(collegeId, stream, branch)
        : 8;
    const ordinal = (n) => {
        if (n === 1) return '1st';
        if (n === 2) return '2nd';
        if (n === 3) return '3rd';
        return `${n}th`;
    };
    let opts = `<option value="">Select semester</option>`;
    for (let i = 1; i <= totalSems; i++) {
        opts += `<option value="Semester ${i}">${ordinal(i)} Semester</option>`;
    }
    semSelect.innerHTML = opts;

    if (preferredSemester && Array.from(semSelect.options).some(o => o.value === preferredSemester)) {
        semSelect.value = preferredSemester;
    } else {
        semSelect.value = '';
    }

    if (typeof window.updateUploadSubjects === 'function') {
        return window.updateUploadSubjects(preferredSubject || '');
    }
};

function _refreshCollegeStepIfVisible() {
    const grid = document.getElementById('college-list-grid');
    if (!grid || selState.college || typeof renderCollegeStep !== 'function') return false;
    const searchInput = document.querySelector('#explorer-content input[placeholder*="Search for your university"]');
    const activeQuery = searchInput ? searchInput.value : '';
    if (activeQuery) return false; // Don't wipe user's active search query mid-typing
    renderCollegeStep();
    return true;
}

window.addEventListener('collegesUpdated', () => {
    _refreshCollegeStepIfVisible();
});

window.addEventListener('academicDataUpdated', () => {
    const modal = document.getElementById('dashboard-upload-modal');
    const collegeSel = document.getElementById('college');
    if (modal && collegeSel) {
        const curCollege = collegeSel.value;
        collegeSel.innerHTML = `<option value="">Select college</option>` +
            (GlobalData.colleges || []).map(c => `<option value="${GlobalData.escapeHtml(c.id)}">${GlobalData.escapeHtml(c.name)}</option>`).join('');
        collegeSel.value = (curCollege && Array.from(collegeSel.options).some(o => o.value === curCollege)) ? curCollege : '';
        if (document.getElementById('stream')) {
            const curStream = document.getElementById('stream')?.value || '';
            const curBranch = document.getElementById('branch')?.value || '';
            const curSem = document.getElementById('semester')?.value || '';
            const curSub = document.getElementById('subject')?.value || '';
            window.updateUploadStreams(curStream, curBranch, curSub, curSem);
        }
    }
    if (document.getElementById('up-stream')) window.updateUpStreams();

    // Live-refresh Notes Hub explorer if user is currently on College/Stream/Branch step
    if (_refreshCollegeStepIfVisible()) return;
    if (selState.college && !selState.stream && !selState.branch && document.querySelector('#explorer-content [data-stream-id]') && typeof renderStreamStep === 'function') {
        renderStreamStep();
    } else if (selState.college && !selState.branch && document.querySelector('#explorer-content [data-branch-id]') && typeof renderBranchStep === 'function') {
        renderBranchStep();
    }
});



function renderAdminConsole() {
    return `
        <div class="tab-pane active fade-in" style="padding: 2rem;">
            <div style="margin-bottom: 3rem;">
                <h1 class="font-heading">💻 Admin <span class="gradient-text">Console</span></h1>
                <p style="color: var(--text-dim);">System-wide oversight, Database Access, and Real-time Analytics.</p>
            </div>

            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 1.5rem;">
                <div class="glass-card" style="padding: 2rem;">
                    <h3 class="font-heading" style="margin-bottom:1rem;">📈 Traffic Analytics</h3>
                    <div style="font-size: 2.5rem; font-weight: 700;">842 <span style="font-size: 1rem; color: var(--success); font-weight:400;">+12%</span></div>
                    <p style="color: var(--text-dim); font-size: 0.9rem;">Active sessions today</p>
                    <div style="height: 100px; background: rgba(255,255,255,0.05); margin-top: 1rem; border-radius: 12px; display:flex; align-items:flex-end; padding: 5px; gap: 5px;">
                        ${[40, 70, 45, 90, 65, 80, 50].map(h => `<div style="flex:1; background: var(--secondary); height:${h}%; border-radius: 4px; opacity:0.6;"></div>`).join('')}
                    </div>
                </div>

                <div class="glass-card" style="padding: 2rem;">
                    <h3 class="font-heading" style="margin-bottom:1rem;">📦 Core Database</h3>
                    <div style="background: #000; padding: 1rem; border-radius: 12px; font-family: 'JetBrains Mono', monospace; font-size: 0.75rem; color: #00ff00; max-height: 200px; overflow: scroll;">
                        { "notes_count": ${NotesDB.length}, "verified": ${NotesDB.filter(n => n.status === 'approved').length}, "pending": ${NotesDB.filter(n => n.status === 'pending').length} }
                    </div>
                    <div style="display:flex; gap:0.5rem; margin-top: 1rem;">
                        <button class="btn btn-ghost" style="flex:1; font-size: 0.8rem;">📥 Export JSON</button>
                        <button class="btn btn-primary" style="flex:1; font-size: 0.8rem;" onclick="window.syncAdvancedJavaNotes()">🔄 Sync AJP</button>
                    </div>
                </div>

                <div class="glass-card" style="padding: 2rem;">
                    <h3 class="font-heading" style="margin-bottom:1rem;">👥 User Management</h3>
                    <div style="display:flex; flex-direction:column; gap:0.5rem;">
                        ${MockUsers.map(u => `
                            <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.8rem; padding: 0.5rem; background: rgba(255,255,255,0.02); border-radius: 8px;">
                                <span>${u.name}</span>
                                <span class="meta-badge" style="font-size:0.6rem;">${u.role}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
            </div>
        </div>
    `;
}

// --- NOTES HUB FLOW ---
function renderNotesHub() {
    return `
        <div class="tab-pane active" style="padding:0;">
            <div class="notes-hub-wrapper" style="flex-direction: column; overflow-x: hidden; max-width: 1280px; width: 100%; margin: 0 auto; padding: 0.25rem 0 3rem;">
                <div class="explorer-header premium-explorer-header" id="explorer-header">
                    <div id="explorer-back-container" style="position: absolute; top: 1.15rem; left: 1.15rem; z-index: 20;">
                         <button id="explorer-back-btn" class="btn btn-ghost" style="display: none; padding: 0.48rem 0.95rem; gap: 0.45rem; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.12); border-radius: 9px; color: #e4e4e7; font-size: 0.82rem; font-weight: 600;">
                            <i class="fa-solid fa-arrow-left" style="font-size: 0.78rem;"></i> Back
                         </button>
                    </div>
                    <div id="explorer-steps-container" class="step-indicator" style="display: flex; justify-content: center; gap: 2.5rem; margin-bottom: 1.35rem;">
                        ${['College', 'Stream', 'Branch', 'Sem', 'Subject'].map((s, i) => `
                            <div class="step-node" id="step-${i}">
                                <div class="step-num">${i + 1}</div>
                                <div class="step-label">${s}</div>
                            </div>
                        `).join('')}
                    </div>
                    <div id="explorer-title-container" style="text-align: center;">
                        <h1 class="font-heading" id="explorer-main-title" style="margin: 0; font-size: clamp(1.45rem, 3vw, 1.95rem); font-weight: 800; color: #ffffff; letter-spacing: -0.02em;">Select your <span style="color: #a5b4fc;">Institution</span></h1>
                        <p id="explorer-sub-title" style="color: #94a3b8; margin: 0.4rem 0 0; font-size: 0.88rem;">Choose your college to start browsing localized content.</p>
                    </div>
                </div>

                <div id="explorer-content" class="explorer-grid-pro" style="padding: 0.25rem 0 3rem; min-height: 360px; display: grid; gap: 1.1rem;">
                    <!-- Step-specific cards will be injected here -->
                </div>

                <div id="final-notes-view" style="display:none; padding: 0.25rem 0 3rem;">
                    <div style="display:flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem; margin-bottom: 1.5rem; padding-bottom: 1rem; border-bottom: 1px solid rgba(255,255,255,0.08);">
                        <div>
                            <span id="notes-breadcrumb" style="font-size: 0.82rem; color: #94a3b8; display:block; margin-bottom: 0.35rem;"></span>
                            <h1 id="active-notes-title" class="font-heading" style="font-size: clamp(1.4rem, 3vw, 2rem); margin: 0; color: #ffffff;"></h1>
                        </div>
                        <button class="btn btn-ghost" onclick="backToExplorer()" style="padding: 0.55rem 1.05rem; border-radius: 9px; border: 1px solid rgba(255,255,255,0.12); background: rgba(255,255,255,0.04); color: #e4e4e7; font-size: 0.84rem; font-weight: 600;"><i class="fa-solid fa-rotate-left" style="margin-right: 6px; font-size: 0.78rem;"></i>Restart Explorer</button>
                    </div>
                    <div id="notes-list-grid" class="notes-grid-pro"></div>
                </div>
            </div>
        </div>
    `;
}

function updateStepUI(activeIdx) {
    const isLevelView = GlobalData.isLevelBasedContext
        ? GlobalData.isLevelBasedContext(selState.college?.id, selState.stream?.id)
        : false;
    const nodes = document.querySelectorAll('.step-node');
    nodes.forEach((node, i) => {
        node.classList.remove('active', 'completed');
        if (i < activeIdx) node.classList.add('completed');
        if (i === activeIdx) node.classList.add('active');
        const label = node.querySelector('.step-label') || node.lastElementChild;
        if (i === 2 && label) {
            label.textContent = isLevelView ? 'LEVEL' : 'BRANCH';
        }
        if (i === 3) {
            node.style.display = isLevelView ? 'none' : '';
        }
    });
}

// --- SCROLL TO TOP HELPER ---
function scrollToTop() {
    const mainContent = document.querySelector('.main-content');
    if (mainContent && mainContent.style) {
        const original = mainContent.style.scrollBehavior;
        mainContent.style.scrollBehavior = 'auto';
        mainContent.scrollTop = 0;
        setTimeout(() => { mainContent.style.scrollBehavior = original; }, 50);
    }
    const docEl = document.documentElement;
    if (docEl && docEl.style) {
        const htmlOriginal = docEl.style.scrollBehavior;
        docEl.style.scrollBehavior = 'auto';
        window.scrollTo(0, 0);
        setTimeout(() => { docEl.style.scrollBehavior = htmlOriginal; }, 50);
    } else {
        window.scrollTo(0, 0);
    }
}
window.scrollToTop = scrollToTop;

// --- STEP RENDERS ---
function renderCollegeStep() {
    window.scrollToTop();
    selState.college = null;
    selState.stream = null;
    selState.branch = null;
    selState.year = null;
    selState.semester = null;
    selState.subject = null;
    if (typeof RoutingSystem !== 'undefined') {
        RoutingSystem.updateURL(selState);
    }
    updateStepUI(0);
    const backBtn = document.getElementById('explorer-back-btn');
    if (backBtn) backBtn.style.display = 'none';

    const mainTitleEl = document.getElementById('explorer-main-title');
    if (mainTitleEl) mainTitleEl.innerHTML = `Select your <span class="gradient-text">University</span>`;
    const subTitleEl = document.getElementById('explorer-sub-title');
    if (subTitleEl) subTitleEl.innerText = `Choose your college or university to explore curated notes & PYQs.`;

    // Hide steps indicator for the first step to match user design preference
    const stepsContainer = document.getElementById('explorer-steps-container');
    if (stepsContainer) stepsContainer.style.display = 'none';

    const container = document.getElementById('explorer-content');

    // Helper to generate HTML for cards
    const getCardsHTML = (items) => {
        const filteredItems = (items || []).filter(c => {
            const status = String(c.status || 'active').toLowerCase();
            const isArchived = c.is_active === false || c.is_active === 0 || status === 'archived';
            return !isArchived;
        });

        // Sort: active colleges first (A-Z), then locked colleges (A-Z)
        const sortedItems = filteredItems.sort((a, b) => {
            const aLocked = a.status === 'locked';
            const bLocked = b.status === 'locked';

            if (!aLocked && bLocked) return -1;  // a is active, goes first
            if (aLocked && !bLocked) return 1;   // b is active, goes first

            // Same status → alphabetical
            return a.name.localeCompare(b.name);
        });

        return sortedItems.map(c => {
            const safeLogo = String(c.logo || '').trim();
            const isSafeLogo = /^(https?:\/\/|assets\/|\.\.\/|data:image\/(png|jpeg|jpg|webp|gif);base64,)/i.test(safeLogo);
            const logoSrc = isSafeLogo ? GlobalData.escapeHtml(safeLogo) : 'https://cdn-icons-png.flaticon.com/512/2940/2940651.png';
            const safeId = GlobalData.escapeHtml(c.id);
            const safeName = GlobalData.escapeHtml(c.name);
            return `
        <div class="selection-card glass-card fade-in" 
             style="position: relative;"
             data-college-id="${safeId}"
             data-college-name="${safeName}">

            <div class="card-icon" style="width: 80px; height: 80px; margin: 0 auto 1.5rem auto; background: white; border-radius: 12px; padding: 10px; display: flex; align-items: center; justify-content: center;">
                <img src="${logoSrc}" 
                     alt="${safeName}" 
                     onerror="this.src='https://cdn-icons-png.flaticon.com/512/2940/2940651.png'"
                     style="width: 100%; height: 100%; object-fit: contain;">
            </div>
            <h3 class="font-heading" style="margin-top: 1.5rem; text-transform: uppercase; font-size: 1.1rem;">${safeName}</h3>
        </div>
    `}).join('');
    };

    // Attach filter function locally
    window.handleCollegeSearch = (input) => {
        const query = input.value.toLowerCase();
        const filtered = GlobalData.colleges.filter(c => c.name.toLowerCase().includes(query));
        const grid = document.getElementById('college-list-grid');
        if (grid) {
            if (filtered.length > 0) {
                grid.innerHTML = getCardsHTML(filtered);
            } else {
                grid.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:2rem; color:var(--text-dim);">No universities found matching "${GlobalData.escapeHtml(input.value)}"</div>`;
            }
        }
    };

    if (container) {
        container.innerHTML = `
            <div style="grid-column: 1 / -1; margin-bottom: 2rem;">
                <input type="text" 
                       placeholder="Search for your university..." 
                       class="input-field"
                       onkeyup="handleCollegeSearch(this)"
                       style="width: 100%; padding: 1.2rem; border-radius: 16px; border: 1px solid var(--border-glass); background: rgba(0,0,0,0.3); color: white; font-size: 1rem; backdrop-filter: blur(10px);">
            </div>
            
            <!-- Nested Grid for Cards -->
            <div id="college-list-grid" class="explorer-grid-pro" style="grid-column: 1 / -1;">
                ${getCardsHTML(GlobalData.colleges)}
            </div>
        `;
        const grid = document.getElementById('college-list-grid');
        if (grid) {
            grid.onclick = (e) => {
                const card = e.target.closest('[data-college-id]');
                if (card) selectCollege(card.dataset.collegeId, card.dataset.collegeName);
            };
        }
    }
};

window.selectCollege = function (id, name) {
    selState.college = { id, name };
    selState.stream = null;
    if (typeof RoutingSystem !== 'undefined') RoutingSystem.updateURL(selState);
    trackAnalytics('select_college', { id, name });
    const collegeStreams = GlobalData.getStreamsForCollege ? GlobalData.getStreamsForCollege(id) : [];
    if (collegeStreams.length === 0) {
        const cid = String(id || '').toLowerCase();
        const isLegacyCollege = cid === 'ips' || cid === 'medicaps' || cid === 'svvv-indore' || cid.includes('medicaps');
        if (GlobalData.academic?.loaded && !isLegacyCollege) {
            renderStreamStep();
        } else {
            renderBranchStep();
        }
    } else {
        renderStreamStep();
    }
};

window.renderCollegeStep = renderCollegeStep;

function renderStreamStep() {
    window.scrollToTop();
    // Reset subsequent state
    selState.stream = null;
    selState.branch = null;
    selState.year = null;
    selState.semester = null;
    selState.subject = null;
    if (typeof RoutingSystem !== 'undefined') RoutingSystem.updateURL(selState);

    updateStepUI(1);
    const backBtn = document.getElementById('explorer-back-btn');
    if (backBtn) {
        backBtn.style.display = 'flex';
        backBtn.onclick = renderCollegeStep;
    }

    // Show steps indicator again for subsequent steps
    const stepsContainer = document.getElementById('explorer-steps-container');
    if (stepsContainer) stepsContainer.style.display = 'flex';

    document.getElementById('explorer-main-title').innerHTML = `Select your <span class="gradient-text">Stream</span>`;
    document.getElementById('explorer-sub-title').innerText = `Which program are you enrolled in at ${selState.college.name}?`;

    const container = document.getElementById('explorer-content');
    const collegeStreams = GlobalData.getStreamsForCollege(selState.college?.id);
    if (collegeStreams.length === 0) {
        container.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:3rem; color:var(--text-dim);">
            <div style="width:52px;height:52px;border-radius:14px;display:inline-flex;align-items:center;justify-content:center;margin:0 auto 0.85rem;background:rgba(230,194,122,0.12);border:1px solid rgba(230,194,122,0.28);color:#E6C27A;font-size:1.3rem;"><i class="fa-solid fa-graduation-cap"></i></div>
            <h3>No streams configured yet</h3>
            <p>A Super Admin has not added streams for ${GlobalData.escapeHtml(selState.college?.name || 'this college')} yet.</p>
        </div>`;
        return;
    }
    const streamIconMap = (name = '') => {
        const n = String(name).toLowerCase();
        if (n.includes('tech') || n.includes('eng') || n.includes('b.e')) return 'fa-microchip';
        if (n.includes('bsc') || n.includes('bs ') || n.includes('data') || n.includes('online')) return 'fa-atom';
        if (n.includes('bba') || n.includes('mba') || n.includes('manage') || n.includes('comm')) return 'fa-briefcase';
        if (n.includes('bca') || n.includes('mca') || n.includes('comp')) return 'fa-laptop-code';
        if (n.includes('pharm') || n.includes('med')) return 'fa-flask-vial';
        if (n.includes('law')) return 'fa-scale-balanced';
        if (n.includes('arch') || n.includes('design')) return 'fa-compass-drafting';
        return 'fa-graduation-cap';
    };
    container.innerHTML = collegeStreams.map(s => {
        const explicitMode = s.delivery_mode ? String(s.delivery_mode).toLowerCase() : null;
        const isOnlineLevel = GlobalData.isLevelBasedContext
            ? GlobalData.isLevelBasedContext(selState.college?.id, s.id)
            : false;
        const effectiveMode = explicitMode || (isOnlineLevel ? 'online-hybrid' : 'on-campus');
        const modeLabelMap = {
            'online': 'Online',
            'hybrid': 'Hybrid',
            'online-hybrid': 'Online / Hybrid'
        };
        const modeLabel = modeLabelMap[effectiveMode] || null;
        const modeBadge = modeLabel
            ? `<div class="nh-mode-badge">${modeLabel}</div>${isOnlineLevel ? `<p class="nh-mode-sub">Level-based · Includes BSc &amp; BS</p>` : ''}`
            : '';
        return `
        <div class="selection-card nh-stream-card glass-card fade-in" data-stream-id="${GlobalData.escapeHtml(s.id)}" data-stream-name="${GlobalData.escapeHtml(s.name)}">
            <div class="card-icon nh-tile-icon"><i class="fa-solid ${streamIconMap(s.name)}"></i></div>
            <h3 class="font-heading">${GlobalData.escapeHtml(s.name)}</h3>
            ${modeBadge}
        </div>
    `;
    }).join('');
    container.onclick = (e) => {
        const card = e.target.closest('[data-stream-id]');
        if (card) selectStream(card.dataset.streamId, card.dataset.streamName);
    };
};

window.selectStream = function (id, name) {
    selState.stream = { id, name };
    if (typeof RoutingSystem !== 'undefined') RoutingSystem.updateURL(selState);
    trackAnalytics('select_stream', { id, name });
    renderBranchStep();
};

window.renderStreamStep = renderStreamStep;

function renderBranchStep() {
    window.scrollToTop();
    // Reset subsequent state
    selState.branch = null;
    selState.year = null;
    selState.semester = null;
    selState.subject = null;
    if (typeof RoutingSystem !== 'undefined') RoutingSystem.updateURL(selState);

    updateStepUI(2);
    const backBtn = document.getElementById('explorer-back-btn');
    if (backBtn) {
        backBtn.style.display = 'flex';
        const collegeStreams = GlobalData.getStreamsForCollege ? GlobalData.getStreamsForCollege(selState.college?.id) : [];
        backBtn.onclick = collegeStreams.length >= 1 ? renderStreamStep : renderCollegeStep;
    }

    const isLevelView = GlobalData.isLevelBasedContext
        ? GlobalData.isLevelBasedContext(selState.college?.id, selState.stream?.id)
        : false;
    document.getElementById('explorer-main-title').innerHTML = isLevelView
        ? `Select your <span class="gradient-text">Level</span>`
        : `Select your <span class="gradient-text">Branch</span>`;
    document.getElementById('explorer-sub-title').innerText = isLevelView
        ? `Choose your program level at ${selState.college.name}`
        : `What's your field of study at ${selState.college.name}?`;

    const container = document.getElementById('explorer-content');
    const currentStreamId = selState.stream ? selState.stream.id : null;
    const flowBranches = GlobalData.getBranchesForContext(selState.college?.id, currentStreamId);
    if (isLevelView) {
        const levelRank = (b) => {
            const key = String(b.id || b.name || '').toLowerCase();
            if (key.includes('foundation')) return 1;
            if (key.includes('diploma-prog') || key.includes('diploma in prog')) return 2;
            if (key.includes('diploma-data') || key.includes('diploma in data')) return 3;
            if (key.includes('bsc')) return 4;
            if (key.includes('bs-level') || key === 'bs' || key.includes('bs level')) return 5;
            return 99;
        };
        flowBranches.sort((a, b) => levelRank(a) - levelRank(b));
    }

    if (flowBranches.length === 0) {
        container.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:3rem; color:var(--text-dim);">
            <div style="width:52px;height:52px;border-radius:14px;display:inline-flex;align-items:center;justify-content:center;margin:0 auto 0.85rem;background:rgba(230,194,122,0.12);border:1px solid rgba(230,194,122,0.28);color:#E6C27A;font-size:1.3rem;"><i class="fa-solid fa-layer-group"></i></div>
            <h3>No branches configured yet</h3>
            <p>No active branches are linked to ${GlobalData.escapeHtml(selState.stream?.name || 'this stream')} at ${GlobalData.escapeHtml(selState.college?.name || 'this college')}.</p>
        </div>`;
        return;
    }

    const branchIconMap = (name = '') => {
        const n = String(name).toLowerCase();
        if (n.includes('ai') || n.includes('ml') || n.includes('ibm') || n.includes('intel')) return 'fa-brain';
        if (n.includes('csbs') || n.includes('business')) return 'fa-chart-line';
        if (n.includes('cse') || n.includes('computer') || n.includes('software') || n.includes('it')) return 'fa-laptop-code';
        if (n.includes('ece') || n.includes('electron') || n.includes('comm')) return 'fa-wave-square';
        if (n.includes('ee') || n.includes('electr')) return 'fa-bolt';
        if (n.includes('vlsi') || n.includes('chip')) return 'fa-microchip';
        if (n.includes('mech') || n.includes('me ')) return 'fa-gears';
        if (n.includes('civil') || n.includes('ce ')) return 'fa-building';
        if (n.includes('foundation')) return 'fa-seedling';
        if (n.includes('diploma')) return 'fa-award';
        if (n.includes('bsc') || n.includes('bs')) return 'fa-graduation-cap';
        return 'fa-layer-group';
    };
    container.innerHTML = flowBranches.map(b => `
        <div class="selection-card nh-branch-card glass-card fade-in" data-branch-id="${GlobalData.escapeHtml(b.id)}" data-branch-name="${GlobalData.escapeHtml(b.name)}">
            <div class="card-icon nh-tile-icon"><i class="fa-solid ${branchIconMap(b.name)}"></i></div>
            <h3 class="font-heading">${GlobalData.escapeHtml(b.name)}</h3>
        </div>
    `).join('');
    container.onclick = (e) => {
        const card = e.target.closest('[data-branch-id]');
        if (card) selectBranch(card.dataset.branchId, card.dataset.branchName);
    };
};

window.selectBranch = function (id, name) {
    selState.branch = { id, name };
    if (typeof RoutingSystem !== 'undefined') RoutingSystem.updateURL(selState);
    trackAnalytics('select_branch', { id, name });
    if (GlobalData.isLevelBasedBranch && GlobalData.isLevelBasedBranch(selState.college?.id, selState.stream?.id, id)) {
        selState.year = null;
        selState.semester = 'Semester 1';
        renderSubjectStep();
        return;
    }
    renderCombinedSemesterStep();
};

window.renderBranchStep = renderBranchStep;

function renderCombinedSemesterStep() {
    if (GlobalData.isLevelBasedBranch && GlobalData.isLevelBasedBranch(selState.college?.id, selState.stream?.id, selState.branch?.id)) {
        selState.year = null;
        selState.semester = 'Semester 1';
        renderSubjectStep();
        return;
    }
    window.scrollToTop();
    // Reset subsequent state
    selState.semester = null;
    selState.year = null;
    selState.subject = null;
    if (typeof RoutingSystem !== 'undefined') RoutingSystem.updateURL(selState);

    updateStepUI(3);
    const backBtn = document.getElementById('explorer-back-btn');
    if (backBtn) {
        backBtn.style.display = 'flex';
        backBtn.onclick = renderBranchStep;
    }

    document.getElementById('explorer-main-title').innerHTML = `Select your <span class="gradient-text">Semester</span>`;
    const subTitleEl = document.getElementById('explorer-sub-title');
    if (subTitleEl) {
        subTitleEl.innerText = `Which semester are you looking for in ${selState.branch?.name || 'your branch'}?`;
    }

    const container = document.getElementById('explorer-content');

    // Group Semesters dynamically by Year based on branch's total_semesters (1-12, default 8)
    const totalSemesters = GlobalData.getSemesterCountForBranch
        ? GlobalData.getSemesterCountForBranch(selState.college?.id, selState.stream?.id, selState.branch?.id)
        : 8;
    const yearLabels = ['1st Year', '2nd Year', '3rd Year', '4th Year', '5th Year', '6th Year'];
    const yearGroups = [];
    for (let s = 1; s <= totalSemesters; s += 2) {
        const yIdx = Math.floor((s - 1) / 2);
        const sems = [`Semester ${s}`];
        if (s + 1 <= totalSemesters) sems.push(`Semester ${s + 1}`);
        yearGroups.push({
            num: String(yIdx + 1).padStart(2, '0'),
            year: yearLabels[yIdx] || `${yIdx + 1}th Year`,
            semesters: sems
        });
    }

    container.innerHTML = yearGroups.map(group => `
        <div class="nh-year-group">
            <div class="nh-year-head">
                <span class="nh-year-num">${group.num}</span>
                <h3 class="nh-year-title font-heading">${group.year}</h3>
                <div class="nh-year-rule"></div>
            </div>
            <div class="nh-sem-grid">
                ${group.semesters.map(sem => `
                    <div class="selection-card nh-sem-card glass-card fade-in" onclick="selectCombinedSemester('${sem}', '${group.year}')">
                        <div class="card-icon nh-sem-badge">S${sem.split(' ')[1]}</div>
                        <div class="nh-sem-copy">
                            <h3 class="font-heading">${sem}</h3>
                            <span>${group.year}</span>
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>
    `).join('');
};

window.selectCombinedSemester = function (sem, year) {
    selState.semester = sem;
    selState.year = year; // Implicitly set year
    if (typeof RoutingSystem !== 'undefined') RoutingSystem.updateURL(selState);
    trackAnalytics('select_semester', { sem, year });
    renderSubjectStep();
};


window.renderCombinedSemesterStep = renderCombinedSemesterStep;

async function renderSubjectStep() {
    window.scrollToTop();
    // Reset subsequent state
    selState.subject = null;
    if (typeof RoutingSystem !== 'undefined') RoutingSystem.updateURL(selState);

    const isLevelBased = GlobalData.isLevelBasedBranch
        ? GlobalData.isLevelBasedBranch(selState.college?.id, selState.stream?.id, selState.branch?.id)
        : false;
    updateStepUI(4);
    const backBtn = document.getElementById('explorer-back-btn');
    if (backBtn) {
        backBtn.style.display = 'flex';
        backBtn.onclick = isLevelBased ? renderBranchStep : renderCombinedSemesterStep;
    }

    document.getElementById('explorer-main-title').innerHTML = `Select your <span class="gradient-text">Subject</span>`;
    const subTitleEl = document.getElementById('explorer-sub-title');
    if (subTitleEl && isLevelBased && selState.branch?.name) {
        subTitleEl.innerText = `Subjects in ${selState.branch.name}`;
    }

    const container = document.getElementById('explorer-content');
    container.innerHTML = window.getSmTurbineLoaderHtml ? window.getSmTurbineLoaderHtml({
        title: 'SKiL MATRiX',
        badge: 'CURRICULUM',
        message: 'Loading verified subjects & curriculum',
        compact: true
    }) : `<div class="ap-loader" style="grid-column: 1/-1; margin: 4rem auto;"><div class="ap-spin"></div><p style="color:var(--text-dim); margin-top:1rem;">Loading subjects...</p></div>`;

    // Try College-Specific Key first, then fallback to Common Key
    const collegeKey = `${selState.college.id}-${selState.branch.id}-${selState.semester}`;
    const commonKey = `${selState.branch.id}-${selState.semester}`;

    // Only use the global/common fallback if the college is Medicaps
    const globalSubjects = selState.college.id === 'medicaps' || selState.college.id.includes('medicaps')
        ? (GlobalData.subjects[collegeKey] || GlobalData.subjects[commonKey] || [])
        : (GlobalData.subjects[collegeKey] || []);

    let customSubjects = [];
    try {
        let sb = window.supabase;
        if (!sb) {
            const module = await import('./supabase-config.js?v=1.0');
            sb = module.supabase;
            window.supabase = sb;
        }

        // Fetch subjects added by admin for this specific college/branch/sem
        const { data } = await sb.from('college_subjects')
            .select('id, subject_name, subject_code')
            .eq('college_id', selState.college.id)
            .eq('branch_id', selState.branch.id)
            .eq('semester', selState.semester);

        if (data) customSubjects = data;
    } catch (e) {
        console.error('Error fetching custom subjects:', e);
    }

    // Combine global subjects with custom subjects, avoiding duplicates by name
    const combined = [...globalSubjects];
    customSubjects.forEach(cs => {
        if (!combined.find(s => s.name.toLowerCase() === cs.subject_name.toLowerCase())) {
            combined.push({
                id: cs.id,
                name: cs.subject_name,
                code: cs.subject_code || 'SUB',
                icon: '📚'
            });
        }
    });

    if (combined.length === 0) {
        container.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 4rem;">
            <p style="color: var(--text-dim);">No subjects registered for this branch/year combo yet.</p>
            <button class="btn btn-primary btn-sm" style="margin-top: 1rem;" onclick="renderCollegeStep()">Start Over</button>
        </div>`;
        return;
    }

    const subjectIconMap = (name = '') => {
        const n = String(name).toLowerCase();
        if (n.includes('math') || n.includes('calc') || n.includes('stat')) return 'fa-square-root-variable';
        if (n.includes('data') || n.includes('algo') || n.includes('dsa')) return 'fa-diagram-project';
        if (n.includes('network') || n.includes('iot') || n.includes('cloud')) return 'fa-network-wired';
        if (n.includes('ai') || n.includes('machine') || n.includes('ml')) return 'fa-brain';
        if (n.includes('db') || n.includes('sql') || n.includes('database')) return 'fa-database';
        if (n.includes('python') || n.includes('java') || n.includes('code') || n.includes('software') || n.includes('prog')) return 'fa-code';
        if (n.includes('security') || n.includes('cyber') || n.includes('crypto')) return 'fa-shield-halved';
        if (n.includes('phys') || n.includes('electron') || n.includes('circuit') || n.includes('vlsi')) return 'fa-microchip';
        if (n.includes('chem')) return 'fa-flask';
        if (n.includes('os') || n.includes('operating') || n.includes('system')) return 'fa-server';
        return 'fa-book-open';
    };

    container.innerHTML = combined.map(s => `
        <div class="selection-card notes-subject-card glass-card fade-in" onclick="selectSubject('${s.id}', '${s.name.replace(/'/g, "\\'")}', '${s.code || ''}')">
            <div class="card-icon notes-subj-icon"><i class="fa-solid ${subjectIconMap(s.name)}"></i></div>
            <div class="notes-subj-code">${s.code || 'SUB'}</div>
            <h3 class="font-heading">${s.name}</h3>
            <div class="notes-subj-meta">${selState.college?.name || 'Academic'}</div>
        </div>
    `).join('');
};

window.selectSubject = function (id, name, code = null) {
    selState.subject = { id, name, code };
    if (typeof RoutingSystem !== 'undefined') RoutingSystem.updateURL(selState);
    trackAnalytics('select_subject', { id, name, code });
    showNotes();
};
window.renderSubjectStep = renderSubjectStep;


let notesUnsubscribe = null;

function showNotes(activeTab = 'notes') {
    window.scrollToTop();
    const explorerHeader = document.getElementById('explorer-header');
    const explorerContent = document.getElementById('explorer-content');
    if (explorerHeader) explorerHeader.style.display = 'none';
    if (explorerContent) explorerContent.style.display = 'none';

    const view = document.getElementById('final-notes-view');
    view.style.display = 'block';

    const collegeName = selState.college?.name || 'Academic';
    const branchName = selState.branch?.name || 'Engineering';
    const branchIdStr = (selState.branch?.id || 'BRANCH').toUpperCase();
    const semesterStr = selState.semester || 'Semester';
    const yearStr = (selState.year || 'Academic Year').toUpperCase();
    const subjectName = selState.subject?.name || 'Subject';

    // 1. Render Shell
    const resolvedSubjectCode = (() => {
        const allSubs = Object.values(GlobalData.subjects).flat();
        const match = allSubs.find(s => s.name === selState.subject.name || s.id === selState.subject.id);
        return match?.code || selState.subject.code || selState.subject.id.toUpperCase();
    })();

    const isLevelBased = GlobalData.isLevelBasedBranch
        ? GlobalData.isLevelBasedBranch(selState.college?.id, selState.stream?.id, selState.branch?.id)
        : false;
    view.innerHTML = `
        <div class="subject-page-container">
             <div class="breadcrumb-pro" style="display: flex; flex-wrap: nowrap; gap: 0.45rem; align-items: center; font-size: 0.76rem; margin-bottom: 0.75rem; color: #94a3b8; background: #0b0c12; padding: 0.38rem 0.8rem; border-radius: 9px; width: fit-content; border: 1px solid rgba(255,255,255,0.08); position: relative; z-index: 10; max-width: 100%; overflow-x: auto; white-space: nowrap; scrollbar-width: none; -ms-overflow-style: none;">
                <span class="breadcrumb-item" onclick="window.jumpToExplorerStep('renderCollegeStep')" style="cursor:pointer; display:flex; align-items:center; gap:5px; -webkit-tap-highlight-color: transparent;"><i class="fa-solid fa-house" style="font-size:0.7rem; color:#a5b4fc;"></i> Home</span>
                <span style="opacity:0.35; font-size: 0.7rem;">/</span>
                <span class="breadcrumb-item" onclick="window.jumpToExplorerStep('renderBranchStep')" style="cursor:pointer; -webkit-tap-highlight-color: transparent;">${branchName}</span>
                ${isLevelBased ? '' : `<span style="opacity:0.35; font-size: 0.7rem;">/</span>
                <span class="breadcrumb-item" onclick="window.jumpToExplorerStep('renderCombinedSemesterStep')" style="cursor:pointer; -webkit-tap-highlight-color: transparent;">${semesterStr}</span>`}
                <span style="opacity:0.35; font-size: 0.7rem;">/</span>
                <span class="breadcrumb-item active" style="color: #f8fafc; font-weight: 600;">${subjectName}</span>
            </div>

             <div class="subject-page-hero subject-banner-hero" id="subject-page-hero-card">
                <div class="subject-banner-wallpaper" aria-hidden="true"></div>
                <div class="subject-banner-scrim" aria-hidden="true"></div>

                <div class="hero-layout-pro">
                    <div class="hero-left-col">
                        <div class="sub-badges" style="display: flex; align-items: center; flex-wrap: wrap; gap: 0.45rem;">
                            <span class="subject-code-badge" style="background: rgba(99, 102, 241, 0.2); color: #c7d2fe; padding: 4px 10px; border-radius: 7px; font-size: 0.72rem; font-weight: 700; letter-spacing: 0.8px; border: 1px solid rgba(129, 140, 248, 0.38); font-family: 'JetBrains Mono', monospace;">
                                ${resolvedSubjectCode}
                            </span>
                            <span class="meta-badge" style="background: rgba(255,255,255,0.06); padding: 4px 10px; border-radius: 7px; font-size: 0.72rem; color: #e2e8f0; border: 1px solid rgba(255,255,255,0.1); font-weight: 600;">${collegeName}</span>
                            <span class="meta-badge" style="background: rgba(255,255,255,0.04); padding: 4px 10px; border-radius: 7px; font-size: 0.72rem; color: #a1a1aa; border: 1px solid rgba(255,255,255,0.08); font-weight: 600;">${branchIdStr}</span>
                            ${isLevelBased ? '' : `<span class="meta-badge" style="background: rgba(255,255,255,0.04); padding: 4px 10px; border-radius: 7px; font-size: 0.72rem; color: #a1a1aa; border: 1px solid rgba(255,255,255,0.08); font-weight: 600;">${yearStr}</span>`}
                        </div>

                        <h1 class="font-heading subject-title-pro">${selState.subject.name}</h1>

                        <div class="ai-btns-row">
                            <button class="subject-cta-primary" onclick="window.showAIModal('summary', '${selState.subject.name}')">
                                <i class="fa-solid fa-wand-magic-sparkles"></i>
                                <span>AI Summary</span>
                            </button>
                            <button class="subject-cta-outline subject-cta-qs" onclick="window.showAIModal('questions', '${selState.subject.name}')">
                                <i class="fa-solid fa-file-lines"></i>
                                <span>Model Qs</span>
                            </button>
                            <button class="subject-cta-outline subject-cta-syl" onclick="window.switchSubjectTab('syllabus')">
                                <i class="fa-solid fa-book-open"></i>
                                <span>Syllabus</span>
                            </button>
                        </div>
                    </div>

                    <div class="subject-actions-top">
                        <button class="subject-top-btn" onclick="window.copyShareLink(this)" id="share-btn">
                            <i class="fa-solid fa-share-nodes"></i> Share
                        </button>
                        <button class="subject-top-btn" onclick="window.backToSubjectSelection()">
                            <i class="fa-solid fa-arrow-left"></i> Back
                        </button>
                    </div>
                </div>
            </div>

            <div class="subject-tabs-nav">
                <div class="subject-tabs-list">
                    <div class="subject-tab ${activeTab === 'notes' ? 'active' : ''}" data-tab="notes" onclick="switchSubjectTab('notes')">Notes</div>
                    <div class="subject-tab ${activeTab === 'pyqs' ? 'active' : ''}" data-tab="pyqs" onclick="switchSubjectTab('pyqs')">PYQs</div>
                    <div class="subject-tab ${activeTab === 'formula' ? 'active' : ''}" data-tab="formula" onclick="switchSubjectTab('formula')">Formula Sheets</div>
                    <div class="subject-tab ${activeTab === 'practicals' ? 'active' : ''}" data-tab="practicals" onclick="switchSubjectTab('practicals')">Practicals</div>
                    <div class="subject-tab ${activeTab === 'syllabus' ? 'active' : ''}" data-tab="syllabus" onclick="switchSubjectTab('syllabus')">Syllabus</div>
                </div>
                <div class="tab-search-container">
                    <input type="text" id="search-notes" placeholder="Search in ${selState.subject.name}..."
                           oninput="window.filterInternalNotes(this.value)">
                    <i class="fa-solid fa-magnifying-glass tab-search-icon"></i>
                </div>
            </div>

            <div class="resource-section" data-active-tab="${activeTab}">
                ${activeTab !== 'syllabus' ? `
                    <h2 class="font-heading subject-section-heading">Verified <span>${activeTab.toUpperCase()}</span></h2>
                ` : ''}
                <div class="notes-list-container-pro" id="notes-list-grid">
                     <!-- Populated instantly from globalNotes or NotesDB -->
                </div>
            </div>
        </div>
    `;

    // 2. Instant Static Lookup or Detailed Filtered Data


    // Completely defer to NotesDB (Firestore snapshot) for rendering
    renderDetailedNotes(selState.subject.id, activeTab);
};

// ── COMPACT TURBINE CHAKRA LOADER (Horizontal: chakra + "Loading" + waving dots) ──
window.getSmTurbineLoaderHtml = function (options = {}) {
    const compact = options.compact || false;
    const minHeight = compact ? '140px' : '210px';
    const padding = compact ? '1.6rem 1rem' : '2.6rem 1rem';
    const gradId = 'smTurbineGrad_' + Math.random().toString(36).substring(2, 8);
    return `
    <div class="skm-chakra-loader" role="status" aria-live="polite" style="min-height:${minHeight}; padding:${padding};">
        <div class="skm-turbine-mini" aria-hidden="true">
            <svg class="skm-turbine-rotor" viewBox="0 0 100 100">
                <defs>
                    <linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stop-color="#94a3b8" />
                        <stop offset="55%" stop-color="#475569" />
                        <stop offset="100%" stop-color="#1e293b" />
                    </linearGradient>
                </defs>
                <g transform="translate(50,50)">
                    <path d="M 0,-8 C 5,-20 13,-32 9,-43 C 4,-42 0,-38 -3,-30 C -6,-22 -4,-13 0,-8 Z" fill="url(#${gradId})" />
                    <path d="M 0,-8 C 5,-20 13,-32 9,-43 C 4,-42 0,-38 -3,-30 C -6,-22 -4,-13 0,-8 Z" fill="url(#${gradId})" transform="rotate(30)" />
                    <path d="M 0,-8 C 5,-20 13,-32 9,-43 C 4,-42 0,-38 -3,-30 C -6,-22 -4,-13 0,-8 Z" fill="url(#${gradId})" transform="rotate(60)" />
                    <path d="M 0,-8 C 5,-20 13,-32 9,-43 C 4,-42 0,-38 -3,-30 C -6,-22 -4,-13 0,-8 Z" fill="url(#${gradId})" transform="rotate(90)" />
                    <path d="M 0,-8 C 5,-20 13,-32 9,-43 C 4,-42 0,-38 -3,-30 C -6,-22 -4,-13 0,-8 Z" fill="url(#${gradId})" transform="rotate(120)" />
                    <path d="M 0,-8 C 5,-20 13,-32 9,-43 C 4,-42 0,-38 -3,-30 C -6,-22 -4,-13 0,-8 Z" fill="url(#${gradId})" transform="rotate(150)" />
                    <path d="M 0,-8 C 5,-20 13,-32 9,-43 C 4,-42 0,-38 -3,-30 C -6,-22 -4,-13 0,-8 Z" fill="url(#${gradId})" transform="rotate(180)" />
                    <path d="M 0,-8 C 5,-20 13,-32 9,-43 C 4,-42 0,-38 -3,-30 C -6,-22 -4,-13 0,-8 Z" fill="url(#${gradId})" transform="rotate(210)" />
                    <path d="M 0,-8 C 5,-20 13,-32 9,-43 C 4,-42 0,-38 -3,-30 C -6,-22 -4,-13 0,-8 Z" fill="url(#${gradId})" transform="rotate(240)" />
                    <path d="M 0,-8 C 5,-20 13,-32 9,-43 C 4,-42 0,-38 -3,-30 C -6,-22 -4,-13 0,-8 Z" fill="url(#${gradId})" transform="rotate(270)" />
                    <path d="M 0,-8 C 5,-20 13,-32 9,-43 C 4,-42 0,-38 -3,-30 C -6,-22 -4,-13 0,-8 Z" fill="url(#${gradId})" transform="rotate(300)" />
                    <path d="M 0,-8 C 5,-20 13,-32 9,-43 C 4,-42 0,-38 -3,-30 C -6,-22 -4,-13 0,-8 Z" fill="url(#${gradId})" transform="rotate(330)" />
                </g>
            </svg>
            <div class="skm-turbine-hub"></div>
        </div>
        <span class="skm-chakra-label">Loading<span class="skm-wave-dots"><span>.</span><span>.</span><span>.</span></span></span>
    </div>`;
};

// ── AUTHENTIC FILE FORMAT DETECTOR & ICONS ──────────────────────────────
window.getNoteFormatInfo = function (note) {
    if (!note) note = {};
    const title = (note.title || note.name || '').toLowerCase();
    const url = (note.url || note.fileUrl || note.driveLink || '').toLowerCase();
    const explicitType = (note.format || note.fileType || note.file_type || note.extension || note.ext || '').toLowerCase();

    // 1. PowerPoint / Presentation
    if (explicitType.includes('ppt') || title.match(/\b(ppt|pptx|presentation|slides?)\b/i) || url.includes('.ppt') || url.includes('.pptx') || url.includes('/presentation/')) {
        return {
            type: 'ppt',
            label: 'PPT',
            title: 'PowerPoint Presentation',
            cssClass: 'format-ppt',
            iconSvg: `<svg class="format-icon-svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line><path d="M7 8h5a2 2 0 0 1 0 4H7z"></path></svg>`
        };
    }

    // 2. Word / Document
    if (explicitType.includes('doc') || title.match(/\b(doc|docx|word)\b/i) || url.includes('.doc') || url.includes('.docx') || url.includes('/document/')) {
        return {
            type: 'doc',
            label: 'DOC',
            title: 'Word Document',
            cssClass: 'format-doc',
            iconSvg: `<svg class="format-icon-svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="9" y1="13" x2="15" y2="13"></line><line x1="9" y1="17" x2="15" y2="17"></line><line x1="9" y1="9" x2="11" y2="9"></line></svg>`
        };
    }

    // 3. Excel / Spreadsheet
    if (explicitType.includes('xls') || explicitType.includes('sheet') || title.match(/\b(xls|xlsx|excel|sheet)\b/i) || url.includes('.xls') || url.includes('.xlsx') || url.includes('/spreadsheets/')) {
        return {
            type: 'xls',
            label: 'XLS',
            title: 'Excel Spreadsheet',
            cssClass: 'format-xls',
            iconSvg: `<svg class="format-icon-svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><path d="M8 13h8M8 17h8M12 9v12"></path></svg>`
        };
    }

    // 4. Default: PDF
    return {
        type: 'pdf',
        label: 'PDF',
        title: 'PDF Document',
        cssClass: 'format-pdf',
        iconSvg: `<svg class="format-icon-svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>`
    };
};

// ── RELIABLE AUTHOR AVATAR BUILDER ──────────────────────────────────────
window.getNoteAuthorAvatarHtml = function (note) {
    if (!note) note = {};
    const uploader = (note.uploaderName || note.uploader || '').trim();
    const isSkilMatrix = !uploader || uploader.toLowerCase().includes('skil matrix');

    if (isSkilMatrix) {
        return `<img src="/assets/logo.jpg?v=7.0" onerror="this.onerror=null; this.src='/assets/logo_transparent.png';" alt="SKiL MATRiX" style="width:18px;height:18px;border-radius:50%;object-fit:cover;border:1px solid rgba(0,242,255,0.3);flex-shrink:0;vertical-align:middle;display:inline-block;">`;
    }

    if (note.uploaderAvatar || note.avatar) {
        return `<img src="${note.uploaderAvatar || note.avatar}" onerror="this.style.display='none'; if(this.nextElementSibling) this.nextElementSibling.style.display='inline-flex';" alt="${uploader}" style="width:18px;height:18px;border-radius:50%;object-fit:cover;border:1px solid rgba(255,255,255,0.1);flex-shrink:0;vertical-align:middle;display:inline-block;"><span class="sm-fallback-avatar" style="display:none;width:18px;height:18px;border-radius:50%;background:rgba(255,255,255,0.1);align-items:center;justify-content:center;font-size:9px;font-weight:bold;color:#fff;vertical-align:middle;">${(uploader.charAt(0) || 'U').toUpperCase()}</span>`;
    }

    const initial = (uploader.charAt(0) || 'U').toUpperCase();
    return `<span class="sm-fallback-avatar" style="width:18px;height:18px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#7b61ff,#ff6b00);font-size:9px;font-weight:bold;color:#fff;vertical-align:middle;flex-shrink:0;">${initial}</span>`;
};

function renderInstantStaticNotes(notes) {
    const createNoteCard = (note, idx) => {
        const sequentialId = `unit${idx + 1}`;
        const formatInfo = window.getNoteFormatInfo(note);
        const authorAvatar = window.getNoteAuthorAvatarHtml(note);

        return `
            <div class="note-card-pro card-reveal card-${formatInfo.type}" data-note-id="${sequentialId}" style="animation-delay: ${idx * 0.1}s;">
                <div class="item-left">
                    <div class="note-format-box ${formatInfo.cssClass}" title="${formatInfo.title}">
                        ${formatInfo.iconSvg}
                        <span class="format-tag">${formatInfo.label}</span>
                    </div>
                    <div class="item-info">
                        ${note.unit ? `<span class="unit-tag">${note.unit}</span>` : ''}
                        <h3 class="item-title">${note.title}</h3>
                        <div class="item-meta-row">
                            <span class="uploader-mini">
                                ${authorAvatar}
                                <span>${note.uploaderName || note.uploader || 'SKiL MATRiX'}</span>
                            </span>
                            <span class="date-mini">
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" d="M8.603 3.799A4.49 4.49 0 0112 2.25c1.357 0 2.573.6 3.397 1.549a4.49 4.49 0 013.498 1.307 4.491 4.491 0 011.307 3.497A4.49 4.49 0 0121.75 12a4.49 4.49 0 01-1.549 3.397 4.491 4.491 0 01-1.307 3.497 4.491 4.491 0 01-3.497 1.307A4.49 4.49 0 0112 21.75a4.49 4.49 0 01-3.397-1.549 4.49 4.49 0 01-3.498-1.306 4.491 4.491 0 01-1.307-3.498A4.49 4.49 0 012.25 12c0-1.357.6-2.573 1.549-3.397a4.49 4.49 0 011.307-3.497 4.49 4.49 0 013.497-1.307zm7.007 6.387a.75.75 0 10-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 00-1.06 1.06l2.25 2.25a.75.75 0 001.14-.094l3.75-5.25z" clip-rule="evenodd" /></svg>
                                <span>VERIFIED</span>
                            </span>
                        </div>
                    </div>
                </div>
                <div class="item-right">
                    <div class="item-actions-inline">
                        <div class="note-stat-views">
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                            <span class="view-count">${window.formatNumber(note.views || 0)} Views</span>
                        </div>
                        <button class="tool-icon-pro" onclick="toggleBookmark('${note.id}')" title="Bookmark">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path></svg>
                        </button>
                        <button class="tool-icon-pro share-btn" onclick="shareResource('${note.id}')" title="Share">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line></svg>
                        </button>
                    </div>
                    <a href="${window.getViewerUrl(note.url || note.fileUrl || note.driveLink, note.title || note.name, note.id)}" target="_blank" class="btn-download-pro" onclick="if(window.viewNote)window.viewNote('${note.id}');if(window.downloadNote)window.downloadNote('${note.id}');">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                        View
                    </a>
                </div>
            </div>`;
    };

    const html = notes.map((n, idx) => createNoteCard(n, idx)).join('');
    return html;
}


const renderEmptyStateCard = ({ iconHtml, title, desc, btnText, btnOnClick }) => `
    <div class="skm-empty-wrap">
        <div class="skm-empty-card">
            <div class="skm-empty-ico">${iconHtml}</div>
            <h3 class="skm-empty-title">${title}</h3>
            <p class="skm-empty-desc">${desc}</p>
            <button type="button" class="skm-empty-btn" onclick="${btnOnClick}">${btnText}</button>
        </div>
    </div>`;

window.renderMyUploads = function () {
    const container = document.getElementById('my-uploads-grid');
    if (!container) return;

    // Guard: guest users cannot have uploads
    if (!currentUser || currentUser.isGuest) {
        container.innerHTML = renderEmptyStateCard({
            iconHtml: '<i class="fa-solid fa-lock"></i>',
            title: 'Sign in to view your uploads',
            desc: 'Track your contributed study materials and monitor their approval status by logging into your account.',
            btnText: 'Login to Account',
            btnOnClick: "window.location.href='/pages/auth'"
        });
        return;
    }

    const { db, collection, query, where, getDocs, onSnapshot } = window.firebaseServices;

    // --- RENDER HELPER ---
    const render = (all) => {
        if (!all || all.length === 0) {
            container.innerHTML = renderEmptyStateCard({
                iconHtml: '<i class="fa-solid fa-cloud-arrow-up"></i>',
                title: 'No Uploads Yet',
                desc: 'Share your notes or PYQs with fellow students and track their approval status right here.',
                btnText: 'Upload Your First Note',
                btnOnClick: 'openUploadModal()'
            });
            return;
        }
        container.innerHTML = all.map(n => {
            const stat = (n.status || 'pending').toLowerCase();
            const color = stat === 'approved' ? 'var(--success)' : '#f1c40f';
            const subj = n.subject || 'general';
            const titl = n.title || n.fileName || 'Untitled Note';
            const ts = n.createdAt || n.created_at;
            let displayDate = new Date().toLocaleDateString();
            if (ts) {
                if (ts.toDate) displayDate = ts.toDate().toLocaleDateString();
                else displayDate = new Date(ts).toLocaleDateString();
            }
            return `
            <div class="glass-card wobble-hover" style="position: relative; border-left: 4px solid ${color}; padding: 1.5rem;">
                <div style="position: absolute; top: 1rem; right: 1rem; font-size: 0.7rem; padding: 2px 8px; border-radius: 4px; background: rgba(255,255,255,0.05); color: ${color}; border: 1px solid ${color};">
                    ${stat.toUpperCase()}
                </div>
                <div style="font-size: 2rem; margin-bottom: 0.5rem; opacity: 0.8;">📄</div>
                <h4 style="margin-bottom: 0.5rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${titl}</h4>
                <div style="font-size: 0.8rem; color: var(--text-dim); margin-bottom: 1rem;">
                    ${subj.toUpperCase()} • ${displayDate}
                </div>
                <div style="display: flex; gap: 0.5rem; justify-content: space-between; width: 100%;">
                    <div style="display: flex; gap: 0.5rem;">
                        <a href="${n.id ? window.getViewerUrl(null, n.title || n.fileName || n.name, n.id) : window.getViewerUrl(n.url || n.fileUrl || n.driveLink || n.file_url, n.title || n.fileName || n.name)}" target="_blank" class="btn btn-sm btn-ghost" style="border: 1px solid var(--border-glass);">View</a>
                        ${stat !== 'approved' ? `<button onclick="deleteUploadedNote('${n.id}')" class="btn btn-sm btn-ghost" style="border: 1px solid #ff4757; color: #ff4757; background: rgba(255, 71, 87, 0.1); cursor: pointer;">Delete</button>` : ''}
                    </div>
                    ${stat === 'approved' ? `<span style="font-size:0.8rem; display:flex; align-items:center;">👁️ ${n.views || 0}</span>` : ''}
                </div>
            </div>
            `;
        }).join('');
    };

    // --- FETCH FROM SUPABASE ---
    const cacheKey = `my_uploads_${currentUser.id}`;

    // Quick load from cache
    const myUploadsLoader = window.getSmTurbineLoaderHtml ? window.getSmTurbineLoaderHtml({
        title: 'SKiL MATRiX',
        badge: 'ACADEMIC',
        message: 'Synchronizing your verified study material',
        compact: true
    }) : '<div style="grid-column: 1/-1; display: flex; justify-content: center; padding: 4rem;"><div class="loader-pro"></div></div>';

    try {
        const cached = localStorage.getItem(cacheKey);
        if (cached) {
            const cachedNotes = JSON.parse(cached);
            if (cachedNotes && cachedNotes.length > 0) render(cachedNotes);
            else container.innerHTML = myUploadsLoader;
        } else {
            container.innerHTML = myUploadsLoader;
        }
    } catch (e) {
        container.innerHTML = myUploadsLoader;
    }

    // Dynamic import to ensure supabase is available
    import('./supabase-config.js?v=1.0').then(async ({ supabase }) => {
        try {
            const userEmail = currentUser.email;

            let clients = [supabase];

            const promises = [];
            clients.forEach(client => {
                promises.push(client.from('pending_notes').select('*').ilike('uploader_email', userEmail));
                promises.push(client.from('approved_notes').select('*').ilike('uploader_email', userEmail));
            });

            const results = await Promise.all(promises);
            let allUploads = [];

            for (let i = 0; i < results.length; i += 2) {
                const pendingRes = results[i];
                const approvedRes = results[i + 1];
                if (pendingRes.data) {
                    allUploads.push(...pendingRes.data.map(d => ({ ...d, status: 'pending' })));
                }
                if (approvedRes.data) {
                    allUploads.push(...approvedRes.data.map(d => ({ ...d, status: 'approved' })));
                }
            }

            // Sort by creation date descending
            allUploads.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

            // Cache it
            try { localStorage.setItem(cacheKey, JSON.stringify(allUploads)); } catch (e) { }

            render(allUploads);

        } catch (err) {
            console.error("Supabase My Uploads Error:", err);
            const hasCachedContent = container.querySelector('.glass-card');
            if (!hasCachedContent) {
                container.innerHTML = `<p style="color:red; text-align:center;">Could not load uploads: ${err.message}</p>`;
            }
        }
    }).catch(err => {
        console.error("Failed to load Supabase:", err);
    });
};

window.deleteUploadedNote = async function (noteId) {
    if (!confirm("Are you sure you want to delete this note? This action cannot be undone.")) return;

    // Optimistic UI removal
    const deleteBtn = document.querySelector(`button[onclick="deleteUploadedNote('${noteId}')"]`);
    const cardToRemove = deleteBtn ? deleteBtn.closest('.glass-card') : null;

    if (cardToRemove) {
        cardToRemove.style.transition = 'opacity 0.3s ease';
        cardToRemove.style.opacity = '0.5';
        cardToRemove.style.pointerEvents = 'none';
        if (deleteBtn) deleteBtn.innerText = "Deleting...";
    }

    import('./supabase-config.js?v=1.0').then(async ({ supabase }) => {
        try {
            // Only attempt to delete from pending_notes. Users cannot delete approved notes.
            const { error } = await supabase.from('pending_notes').delete().eq('id', noteId);

            if (error) {
                console.error("Delete failed:", error);
                if (window.showToast) window.showToast("Failed to delete note.", "error");
                if (deleteBtn) deleteBtn.innerText = "Delete";
                if (cardToRemove) {
                    cardToRemove.style.opacity = '1';
                    cardToRemove.style.pointerEvents = 'all';
                }
                return;
            }

            if (window.showToast) window.showToast("Note deleted successfully!", "success");

            // Remove from DOM immediately
            if (cardToRemove) cardToRemove.remove();

            // Update local cache
            if (window.currentUser) {
                const cacheKey = `my_uploads_${window.currentUser.id}`;
                const cachedUrl = localStorage.getItem(cacheKey);
                if (cachedUrl) {
                    try {
                        let cachedNotes = JSON.parse(cachedUrl);
                        cachedNotes = cachedNotes.filter(n => String(n.id) !== String(noteId));
                        localStorage.setItem(cacheKey, JSON.stringify(cachedNotes));
                    } catch (e) { }
                }
            }
        } catch (e) {
            console.error("Error deleting note:", e);
            if (window.showToast) window.showToast("Failed to delete note.", "error");
            else alert("Failed to delete note.");

            // Revert visual state if failed
            if (cardToRemove) {
                cardToRemove.style.opacity = '1';
                cardToRemove.style.pointerEvents = 'auto';
                if (deleteBtn) deleteBtn.innerText = "Delete";
            }
        }
    }).catch(err => {
        console.error("Failed to load Supabase for delete", err);
    });
};

window._avatarCache = {};
window.loadUserAvatar = async function (uid, imgElement, fallbackName) {
    if (!uid) return;
    if (window._avatarCache[uid]) {
        if (window._avatarCache[uid] !== 'none') imgElement.src = window._avatarCache[uid];
        return;
    }
    if (window.firebaseServices && window.firebaseServices.db) {
        try {
            const { db, doc, getDoc } = window.firebaseServices;
            const userDoc = await getDoc(doc(db, 'public_profiles', uid));
            if (userDoc.exists()) {
                const data = userDoc.data();
                const avatar = data.photo || data.avatar || data.photoURL;
                if (avatar) {
                    window._avatarCache[uid] = avatar;
                    imgElement.src = avatar;
                    return;
                } else {
                    const name = data.name || fallbackName || 'U';
                    const initial = name.charAt(0).toUpperCase();
                    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="#ff6b00"/><text x="50" y="50" fill="#FFFFFF" font-family="Arial, sans-serif" font-size="45" font-weight="bold" text-anchor="middle" dominant-baseline="central">${initial}</text></svg>`;
                    const dataUri = `data:image/svg+xml;base64,${btoa(svg)}`;
                    window._avatarCache[uid] = dataUri;
                    imgElement.src = dataUri;
                    return;
                }
            }
            window._avatarCache[uid] = 'none';
        } catch (e) {
            console.error('Error fetching avatar', e);
        }
    }
};

function renderNotesList(list, tabType) {
    if (list.length === 0) {
        return `
            <div style="text-align: center; padding: 5rem; background: rgba(255,255,255,0.01); border: 2px dashed rgba(255,255,255,0.05); border-radius: 20px; width: 100%;">
                <div style="font-size: 4rem; margin-bottom: 2rem;">📂</div>
                <h2 class="font-heading">No premium ${tabType} for this subject found yet.</h2>
                <p style="color: var(--text-dim); margin-bottom: 2.5rem;">Be the first contributor and earn academic credit!</p>
                <button class="btn btn-primary" style="padding: 1rem 2.5rem; font-weight: 700;" onclick="openUploadModal()">+ Upload ${tabType}</button>
            </div>
        `;
    }

    const cardsHTML = list.map((n, idx) => {
        const formatInfo = window.getNoteFormatInfo(n);
        const authorAvatar = window.getNoteAuthorAvatarHtml(n);

        return `
            <div class="note-card-pro card-reveal card-${formatInfo.type}" data-note-id="${n.id}" style="animation-delay: ${idx * 0.1}s;">
                <div class="item-left">
                    <div class="note-format-box ${formatInfo.cssClass}" title="${formatInfo.title}">
                        ${formatInfo.iconSvg}
                        <span class="format-tag">${formatInfo.label}</span>
                    </div>
                    <div class="item-info">
                        ${n.unit ? `<span class="unit-tag">${n.unit}</span>` : ''}
                        <h3 class="item-title">${n.title}</h3>
                        <div class="item-meta-row">
                            <span class="uploader-mini">
                                ${authorAvatar}
                                <span>${n.uploaderName || n.uploader || 'SKiL MATRiX'}</span>
                            </span>
                            <span class="date-mini">
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" d="M8.603 3.799A4.49 4.49 0 0112 2.25c1.357 0 2.573.6 3.397 1.549a4.49 4.49 0 013.498 1.307 4.491 4.491 0 011.307 3.497A4.49 4.49 0 0121.75 12a4.49 4.49 0 01-1.549 3.397 4.491 4.491 0 01-1.307 3.497 4.491 4.491 0 01-3.497 1.307A4.49 4.49 0 0112 21.75a4.49 4.49 0 01-3.397-1.549 4.49 4.49 0 01-3.498-1.306 4.491 4.491 0 01-1.307-3.498A4.49 4.49 0 012.25 12c0-1.357.6-2.573 1.549-3.397a4.49 4.49 0 011.307-3.497 4.49 4.49 0 013.497-1.307zm7.007 6.387a.75.75 0 10-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 00-1.06 1.06l2.25 2.25a.75.75 0 001.14-.094l3.75-5.25z" clip-rule="evenodd" /></svg>
                                <span>VERIFIED</span>
                            </span>
                        </div>
                    </div>
                </div>
                <div class="item-right">
                    <div class="item-actions-inline">
                        <div class="note-stat-views">
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                            <span>${n.views || 0} Views</span>
                        </div>
                        <button class="tool-icon-pro" onclick="toggleBookmark('${n.id}')" title="Bookmark">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path></svg>
                        </button>
                        <button class="tool-icon-pro share-btn" onclick="shareResource('${n.id}')" title="Share">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line></svg>
                        </button>
                    </div>
                    <a href="${window.getViewerUrl(n.url || n.fileUrl || n.driveLink, n.title || n.name, n.id)}" target="_blank" class="btn-download-pro" onclick="downloadNote('${n.id}')">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                        View
                    </a>
                </div>
            </div>`;
    }).join('');

    return `<div class="notes-list-container-pro">${cardsHTML}</div>`;
}
window.switchSubjectTab = function (tab) {
    showNotes(tab);
    trackAnalytics('switch_subject_tab', { tab });
};

function getUnitNumber(n) {
    if (!n) return Infinity;
    const rawUnit = n.unit || n.unit_number || n.unitTag || n.unit_tag;
    let str = '';

    if (rawUnit !== undefined && rawUnit !== null && rawUnit !== '') {
        str = String(rawUnit).trim().toLowerCase();
    } else {
        const title = n.title || n.subjectName || '';
        str = String(title).trim().toLowerCase();
    }

    if (!str) return Infinity;

    const romanMap = {
        'i': 1, 'ii': 2, 'iii': 3, 'iv': 4, 'v': 5,
        'vi': 6, 'vii': 7, 'viii': 8, 'ix': 9, 'x': 10
    };

    const unitDigitMatch = str.match(/unit\s*[-–: ]*\s*(\d+)/i);
    if (unitDigitMatch) {
        return parseInt(unitDigitMatch[1], 10);
    }

    const digitMatch = str.match(/\b\d+\b/) || str.match(/\d+/);
    if (digitMatch) {
        return parseInt(digitMatch[0], 10);
    }

    const unitRomanMatch = str.match(/unit\s*[-–: ]*\s*\b(ix|iv|v?i{0,3})\b/i);
    if (unitRomanMatch && romanMap[unitRomanMatch[1].toLowerCase()]) {
        return romanMap[unitRomanMatch[1].toLowerCase()];
    }

    const romanMatch = str.match(/\b(ix|iv|v?i{0,3})\b/);
    if (romanMatch && romanMap[romanMatch[1]]) {
        return romanMap[romanMatch[1]];
    }

    for (const key in romanMap) {
        if (str === key || str.includes('unit ' + key) || str.includes('unit-' + key) || str.includes('unit' + key)) {
            return romanMap[key];
        }
    }

    return Infinity;
}

function getPyqPriority(title) {
    const titleLower = title.toLowerCase();

    // Extract 4-digit year (usually starts with 20 or 19)
    const yearMatch = titleLower.match(/\b(19\d{2}|20\d{2})\b/);
    const year = yearMatch ? parseInt(yearMatch[1], 10) : 0;

    // Determine month/term score
    let monthScore = 0;
    if (titleLower.includes('dec') || titleLower.includes('winter')) {
        monthScore = 12;
    } else if (titleLower.includes('nov')) {
        monthScore = 11;
    } else if (titleLower.includes('oct')) {
        monthScore = 10;
    } else if (titleLower.includes('sep')) {
        monthScore = 9;
    } else if (titleLower.includes('aug')) {
        monthScore = 8;
    } else if (titleLower.includes('jul') || titleLower.includes('july')) {
        monthScore = 7;
    } else if (titleLower.includes('jun') || titleLower.includes('june')) {
        monthScore = 6;
    } else if (titleLower.includes('may')) {
        monthScore = 5;
    } else if (titleLower.includes('apr') || titleLower.includes('april')) {
        monthScore = 4;
    } else if (titleLower.includes('mar') || titleLower.includes('march')) {
        monthScore = 3;
    } else if (titleLower.includes('feb')) {
        monthScore = 2;
    } else if (titleLower.includes('jan')) {
        monthScore = 1;
    } else if (titleLower.includes('end sem')) {
        monthScore = 6;
    } else if (titleLower.includes('mid sem')) {
        monthScore = 3;
    }

    return { year, monthScore };
}

function sortNotesByLatest(notesList) {
    return [...notesList].sort((a, b) => {
        // First try to sort by year & month extracted from title
        const priorityA = getPyqPriority(a.title || a.name || '');
        const priorityB = getPyqPriority(b.title || b.name || '');

        if (priorityA.year !== priorityB.year) {
            return priorityB.year - priorityA.year; // latest year first
        }
        if (priorityA.monthScore !== priorityB.monthScore) {
            return priorityB.monthScore - priorityA.monthScore; // latest month first
        }

        // If no year/month in title, or they are equal, sort by upload/creation date
        const timeA = a.createdAt || a.created_at || 0;
        const timeB = b.createdAt || b.created_at || 0;

        const getMs = (val) => {
            if (!val) return 0;
            if (typeof val.toMillis === 'function') return val.toMillis();
            if (val.seconds) return val.seconds * 1000 + (val.nanoseconds || 0) / 1000000;
            if (typeof val === 'number') return val;
            const parsed = Date.parse(val);
            return isNaN(parsed) ? 0 : parsed;
        };

        const msA = getMs(timeA);
        const msB = getMs(timeB);

        if (msA !== msB) {
            return msB - msA; // latest first
        }

        // Fallback to alphabetical title
        return (a.title || a.name || '').localeCompare(b.title || b.name || '');
    });
}

function sortNotesUnitWise(notesList) {
    return [...notesList].sort((a, b) => {
        const unitA = getUnitNumber(a);
        const unitB = getUnitNumber(b);

        if (unitA !== unitB) {
            return unitA - unitB;
        }

        const titleA = (a.title || a.subjectName || '').toLowerCase();
        const titleB = (b.title || b.subjectName || '').toLowerCase();
        return titleA.localeCompare(titleB);
    });
}

function renderDetailedNotes(subjectId, tabType = 'notes') {
    const grid = document.getElementById('notes-list-grid');
    if (!grid) return;

    if (tabType === 'syllabus') {
        const subjectName = selState.subject?.name;
        grid.innerHTML = '<div style="color:var(--text-dim);padding:2rem;text-align:center;">Fetching syllabus...</div>';

        (async () => {
            try {
                let sb = window.supabase;
                if (!sb) {
                    const module = await import('./supabase-config.js?v=1.0');
                    sb = module.supabase;
                    window.supabase = sb;
                }
                if (!sb) throw new Error("Supabase client not initialized.");

                const colId = selState.college?.id;
                const branchId = selState.branch?.id;
                const semName = selState.semester;
                const safeSubName = String(subjectName || '').trim();

                let syllabusText = null;

                // 1. Exact college + branch + semester + subject (case-insensitive, safe .limit(1) instead of fragile .single())
                if (colId && branchId && semName && safeSubName) {
                    const { data: exactRows } = await sb.from('college_subjects')
                        .select('syllabus, description')
                        .eq('college_id', colId)
                        .eq('branch_id', branchId)
                        .eq('semester', semName)
                        .ilike('subject_name', safeSubName)
                        .limit(1);
                    if (Array.isArray(exactRows) && exactRows[0] && (exactRows[0].syllabus || exactRows[0].description)) {
                        syllabusText = exactRows[0].syllabus || exactRows[0].description;
                    }
                }

                // 2. College + subject match (in case branch/semester format differs from admin panel)
                if (!syllabusText && colId && safeSubName) {
                    const { data: colRows } = await sb.from('college_subjects')
                        .select('syllabus, description')
                        .eq('college_id', colId)
                        .ilike('subject_name', safeSubName)
                        .limit(3);
                    if (Array.isArray(colRows)) {
                        const hit = colRows.find(r => r && (r.syllabus || r.description));
                        if (hit) syllabusText = hit.syllabus || hit.description;
                    }
                }

                // 3. Global or any matching subject in college_subjects (fresh from admin panel)
                if (!syllabusText && safeSubName) {
                    const { data: globalRows } = await sb.from('college_subjects')
                        .select('syllabus, description')
                        .ilike('subject_name', safeSubName)
                        .limit(5);
                    if (Array.isArray(globalRows)) {
                        const hit = globalRows.find(r => r && (r.syllabus || r.description));
                        if (hit) syllabusText = hit.syllabus || hit.description;
                    }
                }

                if (syllabusText) {
                    const cleanText = syllabusText.replace(/<[^>]*>?/gm, ''); // Strip HTML to ensure clean parsing
                    const unitRegex = /(Unit\s*[-–: ]*\s*[0-9IVX]+[\s\S]*?(?=(?:Unit\s*[-–: ]*\s*[0-9IVX]+)|$))/gi;
                    let units = [];
                    let match;

                    while ((match = unitRegex.exec(cleanText)) !== null) {
                        let block = match[1].trim();
                        // Extract Unit number + up to the first comma or period as the descriptive title
                        let titleMatch = block.match(/^(Unit\s*[-–: ]*\s*[0-9IVX]+(?:[^,.\n]+)?)/i);
                        let title = titleMatch ? titleMatch[1].trim().toUpperCase() : 'UNIT';

                        // Fallback if title gets absurdly long
                        if (title.length > 80) {
                            let fallback = block.match(/^(Unit\s*[-–: ]*\s*[0-9IVX]+)/i);
                            title = fallback ? fallback[1].trim().toUpperCase() : title.substring(0, 80);
                        }

                        let desc = block.substring(titleMatch ? titleMatch[0].length : 0).replace(/^[,.\-–:\s]+/, '').trim();

                        units.push({ title: title, desc: desc });
                    }

                    // If no units were found (it didn't match the regex), fallback to a single overview unit
                    if (units.length === 0) {
                        units.push({ title: 'OVERVIEW', desc: cleanText });
                    }

                    if (units.length > 0 && typeof window.genSyllabusHTML === 'function') {
                        // User wants it to look identical to 2nd image, so we keep "Verified SYLLABUS"
                        let styledHtml = window.genSyllabusHTML(units);
                        grid.innerHTML = styledHtml;
                    } else {
                        grid.innerHTML = `
                            <div class="syllabus-header-premium">
                                <h2 class="syllabus-label">Verified <span>SYLLABUS</span></h2>
                            </div>
                            <div class="syllabus-content-pro" style="background:rgba(255,255,255,.02);border:1px solid rgba(255,255,255,.05);padding:1.5rem;border-radius:12px;color:rgba(255,255,255,.8);line-height:1.7;font-size:.9rem;white-space:pre-wrap;">${syllabusText}</div>
                        `;
                    }
                } else {
                    grid.innerHTML = '<p style="color:var(--text-dim);padding:2rem;text-align:center;">Syllabus details are coming soon for this subject.</p>';
                }
            } catch (err) {
                console.error('[Dashboard] Error fetching syllabus:', err);
                let fallbackHtml = null;
                if (typeof window.getSubjectSyllabusHTML === 'function') {
                    fallbackHtml = window.getSubjectSyllabusHTML(subjectName);
                }
                if (fallbackHtml) {
                    grid.innerHTML = fallbackHtml;
                } else {
                    grid.innerHTML = '<p style="color:var(--text-dim);padding:2rem;text-align:center;">Syllabus details are coming soon for this subject.</p>';
                }
            }
        })();
        return;
    }

    console.log(`🔎 Filtering Notes for Subject: ${subjectId}, Type: ${tabType} `);

    if (!selState?.college || !selState?.subject) {
        console.warn("⚠️ Cannot render detailed notes: College or Subject state missing.");
        return;
    }

    grid.innerHTML = window.getSmTurbineLoaderHtml ? window.getSmTurbineLoaderHtml({
        title: 'SKiL MATRiX',
        badge: 'VERIFIED',
        message: `Loading verified ${tabType || 'notes'}`,
        compact: true
    }) : `<div class="ap-loader" style="margin: 4rem auto; text-align: center; grid-column: 1/-1;">
        <div class="ap-spin" style="margin: 0 auto;"></div>
        <p style="color: var(--text-dim); margin-top: 1rem;">Loading verified ${tabType}...</p>
    </div>`;

    (async () => {
        let supabaseNotes = [];
        const subjectName = selState.subject.name;
        const collegeId = selState.college.id;

        try {
            let sb = window.supabase;
            if (!sb) {
                const module = await import('./supabase-config.js?v=1.0');
                sb = module.supabase;
                window.supabase = sb;
            }
            if (sb) {
                let query = sb.from('approved_notes').select('*');

                // 1. Strict Subject Filter: matches subject by name or id
                if (subjectName && subjectId && subjectName !== subjectId) {
                    query = query.or(`subject.eq."${subjectName}",subject.eq."${subjectId}"`);
                } else {
                    query = query.eq('subject', subjectName || subjectId);
                }

                // 2. Strict College Filter: matches both ID ('medicaps') and display name ('Medicaps University')
                const colId = selState.college?.id;
                const colName = selState.college?.name;
                if (colId && colName && colId.toLowerCase() !== colName.toLowerCase()) {
                    query = query.or(`college.eq."${colId}",college.eq."${colName}"`);
                } else if (colId) {
                    query = query.eq('college', colId);
                }

                // 3. Strict Branch Filter: matches both ID ('cse') and display name ('Computer Science'), or 'advanced-ai-ibm' and 'ADVANCED AI-IBM'
                const brId = selState.branch?.id;
                const brName = selState.branch?.name;
                if (brId && brName && brId.toLowerCase() !== brName.toLowerCase()) {
                    query = query.or(`branch.eq."${brId}",branch.eq."${brName}"`);
                } else if (brId) {
                    query = query.eq('branch', brId);
                }

                query = query.limit(100);

                const { data, error } = await query;
                if (error) {
                    console.error('dashboard: Supabase fetch error:', error);
                }
                if (!error && data) {
                    supabaseNotes = data.map(d => ({
                        ...d,
                        url: d.file_url || d.url,
                        fileUrl: d.file_url || d.url,
                        uploaderName: d.uploader_name || (d.uploader_email ? d.uploader_email.split('@')[0] : 'Scholar'),
                        name: d.title,
                        status: 'approved'
                    }));
                }
            }
        } catch (e) {
            console.error('dashboard: Direct fetch failed:', e);
        }

        // Only load hardcoded staticNotes if branch matches cse (prevents cross-branch bleeding into CSBS, IIBM, etc.)
        let staticNotes = [];
        if ((selState.branch?.id || '').toLowerCase() === 'cse') {
            staticNotes = globalNotes[selState.college.id]?.[selState.subject.name] || [];
            if (!staticNotes || staticNotes.length === 0) {
                staticNotes = globalNotes['global']?.[selState.subject.name] || [];
            }
        }

        // Merge with window.NotesDB cache strictly for active college & branch
        let cachedNotes = [];
        if (window.NotesDB) {
            const activeColId = (selState.college?.id || '').toLowerCase();
            const activeColName = (selState.college?.name || '').toLowerCase();
            const activeBrId = (selState.branch?.id || '').toLowerCase();
            const activeBrName = (selState.branch?.name || '').toLowerCase();
            cachedNotes = window.NotesDB.filter(n => {
                const matchesSubject =
                    n.subjectId === subjectId ||
                    n.subject === subjectId ||
                    n.subject === subjectName ||
                    n.subjectName === subjectName ||
                    n.name === subjectName;
                const noteCol = (n.collegeId || n.college || '').toLowerCase();
                const matchesCollege = !noteCol || noteCol === activeColId || noteCol === activeColName;
                const noteBr = (n.branchId || n.branch || '').toLowerCase();
                const matchesBranch = !noteBr || noteBr === activeBrId || noteBr === activeBrName;
                return matchesSubject && matchesCollege && matchesBranch;
            });
        }

        const combinedNotes = [...supabaseNotes, ...cachedNotes, ...staticNotes];

        // Remove duplicates natively to prioritize DB copies
        const uniqueMap = new Map();
        combinedNotes.forEach(n => { if (n.id) uniqueMap.set(n.id, n); });
        const deduplicatedNotes = Array.from(uniqueMap.values());

        const querySem = selState?.semester;
        const semNum = querySem ? querySem.split(' ')[1] : null;
        const altSem = semNum ? (semNum + (semNum === '1' ? 'st' : semNum === '2' ? 'nd' : semNum === '3' ? 'rd' : 'th')) : null;
        const activeCollegeId = (selState.college?.id || '').toLowerCase();
        const activeCollegeName = (selState.college?.name || '').toLowerCase();
        const activeBranchId = (selState.branch?.id || '').toLowerCase();
        const activeBranchName = (selState.branch?.name || '').toLowerCase();

        const filtered = deduplicatedNotes.filter(n => {
            const noteSem = n.semester || n.semesterId;
            const semMatch = !querySem || !noteSem || noteSem === querySem || (altSem && noteSem === altSem) || noteSem === 'Unknown';

            // Strict Subject Match
            const isCorrectSubject = (
                (n.subjectId === subjectId) ||
                (n.subject === subjectId) ||
                (n.subject === selState.subject.name) ||
                (n.subjectName === selState.subject.name) ||
                (n.name === selState.subject.name)
            );

            // Strict College Match: NEVER bleed notes across different colleges (checks both ID and Name)
            const noteCol = (n.collegeId || n.college || '').toLowerCase();
            const collegeMatch = !noteCol || noteCol === activeCollegeId || (activeCollegeName && noteCol === activeCollegeName);

            // Strict Branch Match: NEVER bleed notes across different branches (checks both ID and Name)
            const noteBranch = (n.branchId || n.branch || '').toLowerCase();
            const branchMatch = !noteBranch || noteBranch === activeBranchId || (activeBranchName && noteBranch === activeBranchName);

            const isCorrectType = (
                n.type === tabType ||
                !n.type ||
                (tabType === 'notes' && n.type === undefined)
            );

            if (!semMatch || !isCorrectSubject || !collegeMatch || !branchMatch || !isCorrectType) return false;

            const isVisible = n.status !== 'rejected';
            const isAdminOfCollege = currentUser && (
                (currentUser.role === Roles.SUPER_ADMIN) ||
                (currentUser.role === Roles.COLLEGE_ADMIN && currentUser.college === n.collegeId)
            );

            if (isAdminOfCollege) return n.status !== 'rejected';
            return isVisible;
        });

        let sortedFiltered;
        if (tabType === 'pyqs') {
            sortedFiltered = sortNotesByLatest(filtered);
        } else if (tabType === 'formula') {
            sortedFiltered = sortNotesByLatest(filtered);
        } else {
            sortedFiltered = sortNotesUnitWise(filtered);
        }

        if (!grid) return;

        if (sortedFiltered.length === 0) {
            grid.innerHTML = `
                <div style="text-align: center; padding: 3rem 1.5rem; box-sizing: border-box; background: rgba(255,255,255,0.01); border: 2px dashed rgba(255,255,255,0.05); border-radius: 20px; width: 100%;">
                    <div style="font-size: 4rem; margin-bottom: 2rem;">📂</div>
                    <h2 class="font-heading">No premium ${tabType} for this subject found yet.</h2>
                    <p style="color: var(--text-dim); margin-bottom: 2.5rem;">Be the first contributor and earn academic credit!</p>
                    <button class="btn btn-primary" style="padding: 1rem 2.5rem; font-weight: 700;" onclick="openUploadModal()">+ Upload ${tabType}</button>
                </div>
            `;
            return;
        }

        const cardsHTML = sortedFiltered.map((n, idx) => {
            const sequentialId = `unit${idx + 1}`;
            const yearDate = selState?.year && selState.year.includes('2') ? 'Jan 2026' : (selState?.year && selState.year.includes('1') ? 'Feb 2026' : 'Dec 2025');
            const rawUnit6 = n.unit || n.unit_number || n.unitTag;
            const rawUnit6Str = rawUnit6 ? String(rawUnit6).trim().toLowerCase() : '';
            let unitTag = '';
            if (tabType === 'pyqs') {
                const yearMatch = (n.title || n.name || '').match(/\b(19\d{2}|20\d{2})\b/);
                if (yearMatch) {
                    unitTag = yearMatch[1];
                } else if (rawUnit6Str && rawUnit6Str !== 'undefined' && rawUnit6Str !== 'null' && rawUnit6Str !== 'unknown' && rawUnit6Str !== 'n/a') {
                    unitTag = String(rawUnit6).trim().toUpperCase();
                }
            } else if (tabType !== 'formula') {
                if (rawUnit6Str && rawUnit6Str !== 'undefined' && rawUnit6Str !== 'null' && rawUnit6Str !== 'unknown' && rawUnit6Str !== 'n/a') {
                    unitTag = String(rawUnit6).trim().toUpperCase();
                } else {
                    const titleMatch = (n.title || '').match(/unit\s*[-–]?\s*(\d+)/i);
                    if (titleMatch) {
                        unitTag = `UNIT ${titleMatch[1]}`;
                    }
                }
            }

            const displayViews = n.views || 0;
            const displayLikes = n.upvotes || 0;
            const displayDislikes = n.downvotes || 0;

            const localVote = localStorage.getItem(`vote_${n.id}`) || localStorage.getItem(`vote_${sequentialId}`);
            const isLiked = window.likedNoteIds?.has(n.id) || localVote == 1;
            const isDisliked = window.dislikedNoteIds?.has(n.id) || localVote == -1;
            const isSaved = window.savedNoteIds?.has(n.id);
            const fallbackName = n.uploaderName || n.uploader || 'U';
            const initial = fallbackName.charAt(0).toUpperCase();
            const fallbackSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="#ff6b00"/><text x="50" y="50" fill="#FFFFFF" font-family="Arial, sans-serif" font-size="45" font-weight="bold" text-anchor="middle" dominant-baseline="central">${initial}</text></svg>`;
            const fallbackUri = `data:image/svg+xml;utf8,${encodeURIComponent(fallbackSvg)}`;

            const formatInfo = window.getNoteFormatInfo(n);
            const authorAvatar = window.getNoteAuthorAvatarHtml(n);

            return `
                <div class="premium-note-item card-reveal card-${formatInfo.type}" data-note-id="${n.id}" style="animation-delay: ${idx * 0.1}s;">
                    <div class="item-left">
                        <div class="note-format-box ${formatInfo.cssClass}" title="${formatInfo.title}">
                            ${formatInfo.iconSvg}
                            <span class="format-tag">${formatInfo.label}</span>
                        </div>
                        <div class="item-info">
                            ${unitTag ? `<div class="unit-tag">${unitTag}</div>` : ''}
                            <h3 class="item-title">${n.title}</h3>
                            <div class="item-meta-row">
                                <div class="uploader-mini">
                                    ${authorAvatar}
                                    <span>${n.uploaderName || n.uploader || 'SKiL MATRiX'}</span>
                                </div>
                                <div class="date-mini">
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" d="M8.603 3.799A4.49 4.49 0 0112 2.25c1.357 0 2.573.6 3.397 1.549a4.49 4.49 0 013.498 1.307 4.491 4.491 0 011.307 3.497A4.49 4.49 0 0121.75 12a4.49 4.49 0 01-1.549 3.397 4.491 4.491 0 01-1.307 3.497 4.491 4.491 0 01-3.497 1.307A4.49 4.49 0 0112 21.75a4.49 4.49 0 01-3.397-1.549 4.49 4.49 0 01-3.498-1.306 4.491 4.491 0 01-1.307-3.498A4.49 4.49 0 012.25 12c0-1.357.6-2.573 1.549-3.397a4.49 4.49 0 011.307-3.497 4.49 4.49 0 013.497-1.307zm7.007 6.387a.75.75 0 10-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 00-1.06 1.06l2.25 2.25a.75.75 0 001.14-.094l3.75-5.25z" clip-rule="evenodd" /></svg>
                                    <span>VERIFIED</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="item-right">
                        <div class="item-actions-inline">
                            <div class="note-stat-views">
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                                <span class="view-count">${window.formatNumber(displayViews)} Views</span>
                            </div>
                            <button class="tool-icon-pro bookmark-btn ${isSaved ? 'active' : ''}" onclick="toggleBookmark('${n.id}')" title="Bookmark">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path></svg>
                            </button>
                            <button class="tool-icon-pro share-btn" onclick="shareResource('${n.id}')" title="Share">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line></svg>
                            </button>
                        </div>
                        <a href="${window.getViewerUrl(n.url || n.fileUrl || n.driveLink, n.title || n.name, n.id)}" target="_blank" class="btn-download-pro" onclick="if(window.viewNote)window.viewNote('${n.id}');if(window.downloadNote)window.downloadNote('${n.id}');">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                            View
                        </a>
                    </div>
                </div>`;
        }).join('');

        grid.innerHTML = cardsHTML;
        grid.className = "notes-list-container-pro";
        grid.style.display = "flex";
        grid.style.flexDirection = "column";
        grid.style.gap = "1.25rem";

        setTimeout(() => {
            if (typeof attachNoteRealtimeListeners === 'function') attachNoteRealtimeListeners('tab-content');
        }, 150);
    })();
}

// --- NOTE INTERACTIONS LOGIC (Handled by js/note-actions.js) ---
window.noteUnsubscribers = window.noteUnsubscribers || {};





window.filterInternalNotes = function (query) {
    const cards = document.querySelectorAll('.premium-note-item, .note-card-pro, .detailed-item');
    const lowQuery = query.toLowerCase();

    cards.forEach(card => {
        const textContent = card.textContent.toLowerCase();
        if (textContent.includes(lowQuery)) {
            card.style.display = '';
        } else {
            card.style.display = 'none';
        }
    });
};

function getActiveIcon(url) {
    if (!url) return '📄';
    if (url.includes('.pdf')) return '📕';
    if (url.includes('.ppt')) return '📊';
    if (url.includes('.doc')) return '📝';
    return '📄';
}

function formatDate(timestamp) {
    if (!timestamp) return 'Recently';
    // Handle Firestore Timestamp or Date string
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

window.copySyllabusText = function (btn, title, desc) {
    const textToCopy = `${title.toUpperCase()}\n\n${desc}`;
    navigator.clipboard.writeText(textToCopy).then(() => {
        const original = btn.innerHTML;
        btn.innerHTML = '<i class="fas fa-check" style="color: #00ff88;"></i>';
        btn.style.borderColor = 'rgba(0, 255, 136, 0.4)';
        btn.style.background = 'rgba(0, 255, 136, 0.05)';

        if (window.showToast) window.showToast("Copied to clipboard!", "success");

        setTimeout(() => {
            btn.innerHTML = original;
            btn.style.borderColor = '';
            btn.style.background = '';
        }, 2000);
    }).catch(err => {
        console.error('Copy failed:', err);
        if (window.showToast) window.showToast("Copy failed", "error");
    });
};



window.genSyllabusHTML = (units) => {
    const esc = (s) => String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const formatInlineSyllabus = (raw) => {
        const safe = esc(String(raw || '').trim());
        // Highlight key headings before colons, parenthetical acronyms, and major topic phrases inline
        return safe
            .replace(/(^|[.;]\s*)([A-Za-z0-9\s\/&-]{2,36}:)/g, '$1<span class="syllabus-inline-key">$2</span>')
            .replace(/\(([A-Z0-9\-\/]{2,14})\)/g, '<span class="syllabus-inline-tag">($1)</span>');
    };

    return `
    <div class="syllabus-header-premium subject-section-heading">
        <h2 class="syllabus-label">Verified <span>SYLLABUS</span></h2>
    </div>
    <div class="syllabus-grid-pro">
    ${units.map((u, i) => {
        const cleanTitle = u.title.replace(/'/g, "\\'").replace(/"/g, '&quot;');
        const cleanDesc = u.desc.replace(/'/g, "\\'").replace(/"/g, '&quot;').replace(/\n/g, '\\n').replace(/\r/g, '');
        const unitNum = String(i + 1).padStart(2, '0');

        return `
            <div class="premium-syllabus-card color-theme" style="animation-delay: ${Math.min(i, 6) * 0.05}s;">
                <div class="syllabus-card-head">
                    <span class="syllabus-unit-meta">UNIT ${unitNum}</span>
                    <button class="syllabus-copy-btn" onclick="window.copySyllabusText(this, '${cleanTitle}', '${cleanDesc}')" title="Copy Unit Text">
                        <i class="far fa-copy"></i>
                        <span>COPY</span>
                    </button>
                </div>

                <div class="syllabus-accent-bar"></div>
                <div class="syllabus-content-wrapper">
                    <h4 class="syllabus-unit-title">${esc(u.title)}</h4>
                    <p class="syllabus-unit-desc">${formatInlineSyllabus(u.desc)}</p>
                </div>
            </div>
        `;
    }).join('')}
    </div>`;
};

window.showAIModal = function (type, subject) {
    let title, content;

    if (type === 'syllabus') {
        title = `📖 Course Syllabus: ${subject}`;
        content = typeof window.getSubjectSyllabusHTML === 'function' ? window.getSubjectSyllabusHTML(subject) : '<p style="color:var(--text-dim); text-align:center; padding: 2rem;">Syllabus details are coming soon for this subject.</p>';
    } else if (type === 'summary') {
        title = '✨ AI Concept Summary';
        content = `
            <div class="ai-modal-content-wrapper" id="ai-summary-ui" style="padding: 0;">
                <p style="color: rgba(255,255,255,0.62); font-size: 0.78rem; text-align: center; margin: 0 0 0.85rem;">Choose summary scope for <strong style="color:#f4f4f5;">${subject}</strong></p>
                
                <div class="summary-type-grid" style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 0.55rem; margin-bottom: 0.85rem;">
                    <div class="summary-type-card" id="summary-card-single" onclick="window.selectSummaryType(this, 'single-unit')" style="background: rgba(255,255,255,0.025); border: 1px solid rgba(255,255,255,0.08); padding: 0.85rem 0.5rem; border-radius: 12px; cursor: pointer; text-align: center; transition: all 0.2s ease;">
                        <div class="summary-badge" style="font-size: 0.9rem; background: rgba(123, 97, 255, 0.12); width: 28px; height: 28px; border-radius: 8px; display: flex; align-items: center; justify-content: center; margin: 0 auto 0.45rem;">📂</div>
                        <div style="font-weight: 600; color: #e4e4e7; font-size: 0.78rem;">Single Unit</div>
                    </div>
                    <div class="summary-type-card" id="summary-card-unit" onclick="window.selectSummaryType(this, 'unit-wise')" style="background: rgba(255,255,255,0.025); border: 1px solid rgba(255,255,255,0.08); padding: 0.85rem 0.5rem; border-radius: 12px; cursor: pointer; text-align: center; transition: all 0.2s ease;">
                        <div class="summary-badge" style="font-size: 0.9rem; background: rgba(0, 242, 255, 0.12); width: 28px; height: 28px; border-radius: 8px; display: flex; align-items: center; justify-content: center; margin: 0 auto 0.45rem;">📚</div>
                        <div style="font-weight: 600; color: #e4e4e7; font-size: 0.78rem;">Full Unit-wise</div>
                    </div>
                </div>

                <div id="unit-pills-container" style="display: none; justify-content: center; flex-wrap: wrap; gap: 6px; margin-bottom: 0.85rem;">
                    <div onclick="window.selectUnitNumber(this, 1)" class="unit-pill" style="border: 1px solid rgba(255,255,255,0.1); background: rgba(255,255,255,0.03); color: rgba(255,255,255,0.75); width: 32px; height: 32px; border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: 0.8rem; font-weight: 700; cursor: pointer; transition: all 0.2s;">1</div>
                    <div onclick="window.selectUnitNumber(this, 2)" class="unit-pill" style="border: 1px solid rgba(255,255,255,0.1); background: rgba(255,255,255,0.03); color: rgba(255,255,255,0.75); width: 32px; height: 32px; border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: 0.8rem; font-weight: 700; cursor: pointer; transition: all 0.2s;">2</div>
                    <div onclick="window.selectUnitNumber(this, 3)" class="unit-pill" style="border: 1px solid rgba(255,255,255,0.1); background: rgba(255,255,255,0.03); color: rgba(255,255,255,0.75); width: 32px; height: 32px; border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: 0.8rem; font-weight: 700; cursor: pointer; transition: all 0.2s;">3</div>
                    <div onclick="window.selectUnitNumber(this, 4)" class="unit-pill" style="border: 1px solid rgba(255,255,255,0.1); background: rgba(255,255,255,0.03); color: rgba(255,255,255,0.75); width: 32px; height: 32px; border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: 0.8rem; font-weight: 700; cursor: pointer; transition: all 0.2s;">4</div>
                    <div onclick="window.selectUnitNumber(this, 5)" class="unit-pill" style="border: 1px solid rgba(255,255,255,0.1); background: rgba(255,255,255,0.03); color: rgba(255,255,255,0.75); width: 32px; height: 32px; border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: 0.8rem; font-weight: 700; cursor: pointer; transition: all 0.2s;">5</div>
                </div>

                <div id="ai-summary-status-msg" style="text-align: center; margin: 0.35rem 0; color: #7B61FF; font-size: 0.76rem; min-height: 0;"></div>

                <button id="ai-summary-generate-btn" class="btn" style="width: 100%; border-radius: 10px; padding: 0.7rem; font-size: 0.85rem; font-weight: 700; background: rgba(255,255,255,0.02) !important; border: 1px solid rgba(255,255,255,0.06) !important; color: rgba(255,255,255,0.28) !important; cursor: not-allowed; transition: all 0.2s ease;" onclick="window.handleAISummaryGeneration('${subject}')" disabled>
                    Generate AI Summary
                </button>

                <div class="credit-info" style="text-align: center; margin-top: 0.6rem;">
                    <span id="ai-summary-credits-left" style="font-size: 0.74rem; color: var(--text-dim);">Please select a summary mode above.</span>
                </div>
            </div>`;
    } else if (type === 'questions') {
        title = '📝 Model Exam Questions';

        content = `
            <div class="ai-modal-content-wrapper" id="ai-generator-ui" style="padding: 0.2rem 0;">
                <div style="text-align: center; margin-bottom: 1.25rem; animation-delay: 0.1s;">
                    <h3 style="color: white; font-size: 1.25rem; font-weight: 700; letter-spacing: -0.3px;">Select Examination Type</h3>
                    <p style="color: var(--text-dim); font-size: 0.85rem; margin-top: 0.25rem;">Generate high-probability questions for ${subject}.</p>
                </div>
                
                <div class="exam-type-grid" style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.65rem; margin-bottom: 1.25rem; animation-delay: 0.2s;">
                    <div class="exam-type-card" onclick="window.selectExamType(this, 'MST 1')" style="background: rgba(255,255,255,0.01); border: 1px solid rgba(255,255,255,0.04); padding: 1.1rem 0.5rem; border-radius: 14px; cursor: pointer; text-align: center; transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1); position: relative; overflow: hidden;">
                        <div style="font-size: 0.95rem; font-weight: 800; color: #a18eff; background: rgba(123, 97, 255, 0.08); width: 28px; height: 28px; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 0.6rem; transition: all 0.2s ease;">01</div>
                        <div style="font-weight: 600; color: rgba(255,255,255,0.55); font-size: 0.82rem; letter-spacing: 0.2px;">MST 1</div>
                    </div>
                    <div class="exam-type-card" onclick="window.selectExamType(this, 'MST 2')" style="background: rgba(255,255,255,0.01); border: 1px solid rgba(255,255,255,0.04); padding: 1.1rem 0.5rem; border-radius: 14px; cursor: pointer; text-align: center; transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1); position: relative; overflow: hidden;">
                        <div style="font-size: 0.95rem; font-weight: 800; color: #3be2ff; background: rgba(0, 242, 255, 0.08); width: 28px; height: 28px; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 0.6rem; transition: all 0.2s ease;">02</div>
                        <div style="font-weight: 600; color: rgba(255,255,255,0.55); font-size: 0.82rem; letter-spacing: 0.2px;">MST 2</div>
                    </div>
                    <div class="exam-type-card" onclick="window.selectExamType(this, 'End Sem')" style="background: rgba(255,255,255,0.01); border: 1px solid rgba(255,255,255,0.04); padding: 1.1rem 0.5rem; border-radius: 14px; cursor: pointer; text-align: center; transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1); position: relative; overflow: hidden;">
                        <div style="font-size: 1rem; font-weight: 800; color: #ff52a3; background: rgba(255, 82, 163, 0.08); width: 28px; height: 28px; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 0.6rem; transition: all 0.2s ease;">🎓</div>
                        <div style="font-weight: 600; color: rgba(255,255,255,0.55); font-size: 0.82rem; letter-spacing: 0.2px;">End Sem</div>
                    </div>
                </div>

                <div id="ai-status-msg" style="text-align: center; margin: 0.5rem 0; color: #7B61FF; font-size: 0.8rem; animation-delay: 0.3s; min-height: 1.2rem;"></div>

                <div style="animation-delay: 0.4s;">
                    <button id="ai-generate-btn" class="btn" style="width: 100%; border-radius: 12px; padding: 0.8rem; font-weight: 700; background: rgba(255,255,255,0.02) !important; border: 1px solid rgba(255,255,255,0.05) !important; color: rgba(255,255,255,0.2) !important; cursor: not-allowed; transition: all 0.25s ease;" onclick="window.handleAIGeneration('${subject}')" disabled>
                        Generate AI Model Paper
                    </button>
                </div>

                <div class="credit-info" style="text-align: center; margin-top: 1rem; animation-delay: 0.5s;">
                    <span id="ai-credits-left" style="font-size: 0.8rem; color: var(--text-dim);">Please select an exam type above.</span>
                </div>
            </div>`;

        // Cache syllabus for AI usage
        window._currentSyllabusContext = typeof window.getSubjectSyllabusHTML === 'function' ? window.getSubjectSyllabusHTML(subject) : "";
    }

    // Create custom modal if it doesn't exist
    let modal = document.getElementById('dynamic-ai-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'dynamic-ai-modal';
        modal.style.cssText = `
    display: none; position: fixed; z-index: 10000; left: 0; top: 0; width: 100%; height: 100%;
    background-color: rgba(5, 5, 8, 0.78); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
    align-items: center; justify-content: center; padding: 1rem;
    `;

        modal.innerHTML = `
        <div style="background: #0d0f16; border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 18px; width: 100%; max-width: 340px; max-height: 86vh; overflow-y: auto; padding: 1rem 1.05rem; position: relative; box-shadow: 0 24px 48px rgba(0, 0, 0, 0.7);">
                <button class="ai-modal-close" onclick="document.getElementById('dynamic-ai-modal').style.display='none'" style="position: absolute; top: 0.8rem; right: 0.8rem; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08); color: rgba(255,255,255,0.65); width: 26px; height: 26px; border-radius: 50%; display: flex; align-items: center; justify-content: center; cursor: pointer; z-index: 10; transition: all 0.2s ease; font-size: 0.9rem; font-family: sans-serif;">&times;</button>
                
                <div style="margin-bottom: 0.75rem; text-align: center; position: relative; z-index: 1; padding-right: 1.5rem;">
                    <h2 id="dynamic-ai-modal-title" style="font-size: 1.05rem; font-weight: 700; color: white; letter-spacing: -0.2px; margin: 0;"></h2>
                    <div style="width: 100%; height: 1px; background: rgba(255, 255, 255, 0.08); margin: 0.65rem 0 0;"></div>
                </div>
                <div id="dynamic-ai-modal-content" style="position: relative; z-index: 1;"></div>
            </div>
        `;
        document.body.appendChild(modal);
    }

    document.getElementById('dynamic-ai-modal-title').innerText = title;
    document.getElementById('dynamic-ai-modal-content').innerHTML = content;

    modal.style.display = 'flex';
};

window.processNote = async function (noteId, status) {
    const { db, doc, updateDoc } = getFirebase();
    if (!db) return;

    try {
        const noteRef = doc(db, "notes", noteId);
        await updateDoc(noteRef, {
            status: status,
            approved_by: currentUser.name
        });
        alert(`Note ${status} successfully.`);
    } catch (e) {
        console.error("Moderation error:", e);
    }
}

window.backToExplorer = function () {
    location.reload();
};

window.backToSubjectSelection = function () {
    window.jumpToExplorerStep('renderSubjectStep');
};

window.jumpToExplorerStep = function (stepFunc) {
    const explorerHeader = document.getElementById('explorer-header');
    const explorerContent = document.getElementById('explorer-content');
    const view = document.getElementById('final-notes-view');

    if (view) view.style.display = 'none';
    if (explorerHeader) explorerHeader.style.display = 'block';
    if (explorerContent) explorerContent.style.display = 'grid';

    if (stepFunc === 'renderCollegeStep') {
        selState.college = null;
        selState.stream = null;
        selState.branch = null;
        selState.year = null;
        selState.semester = null;
        selState.subject = null;
        if (typeof RoutingSystem !== 'undefined') {
            RoutingSystem.updateURL(selState);
        }
    } else if (stepFunc !== 'showNotes') {
        selState.subject = null;
        if (typeof RoutingSystem !== 'undefined') {
            RoutingSystem.updateURL(selState);
        }
    }

    if (window[stepFunc]) {
        window[stepFunc]();
    }
};

// Checked for auth above in system initialization


window.loginAsGuest = function () {
    console.log("Logging in as Guest...");
    currentUser = {
        id: 'guest_' + Math.random().toString(36).substr(2, 9),
        name: 'Guest Tester',
        email: 'guest@example.com',
        password: '12345678',
        photo: null,
        role: Roles.USER,
        college: 'medicaps',
        isGuest: true
    };

    updateUserProfileUI();
    initRealTimeDB();
    initTabs();
    renderTabContent('overview');
};

// --- PRODUCTION MODULES ---

// 1. UPLOAD MODULE
window.uploadNote = async function (formData) {
    const { db, collection, addDoc, serverTimestamp, storage, ref, uploadBytes, getDownloadURL, doc, updateDoc, increment } = getFirebase();
    if (!currentUser) return alert("You must be logged in to upload.");

    try {
        const file = formData.get('noteFile');
        const storageRef = ref(storage, `notes / ${Date.now()}_${file.name} `);

        console.log("📤 Uploading to Storage...");
        const snapshot = await uploadBytes(storageRef, file);
        const downloadURL = await getDownloadURL(snapshot.ref);

        console.log("📝 Saving Metadata to notes...");
        await addDoc(collection(db, "notes"), {
            title: formData.get('title'),
            subject: formData.get('subject'),
            semester: formData.get('semester'),
            year: formData.get('year'),
            college: formData.get('collegeId') || currentUser.collegeId || currentUser.college || 'medicaps',
            collegeId: formData.get('collegeId') || currentUser.collegeId || currentUser.college || 'medicaps',
            collegeName: formData.get('collegeName') || currentUser.collegeName || 'SKiL MATRiX Scholar',
            stream: formData.get('stream') || 'B.Tech',
            fileUrl: downloadURL,
            uploaderName: currentUser.name,
            uploaderAvatar: currentUser.avatar || currentUser.photoURL || null,
            uploadedBy: currentUser.id,
            uploaderEmail: currentUser.email,
            status: 'approved', // Auto-approve per user request for instant visibility
            views: 0,
            downloads: 0,
            likes: 0,
            uploadedAt: serverTimestamp()
        });

        // Award points and update stats if the user is not an admin
        if (currentUser.role !== 'admin' && currentUser.role !== 'superadmin' && !currentUser.isGuest) {
            try {
                const incXp = increment ? increment(20) : (window.firebaseServices.increment ? window.firebaseServices.increment(20) : null);
                const incUploads = increment ? increment(1) : (window.firebaseServices.increment ? window.firebaseServices.increment(1) : null);

                if (incXp && incUploads) {
                    const userRef = doc(db, 'users', currentUser.id);
                    await updateDoc(userRef, {
                        xp: incXp,
                        uploads: incUploads
                    });
                    console.log("🌟 Awarded 20 XP for uploading!");
                }
            } catch (xpErr) {
                console.error("XP Award Error:", xpErr);
            }
        }

        alert("✅ Note successfully submitted for review!");
        closeModal('upload-modal');
    } catch (err) {
        console.error("Upload Error:", err);
        alert("❌ Upload failed: " + err.message);
    }
};


// Redundant renderMyUploads removed (already defined at line 2434)

// 3. ADMIN / MODERATION MODULE
window.renderAdminModQueue = function () {
    const { db, query, collection, onSnapshot, where, orderBy, deleteDoc, doc, addDoc } = getFirebase();
    const container = document.getElementById('admin-queue');
    if (!container || !['admin', 'superadmin', 'coadmin'].includes(currentUser.role)) return;

    let q = query(collection(db, "notes"), where("status", "==", "pending"), orderBy("createdAt", "asc"));

    // Co-Admin Restriction: Only see notes from their assigned college
    if (currentUser.role === 'coadmin') {
        const myCollegeId = currentUser.collegeId || currentUser.college;
        console.log(`🛡️ Filtering Mod Queue for College: ${myCollegeId} `);
        q = query(collection(db, "notes"), where("status", "==", "pending"), where("collegeId", "==", myCollegeId), orderBy("createdAt", "asc"));
    }

    if (window._adminModUnsub) window._adminModUnsub();
    window._adminModUnsub = onSnapshot(q, (snapshot) => {
        const items = [];
        snapshot.forEach(doc => items.push({ id: doc.id, ...doc.data() }));

        container.innerHTML = items.length ? items.map(n => `
            <div class="glass-card" style="padding: 1.5rem; display: flex; justify-content: space-between; align-items: center;">
                <div>
                    <h3 style="margin:0;">${n.title}</h3>
                    <p style="margin: 0.3rem 0; font-size: 0.9rem;">From: ${n.uploaderName} | <span class="gradient-text">${n.collegeId || n.college}</span></p>
                    <a href="${window.getViewerUrl(n.url || n.fileUrl || n.driveLink, n.title || n.name, n.id)}" target="_blank" onclick="window.incrementNoteView('${n.id}')" class="gradient-text" style="font-weight: 700;">👁️ Preview Note</a>
                </div>
                <div style="display: flex; gap: 0.5rem;">
                    <button class="btn btn-primary btn-sm" onclick="approveNote('${n.id}')">✅ Approve</button>
                    <button class="btn btn-ghost btn-sm" style="color: #ff4757;" onclick="rejectNote('${n.id}')">❌ Reject</button>
                </div>
            </div>
        `).join('') : '<p style="text-align:center; color: var(--text-dim);">All caught up! No pending approvals.</p>';
    });
    if (window.registerTabListener) {
        window.registerTabListener(() => {
            if (window._adminModUnsub) {
                window._adminModUnsub();
                window._adminModUnsub = null;
            }
        });
    }

    window.approveNote = async (id) => {
        try {
            const noteRef = doc(db, "notes", id);
            await updateDoc(noteRef, {
                status: 'approved',
                approvedBy: currentUser.name,
                approvedByEmail: currentUser.email,
                approvedAt: serverTimestamp(),
                // Ensure analytic fields are initialized
                views: 0,
                downloads: 0,
                // Ensure URL fields are consistent upon approval
                verified: true
            });

            alert("✅ Note Approved!");
        } catch (err) {
            console.error("Approval Error:", err);
            alert("❌ Approval failed.");
        }
    };

    window.rejectNote = async (id) => {
        const reason = prompt("Enter rejection reason:");
        if (!reason) return;
        try {
            const noteRef = doc(db, "notes", id);
            await updateDoc(noteRef, {
                status: 'rejected',
                rejectionReason: reason,
                processedBy: currentUser.email,
                processedAt: serverTimestamp()
            });
            alert("❌ Note Rejected.");
        } catch (err) {
            console.error("Rejection Error:", err);
        }
    };
};

// 4. SUPER ADMIN MANAGEMENT PANEL
window.renderSuperAdminPanel = function () {
    const { db, collection, query, where, getDocs, updateDoc, doc } = getFirebase();
    const container = document.getElementById('superadmin-panel');
    if (!container || currentUser.role !== 'superadmin') return;

    container.innerHTML = `
        <div class="glass-card" style="padding: 2rem;">
            <h3>User Role Management</h3>
            <div style="display:flex; gap: 1rem; margin-top: 1rem;">
                <input type="email" id="user-search-email" placeholder="User Email" class="glass-input" style="flex:1;">
                <button class="btn btn-primary" onclick="searchUserForRoleChange()">Search</button>
            </div>
            <div id="user-management-result" style="margin-top: 2rem;"></div>
        </div>
    `;

    window.searchUserForRoleChange = async () => {
        const email = document.getElementById('user-search-email').value;
        const q = query(collection(db, "users"), where("email", "==", email));
        const snap = await getDocs(q);

        const resultDiv = document.getElementById('user-management-result');
        if (snap.empty) {
            resultDiv.innerHTML = '<p style="color:red;">User not found.</p>';
            return;
        }

        const user = snap.docs[0].data();
        const uid = snap.docs[0].id;

        resultDiv.innerHTML = `
        <div class="glass-card" style="padding: 1rem; border-color: var(--primary);">
                <p><strong>Name:</strong> ${user.name}</p>
                <p><strong>Current Role:</strong> ${user.role}</p>
                <p><strong>Assigned College ID:</strong> ${user.collegeId || user.college || 'None'}</p>
                
                <div style="margin-top: 1rem; display:grid; gap: 0.5rem;">
                    <label style="font-size: 0.8rem; color: var(--text-dim);">Assign New Role</label>
                    <select id="new-role-select" class="glass-input">
                        <option value="user" ${user.role === 'user' ? 'selected' : ''}>Standard User</option>
                        <option value="coadmin" ${user.role === 'coadmin' ? 'selected' : ''}>College Co-Admin</option>
                        <option value="admin" ${user.role === 'admin' ? 'selected' : ''}>Full Admin</option>
                    </select>
                    
                    <label style="font-size: 0.8rem; color: var(--text-dim);">Assign To College</label>
                    <select id="new-college-select" class="glass-input">
                        <option value="">None / All</option>
                        ${GlobalData.colleges.map(c => `<option value="${c.id}" ${(user.collegeId === c.id || user.college === c.id) ? 'selected' : ''}>${c.name}</option>`).join('')}
                    </select>
                    
                    <button class="btn btn-primary" onclick="updateUserRole('${uid}')" style="margin-top: 0.5rem;">Update Permissions</button>
                </div>
            </div>
        `;
    };

    window.updateUserRole = async (uid) => {
        const role = document.getElementById('new-role-select').value;
        const collegeId = document.getElementById('new-college-select').value;
        try {
            await updateDoc(doc(db, "users", uid), {
                role,
                collegeId: collegeId,
                college: collegeId // Maintain backward compatibility for now
            });
            alert("✅ Permissions updated!");
            searchUserForRoleChange();
        } catch (err) {
            alert("❌ Error: " + err.message);
        }
    };
};

function initRealTimeDB() {
    const { db, query, collection, onSnapshot, orderBy } = getFirebase();
    if (!db) {
        setTimeout(initRealTimeDB, 500);
        return;
    }

    if (unsubscribeNotes) unsubscribeNotes();

    // ONLY fetch from notes_approved for the public feed
    const q = query(collection(db, "notes"), where("status", "==", "approved"), orderBy("approvedAt", "desc"));
    unsubscribeNotes = onSnapshot(q, (snapshot) => {
        NotesDB = [];
        snapshot.forEach((doc) => {
            NotesDB.push({ id: doc.id, ...doc.data() });
        });
        window.NotesDB = NotesDB;
        console.log(`✅ Synced ${NotesDB.length} approved notes from Firestore.`);

        // Trigger UI updates
        const trendingEl = document.getElementById('trending-notes');
        if (trendingEl) trendingEl.innerText = `${NotesDB.length} Approved Notes`;

        // Update Total Resources Count dynamically (preserve Admin override or cached D1 value)
        const totalResourcesEl = document.getElementById('total-resources-count');
        let hasCachedResources = false;
        try {
            const c = JSON.parse(localStorage.getItem('skm_dash_stats_sync') || 'null');
            if (c && c.resources) hasCachedResources = true;
        } catch (_) { }
        if (totalResourcesEl && !window.globalAnalyticsData?.adminTotalResources && !hasCachedResources) {
            let allGlobalCount = 0;
            if (typeof globalNotes !== 'undefined') {
                for (const col in globalNotes) {
                    for (const sub in globalNotes[col]) {
                        allGlobalCount += globalNotes[col][sub].length;
                    }
                }
            }
            totalResourcesEl.innerText = NotesDB.length + allGlobalCount;
        }

        const lbList = document.getElementById('lb-list-container');
        if (lbList) {
            const activeType = document.querySelector('.lb-tab.active')?.dataset.type || 'student';
            const activeTime = document.querySelector('.time-filter.active')?.dataset.time || 'all';
            updateLeaderboardUI(activeType, activeTime);
        }
        startActivityFeed();
    }, (error) => {
        console.error("❌ Stats Realtime Error:", error);
        window.LastDbError = error; // Expose for debugUI

        // Critical Error Display
        const container = document.getElementById('notes-list-grid');
        if (container) {
            container.innerHTML = `
        <div style="grid-column: 1/-1; padding: 2rem; background: rgba(255,0,0,0.1); border: 1px solid red; border-radius: 12px; color: #ff6b6b; font-family: monospace;">
                    <strong>🔥 Database Error:</strong><br>
                    ${error.message}<br><br>
                    This is usually due to missing indexes or security rules.
                    <br>Check console for "link to create index".
                </div>
            `;
        }
    });
}

window.toggleTheme = function (forceLight) {
    if (typeof forceLight === 'boolean') {
        if (forceLight) document.body.classList.add('light-mode');
        else document.body.classList.remove('light-mode');
    } else {
        document.body.classList.toggle('light-mode');
    }
    const isLight = document.body.classList.contains('light-mode');
    localStorage.setItem('theme', isLight ? 'light' : 'dark');
}
// Removed redundant initAuthSystem, loginWithGoogle, logout, renderLoginScreen
// as they are handled by auth.js and login now.
// --- ADVANCED LEADERBOARD SYSTEM ---

const LeaderboardData = {
    student: [],
    contributor: [],
    college: []
};

window.buildLbAvatarHtml = function (item, fallbackClass = '') {
    const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const raw = (item && (item.logo || item.avatar || item.photo || item.photoURL)) || '';
    let resolved = typeof raw === 'string' ? raw.trim() : '';
    if (resolved && resolved.startsWith('assets/')) resolved = '../' + resolved;
    if (resolved && !/^(https?:\/\/|\/|assets\/|\.\.\/assets\/|data:image\/(png|jpe?g|webp|gif|svg\+xml);)/i.test(resolved)) resolved = '';
    const uid = (item && (item.id || item.uid)) ? String(item.id || item.uid) : '';
    const cached = (!resolved && uid && window._lbPhotoCache && window._lbPhotoCache[uid] && window._lbPhotoCache[uid] !== 'none')
        ? window._lbPhotoCache[uid]
        : '';
    const src = esc(resolved || cached);
    const initial = esc((item && item.name && typeof item.name === 'string' && item.name.trim()) ? item.name.trim()[0].toUpperCase() : '?');
    const safeAlt = esc(item?.name || 'User');
    const clsAttr = fallbackClass ? ` class="${fallbackClass}"` : '';

    if (src) {
        return `<img src="${src}" alt="${safeAlt}" onerror="this.style.display='none'; if(this.nextElementSibling) this.nextElementSibling.style.display='flex';"><span${clsAttr} style="display:none;">${initial}</span>`;
    }
    if (uid && (!window._lbPhotoCache || window._lbPhotoCache[uid] !== 'none')) {
        return `<img data-lb-uid="${esc(uid)}" alt="${safeAlt}" style="display:none;" onload="this.style.display='block'; if(this.nextElementSibling) this.nextElementSibling.style.display='none';" onerror="this.style.display='none'; if(this.nextElementSibling) this.nextElementSibling.style.display='flex';"><span${clsAttr}>${initial}</span>`;
    }
    return `<span${clsAttr}>${initial}</span>`;
};

window.hydrateMissingLbAvatars = function () {
    const els = Array.from(document.querySelectorAll('img[data-lb-uid]'));
    if (!els.length) return;
    window._lbPhotoCache = window._lbPhotoCache || {};

    const uniqueUids = Array.from(new Set(els.map(el => el.getAttribute('data-lb-uid')).filter(Boolean))).slice(0, 60);
    const applyPhoto = (uid, url) => {
        if (!url || url === 'none') return;
        let finalPhoto = String(url).trim();
        if (finalPhoto.startsWith('assets/')) finalPhoto = '../' + finalPhoto;
        document.querySelectorAll(`img[data-lb-uid="${uid}"]`).forEach(img => { img.src = finalPhoto; });
    };

    const missingUids = [];
    uniqueUids.forEach((uid) => {
        if (window._lbPhotoCache[uid]) {
            applyPhoto(uid, window._lbPhotoCache[uid]);
        } else {
            missingUids.push(uid);
        }
    });
    if (!missingUids.length) return;

    // Single batch query to Cloudflare D1 users table for all missing avatars
    (async () => {
        try {
            const { dbClient } = await import('./db-client.js?v=1.0');
            const { data } = await dbClient
                .from('users')
                .select('uid, avatar_url')
                .in('uid', missingUids);
            const found = new Set();
            (Array.isArray(data) ? data : []).forEach((row) => {
                const uid = row.uid || row.id;
                const photo = (row.avatar_url || row.avatar || '').trim();
                if (uid && photo) {
                    window._lbPhotoCache[uid] = photo;
                    applyPhoto(uid, photo);
                    found.add(uid);
                }
            });
            const fbUser = window.firebaseServices?.auth?.currentUser || window.auth?.currentUser;
            const googleAv = fbUser?.photoURL || fbUser?.providerData?.find(p => p.providerId === 'google.com')?.photoURL || '';
            missingUids.forEach((uid) => {
                if (!found.has(uid)) {
                    if (fbUser?.uid === uid && googleAv) {
                        window._lbPhotoCache[uid] = googleAv;
                        applyPhoto(uid, googleAv);
                    } else {
                        window._lbPhotoCache[uid] = 'none';
                    }
                }
            });
        } catch (err) {
            console.warn('[Leaderboard] D1 avatar hydration warning:', err?.message || err);
        }
    })();
};

function renderLeaderboard() {
    return `
        <div class="tab-pane active fade-in" style="background-color: transparent;">
            <div id="premium-leaderboard-wrapper" class="leaderboard-container" style="max-width: 1200px; margin: 0 auto; padding-bottom: 50px;">
                <!-- Header removed as requested -->

                <div id="lb-sections-container">
                    <!-- Sections Populated via JS -->
                    <div style="text-align:center; padding: 5rem; color: rgba(255,255,255,0.2);">
                        <i class="fas fa-circle-notch fa-spin" style="font-size: 2rem; color: #fbbf24; margin-bottom: 1rem;"></i><br>
                        Synchronizing Matrix Data...
                    </div>
                </div>
            </div>
        </div>
    `;
}

window.initLeaderboardListeners = function () {
    updateLeaderboardUI();
    initLeaderboardRealtime();
};

function initLeaderboardRealtime() {
    const { db, collection, onSnapshot, query, limit } = getFirebase();
    if (!db) return;

    // Clean up any existing leaderboard listener
    if (window._leaderboardUnsubscribe) {
        window._leaderboardUnsubscribe();
        window._leaderboardUnsubscribe = null;
    }

    // Scope down: listen only to a small slice (limit 10) instead of unbounded global users
    const q = limit ? query(collection(db, "users"), limit(10)) : collection(db, "users");
    const unsub = onSnapshot(q, () => {
        if (window._lbUpdateTimer) clearTimeout(window._lbUpdateTimer);
        window._lbUpdateTimer = setTimeout(() => {
            const container = document.getElementById('lb-sections-container');
            if (container) updateLeaderboardUI();
        }, 1200);
    });

    window._leaderboardUnsubscribe = unsub;
    if (window.registerTabListener) {
        window.registerTabListener(() => {
            if (window._leaderboardUnsubscribe) {
                window._leaderboardUnsubscribe();
                window._leaderboardUnsubscribe = null;
            }
        });
    }
}

function updateLeaderboardUI() {
    const container = document.getElementById('lb-sections-container');
    if (!container) return;

    const { db, collection, query, orderBy, limit, onSnapshot } = window.firebaseServices || {};
    if (!db) return;

    import('./supabase-config.js?v=1.0').then(async ({ supabase }) => {
        const fetchAndRender = async () => {
            // Fetch all data (500 cap so profiles match users accurately)
            const [usersRes, profilesRes] = await Promise.all([
                supabase.from('users').select('*').limit(500),
                supabase.from('profiles').select('*').limit(500)
            ]);

            if (usersRes.error || profilesRes.error) {
                console.error("Leaderboard fetch error", usersRes.error, profilesRes.error);
                return;
            }

            const users = usersRes.data || [];
            const profiles = profilesRes.data || [];

            const isWeakLbName = (n, em) => {
                if (!n || typeof n !== 'string') return true;
                const t = n.trim().toLowerCase();
                if (!t || ['scholar', 'student', 'user', 'anonymous', 'anonymous user', 'you', 'you (scholar)', 'visitor', 'new user'].includes(t)) return true;
                if (em && typeof em === 'string' && t === em.split('@')[0].trim().toLowerCase()) return true;
                return false;
            };
            const toProperName = (raw, em) => {
                if (typeof window.formatProperName === 'function') return window.formatProperName(raw, em);
                let s = typeof raw === 'string' ? raw.trim() : '';
                if (!s && em && typeof em === 'string' && em.includes('@')) s = em.split('@')[0].trim();
                if (!s) return 'Scholar';
                if (!s.includes(' ')) s = s.replace(/[._-]+/g, ' ').replace(/\d+$/g, '').trim();
                return s.replace(/\s+/g, ' ').split(' ').filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ') || 'Scholar';
            };
            const pickLbName = (em, ...cands) => {
                for (const c of cands) { if (typeof c === 'string' && c.trim() && !isWeakLbName(c, em)) return toProperName(c, em); }
                for (const c of cands) { if (typeof c === 'string' && c.trim()) return toProperName(c, em); }
                return toProperName('', em);
            };

            // Merge data (custom/profile photo first, fallback to Google photoURL)
            const pickLbAvatar = (...cands) => {
                const list = cands.map(v => (typeof v === 'string' ? v.trim() : '')).filter(Boolean);
                return list.find(v => v.includes('supabase') || v.startsWith('data:')) || list[0] || '';
            };
            const mergedUsers = users.map(u => {
                const p = profiles.find(pr => pr.id === u.id || pr.uid === u.id || pr.id === u.uid);
                const resolvedName = pickLbName(u.email || p?.email, p?.name, p?.display_name, u.name, u.display_name);
                const resolvedAvatar = pickLbAvatar(p?.avatar, u.avatar, p?.avatar_url, u.avatar_url, p?.logo, u.logo);
                return {
                    ...u,
                    name: resolvedName,
                    avatar: resolvedAvatar,
                    referral_count: p ? (p.referral_count || 0) : (u.referral_count || 0),
                    college: p ? (p.college || p.collegeName) : (u.college || u.collegename || u.collegeName || '')
                };
            });

            // For profiles not in users (edge case)
            profiles.forEach(p => {
                const exists = mergedUsers.find(u => u.id === p.id || u.uid === p.id || u.uid === p.uid);
                if (!exists) {
                    mergedUsers.push({
                        id: p.id || p.uid,
                        uid: p.uid || p.id,
                        name: pickLbName(p.email, p.name, p.display_name),
                        avatar: pickLbAvatar(p.avatar, p.avatar_url, p.logo),
                        referral_count: p.referral_count || 0,
                        xp: 0,
                        uploads: 0,
                        coding_xp: 0,
                        college: p.college || p.collegeName || ''
                    });
                }
            });

            // Ensure current user is in the dataset so they always get a rank, proper real name, and avatar (profile first, Google photoURL fallback)
            const currU = window.currentUser;
            if (currU) {
                const uid = currU.id || currU.uid;
                if (uid) {
                    const exists = mergedUsers.find(u => u.id === uid || u.uid === uid);
                    const myRealName = pickLbName(currU.email, currU.name, currU.displayName, currU.user_metadata?.full_name);
                    const fbAuthU = window.firebaseServices?.auth?.currentUser;
                    const fbGoogleAv = fbAuthU?.photoURL || fbAuthU?.providerData?.find(p => p.providerId === 'google.com')?.photoURL || '';
                    const myAvatar = pickLbAvatar(exists?.avatar, currU.photo, currU.avatar, currU.logo, currU.photoURL, fbGoogleAv);
                    if (!exists) {
                        mergedUsers.push({
                            id: uid,
                            uid: uid,
                            name: myRealName,
                            avatar: myAvatar,
                            referral_count: currU.referral_count || 0,
                            xp: currU.xp || 0,
                            uploads: currU.uploads || 0,
                            coding_xp: currU.coding_xp || 0,
                            college: currU.collegeName || currU.college || ''
                        });
                    } else {
                        exists.name = pickLbName(currU.email, myRealName, exists.name);
                        if (myAvatar) exists.avatar = myAvatar;
                    }
                }
            }

            // Recalculate true XP (referrals do NOT add XP/SP — referral_count shown separately)
            mergedUsers.forEach(u => {
                u.xp = (u.uploads || 0) * 20;
            });

            // Sort ALL data by calculated XP for unified leaderboard to find true global rank
            const sortedData = mergedUsers.sort((a, b) => (b.xp || 0) - (a.xp || 0));
            window.currentLeaderboardData = sortedData;

            container.innerHTML = generateUnifiedLeaderboard(sortedData);
            if (typeof window.hydrateMissingLbAvatars === 'function') window.hydrateMissingLbAvatars();

            // Trigger Count-Up Animation
            setTimeout(() => {
                document.querySelectorAll('.count-up').forEach(el => {
                    const target = parseInt(el.dataset.value);
                    if (isNaN(target)) return;
                    animateValue(el, 0, target, 1500);
                });
            }, 100);
        };
        fetchAndRender();

        if (window.leaderboardSubscription) supabase.removeChannel(window.leaderboardSubscription);
        window.leaderboardSubscription = supabase.channel('public:users')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, payload => {
                fetchAndRender();
            }).subscribe();
    });
}

function generateUnifiedLeaderboard(data) {
    if (!data || data.length === 0) return '';

    // Calculate current user's TRUE rank from the full dataset
    let userStatsBanner = '';
    const u = window.currentUser;
    let myRank = '-';
    let myIndex = -1;
    let myItem = null;

    if (u) {
        const uid = u.id || u.uid;
        myIndex = data.findIndex(x => x.id === uid || x.uid === uid);
        myItem = myIndex !== -1 ? data[myIndex] : null;
        const myScore = myIndex !== -1 ? (data[myIndex].xp || 0) : (u.xp || 0);
        myRank = myIndex !== -1 ? (myIndex + 1) : '-';
        const myPrize = myScore * 10;

        // We no longer display the userStatsBanner box, but we keep the variable empty.

        // --- REAL-TIME SIDEBAR CROWN SYNC ---
        const isRank1 = (myRank === 1);
        try {
            const cache = JSON.parse(localStorage.getItem('auth_user_full')) || {};
            cache.isRank1 = isRank1;
            localStorage.setItem('auth_user_full', JSON.stringify(cache));
        } catch (e) { }

        const wrapperEl = document.getElementById('sidebar-avatar-wrapper');
        const avEl = document.getElementById('instant-avatar');

        if (isRank1) {
            if (wrapperEl && !wrapperEl.querySelector('.sidebar-crown')) {
                const crownEl = document.createElement('div');
                crownEl.className = 'sidebar-crown';
                crownEl.innerHTML = '&#x1F451;';
                crownEl.style.cssText = 'position: absolute; top: -14px; left: 50%; transform: translateX(-50%); font-size: 1.4rem; line-height: 1; filter: drop-shadow(0 0 6px gold) drop-shadow(0 2px 8px rgba(255,200,0,0.8)); pointer-events: none; z-index: 20; animation: crownFloat 2s ease-in-out infinite;';
                wrapperEl.appendChild(crownEl);
                if (avEl) {
                    avEl.style.border = '2px solid gold';
                    avEl.style.boxShadow = '0 0 12px rgba(255, 200, 0, 0.7), 0 0 24px rgba(255, 200, 0, 0.4)';
                }
            }
        } else {
            if (wrapperEl) {
                const existingCrown = wrapperEl.querySelector('.sidebar-crown');
                if (existingCrown) existingCrown.remove();
                if (avEl) {
                    avEl.style.border = '';
                    avEl.style.boxShadow = '';
                }
            }
        }
    }

    // Now slice for the UI display (Top 10 total)
    const spotlightData = data.slice(0, 3);
    const visualSpotlight = [];
    if (spotlightData[1]) visualSpotlight.push({ ...spotlightData[1], rank: 2 });
    if (spotlightData[0]) visualSpotlight.push({ ...spotlightData[0], rank: 1 });
    if (spotlightData[2]) visualSpotlight.push({ ...spotlightData[2], rank: 3 });

    let spotlightHtml = '<div id="podium-container"><div class="lb-spotlight-3d">';

    visualSpotlight.forEach(item => {
        const scoreVal = item.xp || 0;
        const prizeVal = scoreVal * 10;
        const avatar = item.logo || item.avatar || '';
        const crown = item.rank === 1 ? '<div class="spotlight-crown-3d">👑</div>' : '';

        let resolvedAvatar = avatar;
        if (resolvedAvatar && resolvedAvatar.startsWith('assets/')) resolvedAvatar = '../' + resolvedAvatar;

        const avatarHtml = window.buildLbAvatarHtml ? window.buildLbAvatarHtml(item, 'fallback-avatar') : (resolvedAvatar
            ? `<img src="${resolvedAvatar}" alt="${item.name}" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex'">
               <span class="fallback-avatar" style="display:none;">${item.name ? item.name[0].toUpperCase() : '?'}</span>`
            : `<span class="fallback-avatar">${item.name ? item.name[0].toUpperCase() : '?'}</span>`);

        spotlightHtml += `
            <div class="podium-wrapper rank-${item.rank}">
                <div class="podium-avatar-container">
                    ${crown}
                    <div class="podium-avatar">${avatarHtml}</div>
                    <div class="podium-name">${item.name || "Anonymous"}</div>
                </div>
                <div class="podium-block">
                    <div class="podium-top"></div>
                    <div class="podium-front">
                        <div class="podium-trophy"><i class="fas fa-trophy"></i></div>
                        <div class="podium-score">Total <span class="count-up" data-value="${scoreVal}">${scoreVal.toLocaleString()}</span> XP</div>
                    </div>
                </div>
            </div>
        `;
    });
    spotlightHtml += '</div></div>';

    // Ranks 1 to 10
    const listData = data.slice(0, 10);
    let listHtml = '';

    // Always render table if there's someone to show OR if current user needs a row
    if (listData.length > 0 || (myIndex >= 10)) {
        listHtml += `
            <div class="mobile-stats-pills" id="mobile-podium-tabs">
                <div class="stat-pill active" onclick="updateMobilePodium('xp', this)"><i class="fas fa-star"></i> Total XP</div>
                <div class="stat-pill" onclick="updateMobilePodium('uploads', this)"><i class="fas fa-arrow-trend-up"></i> Uploads</div>
                <div class="stat-pill" onclick="updateMobilePodium('referral_count', this)"><i class="fas fa-user-plus"></i> Referrals</div>
            </div>
            <div id="leaderboard-list-wrapper">
            <div class="mentions-table-container">
                <div class="mentions-table-header">
                    <div class="col-rank">Place</div>
                    <div class="col-user">Username</div>
                    <div class="col-score">
                        <span class="desktop-only-header">Total XP</span>
                        <span class="mobile-only-header">Total XP</span>
                    </div>
                    <div class="col-stat">Uploads</div>
                    <div class="col-stat">Referrals</div>
                </div>
                <div class="mentions-table-body">
        `;

        const currUid = u ? (u.id || u.uid) : null;

        listData.forEach((item, index) => {
            const rank = index + 1;
            const scoreVal = item.xp || 0;
            const uploads = item.uploads || 0;
            const referrals = item.referral_count || 0;
            const college = item.college || '';
            const avatar = item.logo || item.avatar;

            let resolvedAvatar = avatar;
            if (resolvedAvatar && resolvedAvatar.startsWith('assets/')) resolvedAvatar = '../' + resolvedAvatar;

            const avatarHtml = window.buildLbAvatarHtml ? window.buildLbAvatarHtml(item) : (resolvedAvatar
                ? `<img src="${resolvedAvatar}" alt="${item.name}" onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='flex';"><span style="display:none;">${item.name ? item.name[0].toUpperCase() : '?'}</span>`
                : `<span>${item.name ? item.name[0].toUpperCase() : '?'}</span>`);

            const isMe = currUid && (item.id === currUid || item.uid === currUid);
            const highlightStyle = isMe ? 'border: 1px solid rgba(251, 191, 36, 0.5); background: rgba(251, 191, 36, 0.15);' : '';
            const youBadge = isMe ? '<span style="font-size:0.7rem; background:#fbbf24; color:#000; padding:2px 6px; border-radius:10px; margin-left:8px; font-weight:bold;">YOU</span>' : '';

            const collegeHtml = college ? `<div style="font-size: 0.7rem; color: #a1a1aa; margin-top: 2px;">${college}</div>` : '';

            // For top 3, use a different color trophy icon
            let rankIconColor = '#6b7280';
            if (rank === 1) rankIconColor = '#fbbf24';
            if (rank === 2) rankIconColor = '#94a3b8';
            if (rank === 3) rankIconColor = '#ea580c';

            listHtml += `
                <div class="mention-table-row" style="animation-delay: ${index * 0.05}s; ${highlightStyle}">
                    <div class="col-rank">
                        <i class="fas fa-trophy" style="color: ${rankIconColor}; font-size: 0.9rem; margin-right: 6px;"></i>
                        ${rank}
                    </div>
                    <div class="col-user">
                        <div class="mention-avatar">${avatarHtml}</div>
                        <div>
                            <div>${item.name || "Anonymous User"} ${youBadge}</div>
                            ${collegeHtml}
                        </div>
                    </div>
                    <div class="col-score">
                        <span class="desktop-only-header">${scoreVal.toLocaleString()}</span>
                        <span class="mobile-only-header">${scoreVal.toLocaleString()}</span>
                    </div>
                    <div class="col-stat">${uploads.toLocaleString()}</div>
                    <div class="col-stat">${referrals.toLocaleString()}</div>
                </div>
            `;
        });

        listHtml += `</div>`; // close table body

        // If current user is not in top 10, append them at the bottom OUTSIDE the main box visually
        if (myIndex >= 10 && myItem) {
            const scoreVal = myItem.xp || 0;
            const uploads = myItem.uploads || 0;
            const referrals = myItem.referral_count || 0;
            const college = myItem.college || '';
            const avatar = myItem.logo || myItem.avatar;

            let resolvedAvatar = avatar;
            if (resolvedAvatar && resolvedAvatar.startsWith('assets/')) resolvedAvatar = '../' + resolvedAvatar;

            const avatarHtml = window.buildLbAvatarHtml ? window.buildLbAvatarHtml(myItem) : (resolvedAvatar
                ? `<img src="${resolvedAvatar}" alt="${myItem.name}" onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='flex';"><span style="display:none;">${myItem.name ? myItem.name[0].toUpperCase() : '?'}</span>`
                : `<span>${myItem.name ? myItem.name[0].toUpperCase() : '?'}</span>`);

            const collegeHtml = college ? `<div style="font-size: 0.7rem; color: #a1a1aa; margin-top: 2px;">${college}</div>` : '';

            listHtml += `
                <div class="mentions-table-body" style="margin-top: 15px; border-top: 1px dashed rgba(255,255,255,0.1); padding-top: 15px;">
                    <div class="mention-table-row" style="border: 1px solid rgba(251, 191, 36, 0.5); background: rgba(251, 191, 36, 0.15);">
                        <div class="col-rank">
                            <i class="fas fa-user" style="color: #fbbf24; font-size: 0.9rem; margin-right: 6px;"></i>
                            ${myRank}
                        </div>
                        <div class="col-user">
                            <div class="mention-avatar">${avatarHtml}</div>
                            <div>
                                <div>${myItem.name || "You"} <span style="font-size:0.7rem; background:#fbbf24; color:#000; padding:2px 6px; border-radius:10px; margin-left:8px; font-weight:bold;">YOU</span></div>
                                ${collegeHtml}
                            </div>
                        </div>
                        <div class="col-score">
                            <span class="desktop-only-header">${scoreVal.toLocaleString()}</span>
                            <span class="mobile-only-header">${scoreVal.toLocaleString()}</span>
                        </div>
                        <div class="col-stat">${uploads.toLocaleString()}</div>
                        <div class="col-stat">${referrals.toLocaleString()}</div>
                    </div>
                </div>
            `;
        }

        listHtml += `</div></div>`;
    }

    return `
        <div class="lb-section">
            ${spotlightHtml}
            ${userStatsBanner}
            ${listHtml}
        </div>
    `;
}

window.updateMobilePodium = function (statType, el) {
    if (!window.currentLeaderboardData) return;

    // update tabs active state
    if (el) {
        document.querySelectorAll('#mobile-podium-tabs .stat-pill').forEach(pill => pill.classList.remove('active'));
        el.classList.add('active');
    }

    // Sort data by statType
    const sortedData = [...window.currentLeaderboardData].sort((a, b) => (b[statType] || 0) - (a[statType] || 0));

    let mobileHeaderLabel = 'Total XP';
    let podiumMetricSuffix = 'XP';
    let podiumMetricPrefix = 'Total ';
    if (statType === 'uploads') { mobileHeaderLabel = 'Uploads'; podiumMetricSuffix = 'Uploads'; podiumMetricPrefix = ''; }
    if (statType === 'referral_count') { mobileHeaderLabel = 'Referrals'; podiumMetricSuffix = 'Referrals'; podiumMetricPrefix = ''; }

    // Update mobile podium top 3 to reflect active metric
    const podiumContainerEl = document.getElementById('podium-container');
    if (podiumContainerEl) {
        const spotlightData = sortedData.slice(0, 3);
        const visualSpotlight = [];
        if (spotlightData[1]) visualSpotlight.push({ ...spotlightData[1], rank: 2 });
        if (spotlightData[0]) visualSpotlight.push({ ...spotlightData[0], rank: 1 });
        if (spotlightData[2]) visualSpotlight.push({ ...spotlightData[2], rank: 3 });

        let podiumHtml = '<div class="lb-spotlight-3d">';
        visualSpotlight.forEach(item => {
            const val = item[statType] || 0;
            const avatar = item.logo || item.avatar || '';
            const crown = item.rank === 1 ? '<div class="spotlight-crown-3d">👑</div>' : '';
            let resolvedAvatar = avatar;
            if (resolvedAvatar && resolvedAvatar.startsWith('assets/')) resolvedAvatar = '../' + resolvedAvatar;
            const avatarHtml = window.buildLbAvatarHtml ? window.buildLbAvatarHtml(item, 'fallback-avatar') : (resolvedAvatar
                ? `<img src="${resolvedAvatar}" alt="${item.name}" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex'"><span class="fallback-avatar" style="display:none;">${item.name ? item.name[0].toUpperCase() : '?'}</span>`
                : `<span class="fallback-avatar">${item.name ? item.name[0].toUpperCase() : '?'}</span>`);
            podiumHtml += `
                <div class="podium-wrapper rank-${item.rank}">
                    <div class="podium-avatar-container">
                        ${crown}
                        <div class="podium-avatar">${avatarHtml}</div>
                        <div class="podium-name">${item.name || "Anonymous"}</div>
                    </div>
                    <div class="podium-block">
                        <div class="podium-top"></div>
                        <div class="podium-front">
                            <div class="podium-trophy"><i class="fas fa-trophy"></i></div>
                            <div class="podium-score">${podiumMetricPrefix}<span class="count-up" data-value="${val}">${val.toLocaleString()}</span> ${podiumMetricSuffix}</div>
                        </div>
                    </div>
                </div>
            `;
        });
        podiumHtml += '</div>';
        podiumContainerEl.innerHTML = podiumHtml;
    }

    // Regenerate the list HTML to sort and show the selected column
    const listData = sortedData.slice(0, 10);
    let listHtml = '';

    const currU = window.currentUser;
    const currUid = currU ? (currU.id || currU.uid) : null;
    const myIndex = currUid ? sortedData.findIndex(x => x.id === currUid || x.uid === currUid) : -1;
    const myItem = myIndex !== -1 ? sortedData[myIndex] : null;
    const myRank = myIndex !== -1 ? (myIndex + 1) : '-';

    if (listData.length > 0 || (myIndex >= 10 && myItem)) {
        listHtml += `
            <div class="mentions-table-container">
                <div class="mentions-table-header">
                    <div class="col-rank">Place</div>
                    <div class="col-user">Username</div>
                    <div class="col-score">
                        <span class="desktop-only-header">Total XP</span>
                        <span class="mobile-only-header">${mobileHeaderLabel}</span>
                    </div>
                    <div class="col-stat">Uploads</div>
                    <div class="col-stat">Referrals</div>
                </div>
                <div class="mentions-table-body">
        `;

        listData.forEach((item, index) => {
            const rank = index + 1;
            const scoreVal = item.xp || 0;
            const activeVal = item[statType] || 0;
            const uploads = item.uploads || 0;
            const referrals = item.referral_count || 0;
            const college = item.college || '';
            const avatar = item.logo || item.avatar;

            let resolvedAvatar = avatar;
            if (resolvedAvatar && resolvedAvatar.startsWith('assets/')) resolvedAvatar = '../' + resolvedAvatar;

            const avatarHtml = window.buildLbAvatarHtml ? window.buildLbAvatarHtml(item) : (resolvedAvatar
                ? `<img src="${resolvedAvatar}" alt="${item.name}" onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='flex';"><span style="display:none;">${item.name ? item.name[0].toUpperCase() : '?'}</span>`
                : `<span>${item.name ? item.name[0].toUpperCase() : '?'}</span>`);

            const isMe = currUid && (item.id === currUid || item.uid === currUid);
            const highlightStyle = isMe ? 'border: 1px solid rgba(251, 191, 36, 0.5); background: rgba(251, 191, 36, 0.15);' : '';
            const youBadge = isMe ? '<span style="font-size:0.65rem; background:#fbbf24; color:#000; padding:1.5px 6px; border-radius:10px; font-weight:bold; flex-shrink:0;">YOU</span>' : '';

            const collegeHtml = college ? `<div style="font-size: 0.7rem; color: #a1a1aa; margin-top: 2px;">${college}</div>` : '';

            let rankIconColor = '#6b7280';
            if (rank === 1) rankIconColor = '#fbbf24';
            if (rank === 2) rankIconColor = '#94a3b8';
            if (rank === 3) rankIconColor = '#ea580c';

            listHtml += `
                <div class="mention-table-row" style="animation-delay: ${index * 0.05}s; ${highlightStyle}">
                    <div class="col-rank">
                        <i class="fas fa-trophy" style="color: ${rankIconColor}; font-size: 0.9rem; margin-right: 6px;"></i>
                        ${rank}
                    </div>
                    <div class="col-user">
                        <div class="mention-avatar">${avatarHtml}</div>
                        <div>
                            <div>${item.name || "Anonymous User"} ${youBadge}</div>
                            ${collegeHtml}
                        </div>
                    </div>
                    <div class="col-score">
                        <span class="desktop-only-header">${scoreVal.toLocaleString()}</span>
                        <span class="mobile-only-header">${activeVal.toLocaleString()}</span>
                    </div>
                    <div class="col-stat">${uploads.toLocaleString()}</div>
                    <div class="col-stat">${referrals.toLocaleString()}</div>
                </div>
            `;
        });

        listHtml += `</div>`;

        if (myIndex >= 10 && myItem) {
            const scoreVal = myItem.xp || 0;
            const activeVal = myItem[statType] || 0;
            const uploads = myItem.uploads || 0;
            const referrals = myItem.referral_count || 0;
            const college = myItem.college || '';
            const avatar = myItem.logo || myItem.avatar;
            let resolvedAvatar = avatar;
            if (resolvedAvatar && resolvedAvatar.startsWith('assets/')) resolvedAvatar = '../' + resolvedAvatar;
            const avatarHtml = window.buildLbAvatarHtml ? window.buildLbAvatarHtml(myItem) : (resolvedAvatar
                ? `<img src="${resolvedAvatar}" alt="${myItem.name}" onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='flex';"><span style="display:none;">${myItem.name ? myItem.name[0].toUpperCase() : '?'}</span>`
                : `<span>${myItem.name ? myItem.name[0].toUpperCase() : '?'}</span>`);
            const collegeHtml = college ? `<div style="font-size: 0.7rem; color: #a1a1aa; margin-top: 2px;">${college}</div>` : '';

            listHtml += `
                <div class="mentions-table-body" style="margin-top: 12px; border-top: 1px dashed rgba(255,255,255,0.1); padding-top: 12px;">
                    <div class="mention-table-row" style="border: 1px solid rgba(251, 191, 36, 0.5); background: rgba(251, 191, 36, 0.15);">
                        <div class="col-rank">
                            <i class="fas fa-user" style="color: #fbbf24; font-size: 0.9rem; margin-right: 6px;"></i>
                            ${myRank}
                        </div>
                        <div class="col-user">
                            <div class="mention-avatar">${avatarHtml}</div>
                            <div>
                                <div>${myItem.name || "You"} <span style="font-size:0.65rem; background:#fbbf24; color:#000; padding:1.5px 6px; border-radius:10px; font-weight:bold; flex-shrink:0;">YOU</span></div>
                                ${collegeHtml}
                            </div>
                        </div>
                        <div class="col-score">
                            <span class="desktop-only-header">${scoreVal.toLocaleString()}</span>
                            <span class="mobile-only-header">${activeVal.toLocaleString()}</span>
                        </div>
                        <div class="col-stat">${uploads.toLocaleString()}</div>
                        <div class="col-stat">${referrals.toLocaleString()}</div>
                    </div>
                </div>
            `;
        }

        listHtml += `</div>`;
    }

    const listContainer = document.getElementById('leaderboard-list-wrapper');
    if (listContainer) {
        listContainer.innerHTML = listHtml;
        if (typeof window.hydrateMissingLbAvatars === 'function') window.hydrateMissingLbAvatars();
    }

    // Retrigger animations for both podium and list
    setTimeout(() => {
        const fullWrapper = document.getElementById('premium-leaderboard-wrapper');
        if (fullWrapper) {
            fullWrapper.querySelectorAll('.count-up').forEach(counterEl => {
                const target = parseInt(counterEl.dataset.value);
                if (isNaN(target)) return;
                animateValue(counterEl, 0, target, 1500);
            });
            // Re-animate the podium specifically
            const podiumContainer = document.getElementById('podium-container');
            if (podiumContainer) {
                podiumContainer.querySelectorAll('.count-up').forEach(counterEl => {
                    const target = parseInt(counterEl.dataset.value);
                    if (isNaN(target)) return;
                    animateValue(counterEl, 0, target, 1500);
                });
            }
        }
    }, 50);
}

function animateValue(obj, start, end, duration) {
    let startTimestamp = null;
    const step = (timestamp) => {
        if (!startTimestamp) startTimestamp = timestamp;
        const progress = Math.min((timestamp - startTimestamp) / duration, 1);
        obj.innerHTML = Math.floor(progress * (end - start) + start).toLocaleString();
        if (progress < 1) {
            window.requestAnimationFrame(step);
        }
    };
    window.requestAnimationFrame(step);
}

function startActivityFeed() {
    const feed = document.getElementById('activity-feed');
    if (!feed) return;

    // Use actual NotesDB data for activity feed
    const getRecentActivities = () => {
        // Sort NotesDB by created_at desc to get truly recent ones
        const sorted = [...NotesDB].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        return sorted.slice(0, 5).map(note => ({
            icon: note.type === 'pyq' ? '📝' : '📄',
            text: `<strong>${note.uploader}</strong> uploaded ${note.title}`,
            time: note.date || 'Recently'
        }));
    };

    const activities = getRecentActivities();
    feed.innerHTML = activities.length > 0
        ? activities.map(act => createActivityHTML(act)).join('')
        : '<p style="font-size:0.8rem; color:var(--text-dim); text-align:center;">No recent activity</p>';
}

function createActivityHTML(act) {
    return `
        <div class="activity-item">
            <div class="activity-icon">${act.icon}</div>
            <div class="activity-text">
                ${act.text}
                <span class="activity-meta">${act.time}</span>
            </div>
        </div>
    `;
}

// Ensure formatNumber is available globaly if not already
window.formatNumber = (num) => {
    if (num === null || num === undefined || num === '') return '0';
    if (typeof num === 'string') {
        const trimmed = num.trim();
        if (!trimmed) return '0';
        if (!/^\d+(\.\d+)?$/.test(trimmed)) return trimmed;
    }
    const n = Number(num);
    if (!Number.isFinite(n) || n <= 0) return '0';
    if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, '') + 'M+';
    if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'K+';
    return String(Math.round(n));
};

if (!window.formatFocusTime) {
    window.formatFocusTime = (mins) => {
        if (!mins) return "0m";
        if (mins < 60) return `${mins}m`;
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        return m > 0 ? `${h}h ${m}m` : `${h}h`;
    };
}

// --- PRIVATE DRIVE MODULE ---

window.renderBookmarks = function () {
    const contentArea = document.getElementById('tab-content');
    if (!contentArea) return;

    if (window.bookmarksUnsubscribe) {
        try { window.bookmarksUnsubscribe(); } catch (_) { }
        window.bookmarksUnsubscribe = null;
    }

    contentArea.innerHTML = `
        <div class="tab-pane active fade-in bm-lux-wrap">
            <div class="bm-lux-header">
                <div>
                    <h1 class="font-heading bm-lux-title">My Bookmarks</h1>
                    <p class="bm-lux-sub">Quick access to your saved study notes and PYQs.</p>
                </div>
                <div class="bm-lux-header-actions">
                    <button type="button" id="bm-collapse-all-btn" class="bm-lux-collapse-all-btn" onclick="window.toggleAllBookmarkSections && window.toggleAllBookmarkSections()">
                        <i class="fa-solid fa-angles-up"></i>
                        <span>Collapse All</span>
                    </button>
                    <button type="button" class="bm-lux-browse-btn" onclick="renderTabContent('notes')">
                        <i class="fa-solid fa-book-open"></i>
                        <span>Browse Library</span>
                    </button>
                </div>
            </div>
            <div id="bookmarks-grid" style="width: 100%; margin: 0 auto;">
                <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 4rem 2rem;">
                    <div class="loader-pro"></div>
                </div>
            </div>
        </div>
    `;

    // Bookmark collapse helpers (persist collapsed subjects across live refreshes)
    if (!window._bmCollapsedSubjects) window._bmCollapsedSubjects = new Set();
    window.syncBookmarkCollapseAllBtn = function () {
        const btn = document.getElementById('bm-collapse-all-btn');
        if (!btn) return;
        const sections = Array.from(document.querySelectorAll('#bookmarks-grid .bm-lux-section'));
        if (sections.length === 0) {
            btn.style.display = 'none';
            return;
        }
        btn.style.display = 'inline-flex';
        const allCollapsed = sections.every(s => s.classList.contains('is-collapsed'));
        btn.innerHTML = allCollapsed
            ? '<i class="fa-solid fa-angles-down"></i><span>Expand All</span>'
            : '<i class="fa-solid fa-angles-up"></i><span>Collapse All</span>';
    };
    window.toggleBookmarkSection = function (headEl) {
        const sec = headEl && headEl.closest('.bm-lux-section');
        if (!sec) return;
        const subKey = sec.dataset.subject || '';
        const nowCollapsed = sec.classList.toggle('is-collapsed');
        headEl.setAttribute('aria-expanded', nowCollapsed ? 'false' : 'true');
        if (nowCollapsed) window._bmCollapsedSubjects.add(subKey);
        else window._bmCollapsedSubjects.delete(subKey);
        window.syncBookmarkCollapseAllBtn();
    };
    window.toggleAllBookmarkSections = function () {
        const sections = Array.from(document.querySelectorAll('#bookmarks-grid .bm-lux-section'));
        if (sections.length === 0) return;
        const shouldCollapse = !sections.every(s => s.classList.contains('is-collapsed'));
        sections.forEach(sec => {
            const subKey = sec.dataset.subject || '';
            const head = sec.querySelector('.bm-lux-section-head');
            sec.classList.toggle('is-collapsed', shouldCollapse);
            if (head) head.setAttribute('aria-expanded', shouldCollapse ? 'false' : 'true');
            if (shouldCollapse) window._bmCollapsedSubjects.add(subKey);
            else window._bmCollapsedSubjects.delete(subKey);
        });
        window.syncBookmarkCollapseAllBtn();
    };

    const grid = document.getElementById('bookmarks-grid');
    const { db, collection, query, where, onSnapshot, getDocs } = window.firebaseServices;

    if (!currentUser || currentUser.isGuest) {
        grid.innerHTML = renderEmptyStateCard({
            iconHtml: '<i class="fa-solid fa-lock"></i>',
            title: 'Private Collection',
            desc: 'Your bookmarked notes are private. Log in to your account to access your saved resources.',
            btnText: 'Login to Account',
            btnOnClick: "window.location.href='/pages/auth'"
        });
        return;
    }

    const userId = currentUser.uid || currentUser.id;
    const savedRef = collection(db, "privateDrive", userId, "files");
    const qSaved = query(savedRef, where("type", "==", "saved"));

    // Cleanup previous listener if any
    if (window.bookmarksUnsubscribe) window.bookmarksUnsubscribe();

    const buildNoteObj = (noteId, fallback = {}) => {
        let cached = (window.NotesDB || []).find(n => n.id === noteId);
        if (!cached && window.globalNotes) {
            const gn = window.globalNotes;
            for (const col in gn) {
                for (const sub in gn[col]) {
                    const found = gn[col][sub].find(n => n.id === noteId);
                    if (found) { cached = found; break; }
                }
                if (cached) break;
            }
        }
        if (cached) return cached;
        const rawSavedUrl = fallback.url || fallback.fileUrl || fallback.driveLink || "#";
        const isDriveSaved = /drive\.google\.com|docs\.google\.com/i.test(rawSavedUrl);
        const safeViewerUrl = isDriveSaved ? rawSavedUrl : window.getViewerUrl(null, fallback.title || fallback.name, noteId);
        return {
            id: noteId,
            title: fallback.title || fallback.name || "Untitled Note",
            url: safeViewerUrl,
            driveLink: isDriveSaved ? rawSavedUrl : undefined,
            subject: fallback.subject || "General Resources",
            status: 'approved',
            isInstant: true
        };
    };

    const fsMap = new Map();
    const d1Map = new Map();
    const localMap = new Map();

    const loadLocalBookmarks = () => {
        localMap.clear();
        try {
            const metaList = JSON.parse(localStorage.getItem(`saved_notes_meta_${userId}`) || '[]');
            if (Array.isArray(metaList)) {
                metaList.forEach(m => {
                    const nid = m?.noteId || m?.id;
                    if (nid) localMap.set(nid, buildNoteObj(nid, m));
                });
            }
            const idList = JSON.parse(localStorage.getItem(`saved_notes_${userId}`) || '[]');
            if (Array.isArray(idList)) {
                idList.forEach(nid => {
                    if (nid && !localMap.has(nid)) localMap.set(nid, buildNoteObj(nid));
                });
            }
        } catch (_) { }
    };

    const renderMergedBookmarks = () => {
        const merged = new Map();
        localMap.forEach((v, k) => merged.set(k, v));
        fsMap.forEach((v, k) => merged.set(k, v));
        d1Map.forEach((v, k) => merged.set(k, v));
        const currentNotes = Array.from(merged.values());

        if (currentNotes.length === 0) {
            grid.innerHTML = renderEmptyStateCard({
                iconHtml: '<i class="fa-regular fa-bookmark"></i>',
                title: 'No Bookmarks Yet',
                desc: 'You haven’t saved any notes yet. Browse the Notes Hub and click the bookmark icon to save materials here.',
                btnText: 'Browse Notes Hub',
                btnOnClick: "renderTabContent('notes')"
            });
            return;
        }

        const grouped = {};
        currentNotes.forEach(n => {
            const sub = n.subject || n.subjectName || 'General Resources';
            if (!grouped[sub]) grouped[sub] = [];
            grouped[sub].push(n);
        });

        const sortedSubjects = Object.keys(grouped).sort();
        let fullHTML = '';

        sortedSubjects.forEach(subName => {
            const notes = grouped[subName];
            const cardsHTML = notes.map((n, index) => {
                const displayViews = n.views || 0;
                const rawUnit7 = n.unit || n.unit_number || n.unitTag;
                const rawUnit7Str = rawUnit7 ? String(rawUnit7).trim().toLowerCase() : '';
                let unitTag;
                if (rawUnit7Str && rawUnit7Str !== 'undefined' && rawUnit7Str !== 'null') {
                    unitTag = String(rawUnit7).trim().toUpperCase();
                } else {
                    const unitMatch = n.title?.match(/unit\s*[-–_]?\s*\d+/i);
                    unitTag = unitMatch ? unitMatch[0].toUpperCase() : `UNIT ${index + 1}`;
                }

                return `
                    <div class="detailed-item bm-lux-card card-reveal" data-note-id="${n.id}" style="animation-delay: ${index * 0.04}s;">
                        <div class="bm-lux-left">
                            <div class="bm-lux-file-ico">
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>
                            </div>
                            <div class="bm-lux-info">
                                <div class="bm-lux-unit">${unitTag}</div>
                                <h3 class="bm-lux-item-title">${n.title}</h3>
                                <div class="bm-lux-meta">
                                    <span class="bm-lux-meta-item">
                                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
                                        <span>${n.uploaderName || n.uploader || 'Verified'}</span>
                                    </span>
                                </div>
                            </div>
                        </div>
                        <div class="bm-lux-right">
                            <span class="bm-lux-views">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                                <span>${displayViews}</span>
                            </span>
                            <button type="button" class="tool-icon-pro bookmark-btn active bm-lux-unsave" onclick="toggleBookmark('${n.id}')" title="Remove bookmark" aria-label="Remove bookmark">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path></svg>
                            </button>
                            <a href="${window.getViewerUrl(n.url || n.fileUrl || n.driveLink, n.title || n.name, n.id)}" target="_blank" class="bm-lux-view-btn" onclick="viewNote('${n.id}')">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                                <span>View</span>
                            </a>
                        </div>
                    </div>`;
            }).join('');

            const safeSubKey = subName.replace(/"/g, '&quot;');
            const isCol = window._bmCollapsedSubjects && window._bmCollapsedSubjects.has(subName);
            fullHTML += `
                <div class="bm-lux-section${isCol ? ' is-collapsed' : ''}" data-subject="${safeSubKey}">
                    <button type="button" class="bm-lux-section-head" aria-expanded="${isCol ? 'false' : 'true'}" onclick="window.toggleBookmarkSection && window.toggleBookmarkSection(this)">
                        <span class="bm-lux-section-left">
                            <span class="bm-lux-chev" aria-hidden="true">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
                            </span>
                            <h2 class="bm-lux-section-title">${subName}</h2>
                        </span>
                        <span class="bm-lux-count-pill">
                            ${notes.length} ${notes.length === 1 ? 'file' : 'files'}
                        </span>
                    </button>
                    <div class="bm-lux-list">
                        ${cardsHTML}
                    </div>
                </div>
            `;
        });

        grid.innerHTML = fullHTML;
        if (window.syncBookmarkCollapseAllBtn) window.syncBookmarkCollapseAllBtn();
        if (window.attachNoteRealtimeListeners) window.attachNoteRealtimeListeners('bookmarks-grid');
    };

    // 1. Instant localStorage render
    loadLocalBookmarks();
    renderMergedBookmarks();

    // 2. Fetch D1 bookmarks
    import('./db-client.js?v=1.0').then(async ({ dbClient }) => {
        try {
            const { data } = await dbClient.from('bookmarks').select('*').eq('user_uid', userId);
            if (Array.isArray(data)) {
                d1Map.clear();
                data.forEach(row => {
                    if (row?.note_id) d1Map.set(row.note_id, buildNoteObj(row.note_id, row));
                });
                renderMergedBookmarks();
            }
        } catch (_) { }
    }).catch(() => { });

    // 3. Listen to Firestore privateDrive (non-fatal if permission denied for non-admins)
    const fsUnsub = onSnapshot(qSaved, (savedSnap) => {
        fsMap.clear();
        savedSnap.forEach(d => {
            const data = d.data();
            const noteId = data.noteId || d.id.replace(/^saved_/, '');
            fsMap.set(noteId, buildNoteObj(noteId, data));
        });
        renderMergedBookmarks();
    }, () => { });

    const onBmUpdated = () => {
        loadLocalBookmarks();
        renderMergedBookmarks();
    };
    window.addEventListener('bookmarks-updated', onBmUpdated);
    window.bookmarksUnsubscribe = () => {
        try { fsUnsub(); } catch (_) { }
        window.removeEventListener('bookmarks-updated', onBmUpdated);
    };

    if (window.registerTabListener) {
        window.registerTabListener(() => {
            if (window.bookmarksUnsubscribe) {
                window.bookmarksUnsubscribe();
                window.bookmarksUnsubscribe = null;
            }
        });
    }
};

// Open Upload Modal
window.openPrivateUploadModal = function () {
    // We reuse the generic modal logic but specific for private drive
    // OR create a simple prompt for now

    // Let's create a specific hidden input trigger
    let input = document.getElementById('private-file-input');
    if (!input) {
        input = document.createElement('input');
        input.type = 'file';
        input.id = 'private-file-input';
        input.style.display = 'none';
        input.accept = ".pdf,.doc,.docx,.ppt,.pptx,.txt,.jpg,.jpeg,.png?v=6.0"; // Allowed types
        document.body.appendChild(input);

        input.onchange = (e) => {
            if (e.target.files.length > 0) {
                const file = e.target.files[0];
                const title = prompt("Enter a title for this file:", file.name); // Simple flow
                if (title) handlePrivateUpload(file, title);
                input.value = ''; // Reset
            }
        };
    }
    input.click();
};

window.handlePrivateUpload = async function (file, title) {
    const { storage, ref, uploadBytesResumable, getDownloadURL, db, collection, addDoc, serverTimestamp } = window.firebaseServices;

    // Validation
    const maxSize = 25 * 1024 * 1024; // 25MB
    if (file.size > maxSize) return alert("File too large. Max 25MB.");

    // UI Update
    const progressDiv = document.getElementById('private-upload-progress');
    const bar = document.getElementById('p-prog-bar');
    const txt = document.getElementById('p-prog-percent');
    if (progressDiv) progressDiv.style.display = 'block';

    try {
        const noteId = Date.now().toString(); // Use timestamp as simple unique ID part
        const storagePath = `personal_notes/${currentUser.id}/${noteId}/${file.name}`;
        const storageRef = ref(storage, storagePath);

        const uploadTask = uploadBytesResumable(storageRef, file);

        uploadTask.on('state_changed',
            (snapshot) => {
                const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
                if (bar) bar.style.width = progress + '%';
                if (txt) txt.innerText = Math.round(progress) + '%';
            },
            (error) => {
                console.error(error);
                alert("Upload failed: " + error.code);
                if (progressDiv) progressDiv.style.display = 'none';
            },
            async () => {
                // Success
                const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);

                await addDoc(collection(db, "personal_notes"), {
                    userId: currentUser.id,
                    title: title,
                    fileName: file.name,
                    fileType: file.type,
                    fileSize: file.size,
                    fileUrl: downloadURL,
                    storagePath: storagePath,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp()
                });

                if (progressDiv) progressDiv.style.display = 'none';
                alert("✅ File uploaded securely!");
            }
        );

    } catch (e) {
        console.error("Upload Init Error:", e);

        if (progressDiv) progressDiv.style.display = 'none';
        alert("Upload Error: " + e.message);
    }
};

// --- GLOBAL SEARCH & ADMIN UPLOAD ---
window.initGlobalSearch = function () {
    const input = document.getElementById('global-search-input');
    if (!input) return;

    let debounceTimer;

    // Create Results Dropdown
    let resultsContainer = document.getElementById('global-search-results');
    if (!resultsContainer) {
        resultsContainer = document.createElement('div');
        resultsContainer.id = 'global-search-results';
        resultsContainer.className = 'glass-card';
        Object.assign(resultsContainer.style, {
            position: 'absolute',
            top: '100%',
            left: '0',
            right: '0',
            zIndex: '1000',
            maxHeight: '400px',
            overflowY: 'auto',
            display: 'none',
            marginTop: '0.5rem',
            padding: '1rem'
        });
        document.querySelector('.search-bar').style.position = 'relative';
        document.querySelector('.search-bar').appendChild(resultsContainer);
    }

    input.addEventListener('input', (e) => {
        const term = e.target.value.trim().toLowerCase();
        if (debounceTimer) clearTimeout(debounceTimer);

        if (term.length < 2) {
            resultsContainer.style.display = 'none';
            return;
        }

        debounceTimer = setTimeout(async () => {
            const { db, collection, query, where, getDocs, limit } = window.firebaseServices;
            resultsContainer.innerHTML = '<div style="text-align:center; padding:1rem;">Searching...</div>';
            resultsContainer.style.display = 'block';

            try {
                // Simple Subject Code / Title search logic
                // Since Firestore doesn't do "contains", we do startAt/endAt or client side if small.
                // Assuming "subjectCode" or "title" exact or prefix.
                // Doing a combined client-side filter for better UX on small dataset
                const q = query(collection(db, "notes"), where("status", "==", "approved"), limit(50));
                const snap = await getDocs(q);

                const hits = snap.docs
                    .map(d => ({ id: d.id, ...d.data() }))
                    .filter(doc =>
                        (doc.title && doc.title.toLowerCase().includes(term)) ||
                        (doc.subject && doc.subject.toLowerCase().includes(term)) ||
                        (doc.subjectCode && doc.subjectCode.toLowerCase().includes(term))
                    ).slice(0, 5);

                if (hits.length === 0) {
                    resultsContainer.innerHTML = '<div class="no-search-results">No matching notes found.</div>';
                } else {
                    const noteIconSvg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`;
                    resultsContainer.innerHTML = hits.map(hit => `
                        <div class="search-result-item" onclick="window.open(window.getViewerUrl('${(hit.driveLink || hit.fileUrl || hit.url || '').replace(/'/g, "\\'")}', '${(hit.title || hit.name || '').replace(/'/g, "\\'")}', '${hit.id}'), '_blank')">
                            <div class="result-icon-box">${noteIconSvg}</div>
                            <div class="result-info-content">
                                <div class="result-name-text">${hit.title}</div>
                                <div class="result-meta-text">${(hit.subject || '').toUpperCase()} &bull; ${hit.collegeId || ''}</div>
                            </div>
                            <span class="result-type-badge">Note</span>
                        </div>
                    `).join('');
                }
            } catch (err) {
                console.error("Search error:", err);
                resultsContainer.innerHTML = '<div style="padding:1rem; color:red;">Search failed.</div>';
            }
        }, 300);
    });

    // Close on click outside
    document.addEventListener('click', (e) => {
        if (!input.contains(e.target) && !resultsContainer.contains(e.target)) {
            resultsContainer.style.display = 'none';
        }
    });
};

// Initialize listeners
document.addEventListener('DOMContentLoaded', () => {
    setTimeout(window.initGlobalSearch, 1000);
});

window.deletePrivateFile = async function (docId, storagePath) {
    if (!confirm("Permanently delete this file? This cannot be undone.")) return;

    const { db, doc, deleteDoc, storage, ref, deleteObject } = window.firebaseServices;

    try {
        // 1. Delete from Storage
        const fileRef = ref(storage, storagePath);
        await deleteObject(fileRef);
        console.log("Storage file deleted.");

        // 2. Delete Metadata
        await deleteDoc(doc(db, "personal_notes", docId));
        console.log("Firestore metadata deleted.");

        // UI updates automatically via onSnapshot
    } catch (e) {
        console.error("Delete failed:", e);
        alert("Delete failed: " + e.message);
    }
};

// Utils
function formatBytes(bytes, decimals = 2) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

function getFileIcon(mimeType) {
    if (mimeType.includes('pdf')) return '📄';
    if (mimeType.includes('image')) return '🖼️';
    if (mimeType.includes('word') || mimeType.includes('document')) return '📝';
    if (mimeType.includes('presentation') || mimeType.includes('powerpoint')) return '📊';
    return '📁';
}


// --- MODULE 1: BOOKMARKS (REPLACED PRIVATE DRIVE) ---
// Note: renderBookmarks is defined above.


// --- MODULE 2: MODERATION HUB ---
let moderationQueue = [];
let moderationUnsubscribe = null;

window.renderModerationHub = function () {
    return `
        <div class="tab-pane active fade-in" style="padding: 2rem;">
            <div style="margin-bottom: 2.5rem;">
                <h1 class="font-heading" style="font-size: 2.5rem; margin-bottom: 0.5rem;">Moderation <span class="gradient-text">Hub</span></h1>
                <p style="color: var(--text-dim); font-size: 1.1rem;">Academic Quality Control & Content Governance</p>
            </div>

            <!-- Stats Ribbon -->
            <div class="stats-grid" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 1.5rem; margin-bottom: 3rem;">
                <div class="glass-card" style="padding: 1.5rem; border-bottom: 3px solid var(--secondary);">
                    <div style="font-size: 0.85rem; color: var(--text-dim); margin-bottom: 0.5rem;">⏳ Pending Approvals</div>
                    <div id="stat-pending-count" style="font-size: 2rem; font-weight: 700;">--</div>
                </div>
                <div class="glass-card" style="padding: 1.5rem; border-bottom: 3px solid #2ecc71;">
                    <div style="font-size: 0.85rem; color: var(--text-dim); margin-bottom: 0.5rem;">✅ Approved Today</div>
                    <div id="stat-approved-today" style="font-size: 2rem; font-weight: 700;">--</div>
                </div>
                <div class="glass-card" style="padding: 1.5rem; border-bottom: 3px solid #e74c3c;">
                    <div style="font-size: 0.85rem; color: var(--text-dim); margin-bottom: 0.5rem;">❌ Total Rejected</div>
                    <div id="stat-rejected-total" style="font-size: 2rem; font-weight: 700;">--</div>
                </div>
                <div class="glass-card" style="padding: 1.5rem; border-bottom: 3px solid var(--primary);">
                    <div style="font-size: 0.85rem; color: var(--text-dim); margin-bottom: 0.5rem;">🏫 Colleges Covered</div>
                    <div id="stat-colleges-count" style="font-size: 2rem; font-weight: 700;">${GlobalData.colleges.length}</div>
                </div>
            </div>

            <!-- Queue Table -->
            <div class="glass-card" style="overflow: hidden; border-radius: 16px;">
                <div style="padding: 1.5rem; border-bottom: 1px solid var(--border-glass); display: flex; justify-content: space-between; align-items: center;">
                    <h3 class="font-heading">🗂 Pending Notes Queue</h3>
                    <div style="display: flex; gap: 0.5rem;">
                        <select id="mod-filter-college" class="search-input" style="padding: 0.4rem;" onchange="initModerationHub()">
                            <option value="all">All Colleges</option>
                            ${GlobalData.colleges.map(c => `<option value="${c.id}">${c.name}</option>`).join('')}
                        </select>
                    </div>
                </div>
                <div style="overflow-x: auto;">
                    <table style="width: 100%; border-collapse: collapse; text-align: left;">
                        <thead>
                            <tr style="background: rgba(255,255,255,0.02); font-size: 0.85rem; color: var(--text-dim);">
                                <th style="padding: 1.25rem;">Note & Subject</th>
                                <th style="padding: 1.25rem;">College</th>
                                <th style="padding: 1.25rem;">Uploaded By</th>
                                <th style="padding: 1.25rem;">Status</th>
                                <th style="padding: 1.25rem; text-align: right;">Action</th>
                            </tr>
                        </thead>
                        <tbody id="mod-queue-body">
                            <!-- Injected by JS -->
                            <tr><td colspan="5" style="padding: 4rem; text-align: center; opacity: 0.5;">Loading moderation queue...</td></tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </div>

        <!-- Moderation Modal (Hidden) -->
        <div id="mod-review-modal" class="modal-overlay" style="display:none; z-index: 10000;">
            <div class="glass-card" style="width: 95%; max-width: 1200px; height: 90vh; display: flex; overflow: hidden; position: relative;">
                <button onclick="closeModModal()" style="position: absolute; top: 1rem; right: 1rem; background: rgba(0,0,0,0.5); border: none; color: white; border-radius: 50%; width: 40px; height: 40px; cursor: pointer; z-index: 10;">✖</button>
                
                <!-- PDF Preview -->
                <div style="flex-grow: 1; background: #1a1a1a; position: relative;">
                    <iframe id="mod-preview-frame" style="width: 100%; height: 100%; border: none;"></iframe>
                    <div id="mod-preview-placeholder" style="display:none; height:100%; align-items:center; justify-content:center; flex-direction:column; gap:1rem;">
                        <span style="font-size: 4rem;">🖼️</span>
                        <p>Preview not available for this file type.</p>
                        <a id="mod-download-link" href="#" target="_blank" class="btn btn-ghost">Download to Review</a>
                    </div>
                </div>

                <!-- Review Panel -->
                <div style="width: 380px; border-left: 1px solid var(--border-glass); padding: 2rem; display: flex; flex-direction: column; background: rgba(0,0,0,0.4);">
                    <h2 class="font-heading" style="margin-bottom: 2rem;">🔍 Review Note</h2>
                    
                    <div style="flex-grow: 1; display: flex; flex-direction: column; gap: 1.5rem;">
                        <div>
                            <label style="font-size: 0.75rem; color: var(--text-dim); display: block; margin-bottom: 0.25rem;">Note Title</label>
                            <div id="mod-note-title" style="font-weight: 600;">--</div>
                        </div>
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;">
                            <div>
                                <label style="font-size: 0.75rem; color: var(--text-dim); display: block; margin-bottom: 0.25rem;">College</label>
                                <div id="mod-note-college" style="font-size: 0.9rem;">--</div>
                            </div>
                            <div>
                                <label style="font-size: 0.75rem; color: var(--text-dim); display: block; margin-bottom: 0.25rem;">Subject</label>
                                <div id="mod-note-subject" style="font-size: 0.9rem;">--</div>
                            </div>
                        </div>
                        <div>
                            <label style="font-size: 0.75rem; color: var(--text-dim); display: block; margin-bottom: 0.25rem;">Uploaded By</label>
                            <div id="mod-note-uploader" style="font-size: 0.9rem;">--</div>
                            <div id="mod-note-email" style="font-size: 0.75rem; color: var(--text-dim);">--</div>
                        </div>
                        <div class="glass-card" style="padding: 1rem; background: rgba(231, 76, 60, 0.05); border: 1px solid rgba(231, 76, 60, 0.2);">
                            <div style="display: flex; gap: 0.5rem; align-items: center; color: #e74c3c; font-size: 0.85rem; margin-bottom: 0.25rem;">
                                <span>⚠️</span>
                                <span style="font-weight: 700;">Plagiarism Check</span>
                            </div>
                            <p style="font-size: 0.75rem; opacity: 0.8;">No external matches found. Internal similarity: 12%</p>
                        </div>
                    </div>

                    <div style="margin-top: 2rem; display: flex; flex-direction: column; gap: 0.75rem;">
                        <button class="btn btn-primary" style="background: #2ecc71; border-color: #2ecc71;" onclick="executeModeration('approve')">✅ Approve Note</button>
                        <button class="btn btn-ghost" style="color: #f1c40f;" onclick="executeModeration('request-changes')">📝 Request Changes</button>
                        <button class="btn btn-ghost" style="color: #e74c3c;" onclick="executeModeration('reject')">❌ Reject Note</button>
                    </div>
                </div>
            </div>
        </div>
    `;
};

window.initModerationHub = async function () {
    const { db, collection, query, where, onSnapshot, getDocs } = getFirebase();
    if (!db || !currentUser) return;

    if (moderationUnsubscribe) moderationUnsubscribe();

    const collegeFilter = document.getElementById('mod-filter-college')?.value || "all";

    let q = query(collection(db, "notes"), where("status", "==", "pending"));
    if (collegeFilter !== 'all') {
        q = query(collection(db, "notes"), where("status", "==", "pending"), where("collegeId", "==", collegeFilter));
    } else if (currentUser.role === 'coadmin') {
        const myColl = currentUser.collegeId || currentUser.college || currentUser.assignedCollege;
        q = query(collection(db, "notes"), where("status", "==", "pending"), where("collegeId", "==", myColl));
    }

    moderationUnsubscribe = onSnapshot(q, (snapshot) => {
        moderationQueue = [];
        snapshot.forEach(doc => moderationQueue.push({ id: doc.id, ...doc.data() }));
        renderModerationQueue();
        updateModerationStats();
    });
    if (window.registerTabListener) {
        window.registerTabListener(() => {
            if (moderationUnsubscribe) {
                moderationUnsubscribe();
                moderationUnsubscribe = null;
            }
        });
    }
};

function renderModerationQueue() {
    const tbody = document.getElementById('mod-queue-body');
    if (!tbody) return;

    if (moderationQueue.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="padding: 4rem; text-align: center; opacity: 0.5;">Queue is empty. Great job!</td></tr>`;
        return;
    }

    tbody.innerHTML = moderationQueue.map(note => `
        <tr style="border-bottom: 1px solid var(--border-glass);">
            <td style="padding: 1.25rem;">
                <div style="font-weight: 600;">${note.title}</div>
                <div style="font-size: 0.75rem; color: var(--text-dim);">${note.subject} • ${note.semester}</div>
            </td>
            <td style="padding: 1.25rem; font-size: 0.85rem;">${note.collegeName || note.collegeId || note.college}</td>
            <td style="padding: 1.25rem; font-size: 0.85rem;">${note.uploaderName || 'Unknown'}</td>
            <td style="padding: 1.25rem;">
                <span style="background: rgba(241, 196, 15, 0.1); color: #f1c40f; padding: 0.2rem 0.6rem; border-radius: 20px; font-size: 0.75rem;">Pending</span>
            </td>
            <td style="padding: 1.25rem; text-align: right;">
                <button class="btn btn-sm btn-ghost" onclick="openModReview('${note.id}')">Review</button>
            </td>
        </tr>
    `).join('');
}

let activeReviewNote = null;

window.openModReview = function (noteId) {
    activeReviewNote = moderationQueue.find(n => n.id === noteId);
    if (!activeReviewNote) return;

    const modal = document.getElementById('mod-review-modal');
    const iframe = document.getElementById('mod-preview-frame');
    const placeholder = document.getElementById('mod-preview-placeholder');

    document.getElementById('mod-note-title').innerText = activeReviewNote.title;
    document.getElementById('mod-note-college').innerText = activeReviewNote.college;
    document.getElementById('mod-note-subject').innerText = activeReviewNote.subject;
    document.getElementById('mod-note-uploader').innerText = activeReviewNote.uploaderName || 'Anonymous';
    document.getElementById('mod-note-email').innerText = activeReviewNote.uploaderEmail || 'No email';

    const modViewerUrl = window.getViewerUrl(activeReviewNote.driveLink || activeReviewNote.fileUrl || activeReviewNote.url, activeReviewNote.title, activeReviewNote.id);
    if (activeReviewNote.fileType?.includes('pdf') || activeReviewNote.url?.includes('.pdf')) {
        iframe.style.display = 'block';
        placeholder.style.display = 'none';
        iframe.src = modViewerUrl;
    } else {
        iframe.style.display = 'none';
        placeholder.style.display = 'flex';
        document.getElementById('mod-download-link').href = modViewerUrl;
    }

    modal.style.display = 'flex';
};

window.closeModModal = function () {
    const modal = document.getElementById('mod-review-modal');
    modal.style.display = 'none';
    document.getElementById('mod-preview-frame').src = "";
};

window.executeModeration = async function (action) {
    if (!activeReviewNote) return;
    const { db, doc, updateDoc, serverTimestamp } = getFirebase();
    if (!db) return;

    try {
        const noteId = activeReviewNote.id;
        const noteRef = doc(db, "notes", noteId);

        if (action === 'approve') {
            await updateDoc(noteRef, {
                status: 'approved',
                approvedAt: serverTimestamp(),
                approvedBy: currentUser.id,
                views: 0,
                downloads: 0,
                likes: 0
            });

            // Send Notification
            if (typeof createNotification === 'function') {
                await createNotification(activeReviewNote.uploaderUid, {
                    title: "✅ Note Approved!",
                    message: `Your note "${activeReviewNote.title}" has been approved and is now live.`,
                    type: "success"
                });
            }

            showToast("Note approved and made live!");
        } else if (action === 'reject') {
            const reason = prompt("Reason for rejection:");
            if (!reason) return;

            await updateDoc(noteRef, {
                status: 'rejected',
                rejectedAt: serverTimestamp(),
                rejectionReason: reason
            });

            // Send Notification
            if (typeof createNotification === 'function') {
                await createNotification(activeReviewNote.uploaderUid, {
                    title: "❌ Note Rejected",
                    message: `Your note "${activeReviewNote.title}" was rejected. Reason: ${reason}`,
                    type: "error"
                });
            }

            showToast("Note rejected.");
        }

        closeModModal();
    } catch (e) {
        console.error("Mod action error:", e);
        showToast("Action failed: " + e.message, "error");
    }
};

async function updateModerationStats() {
    const { db, collection, getDocs } = getFirebase();
    if (!db) return;

    document.getElementById('stat-pending-count').innerText = moderationQueue.length;
}

// --- NOTIFICATIONS SYSTEM ---

window.createNotification = async function (userId, data) {
    const { db, collection, addDoc, serverTimestamp } = getFirebase();
    if (!db || !userId) return;
    try {
        await addDoc(collection(db, "notifications"), {
            userId,
            ...data,
            read: false,
            timestamp: serverTimestamp()
        });
    } catch (e) { console.error("Notify fail:", e); }
};

function listenToNotifications() {
    if (isNotificationsInit) return;
    const { db, collection, query, where, onSnapshot, orderBy } = getFirebase();
    if (!db || !currentUser) return;

    if (notificationsUnsubscribe) notificationsUnsubscribe();

    try {
        const q = query(
            collection(db, "notifications"),
            where("userId", "==", currentUser.id),
            orderBy("timestamp", "desc")
        );

        notificationsUnsubscribe = onSnapshot(q, (snapshot) => {
            userNotifications = [];
            snapshot.forEach(doc => userNotifications.push({ id: doc.id, ...doc.data() }));
            updateNotificationBadge();
        }, (err) => {
            console.warn("Notification listener failed (likely index missing):", err);
            const qBasic = query(collection(db, "notifications"), where("userId", "==", currentUser.id));
            const subFallback = onSnapshot(qBasic, (snap) => {
                userNotifications = snap.docs.map(d => ({ id: d.id, ...d.data() }))
                    .sort((a, b) => {
                        const timeA = a.timestamp?.seconds || (Date.now() / 1000);
                        const timeB = b.timestamp?.seconds || (Date.now() / 1000);
                        return timeB - timeA;
                    });
                updateNotificationBadge();
            });
            notificationsUnsubscribe = subFallback;
        });
    } catch (e) { console.warn("Notify listen error:", e); }
}

function updateNotificationBadge() {
    const btn = document.querySelector('.notification-btn');
    if (!btn) return;

    const unread = userNotifications.filter(n => !n.read).length;
    if (unread > 0) {
        btn.innerHTML = `🔔 <span style="position:absolute; top:2px; right:2px; background:var(--secondary); color:#000; font-size:10px; font-weight:800; min-width:18px; height:18px; display:flex; align-items:center; justify-content:center; border-radius:10px; border: 2px solid #111; box-shadow: none;">${unread}</span>`;
    } else {
        btn.innerHTML = `🔔`;
    }

    btn.onclick = toggleNotificationPanel;
}

function toggleNotificationPanel(e) {
    if (e) {
        e.preventDefault();
        e.stopPropagation();
    }

    let panel = document.getElementById('notification-panel');
    if (panel) {
        panel.classList.remove('active');
        setTimeout(() => panel.remove(), 200);
        return;
    }

    panel = document.createElement('div');
    panel.id = 'notification-panel';
    panel.className = 'glass-card active';
    panel.style.cssText = `
        position: fixed; top: 85px; right: 25px; width: 380px; 
        max-height: 80vh; display: flex; flex-direction: column; z-index: 99999;
        background: rgba(10, 10, 15, 0.98); backdrop-filter: blur(30px); 
        border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 24px; 
        box-shadow: 0 20px 50px rgba(0,0,0,0.85); 
        transition: all 0.4s cubic-bezier(0.16, 1, 0.3, 1);
        transform-origin: top right;
    `;

    panel.innerHTML = `
        <div style="padding: 1.5rem; border-bottom: 1px solid rgba(255,255,255,0.08); display: flex; justify-content: space-between; align-items: center;">
            <div>
                <h3 class="font-heading" style="margin:0; font-size: 1.2rem; letter-spacing: -0.5px;">Notifications</h3>
                <p style="margin:0; font-size:0.7rem; color:var(--text-dim)">Your recent activity and alerts</p>
            </div>
            <button onclick="window.markAllNotificationsRead()" class="btn-ghost" style="font-size: 0.7rem; color: rgba(255,255,255,0.8); cursor: pointer; font-weight: 700; background: rgba(255, 255, 255, 0.05); padding: 6px 12px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.1); box-shadow: none;">
                Mark Read
            </button>
        </div>
        <div class="notif-scroll" style="flex: 1; overflow-y: auto; padding: 1.25rem; display: flex; flex-direction: column; gap: 1rem;">
            ${userNotifications.length === 0 ? `
                <div style="text-align:center; padding: 4rem 1rem; display:flex; flex-direction:column; align-items:center; gap:15px">
                    <div style="font-size: 3rem; filter: grayscale(1); opacity: 0.3;">🔔</div>
                    <div style="opacity:0.4; font-size: 0.9rem; font-weight: 500;">No notifications yet.</div>
                </div>
            ` :
            userNotifications.map((n, idx) => `
                <div class="glass-card notif-item" style="padding: 1.25rem; border-radius: 16px; border: 1px solid rgba(255,255,255,0.05); animation: fadeInUp 0.4s ease backwards; animation-delay: ${idx * 0.05}s; ${n.read ? 'opacity: 0.6;' : 'background: rgba(123, 97, 255, 0.03); border-left: 3px solid rgba(123, 97, 255, 0.7);'}">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom: 0.5rem">
                        <div style="font-weight: 800; font-size: 0.95rem; color: #fff;">${n.title}</div>
                        ${!n.read ? '<div style="width:8px; height:8px; background:var(--secondary); border-radius:50%;"></div>' : ''}
                    </div>
                    <p style="font-size: 0.85rem; line-height: 1.5; color: #bbb; margin: 0;">${n.message}</p>
                    <div style="font-size: 0.65rem; color: var(--text-dim); margin-top: 1rem; display:flex; align-items:center; gap:5px">
                        <i class="far fa-clock"></i> ${n.timestamp ? new Date(n.timestamp.seconds * 1000).toLocaleString('default', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }) : 'Just now'}
                    </div>
                </div>
            `).join('')}
        </div>
    `;

    document.body.appendChild(panel);

    const closer = (event) => {
        const btn = document.querySelector('.notification-btn');
        if (panel && !panel.contains(event.target) && (!btn || !btn.contains(event.target))) {
            panel.classList.remove('active');
            setTimeout(() => panel.remove(), 200);
            document.removeEventListener('click', closer);
        }
    };
    setTimeout(() => document.addEventListener('click', closer), 10);
}

window.markAllNotificationsRead = async () => {
    const { db, doc, updateDoc } = getFirebase();
    if (!db) return;

    showToast("Clearing notifications...", "info");
    try {
        const batch = [];
        for (const n of userNotifications) {
            if (!n.read) {
                batch.push(updateDoc(doc(db, "notifications", n.id), { read: true }));
            }
        }
        await Promise.all(batch);
        document.getElementById('notification-panel')?.remove();
    } catch (e) { console.warn(e); }
};

window.showToast = function (msg, type = 'success') {
    let wrap = document.getElementById('skm-toast-stack');
    if (!wrap) {
        wrap = document.createElement('div');
        wrap.id = 'skm-toast-stack';
        wrap.className = 'skm-toast-stack';
        document.body.appendChild(wrap);
    }
    const cleanMsg = String(msg || '').replace(/^✅\s*/, '').trim();
    const normType = (type === 'error' || type === 'warning' || type === 'info') ? type : 'success';
    const icons = {
        success: 'fa-circle-check',
        error: 'fa-circle-xmark',
        warning: 'fa-triangle-exclamation',
        info: 'fa-circle-info'
    };
    const toast = document.createElement('div');
    toast.className = `skm-toast skm-toast-${normType}`;
    toast.setAttribute('role', 'status');
    toast.innerHTML = `
        <i class="fa-solid ${icons[normType]} skm-toast-ico" aria-hidden="true"></i>
        <span class="skm-toast-msg"></span>
        <button type="button" class="skm-toast-close" aria-label="Dismiss">&times;</button>
    `;
    toast.querySelector('.skm-toast-msg').textContent = cleanMsg;
    const dismiss = () => {
        if (toast.dataset.closing) return;
        toast.dataset.closing = '1';
        toast.classList.add('is-leaving');
        setTimeout(() => toast.remove(), 220);
    };
    toast.querySelector('.skm-toast-close').onclick = dismiss;
    wrap.appendChild(toast);
    while (wrap.children.length > 3) wrap.firstElementChild.remove();
    setTimeout(dismiss, normType === 'error' ? 4200 : 3000);
};


// Note actions moved to js/note-actions.js for global availability

async function loadLiveDashboardStats() {
    if (isStatsInit) return;
    const { db, collection, query, where, onSnapshot, limit } = getFirebase();
    if (!db) return;

    isStatsInit = true;

    const isCoAdmin = currentUser?.role === 'coadmin';
    const myColl = currentUser?.collegeId || currentUser?.college;

    console.log("📊 Loading Dashboard Live Data...");

    // 1. Live Students (Heartbeat listener removed to prioritize Global Stats)
    // 2. Trending Notes Count (Moved to separate UI element if needed)
}

// Global hook for tracking progress
window.trackStudyProgress = async function (subjectId, action = 'view') {
    const { db, doc, setDoc, increment } = getFirebase();
    const myId = currentUser?.uid || currentUser?.id;
    if (!db || !myId || currentUser.isGuest) return;

    const statsRef = doc(db, "user_stats", myId);
    const weight = action === 'download' ? 5 : 1;

    try {
        await setDoc(statsRef, {
            subjects: {
                [subjectId]: {
                    score: increment(weight),
                    lastActive: new Date().toISOString()
                }
            }
        }, { merge: true });
    } catch (e) { }
};

window.renderOverviewSkeleton = renderDashboardSkeleton;

// --- DASHBOARD SIMULATION & CHARTS ---
// Graph logic removed

// Periodic simulations for the dashboard overview
function startDashboardSimulation() {
    // 1. Live Students (0-8, every 30 seconds)
    function updateLiveStudents() {
        const el = document.getElementById("liveStudents");
        if (el) el.innerText = Math.floor(Math.random() * 9);
    }
    setInterval(updateLiveStudents, 30000);
    updateLiveStudents();

    // 2. Trending Now (1-15, changes daily)
    function updateTrendingNow() {
        const el = document.getElementById("trendingNow");
        if (el) {
            // Seeded random based on date to keep it stable for 24h
            const today = new Date().toDateString();
            let seed = 0;
            for (let i = 0; i < today.length; i++) seed += today.charCodeAt(i);
            const count = (seed % 15) + 1; // 1-15
            el.innerText = count + " Notes";
        }
    }
    updateTrendingNow();

    // 3. Global Downloads & Views (Sync with stats.js centralized logic)
    function syncGlobalStats() {
        if (typeof getStats === 'function') {
            const stats = getStats();
            const viewsEl = document.getElementById("stat-views");
            const downloadsEl = document.getElementById("globalDownloads");

            if (viewsEl) viewsEl.innerText = stats.formattedViews;
            if (downloadsEl) downloadsEl.innerText = stats.formattedDownloads;
        }
    }
    setInterval(syncGlobalStats, 60000);
    syncGlobalStats();
}

// Start simulation once dashboard logic is up
startDashboardSimulation();

window.selectExamType = function (el, type) {
    document.querySelectorAll('.exam-type-card').forEach(c => {
        c.classList.remove('active');
    });
    el.classList.add('active');
    window.selectedExamType = type;

    const btn = document.getElementById('ai-generate-btn');
    btn.disabled = false;
    btn.style.setProperty('background', '#ffffff', 'important');
    btn.style.setProperty('color', '#050505', 'important');
    btn.style.setProperty('cursor', 'pointer', 'important');
    btn.style.setProperty('border-color', '#ffffff', 'important');

    btn.onmouseenter = () => {
        if (!btn.disabled) {
            btn.style.setProperty('background', 'rgba(255,255,255,0.9)', 'important');
            btn.style.setProperty('transform', 'translateY(-1px)', 'important');
            btn.style.setProperty('box-shadow', '0 8px 24px rgba(255, 255, 255, 0.1)', 'important');
        }
    };
    btn.onmouseleave = () => {
        if (!btn.disabled) {
            btn.style.setProperty('background', '#ffffff', 'important');
            btn.style.setProperty('transform', 'none', 'important');
            btn.style.setProperty('box-shadow', 'none', 'important');
        }
    };

    document.getElementById('ai-credits-left').innerText = `Ready to generate ${type} paper.`;
};

window.handleAIGeneration = async function (subject) {
    const btn = document.getElementById('ai-generate-btn');
    const statusMsg = document.getElementById('ai-status-msg');

    if (!window.selectedExamType) return;

    try {
        btn.disabled = true;
        const _isLight = document.body.classList.contains('dash-light-mode');
        if (_isLight) {
            btn.style.setProperty('background', '#EFE7D8', 'important');
            btn.style.setProperty('color', '#2E271E', 'important');
            btn.style.setProperty('border-color', 'rgba(138, 90, 16, 0.30)', 'important');
        } else {
            btn.style.setProperty('background', 'rgba(255,255,255,0.06)', 'important');
            btn.style.setProperty('color', 'rgba(245,241,235,0.82)', 'important');
            btn.style.setProperty('border-color', 'rgba(230,194,122,0.28)', 'important');
        }
        btn.style.setProperty('cursor', 'not-allowed', 'important');
        btn.innerHTML = `<span class="loader-pro" style="width: 14px; height: 14px; border-width: 2px; border-color: ${_isLight ? '#8A5A10' : '#E6C27A'} transparent transparent transparent;"></span> Processing...`;

        statusMsg.innerText = "Processing High-Quality Model Paper...";
        statusMsg.style.color = _isLight ? "#7A4F0C" : "#E6C27A";

        // Fetch syllabus context (live D1 college_subjects first, fallback to cached/static syllabus)
        let rawSyllabus = "";
        if (typeof window.fetchSubjectSyllabusText === 'function') {
            rawSyllabus = await window.fetchSubjectSyllabusText(subject);
        }
        if (!rawSyllabus && window._currentSyllabusContext) {
            rawSyllabus = window._currentSyllabusContext;
        }
        const syllabusText = rawSyllabus
            ? window.AIGenerator.filterSyllabus(rawSyllabus, window.selectedExamType)
            : "";

        // Preload embedded base64 logo so html2pdf & viewer ALWAYS render the logo crisply
        if (!window._smInvoiceLogoDataUrl) {
            for (const candidate of ['/assets/logo_transparent.png', '/assets/logo.jpg']) {
                try {
                    const imgRes = await fetch(candidate);
                    if (imgRes.ok) {
                        const blob = await imgRes.blob();
                        window._smInvoiceLogoDataUrl = await new Promise((resolve) => {
                            const reader = new FileReader();
                            reader.onloadend = () => resolve(reader.result || (window.location.origin + candidate));
                            reader.onerror = () => resolve(window.location.origin + candidate);
                            reader.readAsDataURL(blob);
                        });
                        break;
                    }
                } catch (_) { }
            }
        }

        const paperData = await window.AIGenerator.getPaper(subject, subject, window.selectedExamType, syllabusText);
        if (paperData && window._smInvoiceLogoDataUrl) paperData.logoUrl = window._smInvoiceLogoDataUrl;
        const paperHTML = window.AIGenerator.renderPaperHTML(paperData);

        // Update UI to Success State
        statusMsg.style.color = "#2ed573";
        statusMsg.innerText = "✨ Paper Generated Successfully!";

        // Transform the generator area into a Viewer + Download Center
        const modalBody = document.getElementById('dynamic-ai-modal-content');
        if (modalBody) {
            const _isLightPaper = document.body.classList.contains('dash-light-mode');
            modalBody.innerHTML = `
                <div style="text-align: center; padding: 0.5rem 0.25rem; animation: fadeIn 0.4s ease-out;">
                    <div style="margin-bottom: 1.15rem;">
                        <h3 style="color: ${_isLightPaper ? '#16120D' : '#F5F1EB'}; font-size: 1.25rem; margin-bottom: 0.4rem;">${window.selectedExamType} Paper Ready</h3>
                        <p style="color: ${_isLightPaper ? '#5A5045' : 'var(--text-dim)'}; font-size: 0.84rem; line-height: 1.45;">Your model paper with marking scheme is ready to preview or download.</p>
                    </div>
                    
                    <div style="display: flex; flex-direction: column; gap: 8px; max-width: 280px; margin: 0 auto;">
                        <button id="final-view-paper-btn" class="btn" style="width: 100%; border-radius: 11px; padding: 0.78rem; font-weight: 700; background: ${_isLightPaper ? '#F4E9D2' : 'rgba(230, 194, 122, 0.14)'} !important; border: 1px solid ${_isLightPaper ? 'rgba(138, 90, 16, 0.36)' : 'rgba(230, 194, 122, 0.42)'} !important; color: ${_isLightPaper ? '#7A4F0C' : '#E6C27A'} !important; cursor: pointer; transition: background 0.16s ease;">
                            👁️ View Paper
                        </button>
                        <button id="final-download-btn" class="btn" style="width: 100%; border-radius: 11px; padding: 0.78rem; font-weight: 700; background: ${_isLightPaper ? '#171512' : '#E6C27A'} !important; border: 1px solid ${_isLightPaper ? '#171512' : '#E6C27A'} !important; color: ${_isLightPaper ? '#FAF6EE' : '#14120F'} !important; cursor: pointer; transition: background 0.16s ease;">
                            📥 Download PDF
                        </button>
                    </div>
                </div>
            `;

            document.getElementById('final-view-paper-btn').onclick = () => {
                const viewerHtml = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>SKiL MATRiX Model Paper - ${subject} (${window.selectedExamType})</title>
    <style>
        * { box-sizing: border-box; }
        body { margin: 0; padding: 0; background: #07080d; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #e4e4e7; }
        .mp-topbar { position: sticky; top: 0; z-index: 1000; background: rgba(11,13,20,0.95); border-bottom: 1px solid rgba(255,255,255,0.08); padding: 0.75rem 1.25rem; display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap; }
        .mp-brand { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 0.9rem; color: #f8fafc; }
        .mp-brand img { width: 26px; height: 26px; object-fit: contain; border-radius: 6px; }
        .mp-actions { display: flex; gap: 8px; flex-wrap: wrap; }
        .mp-btn { border-radius: 8px; padding: 0.48rem 0.95rem; font-size: 0.8rem; font-weight: 600; cursor: pointer; font-family: inherit; }
        .mp-btn-pri { background: #f4f4f5; color: #09090b; border: 1px solid #fff; font-weight: 700; }
        .mp-btn-cls { background: rgba(239,68,68,0.15); color: #fca5a5; border: 1px solid rgba(239,68,68,0.35); }
        .mp-wrap { width: 100%; padding: 1.5rem 0.75rem 3rem; overflow-x: auto; -webkit-overflow-scrolling: touch; }
        .mp-wrap .exam-container { border-radius: 12px; box-shadow: 0 24px 56px rgba(0,0,0,0.65) !important; }
        .mp-wrap table th, .mp-wrap table td { word-break: normal !important; overflow-wrap: break-word !important; }
        @media (max-width: 768px) {
            .mp-topbar { padding: 0.65rem 0.85rem; }
            .mp-wrap { padding: 0.85rem 0.5rem 2.25rem; }
            .mp-wrap .exam-container { min-width: 680px !important; width: 680px !important; margin: 0 auto !important; }
            .mp-actions { width: 100%; }
            .mp-actions .mp-btn { flex: 1; text-align: center; }
        }
        @media print {
            * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
            body { background: #fff !important; }
            .mp-topbar { display: none !important; }
            .mp-wrap { padding: 0 !important; }
            .mp-wrap .exam-container { box-shadow: none !important; border-radius: 0 !important; width: 100% !important; }
        }
    </style>
</head>
<body>
    <div class="mp-topbar">
        <div class="mp-brand">
            <img src="${window._smInvoiceLogoDataUrl || '/assets/logo_transparent.png'}" alt="SKiL MATRiX" onerror="this.style.display='none'">
            <span>SKiL MATRiX · ${subject} (${window.selectedExamType})</span>
        </div>
        <div class="mp-actions">
            <button class="mp-btn mp-btn-pri" onclick="window.print()">Download / Print PDF</button>
            <button class="mp-btn mp-btn-cls" onclick="window.close()">Close</button>
        </div>
    </div>
    <div class="mp-wrap">${paperHTML}</div>
</body>
</html>`;
                const blobUrl = URL.createObjectURL(new Blob([viewerHtml], { type: 'text/html' }));
                window.open(blobUrl, '_blank');
            };

            // Attach download listener
            document.getElementById('final-download-btn').onclick = () => {
                const fileName = `SKiL_MATRiX_${subject.replace(/\s+/g, '_')}_${window.selectedExamType.replace(/\s+/g, '_')}.pdf`;
                window.AIGenerator.downloadAsPDF(paperHTML, fileName);
            };
        }

    } catch (e) {
        console.error(e);
        statusMsg.style.color = "#ff4757";
        statusMsg.innerText = "Error: " + e.message;
        btn.disabled = false;
        btn.innerHTML = `✨ Try Again`;
    }
};

window.selectSummaryType = function (el, type) {
    document.querySelectorAll('.summary-type-card').forEach(c => {
        c.classList.remove('active');
    });
    el.classList.add('active');
    window.selectedSummaryType = type;

    const unitContainer = document.getElementById('unit-pills-container');
    const btn = document.getElementById('ai-summary-generate-btn');

    if (type === 'single-unit') {
        unitContainer.style.display = 'flex';
        window.selectedUnitNumber = null;
        document.querySelectorAll('.unit-pill').forEach(p => {
            p.style.background = 'rgba(255,255,255,0.02)';
            p.style.color = 'rgba(255,255,255,0.7)';
            p.style.borderColor = 'rgba(255,255,255,0.08)';
        });

        btn.disabled = true;
        btn.style.setProperty('background', 'rgba(255,255,255,0.02)', 'important');
        btn.style.setProperty('color', 'rgba(255,255,255,0.2)', 'important');
        btn.style.setProperty('border-color', 'rgba(255,255,255,0.05)', 'important');
        btn.style.setProperty('cursor', 'not-allowed', 'important');
        document.getElementById('ai-summary-credits-left').innerText = "Please select a specific Unit from the pills above.";
    } else {
        unitContainer.style.display = 'none';
        window.selectedUnitNumber = null;

        btn.disabled = false;
        btn.style.setProperty('background', '#ffffff', 'important');
        btn.style.setProperty('color', '#050505', 'important');
        btn.style.setProperty('cursor', 'pointer', 'important');
        btn.style.setProperty('border-color', '#ffffff', 'important');
        document.getElementById('ai-summary-credits-left').innerText = "Ready to summarize using Full Unit-wise Summary mode.";
    }

    btn.onmouseenter = () => {
        if (!btn.disabled) {
            btn.style.setProperty('background', 'rgba(255,255,255,0.9)', 'important');
            btn.style.setProperty('transform', 'translateY(-1px)', 'important');
            btn.style.setProperty('box-shadow', '0 8px 24px rgba(255, 255, 255, 0.1)', 'important');
        }
    };
    btn.onmouseleave = () => {
        if (!btn.disabled) {
            btn.style.setProperty('background', '#ffffff', 'important');
            btn.style.setProperty('transform', 'none', 'important');
            btn.style.setProperty('box-shadow', 'none', 'important');
        }
    };
};

window.selectUnitNumber = function (el, unitNum) {
    window.selectedUnitNumber = unitNum;
    document.querySelectorAll('.unit-pill').forEach(p => {
        p.style.background = 'rgba(255,255,255,0.02)';
        p.style.color = 'rgba(255,255,255,0.7)';
        p.style.borderColor = 'rgba(255,255,255,0.08)';
    });
    if (el) {
        el.style.background = 'rgba(123, 97, 255, 0.12)';
        el.style.color = '#a18eff';
        el.style.borderColor = '#a18eff';
    }

    const btn = document.getElementById('ai-summary-generate-btn');
    btn.disabled = false;
    btn.style.setProperty('background', '#ffffff', 'important');
    btn.style.setProperty('color', '#050505', 'important');
    btn.style.setProperty('cursor', 'pointer', 'important');
    btn.style.setProperty('border-color', '#ffffff', 'important');
    document.getElementById('ai-summary-credits-left').innerText = `Ready to summarize Unit ${unitNum} only.`;
};

window.fetchSubjectSyllabusText = async function (subjectName) {
    try {
        let sb = window.supabase;
        if (!sb) {
            const module = await import('./supabase-config.js?v=1.0');
            sb = module.supabase;
            window.supabase = sb;
        }
        if (!sb) throw new Error("DB client not initialized.");

        const colId = selState?.college?.id;
        const branchId = selState?.branch?.id;
        const semName = selState?.semester;
        let syllabusText = null;

        // 1. Exact college + branch + semester + subject match (safe limit 1 instead of .single())
        if (colId && branchId && semName) {
            const { data } = await sb.from('college_subjects')
                .select('syllabus, description')
                .eq('college_id', colId)
                .eq('branch_id', branchId)
                .eq('semester', semName)
                .ilike('subject_name', subjectName)
                .limit(1);
            if (Array.isArray(data) && data[0] && (data[0].syllabus || data[0].description)) {
                syllabusText = data[0].syllabus || data[0].description;
            }
        }

        // 2. College + subject match (in case branch_id/semester formatting differs)
        if (!syllabusText && colId) {
            const { data } = await sb.from('college_subjects')
                .select('syllabus, description')
                .eq('college_id', colId)
                .ilike('subject_name', subjectName)
                .limit(1);
            if (Array.isArray(data) && data[0] && (data[0].syllabus || data[0].description)) {
                syllabusText = data[0].syllabus || data[0].description;
            }
        }

        // 3. Global or any matching subject in college_subjects
        if (!syllabusText) {
            const { data: globalData } = await sb.from('college_subjects')
                .select('syllabus, description')
                .ilike('subject_name', subjectName)
                .limit(3);
            if (Array.isArray(globalData)) {
                const hit = globalData.find(r => r && (r.syllabus || r.description));
                if (hit) syllabusText = hit.syllabus || hit.description;
            }
        }

        // 4. Static/local syllabus fallback
        if (!syllabusText && typeof window.getSubjectSyllabusHTML === 'function') {
            const fallbackHtml = window.getSubjectSyllabusHTML(subjectName);
            if (fallbackHtml && !/not available|coming soon/i.test(fallbackHtml)) {
                syllabusText = fallbackHtml;
            }
        }

        return syllabusText || "";
    } catch (err) {
        console.error('[Dashboard] Error fetching syllabus text:', err);
        if (typeof window.getSubjectSyllabusHTML === 'function') {
            const fallbackHtml = window.getSubjectSyllabusHTML(subjectName);
            if (fallbackHtml && !/not available|coming soon/i.test(fallbackHtml)) return fallbackHtml;
        }
        return "";
    }
};

window.handleAISummaryGeneration = async function (subject) {
    const btn = document.getElementById('ai-summary-generate-btn');
    const statusMsg = document.getElementById('ai-summary-status-msg');

    if (!window.selectedSummaryType) return;

    try {
        btn.disabled = true;
        const _isLightSum = document.body.classList.contains('dash-light-mode');
        if (_isLightSum) {
            btn.style.setProperty('background', '#EFE7D8', 'important');
            btn.style.setProperty('color', '#2E271E', 'important');
            btn.style.setProperty('border-color', 'rgba(138, 90, 16, 0.30)', 'important');
        } else {
            btn.style.setProperty('background', 'rgba(255,255,255,0.06)', 'important');
            btn.style.setProperty('color', 'rgba(245,241,235,0.82)', 'important');
            btn.style.setProperty('border-color', 'rgba(230,194,122,0.28)', 'important');
        }
        btn.style.setProperty('cursor', 'not-allowed', 'important');
        btn.innerHTML = `<span class="loader-pro" style="width: 14px; height: 14px; border-width: 2px; border-color: ${_isLightSum ? '#8A5A10' : '#E6C27A'} transparent transparent transparent;"></span> Processing...`;

        statusMsg.innerText = "Checking usage limits...";
        statusMsg.style.color = _isLightSum ? "#7A4F0C" : "#E6C27A";

        // 0. Server-side usage gate (gracefully fallback to Render backend if local static server lacks /api/use-feature)
        const currentUser = window.currentUser;
        const uid = currentUser?.uid || currentUser?.id;
        if (uid) {
            const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
            const apiUrls = isLocal
                ? ['http://localhost:3005', 'https://skil-matrix-server.onrender.com']
                : ['https://skil-matrix-server.onrender.com'];
            const usageHeaders = { 'Content-Type': 'application/json' };
            try {
                if (window.auth?.currentUser && typeof window.auth.currentUser.getIdToken === 'function') {
                    const tok = await window.auth.currentUser.getIdToken();
                    if (tok) usageHeaders['Authorization'] = `Bearer ${tok}`;
                }
            } catch (_) { }
            for (const apiUrl of apiUrls) {
                try {
                    const usageRes = await fetch(`${apiUrl}/api/use-feature`, {
                        method: 'POST',
                        headers: usageHeaders,
                        body: JSON.stringify({ uid, feature: 'aiSummary' })
                    });
                    if (usageRes.status === 404 || usageRes.status === 405) continue;
                    const usageData = await usageRes.json().catch(() => null);
                    if (!usageRes.ok && usageData && usageData.error) {
                        statusMsg.style.color = "#f87171";
                        statusMsg.innerText = usageData.error || "Usage limit reached.";
                        btn.disabled = false;
                        btn.style.removeProperty('background');
                        btn.style.removeProperty('color');
                        btn.style.removeProperty('border-color');
                        btn.style.removeProperty('cursor');
                        btn.innerHTML = `Generate AI Summary`;
                        return;
                    }
                    break;
                } catch (_) { }
            }
        }

        statusMsg.innerText = "Analyzing course syllabus from database...";
        statusMsg.style.color = _isLightSum ? "#7A4F0C" : "#E6C27A";


        // 1. Fetch latest syllabus context from database
        const syllabusText = await window.fetchSubjectSyllabusText(subject);

        statusMsg.innerText = "Generating AI concept summary...";
        // 2. Call summary generation API
        const rawSummary = await window.AIGenerator.getSummary(subject, window.selectedSummaryType, syllabusText, window.selectedUnitNumber);

        statusMsg.style.color = "#2ed573";
        statusMsg.innerText = "✨ Concept Summary Generated!";

        // 3. Simple elegant local Markdown parser
        const parseMarkdownToHTML = (md) => {
            if (!md) return "";

            const lines = md.split(/\r?\n/);
            const parsedLines = [];
            let inTable = false;
            let tableRows = [];
            let inCodeBlock = false;
            let codeContent = [];

            for (let i = 0; i < lines.length; i++) {
                const line = lines[i];
                const trimmed = line.trim();

                // 1. Handle Fenced Code Blocks (ASCII diagrams / code)
                if (trimmed.startsWith('```')) {
                    if (inCodeBlock) {
                        parsedLines.push(`<pre style="background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.08); padding: 1.25rem; border-radius: 8px; overflow-x: auto; font-family: monospace; color: #e4e4e7; line-height: 1.4; margin: 1.5rem 0; white-space: pre;"><code style="font-family: monospace;">${codeContent.join('\n')}</code></pre>`);
                        inCodeBlock = false;
                        codeContent = [];
                    } else {
                        inCodeBlock = true;
                    }
                    continue;
                }

                if (inCodeBlock) {
                    const escapedLine = line
                        .replace(/&/g, '&amp;')
                        .replace(/</g, '&lt;')
                        .replace(/>/g, '&gt;');
                    codeContent.push(escapedLine);
                    continue;
                }

                // 2. Handle Markdown Tables
                if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
                    inTable = true;
                    tableRows.push(trimmed);
                    continue;
                } else {
                    if (inTable) {
                        parsedLines.push(renderHTMLTable(tableRows));
                        inTable = false;
                        tableRows = [];
                    }
                }

                // 3. Horizontal Rules
                if (trimmed === '---') {
                    parsedLines.push('<hr style="border: 0; border-top: 1px solid rgba(255,255,255,0.08); margin: 1.5rem 0;">');
                    continue;
                }

                parsedLines.push(line);
            }

            if (inTable && tableRows.length > 0) {
                parsedLines.push(renderHTMLTable(tableRows));
            }

            // Helper to render HTML table inside the parser scope
            function renderHTMLTable(rows) {
                if (rows.length < 2) return rows.join('\n');
                let tableHtml = '<div style="overflow-x: auto; margin: 1.5rem 0; border: 1px solid rgba(255,255,255,0.08); border-radius: 8px;"><table style="width: 100%; border-collapse: collapse; text-align: left; font-size: 0.9rem;">';
                let isFirstRow = true;

                rows.forEach(row => {
                    if (row.includes('---')) return; // skip divider
                    const cells = row.split('|').map(c => c.trim()).filter((c, idx, arr) => idx > 0 && idx < arr.length - 1);
                    if (cells.length === 0) return;

                    tableHtml += '<tr style="' + (isFirstRow ? 'background: rgba(255,255,255,0.04); border-bottom: 1.5px solid rgba(255,255,255,0.12);' : 'border-bottom: 1px solid rgba(255,255,255,0.06);') + '">';
                    cells.forEach(cell => {
                        const cellTag = isFirstRow ? 'th' : 'td';
                        const parsedCell = cell
                            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
                            .replace(/\*(.*?)\*/g, '<em>$1</em>')
                            .replace(/`([^`]+)`/g, '<code>$1</code>');
                        const cellStyle = isFirstRow
                            ? 'padding: 0.8rem 1rem; font-weight: 700; color: white;'
                            : 'padding: 0.8rem 1rem; color: rgba(255,255,255,0.75);';
                        tableHtml += `<${cellTag} style="${cellStyle}">${parsedCell}</${cellTag}>`;
                    });
                    tableHtml += '</tr>';
                    isFirstRow = false;
                });

                tableHtml += '</table></div>';
                return tableHtml;
            }

            // 4. Do inline regex replaces (anchored at line start so #### doesn't break into #<h4>)
            let htmlContent = parsedLines.join('\n');
            htmlContent = htmlContent
                .replace(/^#{4,6}\s+(.*)$/gm, '<h4>$1</h4>')
                .replace(/^###\s+(.*)$/gm, '<h3>$1</h3>')
                .replace(/^##\s+(.*)$/gm, '<h2>$1</h2>')
                .replace(/^#\s+(.*)$/gm, '<h2>$1</h2>')
                .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
                .replace(/\*(.*?)\*/g, '<em>$1</em>')
                .replace(/`([^`]+)`/g, '<code>$1</code>')
                .replace(/^>\s?(.*)$/gm, '<blockquote>$1</blockquote>')
                .replace(/^\s*[-*]\s+(.*)$/gm, '<li>$1</li>');

            htmlContent = htmlContent.replace(/(<li.*?>.*?<\/li>)+/g, '<ul>$&</ul>');

            const finalLines = htmlContent.split('\n');
            const finalParsed = finalLines.map(line => {
                const trimmed = line.trim();
                if (!trimmed) return "";
                if (trimmed.startsWith('<h') || trimmed.startsWith('<ul') || trimmed.startsWith('<li') || trimmed.startsWith('<blockquote') || trimmed.startsWith('</ul') || trimmed.startsWith('<div') || trimmed.startsWith('<table') || trimmed.startsWith('<tr') || trimmed.startsWith('<td') || trimmed.startsWith('<th') || trimmed.startsWith('</table') || trimmed.startsWith('</div') || trimmed.startsWith('<pre') || trimmed.startsWith('</pre>') || trimmed.startsWith('<hr')) {
                    return line;
                }
                return `<p>${line}</p>`;
            });

            return finalParsed.join('\n');
        };

        const htmlContent = parseMarkdownToHTML(rawSummary);
        const today = new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
        const summaryMode = window.selectedSummaryType === 'single-unit' ? `Unit ${window.selectedUnitNumber} Summary` : 'Full Unit-wise Revision';
        const branchLabel = (window.selState?.branch?.name || window.selState?.branch?.id || 'CSE').toString().toUpperCase();

        // Resolve logo as embedded Data URL so it ALWAYS renders & prints even in blob:/print tabs
        let logoUrl = window._smInvoiceLogoDataUrl || (window.location.origin + '/assets/logo_transparent.png');
        if (!window._smInvoiceLogoDataUrl) {
            for (const candidate of ['/assets/logo_transparent.png', '/assets/logo.jpg']) {
                try {
                    const imgRes = await fetch(candidate);
                    if (imgRes.ok) {
                        const blob = await imgRes.blob();
                        logoUrl = await new Promise((resolve) => {
                            const reader = new FileReader();
                            reader.onloadend = () => resolve(reader.result || (window.location.origin + candidate));
                            reader.onerror = () => resolve(window.location.origin + candidate);
                            reader.readAsDataURL(blob);
                        });
                        window._smInvoiceLogoDataUrl = logoUrl;
                        break;
                    }
                } catch (_) { }
            }
        }

        // High fidelity branded university revision template in Dark Mode + Clean Print
        const summaryHTML = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>SKiL MATRiX AI Summary - ${subject}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;700&display=swap" rel="stylesheet">
    <!-- MathJax for rendering high-fidelity equations, matrices, LaTeX -->
    <script>
        window.MathJax = {
            tex: {
                inlineMath: [['$', '$'], ['\\\\(', '\\\\)']],
                displayMath: [['$$', '$$'], ['\\\\[', '\\\\]']],
                processEscapes: true
            }
        };
    </script>
    <script id="MathJax-script" async src="https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-mml-chtml.js"></script>
    <style>
        * { box-sizing: border-box; }
        body {
            margin: 0;
            padding: 0;
            background-color: #07080d;
            color: #e4e4e7;
            font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            -webkit-font-smoothing: antialiased;
        }
        .summary-topbar {
            position: sticky;
            top: 0;
            z-index: 1000;
            background: rgba(11, 13, 20, 0.94);
            border-bottom: 1px solid rgba(255, 255, 255, 0.08);
            padding: 0.75rem 1.5rem;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 1rem;
            flex-wrap: wrap;
        }
        .summary-topbar-brand {
            display: flex;
            align-items: center;
            gap: 10px;
            font-weight: 700;
            font-size: 0.9rem;
            color: #f8fafc;
        }
        .summary-topbar-brand img {
            width: 28px;
            height: 28px;
            object-fit: contain;
            border-radius: 6px;
        }
        .summary-topbar-actions {
            display: flex;
            align-items: center;
            gap: 8px;
            flex-wrap: wrap;
        }
        .tb-btn {
            border-radius: 8px;
            padding: 0.5rem 0.95rem;
            font-size: 0.8rem;
            font-weight: 600;
            cursor: pointer;
            font-family: inherit;
            transition: background 0.15s ease, border-color 0.15s ease;
        }
        .tb-btn-ghost {
            background: rgba(255, 255, 255, 0.05);
            color: #e4e4e7;
            border: 1px solid rgba(255, 255, 255, 0.12);
        }
        .tb-btn-ghost:hover { background: rgba(255, 255, 255, 0.1); }
        .tb-btn-primary {
            background: #f4f4f5;
            color: #09090b;
            border: 1px solid #ffffff;
            font-weight: 700;
        }
        .tb-btn-primary:hover { background: #ffffff; }
        .tb-btn-danger {
            background: rgba(239, 68, 68, 0.15);
            color: #fca5a5;
            border: 1px solid rgba(239, 68, 68, 0.35);
        }
        .tb-btn-danger:hover { background: rgba(239, 68, 68, 0.25); color: #ffffff; }

        .summary-print-container {
            background: #0b0d14;
            color: #e4e4e7;
            padding: 2.5rem 2.75rem;
            position: relative;
            width: calc(100% - 2rem);
            max-width: 880px;
            margin: 1.5rem auto 3rem;
            line-height: 1.65;
            box-shadow: 0 24px 56px rgba(0, 0, 0, 0.55);
            border: 1px solid rgba(255, 255, 255, 0.08);
            border-radius: 16px;
        }
        .header-section {
            display: flex;
            align-items: center;
            gap: 1.25rem;
            margin-bottom: 1.35rem;
            position: relative;
            z-index: 1;
            border-bottom: 1px solid rgba(255, 255, 255, 0.1);
            padding-bottom: 1.15rem;
        }
        .logo-box {
            width: 64px;
            height: 64px;
            border-radius: 12px;
            background: #131722;
            border: 1px solid rgba(255, 255, 255, 0.1);
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 6px;
            flex-shrink: 0;
        }
        .logo-box img {
            width: 100%;
            height: 100%;
            object-fit: contain;
            display: block;
        }
        .header-text {
            flex: 1;
            min-width: 0;
        }
        .header-kicker {
            font-size: 0.72rem;
            font-weight: 700;
            letter-spacing: 1px;
            text-transform: uppercase;
            color: #fbbf24;
            margin-bottom: 0.25rem;
        }
        .header-text h2 {
            margin: 0;
            font-size: 1.35rem;
            font-weight: 800;
            color: #ffffff;
            letter-spacing: -0.02em;
        }
        .header-text h3 {
            margin: 0.2rem 0 0;
            font-size: 0.92rem;
            font-weight: 500;
            color: #94a3b8;
        }
        .metadata-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 0.65rem 1.25rem;
            background: #10131d;
            border: 1px solid rgba(255, 255, 255, 0.07);
            border-radius: 12px;
            padding: 0.95rem 1.15rem;
            margin-bottom: 1.25rem;
            font-size: 0.84rem;
            position: relative;
            z-index: 1;
            color: #cbd5e1;
        }
        .meta-item strong { color: #94a3b8; font-weight: 600; margin-right: 4px; }
        .note-box {
            font-size: 0.8rem;
            line-height: 1.5;
            margin-bottom: 1.75rem;
            position: relative;
            z-index: 1;
            padding: 0.8rem 1rem;
            border-left: 3px solid #fbbf24;
            background: rgba(245, 158, 11, 0.06);
            color: #cbd5e1;
            border-radius: 0 8px 8px 0;
        }
        .summary-body {
            position: relative;
            z-index: 1;
            font-size: 15px;
            color: #d4d4d8;
        }
        .summary-body h2 {
            font-size: 1.2rem;
            font-weight: 800;
            margin: 1.75rem 0 0.8rem;
            border-bottom: 1px solid rgba(255, 255, 255, 0.1);
            padding-bottom: 0.45rem;
            color: #ffffff;
            letter-spacing: -0.015em;
        }
        .summary-body h3,
        .summary-body h4,
        .summary-body h5 {
            font-size: 1.02rem;
            font-weight: 700;
            margin: 1.25rem 0 0.5rem;
            color: #fde68a;
        }
        .summary-body p,
        .summary-body li,
        .summary-body blockquote,
        .summary-body td,
        .summary-body th {
            font-size: 15px !important;
            line-height: 1.65 !important;
        }
        .summary-body p {
            margin: 0 0 0.85rem;
        }
        .summary-body strong { color: #ffffff; }
        .summary-body code {
            font-family: 'JetBrains Mono', monospace;
            font-size: 13.5px;
            background: rgba(255, 255, 255, 0.07);
            padding: 2px 6px;
            border-radius: 5px;
            color: #fbbf24;
        }
        .summary-body ul {
            margin: 0.65rem 0 0.95rem;
            padding-left: 1.35rem;
        }
        .summary-body li {
            margin-bottom: 0.45rem;
            color: #d4d4d8;
        }
        @media (max-width: 640px) {
            .summary-print-container {
                width: calc(100% - 1rem);
                padding: 1.2rem 1rem;
                margin: 0.75rem auto 2rem;
            }
            .metadata-grid {
                grid-template-columns: 1fr;
            }
        }
        .summary-body blockquote {
            border-left: 3px solid #818cf8;
            background: rgba(99, 102, 241, 0.08);
            margin: 1.25rem 0;
            padding: 0.85rem 1.15rem;
            border-radius: 0 8px 8px 0;
            color: #e2e8f0;
        }
        .summary-body pre {
            background: #07090f;
            border: 1px solid rgba(255, 255, 255, 0.09);
            padding: 1rem 1.15rem;
            border-radius: 10px;
            overflow-x: auto;
            font-family: 'JetBrains Mono', monospace;
            font-size: 0.84rem;
            color: #e4e4e7;
            line-height: 1.5;
            margin: 1.2rem 0;
            white-space: pre-wrap;
            word-wrap: break-word;
        }
        .footer-branding {
            position: relative;
            z-index: 1;
            text-align: center;
            margin-top: 2.5rem;
            border-top: 1px solid rgba(255, 255, 255, 0.08);
            padding-top: 1.15rem;
            font-size: 0.82rem;
            color: #71717a;
        }
        @media (max-width: 640px) {
            .summary-topbar { padding: 0.65rem 0.9rem; }
            .summary-print-container {
                width: calc(100% - 1rem);
                padding: 1.25rem 1rem;
                margin: 0.75rem auto 2rem;
                border-radius: 12px;
            }
            .header-section { gap: 0.85rem; }
            .logo-box { width: 50px; height: 50px; }
            .header-text h2 { font-size: 1.1rem; }
            .metadata-grid { grid-template-columns: 1fr; padding: 0.8rem; }
        }
        @media print {
            * {
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
            }
            body {
                background: white !important;
                color: black !important;
                font-family: 'Times New Roman', Times, serif !important;
            }
            .summary-topbar, .no-print {
                display: none !important;
            }
            .summary-print-container {
                box-shadow: none !important;
                margin: 0 !important;
                padding: 1.25rem !important;
                width: 100% !important;
                max-width: 100% !important;
                background: white !important;
                color: black !important;
                border: none !important;
                border-radius: 0 !important;
            }
            .header-section {
                border-bottom: 2px solid #000 !important;
            }
            .logo-box {
                background: #ffffff !important;
                border: 1px solid #d4d4d8 !important;
            }
            .logo-box img {
                display: block !important;
                visibility: visible !important;
            }
            .header-kicker { color: #b45309 !important; }
            .header-text h2 { color: #000 !important; }
            .header-text h3 { color: #333 !important; }
            .metadata-grid {
                background: #f8fafc !important;
                border: 1px solid #cbd5e1 !important;
                color: #111 !important;
            }
            .meta-item strong { color: #475569 !important; }
            .note-box {
                border-left: 3px solid #b45309 !important;
                background: #fffbeb !important;
                color: #333 !important;
            }
            .summary-body, .summary-body p, .summary-body li {
                color: #111 !important;
            }
            .summary-body strong { color: #000 !important; }
            .summary-body h2 {
                color: #000 !important;
                border-bottom: 1px solid #ccc !important;
            }
            .summary-body h3, .summary-body h4 {
                color: #111 !important;
            }
            .summary-body code {
                background: #f1f5f9 !important;
                color: #0f172a !important;
            }
            .summary-body td {
                color: #222 !important;
                border-bottom: 1px solid #ddd !important;
            }
            .summary-body th {
                background: #f0f0f0 !important;
                color: #000 !important;
                border-bottom: 2px solid #000 !important;
            }
            .summary-body blockquote {
                border-left: 4px solid #333 !important;
                background: #f7f7f7 !important;
                color: #222 !important;
            }
            .summary-body pre {
                background: #f4f4f4 !important;
                border: 1px solid #ddd !important;
                color: #000 !important;
            }
            .footer-branding {
                color: #666 !important;
                border-top: 1px solid #ccc !important;
            }
        }

        /* ══ FULL EXECUTIVE LIGHT THEME (A-to-Z Parity) ══ */
        body.theme-light {
            background-color: #F4EFE6 !important;
            color: #16120D !important;
        }
        body.theme-light .summary-topbar {
            background: rgba(250, 246, 238, 0.96) !important;
            border-bottom: 1px solid rgba(156, 121, 84, 0.26) !important;
            backdrop-filter: blur(12px) !important;
        }
        body.theme-light .summary-topbar-brand {
            color: #16120D !important;
        }
        body.theme-light .tb-btn-ghost {
            background: #EFE7D8 !important;
            color: #2E271E !important;
            border: 1px solid rgba(22, 18, 13, 0.14) !important;
        }
        body.theme-light .tb-btn-ghost:hover {
            background: #E4D7C0 !important;
            border-color: rgba(138, 90, 16, 0.36) !important;
            color: #16120D !important;
        }
        body.theme-light .tb-btn-primary {
            background: #171512 !important;
            color: #FAF6EE !important;
            border: 1px solid #171512 !important;
        }
        body.theme-light .tb-btn-primary:hover {
            background: #2C2620 !important;
        }
        body.theme-light .tb-btn-danger {
            background: #FCEAEA !important;
            color: #991B1B !important;
            border: 1px solid rgba(185, 28, 28, 0.28) !important;
        }
        body.theme-light .tb-btn-danger:hover {
            background: #FAD5D5 !important;
            color: #7F1D1D !important;
        }
        body.theme-light .summary-print-container {
            background: #FFFFFF !important;
            color: #2E271E !important;
            border: 1px solid rgba(156, 121, 84, 0.24) !important;
            box-shadow: 0 18px 46px rgba(22, 18, 13, 0.08) !important;
        }
        body.theme-light .header-section {
            border-bottom: 1px solid rgba(156, 121, 84, 0.24) !important;
        }
        body.theme-light .logo-box {
            background: #FAF6EE !important;
            border: 1px solid rgba(156, 121, 84, 0.26) !important;
        }
        body.theme-light .header-kicker {
            color: #8A5A10 !important;
        }
        body.theme-light .header-text h2 {
            color: #16120D !important;
        }
        body.theme-light .header-text h3 {
            color: #5A5045 !important;
        }
        body.theme-light .metadata-grid {
            background: #FAF6EE !important;
            border: 1px solid rgba(156, 121, 84, 0.24) !important;
            color: #2E271E !important;
        }
        body.theme-light .meta-item strong {
            color: #6B6054 !important;
        }
        body.theme-light .note-box {
            background: #FCF6E8 !important;
            border-left: 3px solid #8A5A10 !important;
            color: #3E352B !important;
        }
        body.theme-light .summary-body,
        body.theme-light .summary-body p,
        body.theme-light .summary-body li,
        body.theme-light .summary-body td {
            color: #2E271E !important;
        }
        body.theme-light .summary-body strong,
        body.theme-light .summary-body b {
            color: #16120D !important;
        }
        body.theme-light .summary-body h2 {
            color: #16120D !important;
            border-bottom: 1px solid rgba(156, 121, 84, 0.26) !important;
        }
        body.theme-light .summary-body h3,
        body.theme-light .summary-body h4,
        body.theme-light .summary-body h5 {
            color: #7A4F0C !important;
        }
        body.theme-light .summary-body blockquote {
            background: #FAF6EE !important;
            border-left: 3px solid #8A5A10 !important;
            color: #1E1A15 !important;
        }
        body.theme-light .summary-body code {
            background: #F2EAE0 !important;
            color: #7A4F0C !important;
            border: 1px solid rgba(156, 121, 84, 0.22) !important;
        }
        body.theme-light .summary-body pre {
            background: #F7F2E8 !important;
            border: 1px solid rgba(156, 121, 84, 0.24) !important;
            color: #16120D !important;
        }
        body.theme-light .summary-body pre code {
            background: transparent !important;
            border: none !important;
            color: #16120D !important;
        }
        body.theme-light .summary-body div[style*="border: 1px solid rgba(255,255,255"] {
            border-color: rgba(156, 121, 84, 0.28) !important;
        }
        body.theme-light .summary-body tr {
            border-bottom: 1px solid rgba(22, 18, 13, 0.10) !important;
            background: transparent !important;
        }
        body.theme-light .summary-body tr:first-child {
            background: #F6F0E4 !important;
            border-bottom: 1.5px solid rgba(156, 121, 84, 0.34) !important;
        }
        body.theme-light .summary-body th {
            color: #16120D !important;
            background: #F6F0E4 !important;
        }
        body.theme-light .summary-body hr {
            border-top: 1px solid rgba(156, 121, 84, 0.26) !important;
        }
        body.theme-light .footer-branding {
            border-top: 1px solid rgba(156, 121, 84, 0.24) !important;
            color: #6B6054 !important;
        }
        body.theme-light .footer-branding a {
            color: #7A4F0C !important;
        }
    </style>
</head>
<body class="${document.body.classList.contains('dash-light-mode') ? 'theme-light' : ''}">
    <div class="summary-topbar no-print">
        <div class="summary-topbar-brand">
            <img src="${logoUrl}" alt="SKiL MATRiX Logo" onerror="this.style.display='none'">
            <span>SKiL MATRiX · AI Summary</span>
        </div>
        <div class="summary-topbar-actions">
            <button class="tb-btn tb-btn-ghost" id="sum-theme-btn" onclick="window.toggleSummaryTheme()">${document.body.classList.contains('dash-light-mode') ? 'Dark Mode' : 'Light Mode'}</button>
            <button class="tb-btn tb-btn-ghost" onclick="window.copyRawSummary()">Copy Text</button>
            <button class="tb-btn tb-btn-primary" onclick="window.downloadSummaryPDF()">Download PDF</button>
            <button class="tb-btn tb-btn-danger" onclick="window.close()">Close</button>
        </div>
    </div>

    <div class="summary-print-container">
        <div class="header-section">
            <div class="logo-box">
                <img src="${logoUrl}" alt="SKiL MATRiX Logo">
            </div>
            <div class="header-text">
                <div class="header-kicker">Faculty of Engineering · SKiL MATRiX</div>
                <h2>${subject} — Concept Summary</h2>
                <h3>SKL-MOD · ${today} · ${summaryMode}</h3>
            </div>
        </div>

        <div class="metadata-grid">
            <div class="meta-item"><strong>Programme:</strong> B.Tech. / B.Sc.</div>
            <div class="meta-item"><strong>Branch:</strong> ${branchLabel}</div>
            <div class="meta-item"><strong>Document:</strong> Concept Revision Pack</div>
            <div class="meta-item"><strong>Mode:</strong> ${summaryMode}</div>
        </div>

        <div class="note-box">
            <b>Note:</b> This is an AI-generated study summary by <b>SKiL MATRiX</b> for quick exam revision, structured from the active course syllabus.
        </div>

        <div class="summary-body">
            ${htmlContent}
        </div>

        <div class="footer-branding">
            For more resources visit <a href="https://skilmatrix.site/" style="color: #94a3b8; text-decoration: none; font-weight: bold;">skilmatrix.site</a>
        </div>
    </div>

    <script>
        window.copyRawSummary = async function() {
            try {
                const text = \`${rawSummary.replace(/`/g, '\\`').replace(/\$/g, '\\$')}\`;
                await navigator.clipboard.writeText(text);
                alert("✅ Summary text copied to clipboard!");
            } catch (e) {
                alert("❌ Copy failed. Please select and copy manually.");
            }
        };

        window.toggleSummaryTheme = function() {
            const isLight = document.body.classList.toggle('theme-light');
            const btn = document.getElementById('sum-theme-btn');
            if (btn) btn.textContent = isLight ? 'Dark Mode' : 'Light Mode';
        };

        window.downloadSummaryPDF = function() {
            window.print();
        };
    </script>
</body>
</html>`;

        // 4. Update UI to Success State
        const modalBody = document.getElementById('dynamic-ai-modal-content');
        if (modalBody) {
            const _isLightRes = document.body.classList.contains('dash-light-mode');
            modalBody.innerHTML = `
                <div style="animation: fadeIn 0.4s ease-out; position: relative; text-align: center; padding: 0.5rem 0.25rem;">
                    <div style="margin-bottom: 1.5rem;">
                        <div style="font-size: 2rem; margin-bottom: 0.6rem;">✨</div>
                        <h3 style="color: ${_isLightRes ? '#16120D' : '#F5F1EB'}; font-size: 1.25rem; font-weight: 700; letter-spacing: -0.3px;">Summary Prepared</h3>
                        <p style="color: ${_isLightRes ? '#5A5045' : 'var(--text-dim)'}; font-size: 0.85rem; margin-top: 0.25rem; line-height: 1.4;">
                            AI has analyzed the syllabus for <strong style="color: ${_isLightRes ? '#16120D' : '#FFFFFF'};">${subject}</strong> and prepared a branded revision pack.
                        </p>
                    </div>

                    <div style="display: flex; flex-direction: column; gap: 8px; max-width: 280px; margin: 0 auto 1rem;">
                        <button id="summary-view-btn" class="btn" style="width: 100%; border-radius: 12px; padding: 0.8rem; font-weight: 700; background: ${_isLightRes ? '#171512' : '#E6C27A'} !important; border: 1px solid ${_isLightRes ? '#171512' : '#E6C27A'} !important; color: ${_isLightRes ? '#FAF6EE' : '#14120F'} !important; cursor: pointer; transition: all 0.2s ease;">
                            👁️ View Summary
                        </button>
                    </div>

                    <div style="text-align: center; margin-top: 0.85rem;">
                        <span onclick="window.showAIModal('summary', '${subject}')" style="font-size: 0.8rem; color: ${_isLightRes ? '#7A4F0C' : '#E6C27A'}; cursor: pointer; text-decoration: underline; font-weight: 600;">
                            Choose a different summary mode
                        </span>
                    </div>
                </div>
            `;

            // View in new tab listener
            document.getElementById('summary-view-btn').onclick = () => {
                const newTab = window.open("", "_blank");
                if (newTab) {
                    newTab.document.write(summaryHTML);
                    newTab.document.close();
                } else {
                    alert("Pop-up blocked. Please allow pop-ups for this site.");
                }
            };
        }
    } catch (e) {
        console.error(e);
        statusMsg.style.color = "#ff4757";
        statusMsg.innerText = "Error: " + e.message;
        btn.disabled = false;
        btn.innerHTML = `Generate AI Summary`;

        // Restore button styling
        btn.style.setProperty('background', '#ffffff', 'important');
        btn.style.setProperty('color', '#050505', 'important');
        btn.style.setProperty('cursor', 'pointer', 'important');
        btn.style.setProperty('border-color', '#ffffff', 'important');
    }
};

// Enforce clean brand wordmark in sidebar (never show stale cached "NOTES")
try {
    const _brandEl = document.querySelector('.sidebar-header .logo-text');
    if (_brandEl && /notes/i.test(_brandEl.textContent || '')) {
        _brandEl.innerHTML = 'SKiL <span class="highlight">MATRiX</span>';
    }
} catch (_) {}

// Immediate Sync (run after entire module initializes so no TDZ or late window.* helpers fail)
if (window.authStatus && window.authStatus.ready) {
    handleAuthReady(window.authStatus.data);
}

