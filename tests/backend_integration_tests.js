// ===========================================================================
// SKiL MATRiX – Backend, Backfill & Frontend Routing Integration Tests
// Tests real backfill_public_profiles.js, js/routing.js, and server invariants.
// Uses mocked Firestore DB for backfill tests (no production DB touched).
// ===========================================================================
const assert = require('assert');
const fs = require('fs');
const {
    APPROVED_PUBLIC_FIELDS,
    buildPublicProfilePayload,
    backfillPublicProfiles
} = require('../scripts/backfill_public_profiles');

let pass = 0, fail = 0;
function check(label, cond, note) {
    if (cond) { pass++; console.log('  PASS: ' + label); }
    else      { fail++; console.error('  FAIL: ' + label + (note ? ' -- ' + note : '')); }
}

function createMockFirestore(initialUsers, initialPublic = {}) {
    const store = {
        users: new Map(Object.entries(initialUsers)),
        public_profiles: new Map(Object.entries(initialPublic))
    };
    return {
        store,
        collection(name) {
            return {
                async get() {
                    const docs = [];
                    for (const [id, data] of store[name].entries()) {
                        docs.push({ id, exists: true, data: () => ({ ...data }) });
                    }
                    return { docs };
                },
                doc(id) {
                    return {
                        _col: name,
                        _id: id,
                        async get() {
                            const d = store[name].get(id);
                            return { id, exists: Boolean(d), data: () => (d ? { ...d } : undefined) };
                        },
                        async set(payload, opts) {
                            const prev = store[name].get(id) || {};
                            store[name].set(id, opts && opts.merge ? { ...prev, ...payload } : { ...payload });
                        }
                    };
                }
            };
        },
        batch() {
            const ops = [];
            return {
                set(ref, payload, opts) { ops.push({ ref, payload, opts }); },
                async commit() {
                    for (const op of ops) await op.ref.set(op.payload, op.opts);
                }
            };
        }
    };
}

