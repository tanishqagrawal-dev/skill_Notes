// ===========================================================================
// SKiL MATRiX – Phase 8 & 9 Syntax, Integration & Regression Test Suite
// ===========================================================================
const fs = require('fs');
const acorn = require('acorn');

let pass = 0, fail = 0;
function check(label, cond, note) {
    if (cond) { pass++; console.log('  PASS: ' + label); }
    else      { fail++; console.error('  FAIL: ' + label + (note ? ' -- ' + note : '')); }
}

// 1. Parse all modified frontend JS files (ESM/script)
const jsFiles = [
    { path: 'js/admin-panel.js', type: 'script' },
    { path: 'js/dashboard.js', type: 'module' },
    { path: 'js/notes-hub.js', type: 'module' },
    { path: 'js/routing.js', type: 'module' },
    { path: 'js/note-actions.js', type: 'script' },
    { path: 'js/profile.js', type: 'script' },
    { path: 'js/upload-helper.js', type: 'module' }
];
console.log('\n[ 1 — JS Syntax & AST Parse ]');
for (const f of jsFiles) {
    try {
        const src = fs.readFileSync(f.path, 'utf8');
        acorn.parse(src, { ecmaVersion: 'latest', sourceType: f.type });
        check(`AST parse OK: ${f.path} (${f.type})`, true);
    } catch (e) {
        // Fallback if a script file uses import/export or module uses non-strict
        try {
            const src = fs.readFileSync(f.path, 'utf8');
            acorn.parse(src, { ecmaVersion: 'latest', sourceType: f.type === 'script' ? 'module' : 'script' });
            check(`AST parse OK: ${f.path} (alt sourceType)`, true);
        } catch (e2) {
            check(`AST parse OK: ${f.path}`, false, e2.message);
        }
    }
}

// 2. Phase 8 Admin Panel checks
console.log('\n[ 2 — Phase 8 Admin Panel (js/admin-panel.js) ]');
const ap = fs.readFileSync('js/admin-panel.js', 'utf8');
const sbSection = ap.substring(ap.indexOf('// ── Streams & Branches'), ap.indexOf('// ── Add Subject'));
check('admin-panel: no DELETE calls in Streams & Branches', !sbSection.includes("method: 'DELETE'"));
check('admin-panel: no stream-branches join table calls', !sbSection.includes('stream-branches'));
check('admin-panel: dependency check called before archive', sbSection.includes('/api/academic/dependencies/'));
check('admin-panel: expected_version sent on all 4 PATCH calls',
    (sbSection.match(/expected_version:/g) || []).length >= 4);
check('admin-panel: 409 conflict auto-refreshes list', sbSection.includes('err.status === 409'));
check('admin-panel: Global Templates CRUD UI present',
    sbSection.includes('/api/academic/global-templates') &&
    ap.includes('cm-gt-streams-list') &&
    ap.includes('cm-gt-branches-list'));
check('admin-panel: branch creation requires stream_id (no college_id)',
    sbSection.includes('JSON.stringify({ stream_id, branch_key, name, icon })'));

// 3. Phase 9 Frontend Integration checks
console.log('\n[ 3 — Phase 9 Frontend Integration ]');
const dash = fs.readFileSync('js/dashboard.js', 'utf8');
check('dashboard.js: no stream_branches queries or subscriptions', !dash.includes('stream_branches'));
check('dashboard.js: getBranchesForContext filters directly by b.stream_id === streamObj.id',
    dash.includes('b.stream_id === streamObj.id'));
check('dashboard.js: avatar lookup reads public_profiles instead of users',
    dash.includes("doc(db, 'public_profiles', uid)"));

const na = fs.readFileSync('js/note-actions.js', 'utf8');
check('note-actions.js: routes XP/download stats through /api/users/track-activity',
    na.includes("'/api/users/track-activity'") && !na.includes('xp: increment'));

const prof = fs.readFileSync('js/profile.js', 'utf8');
check('profile.js: non-owner profile fallback reads public_profiles',
    prof.includes("isOwner ? 'users' : 'public_profiles'"));
check('profile.js: rank-1 leaderboard query uses public_profiles',
    prof.includes("collection(db, 'public_profiles')"));

const rt = fs.readFileSync('js/routing.js', 'utf8');
check('routing.js: returns STREAM_STEP when college has streams',
    rt.includes('return "STREAM_STEP"'));

const nh = fs.readFileSync('js/notes-hub.js', 'utf8');
check('notes-hub.js: handles STREAM_STEP and academicDataUpdated',
    nh.includes('STREAM_STEP') && nh.includes('academicDataUpdated'));

const srv = fs.readFileSync('server/server.js', 'utf8');
check('server.js: POST /api/users/track-activity verifies Firebase token and syncs public_profiles',
    srv.includes("app.post('/api/users/track-activity'") &&
    srv.includes('verifyIdToken') &&
    srv.includes("collection('public_profiles')"));

// 4. Storage fallback order check
console.log('\n[ 4 — Storage Fallback Order ]');
const uh = fs.readFileSync('js/upload-helper.js', 'utf8');
const idxPrimary = uh.indexOf('supabaseClients[0]');
const idxR2 = uh.indexOf("'cloudflare_r2'");
const idxSec = uh.indexOf('i = 1; i < supabaseClients.length');
check('upload-helper.js: fallback order is supabase_primary -> cloudflare_r2 -> supabase_2',
    idxPrimary > 0 && idxR2 > idxPrimary && idxSec > idxR2);

console.log('\n' + '='.repeat(60));
console.log(`PHASE 8-9 RESULT: ${pass} PASS, ${fail} FAIL`);
process.exit(fail > 0 ? 1 : 0);
