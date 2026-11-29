// ===========================================================================
// SKiL MATRiX – Phase 6/7 Security & Integrity Test Suite
// Mode: static analysis + structural verification (no DB execution)
// ===========================================================================
const assert = require('assert');
const fs     = require('fs');

const sql   = fs.readFileSync('database/phase6_academic_schema.sql', 'utf8');
const sqlNoComments = sql.split('\n').filter(l => !l.trim().startsWith('--')).join('\n');
const rules = fs.readFileSync('firestore.rules', 'utf8');
const srv   = fs.readFileSync('server/server.js', 'utf8');

let pass = 0, fail = 0, warn = 0;
function check(label, result, note) {
    if (result) { pass++; console.log('  PASS: ' + label); }
    else        { fail++; console.error('  FAIL: ' + label + (note ? ' -- ' + note : '')); }
}
function advisory(label, note) {
    warn++;
    console.log('  ADVISORY: ' + label + (note ? ' -- ' + note : ''));
}

// ===========================================================================
// ISSUE 1 — Firestore Role Escalation (all 4 scenarios)
// ===========================================================================
console.log('\n[ Issue 1 — Firestore role escalation ]');

// Scenario 1: New user cannot self-assign superadmin on create
check('S1 create blocks superadmin self-assign',
    rules.includes("request.resource.data.role == 'student'") &&
    rules.includes("!('role' in request.resource.data)"));

// Scenario 2: New user can create without a role (the NOT IN check covers this)
check('S2 create allows no-role document',
    rules.includes("!('role' in request.resource.data)"));

// Scenario 3: Student cannot update their own role (role not in self-service allowlist)
const updateBlock = rules.substring(rules.indexOf('allow update:'), rules.indexOf('allow delete:'));
check('S3 self-service update does not include role',
    !updateBlock.includes("'role'") || (() => {
        // 'role' may appear only in comments or the admin allowlist -- verify
        const lines = updateBlock.split('\n').filter(l => !l.trim().startsWith('//'));
        const inAllowlist = lines.some(l => l.includes("hasOnly(") && l.includes("'role'"));
        return !inAllowlist;
    })());

// Scenario 4: User cannot modify another user's document (uid check)
check('S4 update requires uid match for self-service branch',
    rules.includes('request.auth.uid == userId'));

// Admin cannot escalate to superadmin (admin allowlist excludes role)
check('admin->superadmin escalation blocked',
    rules.includes("hasRole('admin')") &&
    (() => {
        // Normalize line endings (CRLF → LF) before searching, so this test
        // is not broken by the editor/OS line-ending convention of the rules file.
        const rulesLF = rules.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
        // Locate the allow update: block in users/{userId}
        const updateStart = rulesLF.indexOf('allow update: if');
        const deleteStart = rulesLF.indexOf('allow delete:', updateStart);
        if (updateStart < 0 || deleteStart < 0) return false;
        const updateBlock = rulesLF.substring(updateStart, deleteStart);
        // Find the admin branch: starts at || (hasRole('admin')
        const adminBranchIdx = updateBlock.indexOf("|| (hasRole('admin')");
        if (adminBranchIdx < 0) return false;
        // The admin branch ends at the next top-level || (
        const nextBranchIdx  = updateBlock.indexOf('|| (isSignedIn()', adminBranchIdx);
        const adminBranch    = nextBranchIdx > 0
            ? updateBlock.substring(adminBranchIdx, nextBranchIdx)
            : updateBlock.substring(adminBranchIdx);
        // Admin branch must use hasOnly() and must NOT include 'role' in that list
        return adminBranch.includes("hasOnly(") && !adminBranch.includes("'role'");
    })());

// delete now requires superadmin only
check('delete requires superadmin only (not admin)',
    (() => {
        const delLine = rules.substring(rules.indexOf('allow delete:'), rules.indexOf('allow delete:') + 80);
        return delLine.includes("hasRole('superadmin')") && !delLine.includes("hasRole('admin')");
    })());

// ===========================================================================
// ISSUE 1B — Firestore Hardening (users read, public_profiles, role_invites, analytics, notes)
// ===========================================================================
console.log('\n[ Issue 1B — Firestore collection hardening ]');

check('users/{userId} read is restricted (no allow read: if true)',
    (() => {
        const uBlock = rules.substring(rules.indexOf('match /users/{userId}'), rules.indexOf('match /public_profiles/{userId}'));
        return !uBlock.includes('allow read: if true') &&
               uBlock.includes('request.auth.uid == userId') &&
               uBlock.includes('isAdminOrSuperAdmin()');
    })());