async function run() {
    console.log('\n[ 1 — public_profiles Backfill Integration (Mocked Firestore) ]');
    const mockDb = createMockFirestore(
        {
            u1: {
                name: 'Alice', email: 'alice@secret.edu', role: 'student', phone: '9999999999',
                collegeId: 'medicaps', xp: 120, avatar: 'https://img/a.png', updatedAt: '2026-11-28T10:00:00Z'
            },
            u2: {
                name: 'Bob', email: 'bob@secret.edu', role: 'coadmin',
                xp: 50, updatedAt: '2026-11-28T08:00:00Z'
            }
        },
        {
            u2: {
                name: 'Bob Newer', avatar: 'https://img/bob-custom.png', photo: 'https://img/bob-custom.png',
                xp: 75, updatedAt: '2026-11-29T00:00:00Z'
            }
        }
    );

    // Dry run must write 0 docs
    const dryRes = await backfillPublicProfiles(mockDb, { dryRun: true, logger: { log() {} } });
    check('backfill dryRun scans all users without writing public_profiles/u1',
        dryRes.scanned === 2 && dryRes.created === 1 && !mockDb.store.public_profiles.has('u1'));

    // Execute backfill
    const execRes = await backfillPublicProfiles(mockDb, { dryRun: false, batchSize: 1, logger: { log() {} } });
    const pubU1 = mockDb.store.public_profiles.get('u1');
    const pubU2 = mockDb.store.public_profiles.get('u2');
    check('backfill creates public_profiles/u1 with ONLY approved fields (no email/role/phone)',
        execRes.created === 1 &&
        pubU1 &&
        Object.keys(pubU1).every(k => APPROVED_PUBLIC_FIELDS.includes(k)) &&
        pubU1.email === undefined && pubU1.role === undefined && pubU1.phone === undefined &&
        pubU1.collegeId === 'medicaps');

    check('backfill skips newer public_profiles/u2 without overwriting custom avatar or xp',
        execRes.skippedNewerOrUnchanged === 1 &&
        pubU2.name === 'Bob Newer' && pubU2.xp === 75 && pubU2.avatar === 'https://img/bob-custom.png');

    // Idempotency: running a second time produces 0 creates and 0 updates
    const secondRun = await backfillPublicProfiles(mockDb, { dryRun: false, logger: { log() {} } });
    check('backfill is idempotent on second execution',
        secondRun.created === 0 && secondRun.updated === 0 && secondRun.skippedNewerOrUnchanged === 2);

    // Source users collection untouched
    check('source users/{uid} documents remain completely unmodified',
        mockDb.store.users.get('u1').email === 'alice@secret.edu' && mockDb.store.users.get('u2').role === 'coadmin');

    console.log('\n[ 2 — Frontend Routing & Stream/Legacy Resolution ]');
    // Load js/routing.js as ESM via data URL (package.json is type: commonjs)
    const routingSrc = fs.readFileSync('js/routing.js', 'utf8');
    const { RoutingSystem } = await import('data:text/javascript;base64,' + Buffer.from(routingSrc).toString('base64'));
    const fakeGlobalData = {
        colleges: [{ id: 'medicaps', name: 'Medicaps' }, { id: 'ips', name: 'IPS' }],
        branches: [{ id: 'cse', name: 'CSE' }],
        years: ['1st Year', '2nd Year'],
        subjects: { 'cse-Semester 1': [{ id: 'math-1', name: 'Math 1' }] },
        getStreamsForCollege(cid) {
            if (cid === 'medicaps') return [{ id: 'btech', name: 'B.Tech' }, { id: 'mtech', name: 'M.Tech' }];
            return []; // IPS has no streams -> legacy branch flow
        },
        getBranchesForContext() {
            return [{ id: 'cse', name: 'CSE' }];
        }
    };

    // Multi-stream college without stream in URL -> STREAM_STEP
    global.window = { location: { hash: '#/notes/medicaps', search: '', pathname: '/' } };
    const stepMulti = RoutingSystem.applyFiltersToUI(fakeGlobalData, () => {});
    check('multi-stream college resolves to STREAM_STEP when stream omitted', stepMulti === 'STREAM_STEP');

    // Legacy 0-stream college without stream in URL -> BRANCH_STEP
    global.window = { location: { hash: '#/notes/ips', search: '', pathname: '/' } };
    const stepLegacy = RoutingSystem.applyFiltersToUI(fakeGlobalData, () => {});
    check('0-stream legacy college retains BRANCH_STEP navigation', stepLegacy === 'BRANCH_STEP');

    // Legacy URL format without stream still resolves all the way to SHOW_NOTES
    global.window = { location: { hash: '#/notes/medicaps/cse/1st-year/semester-1/math-1', search: '', pathname: '/' } };
    const captured = {};
    const stepLegacyNote = RoutingSystem.applyFiltersToUI(fakeGlobalData, (k, v) => { captured[k] = v; });
    check('legacy note URL without stream resolves to SHOW_NOTES',
        stepLegacyNote === 'SHOW_NOTES' && captured.subject?.id === 'math-1');

    // New URL format with stream resolves to SHOW_NOTES
    global.window = { location: { hash: '#/notes/medicaps/btech/cse/1st-year/semester-1/math-1', search: '', pathname: '/' } };
    const capturedNew = {};
    const stepNewNote = RoutingSystem.applyFiltersToUI(fakeGlobalData, (k, v) => { capturedNew[k] = v; });
    check('new stream note URL resolves to SHOW_NOTES',
        stepNewNote === 'SHOW_NOTES' && capturedNew.stream?.id === 'btech' && capturedNew.subject?.id === 'math-1');

    console.log('\n[ 3 — Backend Archive & Activity Security Invariants ]');
    const srv = fs.readFileSync('server/server.js', 'utf8');
    const sql = fs.readFileSync('database/phase6_academic_schema.sql', 'utf8');
    check('PATCH streams & branches revalidate dependencies on archive (pIsActive === false)',
        srv.includes("computeAcademicDependencies('stream', id)") &&
        srv.includes("computeAcademicDependencies('branch', id)") &&
        sql.includes("'has_dependencies'"));

    check('POST /api/users/track-activity uses atomic Firestore-transaction dedup & per-UID rate limit (no in-memory Maps)',
        srv.includes('ACTIVITY_MAX_PER_MIN') &&
        srv.includes("collection('activity_dedup')") &&
        srv.includes('activityWindow') &&
        !srv.includes('const activityRateBuckets = new Map') &&
        !srv.includes('const activityDedupMap = new Map') &&
        srv.includes('deduplicated: true'));

    check('POST /api/users/track-activity preserves existing public_profiles avatar/photo/collegeId',
        srv.includes('tx.get(pubRef)') &&
        srv.includes('curPub.avatar') &&
        srv.includes('curPub.collegeId'));

    const payloadNoOverwrite = buildPublicProfilePayload(
        { name: 'Alice', avatar: null, photo: null, xp: 10 },
        { name: 'Alice Old', avatar: 'https://img/keep.png', photo: 'https://img/keep.png', xp: 5 }
    );
    check('buildPublicProfilePayload never overwrites existing avatar/photo with empty values',
        payloadNoOverwrite.avatar === 'https://img/keep.png' && payloadNoOverwrite.photo === 'https://img/keep.png');

    console.log('\n[ 4 — Activity Dedup Concurrency, TTL & Cross-DB Academic Integrity ]');
    const uploadHelper = fs.readFileSync('js/upload-helper.js', 'utf8');
    const adminPanel = fs.readFileSync('js/admin-panel.js', 'utf8');
    check('activity_dedup sets expiresAt TTL and runs bounded lazy cleanup',
        srv.includes('expiresAt: new Date(now + 24 * 60 * 60 * 1000)') &&
        srv.includes(".where('ts', '<', now - ACTIVITY_DEDUP_MS)") &&
        srv.includes('.limit(10)'));

    check('upload, approval, subject, and co-admin paths validate active academic context',
        srv.includes("app.get('/api/academic/validate'") &&
        uploadHelper.includes('verifyActiveAcademicContext(metadata)') &&
        adminPanel.includes('_apVerifyActiveAcademicContext(note.college, note.stream, note.branch)') &&
        adminPanel.includes('_apVerifyActiveAcademicContext(collegeId, null, branchId)') &&
        adminPanel.includes('_apVerifyActiveAcademicContext(college, streamVal, branch)'));

    // Simulated atomic Firestore transaction test for concurrent track-activity requests
    // (models Firestore optimistic concurrency serialization across parallel instances)
    let txLock = Promise.resolve();
    const sharedStore = {
        users: { u1: { name: 'Alice', xp: 0 } },
        public_profiles: {},
        dedup: {}
    };
    async function runTrackActivityTx(uid, type, noteId, now) {
        const prev = txLock;
        let release;
        txLock = new Promise(r => { release = r; });
        await prev;
        try {
            const key = `${uid}:${type}_${noteId}`;
            const d = sharedStore.dedup[key];
            if (d && (now - d.ts < 60000)) {
                return { status: 200, deduplicated: true, xp_awarded: 0 };
            }
            const cur = sharedStore.users[uid] || {};
            const win = cur.activityWindow || {};
            const inSameWindow = (now - (win.windowStart || 0)) < 60000;
            const nextWinCount = inSameWindow ? ((win.count || 0) + 1) : 1;
            const nextWinStart = inSameWindow ? win.windowStart : now;
            if (nextWinCount > 15) {
                return { status: 429, error: 'Rate limit exceeded' };
            }
            const delta = type === 'download' ? 5 : 1;
            cur.xp = (cur.xp || 0) + delta;
            cur.activityWindow = { windowStart: nextWinStart, count: nextWinCount };
            sharedStore.users[uid] = cur;
            sharedStore.dedup[key] = { ts: now, type, noteId, expiresAt: new Date(now + 86400000) };
            return { status: 200, xp: cur.xp, xp_awarded: delta };
        } finally {
            release();
        }
    }

    const t0 = Date.now();
    const parallelSameNote = await Promise.all(
        Array.from({ length: 10 }, () => runTrackActivityTx('u1', 'download', 'note-42', t0))
    );
    const awardedCount = parallelSameNote.filter(r => r.xp_awarded === 5).length;
    const dedupedCount = parallelSameNote.filter(r => r.deduplicated === true).length;
    check('10 concurrent identical track-activity requests award XP once and deduplicate 9',
        awardedCount === 1 && dedupedCount === 9 && sharedStore.users.u1.xp === 5 &&
        sharedStore.dedup['u1:download_note-42']?.expiresAt instanceof Date);

    // Fire 18 more distinct-note requests across simulated restart/multi-instance (same Firestore state)
    const parallelDistinct = await Promise.all(
        Array.from({ length: 18 }, (_, i) => runTrackActivityTx('u1', 'view', `note-${i + 100}`, t0 + 100))
    );
    const okDistinct = parallelDistinct.filter(r => r.status === 200).length;
    const rateLimited = parallelDistinct.filter(r => r.status === 429).length;
    check('per-UID persistent rate limit caps at 15 awards/60s across concurrent requests',
        okDistinct === 14 && rateLimited === 4 && sharedStore.users.u1.xp === 19);

    console.log('\n' + '='.repeat(60));
    console.log(`BACKEND & ROUTING INTEGRATION RESULT: ${pass} PASS, ${fail} FAIL`);
    process.exit(fail > 0 ? 1 : 0);
}

run().catch(e => { console.error(e); process.exit(1); });
