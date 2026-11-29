// ===========================================================================
// SKiL MATRiX – Live Firebase Firestore Emulator Security Rules Test Suite
// Runs against local Firestore Emulator (no production data touched).
// ===========================================================================
const assert = require('assert');

const PROJECT_ID = process.env.GCLOUD_PROJECT || 'demo-skill-notes';
const HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
const BASE_URL = `http://${HOST}/v1/projects/${PROJECT_ID}/databases/(default)/documents`;

function b64url(obj) {
    return Buffer.from(JSON.stringify(obj))
        .toString('base64')
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');
}

function makeFakeJwt(uid, email = '') {
    const now = Math.floor(Date.now() / 1000);
    const header = b64url({ alg: 'none', typ: 'JWT' });
    const payload = b64url({
        iss: `https://securetoken.google.com/${PROJECT_ID}`,
        aud: PROJECT_ID,
        auth_time: now,
        user_id: uid,
        sub: uid,
        iat: now,
        exp: now + 3600,
        email,
        email_verified: true,
        firebase: { sign_in_provider: 'password' }
    });
    return `${header}.${payload}.`;
}

function toFsValue(v) {
    if (v === null || v === undefined) return { nullValue: null };
    if (typeof v === 'boolean') return { booleanValue: v };
    if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    if (typeof v === 'string') return { stringValue: v };
    if (Array.isArray(v)) return { arrayValue: { values: v.map(toFsValue) } };
    if (typeof v === 'object') {
        const fields = {};
        for (const [k, val] of Object.entries(v)) fields[k] = toFsValue(val);
        return { mapValue: { fields } };
    }
    throw new Error('Unsupported type: ' + typeof v);
}

function toFsDoc(obj) {
    const fields = {};
    for (const [k, v] of Object.entries(obj)) fields[k] = toFsValue(v);
    return { fields };
}