check('users/{userId} self-service update blocks xp, uploads, downloads, notesCount',
    (() => {
        const uBlock = rules.substring(rules.indexOf('match /users/{userId}'), rules.indexOf('match /public_profiles/{userId}'));
        const selfBranch = uBlock.substring(uBlock.indexOf('|| (isSignedIn()'), uBlock.indexOf('allow delete:'));
        return selfBranch.includes('hasOnly(') &&
               !selfBranch.includes("'xp'") &&
               !selfBranch.includes("'uploads'") &&
               !selfBranch.includes("'downloads'") &&
               !selfBranch.includes("'notesCount'");
    })());

check('public_profiles/{userId} allows public read and blocks owner from setting xp, rank, collegeId',
    (() => {
        const pBlock = rules.substring(rules.indexOf('match /public_profiles/{userId}'), rules.indexOf('match /notes/{noteId}'));
        const ownerBranch = pBlock.substring(pBlock.indexOf('|| (isSignedIn()'));
        return pBlock.includes('allow read: if true') &&
               ownerBranch.includes('hasOnly(') &&
               !ownerBranch.includes("'role'") &&
               !ownerBranch.includes("'email'") &&
               !ownerBranch.includes("'xp'") &&
               !ownerBranch.includes("'rank'") &&
               !ownerBranch.includes("'collegeId'");
    })());

check('role_invites/{emailId} blocks cross-user list/read/delete',
    (() => {
        const rBlock = rules.substring(rules.indexOf('match /role_invites/{emailId}'), rules.indexOf('match /analytics/{docId}'));
        return !rBlock.includes('allow read, delete: if isSignedIn()') &&
               rBlock.includes('allow list: if isAdminOrSuperAdmin()') &&
               rBlock.includes('request.auth.token.email == emailId');
    })());

check('analytics/{docId} removes allow write: if true and restricts non-admin updates to +1 counters',
    (() => {
        const aBlock = rules.substring(rules.indexOf('match /analytics/{docId}'), rules.indexOf('match /presence/{userId}'));
        return !aBlock.includes('allow write: if true') &&
               aBlock.includes('allow create, delete: if isAdminOrSuperAdmin()') &&
               aBlock.includes("hasOnly(['totalViews', 'totalDownloads', 'updatedAt'])") &&
               aBlock.includes("isValidCounterIncrement('totalViews')");
    })());

check('notes/{noteId} uploader, coadmin, and public counter updates are properly restricted',
    (() => {
        const nBlock = rules.substring(rules.indexOf('match /notes/{noteId}'), rules.indexOf('match /likes/{userId}'));
        const coadminBranch = nBlock.substring(nBlock.indexOf("hasRole('coadmin')"), nBlock.indexOf('resource.data.uploadedBy == request.auth.uid'));
        const uploaderBranch = nBlock.substring(nBlock.indexOf('resource.data.uploadedBy == request.auth.uid'));
        return coadminBranch.includes('affectedKeys().hasOnly(') &&
               !coadminBranch.includes("'uploadedBy'") &&
               !coadminBranch.includes("'collegeId'") &&
               uploaderBranch.includes('affectedKeys().hasOnly(') &&
               !uploaderBranch.includes("'status'") &&
               !uploaderBranch.includes("'approvedBy'") &&
               !uploaderBranch.includes("'uploadedBy'") &&
               !uploaderBranch.includes("'collegeId'") &&
               nBlock.includes("isValidCounterIncrement('views')") &&
               nBlock.includes("isValidCounterIncrement('downloads')");
    })());

// ===========================================================================
// ISSUE 2 — Composite Foreign Keys
// ===========================================================================
console.log('\n[ Issue 2 — Composite foreign keys ]');

// academic_streams exposes UNIQUE(id, college_id)
check('academic_streams UNIQUE(id, college_id) present',
    sql.includes('UNIQUE (id, college_id)'));

// academic_branches composite FK to streams
check('academic_branches FOREIGN KEY (stream_id, college_id) REFERENCES academic_streams(id, college_id)',
    sql.includes('FOREIGN KEY (stream_id, college_id)') &&
    sql.includes('REFERENCES academic_streams (id, college_id)'));

// academic_branches exposes UNIQUE(id, stream_id, college_id)
check('academic_branches UNIQUE(id, stream_id, college_id) present',
    sql.includes('UNIQUE (id, stream_id, college_id)'));

