// Storage fallback order + requireSuperAdmin + logAcademicAudit tests
const assert = require('assert');

// ── Test 1: Storage fallback order ───────────────────────────────────────────
// The actual implementation uses dynamic supabaseClients array + cloudflare_r2 ID.
// Order: supabaseClients[0] (primary) -> cloudflare_r2 -> supabaseClients[1+] (secondary)
const uploadHelperSrc = require('fs').readFileSync('js/upload-helper.js','utf8');

// Comment declares the exact order
assert.ok(uploadHelperSrc.includes('1. Primary Supabase -> 2. Cloudflare R2 -> 3. Secondary Supabase'),
    'Fallback comment must declare correct order');
// r2 slot is pushed before the secondary Supabase loop
const r2PushIdx     = uploadHelperSrc.indexOf("push({ type: 'r2', id: 'cloudflare_r2' })");
const secondaryLoop = uploadHelperSrc.indexOf('for (let i = 1; i < supabaseClients.length');
assert.ok(r2PushIdx > 0,       'cloudflare_r2 must be pushed into storageTargets');
assert.ok(secondaryLoop > 0,   'Secondary supabase loop must exist');
assert.ok(r2PushIdx < secondaryLoop, 'R2 must be pushed before secondary Supabase loop');
console.log('PASS 1: Fallback order is primary -> cloudflare_r2 -> secondary Supabase(s)');

// ── Test 2: No permanent DELETE in academic section ───────────────────────────
const serverSrc = require('fs').readFileSync('server/server.js','utf8');
const academicStart = serverSrc.indexOf('// ACADEMIC TAXONOMY API');
const staticStart   = serverSrc.indexOf('// Serve Static Files');
const academic = serverSrc.substring(academicStart, staticStart);

assert.ok(!academic.includes("app.delete('/api/academic/streams"),  'No DELETE /academic/streams');
assert.ok(!academic.includes("app.delete('/api/academic/branches"), 'No DELETE /academic/branches');
console.log('PASS 2: No permanent DELETE endpoints in academic section');

// ── Test 3: requireSuperAdmin uid from token only ─────────────────────────────
const reqSuperAdmin = serverSrc.substring(
    serverSrc.indexOf('async function requireSuperAdmin'),
    serverSrc.indexOf('async function logAcademicAudit')
);
assert.ok(reqSuperAdmin.includes('const uid = decoded.uid;'),
    'UID must be derived from decoded token, not request body');
assert.ok(!reqSuperAdmin.includes('req.body.uid'), 'No req.body.uid usage in requireSuperAdmin');
console.log('PASS 3: requireSuperAdmin derives UID from verified token only');

// ── Test 4: logAcademicAudit includes request_id ──────────────────────────────
const logAuditStart = serverSrc.indexOf('async function logAcademicAudit');
const logAuditEnd   = serverSrc.indexOf('app.get(\'/api/academic/tree\'', logAuditStart);
const logAuditFn    = serverSrc.substring(logAuditStart, logAuditEnd);
assert.ok(logAuditFn.includes('request_id:'), 'logAcademicAudit must include request_id field');
assert.ok(logAuditFn.includes('new_values:'), 'logAcademicAudit must use new_values column');
console.log('PASS 4: logAcademicAudit includes request_id and new_values');

// ── Test 5: Firestore rule blocks superadmin self-assign ──────────────────────
const firestoreRules = require('fs').readFileSync('firestore.rules','utf8');
assert.ok(firestoreRules.includes("request.resource.data.role == 'student'"),
    'Firestore create must block self-assigned superadmin');
assert.ok(!firestoreRules.includes("allow create: if isSignedIn() && (request.auth.uid == userId);"),
    'Old unrestricted create must be gone');
console.log('PASS 5: Firestore create rule blocks superadmin self-assignment');

// ── Test 6: SQL file has rollback section ─────────────────────────────────────
const sql = require('fs').readFileSync('database/phase6_academic_schema.sql','utf8');
assert.ok(sql.includes('ROLLBACK SECTION'), 'SQL must include rollback section');
assert.ok(sql.includes('DO NOT EXECUTE'), 'SQL must carry DO NOT EXECUTE warning');
assert.ok(sql.includes('copy_global_templates_to_college'), 'SQL must define the RPC');
assert.ok(sql.includes('SECURITY DEFINER'), 'RPC must be SECURITY DEFINER');
assert.ok(sql.includes('REVOKE ALL ON FUNCTION'), 'RPC must revoke public execute');
assert.ok(sql.includes('GRANT EXECUTE ON FUNCTION'), 'RPC must grant to service_role');
assert.ok(sql.includes('academic_legacy_mappings'), 'SQL must define legacy mappings table');
assert.ok(sql.includes('UNIQUE (id, college_id)'), 'academic_streams must expose composite unique for FK');
assert.ok(sql.includes('FOREIGN KEY (stream_id, college_id)\n        REFERENCES academic_streams (id, college_id)'),
    'academic_branches must have composite FK');
console.log('PASS 6: Phase 6 SQL structure verified (rollback, RPC, legacy mappings, composite FK)');

// ── Summary ───────────────────────────────────────────────────────────────────
console.log('\nAll 6 tests PASSED.');