async function fsReq(method, path, token, body, maskFields) {
    let url = `${BASE_URL}/${path}`;
    if (maskFields && maskFields.length > 0) {
        const qs = maskFields.map(f => `updateMask.fieldPaths=${encodeURIComponent(f)}`).join('&');
        url += (url.includes('?') ? '&' : '?') + qs;
    }
    const headers = { 'Content-Type': 'application/json' };
    if (token === 'OWNER') headers['Authorization'] = 'Bearer owner';
    else if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(url, {
        method,
        headers,
        body: body ? JSON.stringify(toFsDoc(body)) : undefined
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, ok: res.ok, json, text };
}

let pass = 0, fail = 0;
function expectAllowed(label, res) {
    if (res.ok) {
        pass++;
        console.log(`  PASS [ALLOW ${res.status}]: ${label}`);
    } else {
        fail++;
        console.error(`  FAIL [EXPECTED ALLOW, GOT ${res.status}]: ${label} -> ${res.text}`);
    }
}
function expectDenied(label, res) {
    if (res.status === 403 || res.status === 401) {
        pass++;
        console.log(`  PASS [DENY ${res.status}]: ${label}`);
    } else {
        fail++;
        console.error(`  FAIL [EXPECTED 403, GOT ${res.status}]: ${label} -> ${res.text}`);
    }
}

async function run() {
    // Seed fixtures as OWNER (bypasses rules)
    await fsReq('PATCH', 'users/student1', 'OWNER', { uid: 'student1', role: 'student', name: 'Student One', xp: 10, collegeId: 'medicaps' });
    await fsReq('PATCH', 'users/student2', 'OWNER', { uid: 'student2', role: 'student', name: 'Student Two', xp: 20, collegeId: 'medicaps' });
    await fsReq('PATCH', 'users/admin1', 'OWNER', { uid: 'admin1', role: 'admin', name: 'Admin One', collegeId: 'medicaps' });
    await fsReq('PATCH', 'users/coadmin1', 'OWNER', { uid: 'coadmin1', role: 'coadmin', name: 'CoAdmin One', collegeId: 'medicaps' });
    await fsReq('PATCH', 'users/super1', 'OWNER', { uid: 'super1', role: 'superadmin', name: 'Super One' });

    await fsReq('PATCH', 'public_profiles/student1', 'OWNER', { name: 'Student One', xp: 10, rank: 5, collegeId: 'medicaps' });

    await fsReq('PATCH', 'role_invites/invited@example.com', 'OWNER', { role: 'coadmin', collegeId: 'medicaps' });
    await fsReq('PATCH', 'role_invites/other@example.com', 'OWNER', { role: 'admin', collegeId: 'ips' });

    await fsReq('PATCH', 'analytics/global', 'OWNER', { totalViews: 100, totalDownloads: 50 });

    await fsReq('PATCH', 'notes/note1', 'OWNER', {
        title: 'OS Notes', status: 'pending', uploadedBy: 'student1', collegeId: 'medicaps',
        views: 10, downloads: 2, likes: 1, dislikes: 0
    });

    const student1Tok = makeFakeJwt('student1', 'student1@example.com');
    const student2Tok = makeFakeJwt('student2', 'student2@example.com');
    const invitedTok  = makeFakeJwt('invitedUid', 'invited@example.com');
    const adminTok    = makeFakeJwt('admin1', 'admin1@example.com');
    const coadminTok  = makeFakeJwt('coadmin1', 'coadmin1@example.com');
    const superTok    = makeFakeJwt('super1', 'super1@example.com');

    console.log('\n[ Emulator 1 — users/{userId} reads, role escalation, stats ]');
    expectDenied('Unauthenticated read on users/student1', await fsReq('GET', 'users/student1', null));
    expectDenied('Student2 reads Student1 private users doc', await fsReq('GET', 'users/student1', student2Tok));
    expectAllowed('Student1 reads own users doc', await fsReq('GET', 'users/student1', student1Tok));
    expectAllowed('Admin reads student1 users doc', await fsReq('GET', 'users/student1', adminTok));

    expectDenied('New user creates profile with role=superadmin',
        await fsReq('POST', 'users?documentId=newuser1', makeFakeJwt('newuser1'), { role: 'superadmin', name: 'Bad' }));
    expectDenied('New user creates profile with xp=9999',
        await fsReq('POST', 'users?documentId=newuser2', makeFakeJwt('newuser2'), { role: 'student', xp: 9999 }));
    expectAllowed('New user creates profile without role',
        await fsReq('POST', 'users?documentId=newuser3', makeFakeJwt('newuser3'), { name: 'Good User' }));

    expectDenied('Student1 updates own role to superadmin',
        await fsReq('PATCH', 'users/student1', student1Tok, { role: 'superadmin' }, ['role']));
    expectDenied('Student1 manipulates own xp',
        await fsReq('PATCH', 'users/student1', student1Tok, { xp: 99999 }, ['xp']));
    expectDenied('Student1 manipulates own uploads',
        await fsReq('PATCH', 'users/student1', student1Tok, { uploads: 500 }, ['uploads']));
    expectAllowed('Student1 updates own name',
        await fsReq('PATCH', 'users/student1', student1Tok, { name: 'Student One Updated' }, ['name']));
    expectDenied('Student1 updates Student2 name',
        await fsReq('PATCH', 'users/student2', student1Tok, { name: 'Hacked' }, ['name']));

    expectDenied('Admin1 escalates Student1 role to superadmin',
        await fsReq('PATCH', 'users/student1', adminTok, { role: 'superadmin' }, ['role']));
    expectAllowed('Admin1 updates Student1 status',
        await fsReq('PATCH', 'users/student1', adminTok, { status: 'active' }, ['status']));
    expectDenied('Admin1 deletes Student2',
        await fsReq('DELETE', 'users/student2', adminTok));
    expectAllowed('Superadmin deletes newuser3',
        await fsReq('DELETE', 'users/newuser3', superTok));

    console.log('\n[ Emulator 2 — public_profiles/{userId} ]');
    expectAllowed('Unauthenticated read on public_profiles/student1',
        await fsReq('GET', 'public_profiles/student1', null));
    expectDenied('Student1 sets own xp on public_profiles',
        await fsReq('PATCH', 'public_profiles/student1', student1Tok, { xp: 99999 }, ['xp']));
    expectDenied('Student1 sets own rank on public_profiles',
        await fsReq('PATCH', 'public_profiles/student1', student1Tok, { rank: 1 }, ['rank']));
    expectDenied('Student1 sets own collegeId on public_profiles',
        await fsReq('PATCH', 'public_profiles/student1', student1Tok, { collegeId: 'ips' }, ['collegeId']));
    expectAllowed('Student1 updates own name on public_profiles',
        await fsReq('PATCH', 'public_profiles/student1', student1Tok, { name: 'Public Name' }, ['name']));

    console.log('\n[ Emulator 3 — role_invites/{emailId} ]');
    expectDenied('Student1 lists all role_invites',
        await fsReq('GET', 'role_invites', student1Tok));
    expectDenied('Student1 reads other@example.com invite',
        await fsReq('GET', 'role_invites/other@example.com', student1Tok));
    expectDenied('Student1 deletes other@example.com invite',
        await fsReq('DELETE', 'role_invites/other@example.com', student1Tok));
    expectAllowed('Invited user reads own invite',
        await fsReq('GET', 'role_invites/invited@example.com', invitedTok));
    expectAllowed('Admin lists role_invites',
        await fsReq('GET', 'role_invites', adminTok));

    console.log('\n[ Emulator 4 — analytics/{docId} ]');
    expectDenied('Public user overwrites totalViews=999999',
        await fsReq('PATCH', 'analytics/global', null, { totalViews: 999999 }, ['totalViews']));
    expectAllowed('Public user increments totalViews by +1 (100 -> 101)',
        await fsReq('PATCH', 'analytics/global', null, { totalViews: 101 }, ['totalViews']));
    expectDenied('Public user deletes analytics/global',
        await fsReq('DELETE', 'analytics/global', null));

    console.log('\n[ Emulator 5 — notes/{noteId} ]');
    expectAllowed('Uploader updates own note title',
        await fsReq('PATCH', 'notes/note1', student1Tok, { title: 'OS Notes v2' }, ['title']));
    expectDenied('Uploader self-approves own note (status=approved)',
        await fsReq('PATCH', 'notes/note1', student1Tok, { status: 'approved' }, ['status']));
    expectDenied('Uploader changes uploadedBy',
        await fsReq('PATCH', 'notes/note1', student1Tok, { uploadedBy: 'student2' }, ['uploadedBy']));
    expectDenied('Co-Admin tries to overwrite note uploadedBy',
        await fsReq('PATCH', 'notes/note1', coadminTok, { uploadedBy: 'coadmin1' }, ['uploadedBy']));
    expectDenied('Co-Admin tries to inflate note views',
        await fsReq('PATCH', 'notes/note1', coadminTok, { views: 99999 }, ['views']));
    expectAllowed('Co-Admin approves note in own college',
        await fsReq('PATCH', 'notes/note1', coadminTok, { status: 'approved', approvedBy: 'coadmin1' }, ['status', 'approvedBy']));
    expectDenied('Public user inflates note views to 99999',
        await fsReq('PATCH', 'notes/note1', null, { views: 99999 }, ['views']));
    expectAllowed('Public user increments note views by +1 (10 -> 11)',
        await fsReq('PATCH', 'notes/note1', null, { views: 11 }, ['views']));

    console.log('\n' + '='.repeat(60));
    console.log(`EMULATOR RESULT: ${pass} PASS, ${fail} FAIL`);
    process.exit(fail > 0 ? 1 : 0);
}

run().catch(err => {
    console.error('Emulator test runner error:', err);
    process.exit(1);
});