// academic_branches exposes UNIQUE(id, college_id) for co_admins FK
check('academic_branches uq_branches_id_college (for co_admins FK)',
    sql.includes('uq_branches_id_college'));

// college_subjects paired-null CHECK
check('college_subjects chk_subjects_uuid_pair CHECK present',
    sql.includes('chk_subjects_uuid_pair') &&
    sql.includes('(academic_stream_id IS NULL) = (academic_branch_id IS NULL)'));

// college_subjects composite FK on stream (stream_id, college_id)
check('college_subjects composite FK (academic_stream_id, college_id) -> academic_streams(id, college_id)',
    sql.includes('fk_subjects_stream_college') &&
    sql.includes('FOREIGN KEY (academic_stream_id, college_id)') &&
    sql.includes('REFERENCES academic_streams (id, college_id)'));

// college_subjects composite FK on branch (branch_id, stream_id, college_id)
check('college_subjects composite FK (academic_branch_id, academic_stream_id, college_id) -> academic_branches',
    sql.includes('fk_subjects_branch_stream_college') &&
    sql.includes('FOREIGN KEY (academic_branch_id, academic_stream_id, college_id)') &&
    /REFERENCES (?:public\.)?academic_branches \(id, stream_id, college_id\)/.test(sql));

// co_admins composite FK (academic_branch_id, college_id) -> academic_branches(id, college_id)
check('co_admins composite FK (academic_branch_id, college_id) -> academic_branches(id, college_id)',
    sql.includes('fk_coadmins_branch_college') &&
    sql.includes('FOREIGN KEY (academic_branch_id, college_id)') &&
    /REFERENCES (?:public\.)?academic_branches \(id, college_id\)/.test(sql));

// No scalar-only FK on the new UUID columns (old simple REFERENCES removed)
check('college_subjects has no raw scalar REFERENCES academic_streams(id) line in Section 7',
    (() => {
        const s7 = sql.substring(sql.indexOf('SECTION 7'), sql.indexOf('SECTION 8'));
        // The old simple REFERENCES pattern should be gone
        return !s7.includes('UUID REFERENCES academic_streams(id)') &&
               !s7.includes('UUID REFERENCES academic_branches(id)');
    })());

// PostgreSQL compatibility: NO unsupported ADD CONSTRAINT IF NOT EXISTS
check('no unsupported ADD CONSTRAINT IF NOT EXISTS anywhere in SQL',
    !sqlNoComments.includes('ADD CONSTRAINT IF NOT EXISTS'));

// Idempotent pg_constraint checks for all 5 Section 7 constraints
check('Section 7 uses pg_constraint idempotency checks for all 5 constraints',
    (() => {
        const s7 = sql.substring(sql.indexOf('SECTION 7'), sql.indexOf('SECTION 8'));
        const matches = s7.match(/FROM pg_constraint/g) || [];
        return matches.length === 5;
    })());

// Composite FKs in Section 7 use ON DELETE RESTRICT (not ON DELETE SET NULL)
check('Section 7 composite FKs use ON DELETE RESTRICT (no ON DELETE SET NULL)',
    (() => {
        const s7 = sqlNoComments.substring(sqlNoComments.indexOf('ALTER TABLE college_subjects'), sqlNoComments.indexOf('ALTER TABLE academic_streams ENABLE ROW LEVEL SECURITY'));
        const restrictMatches = s7.match(/ON DELETE RESTRICT/g) || [];
        return restrictMatches.length === 3 && !s7.includes('ON DELETE SET NULL');
    })());

// ===========================================================================
// ISSUE 3 — Append-only audit logs
// ===========================================================================
console.log('\n[ Issue 3 — Append-only audit logs ]');

check('academic_audit_logs RLS enabled',
    sql.includes('ALTER TABLE academic_audit_logs ENABLE ROW LEVEL SECURITY'));

check('REVOKE UPDATE, DELETE, TRUNCATE from PUBLIC, anon, authenticated, service_role',
    sql.includes('REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.academic_audit_logs FROM PUBLIC, anon, authenticated, service_role'));

check('GRANT INSERT, SELECT to service_role only (revoked from anon/authenticated)',
    sql.includes('REVOKE INSERT, SELECT ON TABLE public.academic_audit_logs FROM PUBLIC, anon, authenticated') &&
    sql.includes('GRANT INSERT, SELECT ON TABLE public.academic_audit_logs TO service_role'));

check('immutable trigger trg_academic_audit_logs_immutable rejects UPDATE/DELETE',
    sql.includes('CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()') &&
    sql.includes('trg_academic_audit_logs_immutable') &&
    sql.includes('BEFORE UPDATE OR DELETE ON public.academic_audit_logs'));

check('explicit DENY UPDATE policy on audit_logs',
    sql.includes("deny_update_audit_logs") &&
    sql.includes('FOR UPDATE USING (false)'));

check('explicit DENY DELETE policy on audit_logs',
    sql.includes("deny_delete_audit_logs") &&
    sql.includes('FOR DELETE USING (false)'));

check('no SELECT policy on audit_logs (anon cannot read)',
    (() => {
        const auditSection = sql.substring(
            sql.indexOf('academic_audit_logs ENABLE ROW LEVEL'),
            sql.indexOf('SECTION 9', sql.indexOf('academic_audit_logs ENABLE'))
        );
        return !auditSection.includes('FOR SELECT');
    })());

// All academic write endpoints execute transactional RPCs with in-transaction audit logs
const academicSection = srv.substring(srv.indexOf('// ACADEMIC TAXONOMY API'), srv.indexOf('// Serve Static Files'));
check('no silent fire-and-forget logAcademicAudit catch block in server.js',
    !academicSection.includes('Audit log insert failed'));

const rpcNames = [
    'academic_upsert_college_with_audit',
    'academic_create_stream_with_audit',
    'academic_update_stream_with_audit',
    'academic_create_branch_with_audit',
    'academic_update_branch_with_audit',
    'academic_create_global_stream_template_with_audit',
    'academic_update_global_stream_template_with_audit',
    'academic_create_global_branch_template_with_audit',
    'academic_update_global_branch_template_with_audit'
];
check('all 9 academic write endpoints invoke transactional *_with_audit RPCs',
    rpcNames.every(fn => academicSection.includes(fn) && sql.includes('CREATE OR REPLACE FUNCTION ' + fn)));

check('all 9 transactional RPCs revoke PUBLIC and grant EXECUTE to service_role only',
    rpcNames.every(fn =>
        sql.includes('REVOKE ALL ON FUNCTION ' + fn) &&
        sql.includes('GRANT EXECUTE ON FUNCTION ' + fn)
    ));

// ===========================================================================
// ISSUE 4 — Optimistic concurrency
// ===========================================================================
console.log('\n[ Issue 4 — Optimistic concurrency ]');

// Version trigger defined in SQL
check('increment_row_version trigger function defined',
    sql.includes('CREATE OR REPLACE FUNCTION increment_row_version()'));

check('trg_branches_version trigger on academic_branches',
    sql.includes('trg_branches_version') &&
    sql.includes('BEFORE UPDATE ON academic_branches'));

check('trg_streams_version trigger on academic_streams',
    sql.includes('trg_streams_version') &&
    sql.includes('BEFORE UPDATE ON academic_streams'));

check('trg_global_stream_templates_version trigger on global_stream_templates',
    sql.includes('trg_global_stream_templates_version') &&
    sql.includes('BEFORE UPDATE ON global_stream_templates'));

check('trg_global_branch_templates_version trigger on global_branch_templates',
    sql.includes('trg_global_branch_templates_version') &&
    sql.includes('BEFORE UPDATE ON global_branch_templates'));

// Trigger increments version correctly (NEW.version := OLD.version + 1)
check('trigger body increments version atomically',
    sql.includes('NEW.version := OLD.version + 1'));

// Mandatory expected_version helper in server.js
check('server.js enforces mandatory positive-integer expected_version via parseRequiredExpectedVersion',
    academicSection.includes('function parseRequiredExpectedVersion(req, res)') &&
    academicSection.includes('!Number.isInteger(v) || v < 1'));

// All 4 PATCH handlers call parseRequiredExpectedVersion
check('all 4 PATCH handlers (streams, branches, global stream/branch templates) require expected_version',
    (academicSection.match(/=\s*parseRequiredExpectedVersion\(req, res\)/g) || []).length === 4);

// Shared 409 conflict response handler returns current_version
check('sendTransactionalRpcResponse returns 409 with current_version on conflict',
    academicSection.includes("res.status(409)") &&
    academicSection.includes("current_version: rpcData.current_version"));

// Transactional update RPCs check version atomically and return conflict without writing audit log
check('transactional update RPCs check v_prev.version <> p_expected_version before UPDATE/audit',
    (sql.match(/IF v_prev\.version <> p_expected_version THEN/g) || []).length === 4);

// ===========================================================================
// ISSUE 5 — Legacy compatibility
// ===========================================================================
console.log('\n[ Issue 5 — Legacy compatibility ]');

check('college_subjects legacy branch_id column not dropped (ADD COLUMN only)',
    sql.includes('ADD COLUMN IF NOT EXISTS academic_stream_id') &&
    !sql.includes('DROP COLUMN') || (() => {
        // DROP COLUMN only appears in ROLLBACK section
        const fwdSQL = sql.substring(0, sql.indexOf('ROLLBACK SECTION'));
        return !fwdSQL.includes('DROP COLUMN');
    })());

check('approved_notes not referenced in forward SQL (no migration touch)',
    (() => {
        const fwdSQL = sql.substring(0, sql.indexOf('ROLLBACK SECTION'));
        return !fwdSQL.includes('approved_notes');
    })());

check('legacy text branch_id preserved in co_admins (ADD COLUMN only, no DROP)',
    (() => {
        const fwdSQL = sql.substring(0, sql.indexOf('ROLLBACK SECTION'));
        const s7 = fwdSQL.substring(fwdSQL.indexOf('SECTION 7'));
        return !s7.includes("DROP COLUMN") &&
               s7.includes('ADD COLUMN IF NOT EXISTS academic_branch_id') &&
               !s7.includes("DROP COLUMN IF EXISTS branch_id");
    })());

check('academic_legacy_mappings table present',
    sql.includes('CREATE TABLE IF NOT EXISTS academic_legacy_mappings'));

check('ambiguous flag in legacy_mappings (manual review)',
    sql.includes('ambiguous') && sql.includes('ambiguity_reason'));

// ===========================================================================
// ISSUE 6 — Global Template RPC
// ===========================================================================
console.log('\n[ Issue 6 — Global Template RPC ]');

check('RPC SECURITY DEFINER',
    sql.includes('SECURITY DEFINER'));

check('RPC SET search_path = pg_catalog, public',
    sql.includes('SET search_path = pg_catalog, public'));

check('RPC SELECT FOR UPDATE row lock',
    sql.includes('FOR UPDATE'));

check('RPC copy-once guard (raises exception if streams already exist)',
    sql.includes('Copy-once guard prevents overwrite'));

check('REVOKE ALL ON FUNCTION from PUBLIC',
    sql.includes('REVOKE ALL ON FUNCTION copy_global_templates_to_college(TEXT, TEXT) FROM PUBLIC'));

check('GRANT EXECUTE to service_role only',
    sql.includes('GRANT EXECUTE ON FUNCTION copy_global_templates_to_college(TEXT, TEXT) TO service_role'));

check('RPC audit INSERT inside transaction (rolls back on exception)',
    sql.includes("action,\n        'copy_global_template'") ||
    sql.includes("'copy_global_template'"));

check('RPC branch counter uses RETURNING id INTO v_new_branch_id',
    sql.includes('RETURNING id INTO v_new_branch_id') &&
    sql.includes('IF v_new_branch_id IS NOT NULL THEN'));

check('RPC zero-active-template case returns success: false without misleading state',
    sql.includes("'no_active_templates'") &&
    sql.includes("'success',    false"));

check('Realtime publication additions check pg_publication_tables idempotently',
    (() => {
        const s10 = sql.substring(sql.indexOf('SECTION 10'), sql.indexOf('SECTION 11'));
        return s10.includes('FROM pg_publication_tables') && s10.includes('ALTER PUBLICATION supabase_realtime ADD TABLE');
    })());

check('RPC in rollback section (can be dropped)',
    sql.includes('DROP FUNCTION IF EXISTS copy_global_templates_to_college(TEXT, TEXT)'));

check('Rollback separated into Pre-Data Schema Rollback (A) and Data-Preserving Recovery (B)',
    sql.includes('ROLLBACK SECTION A') &&
    sql.includes('ROLLBACK SECTION B'));

// ===========================================================================
// Summary
// ===========================================================================
console.log('\n' + '='.repeat(60));
console.log('RESULT: ' + pass + ' PASS, ' + fail + ' FAIL, ' + warn + ' ADVISORY');
if (fail > 0) console.error('Action required: ' + fail + ' checks failed.');
else console.log('All checks passed. No corrections needed beyond advisories.');
process.exit(fail > 0 ? 1 : 0);
