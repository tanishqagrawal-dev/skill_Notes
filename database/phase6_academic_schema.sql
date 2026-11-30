-- ============================================================================
-- SKiL MATRiX – Phase 6: Academic Taxonomy Schema
-- ============================================================================
-- STATUS  : PREPARED FOR REVIEW — DO NOT EXECUTE ON PRODUCTION WITHOUT AUTHORIZATION
-- Target  : Supabase Primary (begbdglouistmaughmot.supabase.co)
-- Branch  : new-feat
-- Author  : Antigravity (Phase 6 build)
-- Date    : 2026-11-29
--
-- SAFETY RULES:
--   • No existing columns are dropped or renamed.
--   • No existing rows are modified.
--   • All new columns are nullable (backward compatible).
--   • Legacy text identifiers (branch_id, branch, stream) are PRESERVED.
--   • New UUID references are added ALONGSIDE old columns.
--   • The academic_legacy_mappings table bridges old ↔ new identifiers.
--   • No production SQL is executed by this script alone.
-- ============================================================================

-- ============================================================================
-- SECTION 1: Extend existing `colleges` table (non-breaking)
-- ============================================================================

-- Add status lifecycle column (default active so existing rows are unaffected)
ALTER TABLE colleges
    ADD COLUMN IF NOT EXISTS status       TEXT        NOT NULL DEFAULT 'active'
                                          CHECK (status IN ('active', 'archived')),
    ADD COLUMN IF NOT EXISTS created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    ADD COLUMN IF NOT EXISTS updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    ADD COLUMN IF NOT EXISTS version      INTEGER     NOT NULL DEFAULT 1;

-- ============================================================================
-- SECTION 2: academic_streams
--   Direct ownership: stream belongs to exactly one college.
--   UNIQUE(id, college_id) is exposed so academic_branches can reference it
--   via a composite FK, guaranteeing branch.college_id == stream.college_id.
-- ============================================================================

CREATE TABLE IF NOT EXISTS academic_streams (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    college_id  TEXT        NOT NULL
                            REFERENCES colleges(id)
                            ON DELETE RESTRICT,          -- never cascade
    stream_key  TEXT        NOT NULL
                            CHECK (stream_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    name        TEXT        NOT NULL CHECK (length(trim(name)) > 0),
    icon        TEXT        NOT NULL DEFAULT '🎓',
    sort_order  INTEGER     NOT NULL DEFAULT 0,
    is_active   BOOLEAN     NOT NULL DEFAULT true,
    version     INTEGER     NOT NULL DEFAULT 1,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- Composite unique: one stream_key per college
    UNIQUE (college_id, stream_key),

    -- Expose composite (id, college_id) so branches can FK to it atomically
    UNIQUE (id, college_id)
);

CREATE INDEX IF NOT EXISTS idx_academic_streams_college
    ON academic_streams (college_id);

CREATE INDEX IF NOT EXISTS idx_academic_streams_active
    ON academic_streams (college_id, is_active);

-- ============================================================================
-- SECTION 3: academic_branches
--   Direct ownership: branch belongs to exactly one stream (and by extension,
--   one college). The composite FK on (stream_id, college_id) guarantees the
--   branch's college_id always equals the stream's college_id at DB level.
-- ============================================================================

CREATE TABLE IF NOT EXISTS academic_branches (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    stream_id   UUID        NOT NULL,
    college_id  TEXT        NOT NULL
                            REFERENCES colleges(id)
                            ON DELETE RESTRICT,
    branch_key  TEXT        NOT NULL
                            CHECK (branch_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    name        TEXT        NOT NULL CHECK (length(trim(name)) > 0),
    icon        TEXT        NOT NULL DEFAULT '💻',
    sort_order  INTEGER     NOT NULL DEFAULT 0,
    is_active   BOOLEAN     NOT NULL DEFAULT true,
    version     INTEGER     NOT NULL DEFAULT 1,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- Composite unique: one branch_key per stream
    UNIQUE (stream_id, branch_key),

    -- Expose composite (id, stream_id, college_id) so college_subjects can FK to it
    -- This lets us verify branch->college ownership at the DB level for subject rows
    UNIQUE (id, stream_id, college_id),

    -- Composite FK: ensures branch.college_id == stream.college_id
    CONSTRAINT fk_branch_stream_college
        FOREIGN KEY (stream_id, college_id)
        REFERENCES academic_streams (id, college_id)
        ON DELETE RESTRICT
        DEFERRABLE INITIALLY DEFERRED
);

CREATE INDEX IF NOT EXISTS idx_academic_branches_stream
    ON academic_branches (stream_id);

CREATE INDEX IF NOT EXISTS idx_academic_branches_college
    ON academic_branches (college_id);

CREATE INDEX IF NOT EXISTS idx_academic_branches_active
    ON academic_branches (stream_id, is_active);

-- ============================================================================
-- SECTION 4: Global copy-only templates (never auto-synced to colleges)
-- ============================================================================

CREATE TABLE IF NOT EXISTS global_stream_templates (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    stream_key  TEXT        NOT NULL UNIQUE
                            CHECK (stream_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    name        TEXT        NOT NULL CHECK (length(trim(name)) > 0),
    icon        TEXT        NOT NULL DEFAULT '🎓',
    sort_order  INTEGER     NOT NULL DEFAULT 0,
    is_active   BOOLEAN     NOT NULL DEFAULT true,
    version     INTEGER     NOT NULL DEFAULT 1,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS global_branch_templates (
    id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    stream_template_id  UUID        NOT NULL
                                    REFERENCES global_stream_templates(id)
                                    ON DELETE RESTRICT,
    branch_key          TEXT        NOT NULL
                                    CHECK (branch_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    name                TEXT        NOT NULL CHECK (length(trim(name)) > 0),
    icon                TEXT        NOT NULL DEFAULT '💻',
    sort_order          INTEGER     NOT NULL DEFAULT 0,
    is_active           BOOLEAN     NOT NULL DEFAULT true,
    version             INTEGER     NOT NULL DEFAULT 1,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- Composite unique: one branch_key per stream template
    UNIQUE (stream_template_id, branch_key),

    -- Expose composite for potential downstream FKs
    UNIQUE (id, stream_template_id)
);

CREATE INDEX IF NOT EXISTS idx_global_branch_templates_stream
    ON global_branch_templates (stream_template_id);

-- ============================================================================
-- SECTION 5: Legacy mapping table
--   Maps old text-based identifiers to new UUID academic records.
--   Records are NEVER automatically overwritten — only inserted when the
--   mapping can be established unambiguously.
--   ambiguous = true flags records that need manual review.
-- ============================================================================

CREATE TABLE IF NOT EXISTS academic_legacy_mappings (
    id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    legacy_college_id   TEXT        NOT NULL,       -- e.g. 'medicaps'
    legacy_stream_text  TEXT,                       -- e.g. 'B.Tech'
    legacy_branch_text  TEXT,                       -- e.g. 'cse', 'Computer Science', 'ADVANCED AI-IBM'
    academic_stream_id  UUID        REFERENCES academic_streams(id)  ON DELETE SET NULL,
    academic_branch_id  UUID        REFERENCES academic_branches(id) ON DELETE SET NULL,
    ambiguous           BOOLEAN     NOT NULL DEFAULT false,
    ambiguity_reason    TEXT,                       -- human-readable note if ambiguous
    resolved_by         TEXT,                       -- actor UID who confirmed the mapping
    resolved_at         TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- One mapping per unique legacy triple
    UNIQUE (legacy_college_id, legacy_stream_text, legacy_branch_text)
);

CREATE INDEX IF NOT EXISTS idx_legacy_mappings_college
    ON academic_legacy_mappings (legacy_college_id);

CREATE INDEX IF NOT EXISTS idx_legacy_mappings_ambiguous
    ON academic_legacy_mappings (ambiguous)
    WHERE ambiguous = true;

-- ============================================================================
-- SECTION 6: Audit log (append-only; enforced via privileges, trigger, and RLS)
-- ============================================================================

CREATE TABLE IF NOT EXISTS academic_audit_logs (
    id              BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_uid       TEXT        NOT NULL,
    actor_email     TEXT,
    action          TEXT        NOT NULL,            -- e.g. 'create_stream', 'archive_branch'
    entity_type     TEXT        NOT NULL,
    entity_id       TEXT        NOT NULL,
    college_id      TEXT,
    previous_values JSONB,                           -- snapshot before change
    new_values      JSONB,                           -- snapshot after change (or operation payload)
    request_id      TEXT,                            -- caller-supplied UUID for idempotency tracing
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_college
    ON academic_audit_logs (college_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_actor
    ON academic_audit_logs (actor_uid, created_at DESC);

-- Append-only trigger: rejects UPDATE and DELETE even from privileged roles
-- (e.g., service_role, which bypasses RLS).
CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
    RAISE EXCEPTION 'academic_audit_logs is append-only: % is not permitted', TG_OP;
END;
$$;

DROP TRIGGER IF EXISTS trg_academic_audit_logs_immutable ON public.academic_audit_logs;
CREATE TRIGGER trg_academic_audit_logs_immutable
    BEFORE UPDATE OR DELETE ON public.academic_audit_logs
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_audit_log_mutation();

-- ============================================================================
-- SECTION 7: Extend existing tables with nullable UUID migration references
--   Legacy columns (branch_id, branch, stream, etc.) are NOT touched.
--   Only new nullable UUID columns are added, with composite FKs that enforce
--   college ownership at the database level.
--   All constraints are added idempotently via pg_constraint checks (PostgreSQL
--   does not support ADD CONSTRAINT IF NOT EXISTS).
--   All composite FKs use ON DELETE RESTRICT (never SET NULL, because
--   college_id is NOT NULL and archive-only policy forbids hard deletes).
-- ============================================================================

-- Step 7a: college_subjects — add nullable UUID refs
ALTER TABLE college_subjects
    ADD COLUMN IF NOT EXISTS academic_stream_id  UUID,
    ADD COLUMN IF NOT EXISTS academic_branch_id  UUID;

-- Step 7b: Ensure academic_branches exposes UNIQUE (id, college_id) for co_admins FK
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
          FROM pg_constraint c
          JOIN pg_class t ON t.oid = c.conrelid
          JOIN pg_namespace n ON n.oid = t.relnamespace
         WHERE c.conname = 'uq_branches_id_college'
           AND t.relname = 'academic_branches'
           AND n.nspname = 'public'
    ) THEN
        ALTER TABLE public.academic_branches
            ADD CONSTRAINT uq_branches_id_college
                UNIQUE (id, college_id);
    END IF;
END
$$;

-- Step 7c: Paired-null consistency CHECK on college_subjects
--   A subject cannot reference a branch without also referencing its stream.
--   Either both are set or both are null.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
          FROM pg_constraint c
          JOIN pg_class t ON t.oid = c.conrelid
          JOIN pg_namespace n ON n.oid = t.relnamespace
         WHERE c.conname = 'chk_subjects_uuid_pair'
           AND t.relname = 'college_subjects'
           AND n.nspname = 'public'
    ) THEN
        ALTER TABLE public.college_subjects
            ADD CONSTRAINT chk_subjects_uuid_pair
                CHECK (
                    (academic_stream_id IS NULL) = (academic_branch_id IS NULL)
                );
    END IF;
END
$$;

-- Step 7d: Composite FK on college_subjects — stream must belong to same college
--   Uses ON DELETE RESTRICT because college_id is NOT NULL.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
          FROM pg_constraint c
          JOIN pg_class t ON t.oid = c.conrelid
          JOIN pg_namespace n ON n.oid = t.relnamespace
         WHERE c.conname = 'fk_subjects_stream_college'
           AND t.relname = 'college_subjects'
           AND n.nspname = 'public'
    ) THEN
        ALTER TABLE public.college_subjects
            ADD CONSTRAINT fk_subjects_stream_college
                FOREIGN KEY (academic_stream_id, college_id)
                REFERENCES public.academic_streams (id, college_id)
                ON DELETE RESTRICT
                DEFERRABLE INITIALLY DEFERRED;
    END IF;
END
$$;

-- Step 7e: Composite FK on college_subjects — branch must belong to same stream & college
--   Uses ON DELETE RESTRICT because college_id is NOT NULL.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
          FROM pg_constraint c
          JOIN pg_class t ON t.oid = c.conrelid
          JOIN pg_namespace n ON n.oid = t.relnamespace
         WHERE c.conname = 'fk_subjects_branch_stream_college'
           AND t.relname = 'college_subjects'
           AND n.nspname = 'public'
    ) THEN
        ALTER TABLE public.college_subjects
            ADD CONSTRAINT fk_subjects_branch_stream_college
                FOREIGN KEY (academic_branch_id, academic_stream_id, college_id)
                REFERENCES public.academic_branches (id, stream_id, college_id)
                ON DELETE RESTRICT
                DEFERRABLE INITIALLY DEFERRED;
    END IF;
END
$$;

-- Step 7f: co_admins — add nullable UUID refs
ALTER TABLE co_admins
    ADD COLUMN IF NOT EXISTS academic_branch_id  UUID,
    ADD COLUMN IF NOT EXISTS academic_stream_id  UUID;

-- Step 7g: Composite FK on co_admins — branch must belong to same college
--   Uses ON DELETE RESTRICT because college_id is NOT NULL.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
          FROM pg_constraint c
          JOIN pg_class t ON t.oid = c.conrelid
          JOIN pg_namespace n ON n.oid = t.relnamespace
         WHERE c.conname = 'fk_coadmins_branch_college'
           AND t.relname = 'co_admins'
           AND n.nspname = 'public'
    ) THEN
        ALTER TABLE public.co_admins
            ADD CONSTRAINT fk_coadmins_branch_college
                FOREIGN KEY (academic_branch_id, college_id)
                REFERENCES public.academic_branches (id, college_id)
                ON DELETE RESTRICT
                DEFERRABLE INITIALLY DEFERRED;
    END IF;
END
$$;

-- ============================================================================
-- SECTION 8: Row Level Security & Privilege Hardening
-- ============================================================================

-- academic_streams: anon read-only; writes via service_role only
ALTER TABLE academic_streams ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anon_read_academic_streams" ON academic_streams;
CREATE POLICY "anon_read_academic_streams"
    ON academic_streams FOR SELECT USING (true);

-- academic_branches: anon read-only
ALTER TABLE academic_branches ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anon_read_academic_branches" ON academic_branches;
CREATE POLICY "anon_read_academic_branches"
    ON academic_branches FOR SELECT USING (true);

-- global_stream_templates: anon read-only
ALTER TABLE global_stream_templates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anon_read_global_stream_templates" ON global_stream_templates;
CREATE POLICY "anon_read_global_stream_templates"
    ON global_stream_templates FOR SELECT USING (true);

-- global_branch_templates: anon read-only
ALTER TABLE global_branch_templates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anon_read_global_branch_templates" ON global_branch_templates;
CREATE POLICY "anon_read_global_branch_templates"
    ON global_branch_templates FOR SELECT USING (true);

-- academic_legacy_mappings: anon read-only (backend writes via service_role)
ALTER TABLE academic_legacy_mappings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anon_read_legacy_mappings" ON academic_legacy_mappings;
CREATE POLICY "anon_read_legacy_mappings"
    ON academic_legacy_mappings FOR SELECT USING (true);

-- academic_audit_logs: NO anon/authenticated read, insert, update, or delete.
--   1. Privileges: REVOKE UPDATE, DELETE, TRUNCATE from PUBLIC, anon,
--      authenticated, and service_role; REVOKE INSERT, SELECT from PUBLIC,
--      anon, authenticated; GRANT INSERT, SELECT to service_role only.
--   2. Trigger: trg_academic_audit_logs_immutable rejects UPDATE/DELETE even
--      for roles that bypass RLS (such as service_role).
--   3. RLS: Enabled with explicit deny policies for UPDATE/DELETE on non-bypass
--      roles and no SELECT/INSERT policy for anon/authenticated.
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.academic_audit_logs FROM PUBLIC, anon, authenticated, service_role;
REVOKE INSERT, SELECT ON TABLE public.academic_audit_logs FROM PUBLIC, anon, authenticated;
GRANT INSERT, SELECT ON TABLE public.academic_audit_logs TO service_role;

ALTER TABLE academic_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "deny_update_audit_logs" ON academic_audit_logs;
CREATE POLICY "deny_update_audit_logs"
    ON academic_audit_logs FOR UPDATE USING (false);

DROP POLICY IF EXISTS "deny_delete_audit_logs" ON academic_audit_logs;
CREATE POLICY "deny_delete_audit_logs"
    ON academic_audit_logs FOR DELETE USING (false);

-- ============================================================================
-- SECTION 9: Postgres RPC — copy_global_templates_to_college()
--   Atomically copies active global templates into a college.
--   INITIAL-COPY-ONLY: aborts if the college already has academic_streams.
--   SECURITY DEFINER + fixed search_path prevent privilege escalation.
--   Only service_role may EXECUTE.
-- ============================================================================

CREATE OR REPLACE FUNCTION copy_global_templates_to_college(
    p_college_id    TEXT,
    p_actor_uid     TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_stream_count      INTEGER := 0;
    v_branch_count      INTEGER := 0;
    v_existing          INTEGER;
    v_active_templates  INTEGER;
    v_gst               RECORD;
    v_gbt               RECORD;
    v_new_stream_id     UUID;
    v_new_branch_id     UUID;
    v_req_id            TEXT := gen_random_uuid()::TEXT;
BEGIN
    -- Validate college exists (lock the row to prevent concurrent copy)
    PERFORM id FROM colleges WHERE id = p_college_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'College not found: %', p_college_id;
    END IF;

    -- Initial-copy-only guard: abort if streams already exist for this college
    SELECT COUNT(*) INTO v_existing
      FROM academic_streams
     WHERE college_id = p_college_id;

    IF v_existing > 0 THEN
        RAISE EXCEPTION
            'College % already has % academic stream(s). Copy-once guard prevents overwrite. Use individual PATCH endpoints to update.',
            p_college_id, v_existing;
    END IF;

    -- Zero-active-template check: do not return a misleading success state
    SELECT COUNT(*) INTO v_active_templates
      FROM global_stream_templates
     WHERE is_active = true;

    IF v_active_templates = 0 THEN
        RETURN jsonb_build_object(
            'success',    false,
            'copied',     false,
            'reason',     'no_active_templates',
            'message',    'No active global stream templates available to copy.',
            'streams',    0,
            'branches',   0,
            'request_id', v_req_id
        );
    END IF;

    -- Copy active global stream templates
    FOR v_gst IN
        SELECT * FROM global_stream_templates WHERE is_active = true ORDER BY sort_order, name
    LOOP
        v_new_stream_id := NULL;
        INSERT INTO academic_streams (college_id, stream_key, name, icon, sort_order, is_active)
            VALUES (p_college_id, v_gst.stream_key, v_gst.name, v_gst.icon, v_gst.sort_order, true)
        ON CONFLICT (college_id, stream_key) DO NOTHING
        RETURNING id INTO v_new_stream_id;

        IF v_new_stream_id IS NOT NULL THEN
            v_stream_count := v_stream_count + 1;

            -- Copy active branch templates belonging to this stream template
            FOR v_gbt IN
                SELECT * FROM global_branch_templates
                 WHERE stream_template_id = v_gst.id
                   AND is_active = true
                 ORDER BY sort_order, name
            LOOP
                v_new_branch_id := NULL;
                INSERT INTO academic_branches (stream_id, college_id, branch_key, name, icon, sort_order, is_active)
                    VALUES (v_new_stream_id, p_college_id, v_gbt.branch_key, v_gbt.name, v_gbt.icon, v_gbt.sort_order, true)
                ON CONFLICT (stream_id, branch_key) DO NOTHING
                RETURNING id INTO v_new_branch_id;

                IF v_new_branch_id IS NOT NULL THEN
                    v_branch_count := v_branch_count + 1;
                END IF;
            END LOOP;
        END IF;
    END LOOP;

    -- Append-only audit record (only written when templates were actually copied)
    INSERT INTO academic_audit_logs (
        actor_uid, action, entity_type, entity_id, college_id,
        new_values, request_id
    ) VALUES (
        p_actor_uid,
        'copy_global_template',
        'college',
        p_college_id,
        p_college_id,
        jsonb_build_object('streams', v_stream_count, 'branches', v_branch_count),
        v_req_id
    );

    RETURN jsonb_build_object(
        'success',    true,
        'copied',     true,
        'streams',    v_stream_count,
        'branches',   v_branch_count,
        'request_id', v_req_id
    );
END;
$$;

-- Revoke public execute, grant only to service_role
REVOKE ALL ON FUNCTION copy_global_templates_to_college(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION copy_global_templates_to_college(TEXT, TEXT) TO service_role;

-- ============================================================================
-- SECTION 10: Realtime subscriptions for new tables (idempotent)
--   Checks pg_publication_tables before adding each table so re-running
--   this migration does not fail with "already member of publication".
-- ============================================================================

DO $$
DECLARE
    v_tbl    TEXT;
    v_tables TEXT[] := ARRAY[
        'academic_streams',
        'academic_branches',
        'global_stream_templates',
        'global_branch_templates'
    ];
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        FOREACH v_tbl IN ARRAY v_tables LOOP
            IF NOT EXISTS (
                SELECT 1
                  FROM pg_publication_tables
                 WHERE pubname = 'supabase_realtime'
                   AND schemaname = 'public'
                   AND tablename = v_tbl
            ) THEN
                EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_tbl);
            END IF;
        END LOOP;
    END IF;
END
$$;

-- ============================================================================
-- SECTION 11: Version auto-increment triggers (optimistic concurrency)
--   These triggers fire BEFORE UPDATE on academic_streams and academic_branches.
--   They increment the version column atomically within the same transaction,
--   making the conditional WHERE id=$1 AND version=$2 check work correctly:
--   the second concurrent writer's version guard will not match the incremented
--   value and will find zero rows updated → the server returns HTTP 409.
-- ============================================================================

CREATE OR REPLACE FUNCTION increment_row_version()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
    NEW.version := OLD.version + 1;
    RETURN NEW;
END;
$$;

-- Trigger for academic_branches (PATCH endpoint uses expected_version)
DROP TRIGGER IF EXISTS trg_branches_version ON academic_branches;
CREATE TRIGGER trg_branches_version
    BEFORE UPDATE ON academic_branches
    FOR EACH ROW
    EXECUTE FUNCTION increment_row_version();

-- Trigger for academic_streams (PATCH streams requires expected_version)
DROP TRIGGER IF EXISTS trg_streams_version ON academic_streams;
CREATE TRIGGER trg_streams_version
    BEFORE UPDATE ON academic_streams
    FOR EACH ROW
    EXECUTE FUNCTION increment_row_version();

-- Trigger for global_stream_templates (PATCH requires expected_version)
DROP TRIGGER IF EXISTS trg_global_stream_templates_version ON global_stream_templates;
CREATE TRIGGER trg_global_stream_templates_version
    BEFORE UPDATE ON global_stream_templates
    FOR EACH ROW
    EXECUTE FUNCTION increment_row_version();

-- Trigger for global_branch_templates (PATCH requires expected_version)
DROP TRIGGER IF EXISTS trg_global_branch_templates_version ON global_branch_templates;
CREATE TRIGGER trg_global_branch_templates_version
    BEFORE UPDATE ON global_branch_templates
    FOR EACH ROW
    EXECUTE FUNCTION increment_row_version();

-- ============================================================================
-- SECTION 12: Transactional Academic Write + Audit RPCs
--   Every academic write and its required audit log entry execute in a single
--   Postgres transaction. If the audit INSERT fails, the academic change rolls
--   back automatically. All update RPCs enforce expected_version atomically.
--   Only service_role may EXECUTE.
-- ============================================================================

CREATE OR REPLACE FUNCTION academic_upsert_college_with_audit(
    p_id          TEXT,
    p_name        TEXT,
    p_logo        TEXT,
    p_actor_uid   TEXT,
    p_actor_email TEXT,
    p_request_id  TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_prev public.colleges%ROWTYPE;
    v_next public.colleges%ROWTYPE;
    v_had_prev BOOLEAN := false;
    v_req_id   TEXT := COALESCE(NULLIF(p_request_id, ''), gen_random_uuid()::TEXT);
BEGIN
    SELECT * INTO v_prev FROM public.colleges WHERE id = p_id FOR UPDATE;
    v_had_prev := FOUND;

    INSERT INTO public.colleges (id, name, logo, status, updated_at)
        VALUES (p_id, p_name, p_logo, 'active', now())
    ON CONFLICT (id) DO UPDATE SET
        name       = EXCLUDED.name,
        logo       = EXCLUDED.logo,
        status     = 'active',
        updated_at = now()
    RETURNING * INTO v_next;

    INSERT INTO public.academic_audit_logs (
        actor_uid, actor_email, action, entity_type, entity_id, college_id,
        previous_values, new_values, request_id
    ) VALUES (
        p_actor_uid, p_actor_email, 'upsert_college', 'college', p_id, p_id,
        CASE WHEN v_had_prev THEN to_jsonb(v_prev) ELSE NULL END,
        to_jsonb(v_next),
        v_req_id
    );

    RETURN jsonb_build_object('status', 'ok', 'college', to_jsonb(v_next), 'request_id', v_req_id);
END;
$$;

CREATE OR REPLACE FUNCTION academic_create_stream_with_audit(
    p_college_id  TEXT,
    p_stream_key  TEXT,
    p_name        TEXT,
    p_icon        TEXT,
    p_sort_order  INTEGER,
    p_actor_uid   TEXT,
    p_actor_email TEXT,
    p_request_id  TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_next   public.academic_streams%ROWTYPE;
    v_req_id TEXT := COALESCE(NULLIF(p_request_id, ''), gen_random_uuid()::TEXT);
BEGIN
    PERFORM id FROM public.colleges WHERE id = p_college_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('status', 'not_found', 'error', 'Canonical college not found in Supabase.');
    END IF;

    INSERT INTO public.academic_streams (college_id, stream_key, name, icon, sort_order, is_active)
        VALUES (p_college_id, p_stream_key, p_name, p_icon, p_sort_order, true)
    RETURNING * INTO v_next;

    INSERT INTO public.academic_audit_logs (
        actor_uid, actor_email, action, entity_type, entity_id, college_id,
        previous_values, new_values, request_id
    ) VALUES (
        p_actor_uid, p_actor_email, 'create_stream', 'academic_stream', v_next.id::TEXT, p_college_id,
        NULL, to_jsonb(v_next), v_req_id
    );

    RETURN jsonb_build_object('status', 'ok', 'stream', to_jsonb(v_next), 'request_id', v_req_id);
END;
$$;

CREATE OR REPLACE FUNCTION academic_update_stream_with_audit(
    p_id               UUID,
    p_expected_version INTEGER,
    p_name             TEXT,
    p_icon             TEXT,
    p_is_active        BOOLEAN,
    p_sort_order       INTEGER,
    p_actor_uid        TEXT,
    p_actor_email      TEXT,
    p_request_id       TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_prev           public.academic_streams%ROWTYPE;
    v_next           public.academic_streams%ROWTYPE;
    v_child_branches INTEGER := 0;
    v_subjects       INTEGER := 0;
    v_coadmins       INTEGER := 0;
    v_req_id         TEXT := COALESCE(NULLIF(p_request_id, ''), gen_random_uuid()::TEXT);
BEGIN
    SELECT * INTO v_prev FROM public.academic_streams WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('status', 'not_found', 'error', 'Stream not found.');
    END IF;

    IF v_prev.version <> p_expected_version THEN
        RETURN jsonb_build_object('status', 'conflict', 'current_version', v_prev.version);
    END IF;

    -- Atomic dependency check when archiving (is_active -> false)
    IF p_is_active = false AND v_prev.is_active = true THEN
        SELECT COUNT(*) INTO v_child_branches FROM public.academic_branches WHERE stream_id = p_id AND is_active = true;
        SELECT COUNT(*) INTO v_subjects       FROM public.college_subjects  WHERE academic_stream_id = p_id;
        SELECT COUNT(*) INTO v_coadmins       FROM public.co_admins         WHERE academic_stream_id = p_id;
        IF v_child_branches > 0 OR v_subjects > 0 OR v_coadmins > 0 THEN
            RETURN jsonb_build_object(
                'status', 'has_dependencies',
                'error',  'Cannot archive stream while active child branches, subjects, or co-admin assignments exist.',
                'dependencies', jsonb_build_object(
                    'childBranches', v_child_branches,
                    'subjects',      v_subjects,
                    'coAdmins',      v_coadmins
                )
            );
        END IF;
    END IF;

    UPDATE public.academic_streams
       SET name       = COALESCE(p_name, name),
           icon       = COALESCE(p_icon, icon),
           is_active  = COALESCE(p_is_active, is_active),
           sort_order = COALESCE(p_sort_order, sort_order),
           updated_at = now()
     WHERE id = p_id AND version = p_expected_version
    RETURNING * INTO v_next;

    INSERT INTO public.academic_audit_logs (
        actor_uid, actor_email, action, entity_type, entity_id, college_id,
        previous_values, new_values, request_id
    ) VALUES (
        p_actor_uid, p_actor_email, 'update_stream', 'academic_stream', p_id::TEXT, v_next.college_id,
        to_jsonb(v_prev), to_jsonb(v_next), v_req_id
    );

    RETURN jsonb_build_object('status', 'ok', 'stream', to_jsonb(v_next), 'request_id', v_req_id);
END;
$$;

CREATE OR REPLACE FUNCTION academic_create_branch_with_audit(
    p_stream_id   UUID,
    p_branch_key  TEXT,
    p_name        TEXT,
    p_icon        TEXT,
    p_sort_order  INTEGER,
    p_actor_uid   TEXT,
    p_actor_email TEXT,
    p_request_id  TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_stream public.academic_streams%ROWTYPE;
    v_next   public.academic_branches%ROWTYPE;
    v_req_id TEXT := COALESCE(NULLIF(p_request_id, ''), gen_random_uuid()::TEXT);
BEGIN
    SELECT * INTO v_stream FROM public.academic_streams WHERE id = p_stream_id FOR SHARE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('status', 'not_found', 'error', 'Stream not found.');
    END IF;
    IF NOT v_stream.is_active THEN
        RETURN jsonb_build_object('status', 'archived_parent', 'error', 'Cannot add branch to an archived stream.');
    END IF;

    INSERT INTO public.academic_branches (stream_id, college_id, branch_key, name, icon, sort_order, is_active)
        VALUES (p_stream_id, v_stream.college_id, p_branch_key, p_name, p_icon, p_sort_order, true)
    RETURNING * INTO v_next;

    INSERT INTO public.academic_audit_logs (
        actor_uid, actor_email, action, entity_type, entity_id, college_id,
        previous_values, new_values, request_id
    ) VALUES (
        p_actor_uid, p_actor_email, 'create_branch', 'academic_branch', v_next.id::TEXT, v_stream.college_id,
        NULL, to_jsonb(v_next), v_req_id
    );

    RETURN jsonb_build_object('status', 'ok', 'branch', to_jsonb(v_next), 'request_id', v_req_id);
END;
$$;

CREATE OR REPLACE FUNCTION academic_update_branch_with_audit(
    p_id               UUID,
    p_expected_version INTEGER,
    p_name             TEXT,
    p_icon             TEXT,
    p_is_active        BOOLEAN,
    p_sort_order       INTEGER,
    p_actor_uid        TEXT,
    p_actor_email      TEXT,
    p_request_id       TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_prev     public.academic_branches%ROWTYPE;
    v_next     public.academic_branches%ROWTYPE;
    v_subjects INTEGER := 0;
    v_coadmins INTEGER := 0;
    v_req_id   TEXT := COALESCE(NULLIF(p_request_id, ''), gen_random_uuid()::TEXT);
BEGIN
    SELECT * INTO v_prev FROM public.academic_branches WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('status', 'not_found', 'error', 'Branch not found.');
    END IF;

    IF v_prev.version <> p_expected_version THEN
        RETURN jsonb_build_object('status', 'conflict', 'current_version', v_prev.version);
    END IF;

    -- Atomic dependency check when archiving (is_active -> false)
    IF p_is_active = false AND v_prev.is_active = true THEN
        SELECT COUNT(*) INTO v_subjects FROM public.college_subjects WHERE academic_branch_id = p_id;
        SELECT COUNT(*) INTO v_coadmins FROM public.co_admins        WHERE academic_branch_id = p_id;
        IF v_subjects > 0 OR v_coadmins > 0 THEN
            RETURN jsonb_build_object(
                'status', 'has_dependencies',
                'error',  'Cannot archive branch while linked subjects or co-admin assignments exist.',
                'dependencies', jsonb_build_object(
                    'subjects', v_subjects,
                    'coAdmins', v_coadmins
                )
            );
        END IF;
    END IF;

    UPDATE public.academic_branches
       SET name       = COALESCE(p_name, name),
           icon       = COALESCE(p_icon, icon),
           is_active  = COALESCE(p_is_active, is_active),
           sort_order = COALESCE(p_sort_order, sort_order),
           updated_at = now()
     WHERE id = p_id AND version = p_expected_version
    RETURNING * INTO v_next;

    INSERT INTO public.academic_audit_logs (
        actor_uid, actor_email, action, entity_type, entity_id, college_id,
        previous_values, new_values, request_id
    ) VALUES (
        p_actor_uid, p_actor_email, 'update_branch', 'academic_branch', p_id::TEXT, v_next.college_id,
        to_jsonb(v_prev), to_jsonb(v_next), v_req_id
    );

    RETURN jsonb_build_object('status', 'ok', 'branch', to_jsonb(v_next), 'request_id', v_req_id);
END;
$$;

CREATE OR REPLACE FUNCTION academic_create_global_stream_template_with_audit(
    p_stream_key  TEXT,
    p_name        TEXT,
    p_icon        TEXT,
    p_sort_order  INTEGER,
    p_actor_uid   TEXT,
    p_actor_email TEXT,
    p_request_id  TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_next   public.global_stream_templates%ROWTYPE;
    v_req_id TEXT := COALESCE(NULLIF(p_request_id, ''), gen_random_uuid()::TEXT);
BEGIN
    INSERT INTO public.global_stream_templates (stream_key, name, icon, sort_order, is_active)
        VALUES (p_stream_key, p_name, p_icon, p_sort_order, true)
    RETURNING * INTO v_next;

    INSERT INTO public.academic_audit_logs (
        actor_uid, actor_email, action, entity_type, entity_id, college_id,
        previous_values, new_values, request_id
    ) VALUES (
        p_actor_uid, p_actor_email, 'create_global_stream_template', 'global_stream_template', v_next.id::TEXT, NULL,
        NULL, to_jsonb(v_next), v_req_id
    );

    RETURN jsonb_build_object('status', 'ok', 'template', to_jsonb(v_next), 'request_id', v_req_id);
END;
$$;

CREATE OR REPLACE FUNCTION academic_update_global_stream_template_with_audit(
    p_id               UUID,
    p_expected_version INTEGER,
    p_name             TEXT,
    p_icon             TEXT,
    p_is_active        BOOLEAN,
    p_sort_order       INTEGER,
    p_actor_uid        TEXT,
    p_actor_email      TEXT,
    p_request_id       TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_prev   public.global_stream_templates%ROWTYPE;
    v_next   public.global_stream_templates%ROWTYPE;
    v_req_id TEXT := COALESCE(NULLIF(p_request_id, ''), gen_random_uuid()::TEXT);
BEGIN
    SELECT * INTO v_prev FROM public.global_stream_templates WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('status', 'not_found', 'error', 'Global stream template not found.');
    END IF;

    IF v_prev.version <> p_expected_version THEN
        RETURN jsonb_build_object('status', 'conflict', 'current_version', v_prev.version);
    END IF;

    UPDATE public.global_stream_templates
       SET name       = COALESCE(p_name, name),
           icon       = COALESCE(p_icon, icon),
           is_active  = COALESCE(p_is_active, is_active),
           sort_order = COALESCE(p_sort_order, sort_order),
           updated_at = now()
     WHERE id = p_id AND version = p_expected_version
    RETURNING * INTO v_next;

    INSERT INTO public.academic_audit_logs (
        actor_uid, actor_email, action, entity_type, entity_id, college_id,
        previous_values, new_values, request_id
    ) VALUES (
        p_actor_uid, p_actor_email, 'update_global_stream_template', 'global_stream_template', p_id::TEXT, NULL,
        to_jsonb(v_prev), to_jsonb(v_next), v_req_id
    );

    RETURN jsonb_build_object('status', 'ok', 'template', to_jsonb(v_next), 'request_id', v_req_id);
END;
$$;

CREATE OR REPLACE FUNCTION academic_create_global_branch_template_with_audit(
    p_stream_template_id UUID,
    p_branch_key         TEXT,
    p_name               TEXT,
    p_icon               TEXT,
    p_sort_order         INTEGER,
    p_actor_uid          TEXT,
    p_actor_email        TEXT,
    p_request_id         TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_next   public.global_branch_templates%ROWTYPE;
    v_req_id TEXT := COALESCE(NULLIF(p_request_id, ''), gen_random_uuid()::TEXT);
BEGIN
    PERFORM id FROM public.global_stream_templates WHERE id = p_stream_template_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('status', 'not_found', 'error', 'Global stream template not found.');
    END IF;

    INSERT INTO public.global_branch_templates (stream_template_id, branch_key, name, icon, sort_order, is_active)
        VALUES (p_stream_template_id, p_branch_key, p_name, p_icon, p_sort_order, true)
    RETURNING * INTO v_next;

    INSERT INTO public.academic_audit_logs (
        actor_uid, actor_email, action, entity_type, entity_id, college_id,
        previous_values, new_values, request_id
    ) VALUES (
        p_actor_uid, p_actor_email, 'create_global_branch_template', 'global_branch_template', v_next.id::TEXT, NULL,
        NULL, to_jsonb(v_next), v_req_id
    );

    RETURN jsonb_build_object('status', 'ok', 'template', to_jsonb(v_next), 'request_id', v_req_id);
END;
$$;

CREATE OR REPLACE FUNCTION academic_update_global_branch_template_with_audit(
    p_id               UUID,
    p_expected_version INTEGER,
    p_name             TEXT,
    p_icon             TEXT,
    p_is_active        BOOLEAN,
    p_sort_order       INTEGER,
    p_actor_uid        TEXT,
    p_actor_email      TEXT,
    p_request_id       TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_prev   public.global_branch_templates%ROWTYPE;
    v_next   public.global_branch_templates%ROWTYPE;
    v_req_id TEXT := COALESCE(NULLIF(p_request_id, ''), gen_random_uuid()::TEXT);
BEGIN
    SELECT * INTO v_prev FROM public.global_branch_templates WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('status', 'not_found', 'error', 'Global branch template not found.');
    END IF;

    IF v_prev.version <> p_expected_version THEN
        RETURN jsonb_build_object('status', 'conflict', 'current_version', v_prev.version);
    END IF;

    UPDATE public.global_branch_templates
       SET name       = COALESCE(p_name, name),
           icon       = COALESCE(p_icon, icon),
           is_active  = COALESCE(p_is_active, is_active),
           sort_order = COALESCE(p_sort_order, sort_order),
           updated_at = now()
     WHERE id = p_id AND version = p_expected_version
    RETURNING * INTO v_next;

    INSERT INTO public.academic_audit_logs (
        actor_uid, actor_email, action, entity_type, entity_id, college_id,
        previous_values, new_values, request_id
    ) VALUES (
        p_actor_uid, p_actor_email, 'update_global_branch_template', 'global_branch_template', p_id::TEXT, NULL,
        to_jsonb(v_prev), to_jsonb(v_next), v_req_id
    );

    RETURN jsonb_build_object('status', 'ok', 'template', to_jsonb(v_next), 'request_id', v_req_id);
END;
$$;

REVOKE ALL ON FUNCTION academic_upsert_college_with_audit(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION academic_upsert_college_with_audit(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION academic_create_stream_with_audit(TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION academic_create_stream_with_audit(TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION academic_update_stream_with_audit(UUID, INTEGER, TEXT, TEXT, BOOLEAN, INTEGER, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION academic_update_stream_with_audit(UUID, INTEGER, TEXT, TEXT, BOOLEAN, INTEGER, TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION academic_create_branch_with_audit(UUID, TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION academic_create_branch_with_audit(UUID, TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION academic_update_branch_with_audit(UUID, INTEGER, TEXT, TEXT, BOOLEAN, INTEGER, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION academic_update_branch_with_audit(UUID, INTEGER, TEXT, TEXT, BOOLEAN, INTEGER, TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION academic_create_global_stream_template_with_audit(TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION academic_create_global_stream_template_with_audit(TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION academic_update_global_stream_template_with_audit(UUID, INTEGER, TEXT, TEXT, BOOLEAN, INTEGER, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION academic_update_global_stream_template_with_audit(UUID, INTEGER, TEXT, TEXT, BOOLEAN, INTEGER, TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION academic_create_global_branch_template_with_audit(UUID, TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION academic_create_global_branch_template_with_audit(UUID, TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION academic_update_global_branch_template_with_audit(UUID, INTEGER, TEXT, TEXT, BOOLEAN, INTEGER, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION academic_update_global_branch_template_with_audit(UUID, INTEGER, TEXT, TEXT, BOOLEAN, INTEGER, TEXT, TEXT, TEXT) TO service_role;


-- ============================================================================
-- END OF PHASE 6 FORWARD MIGRATION
-- ============================================================================
-- Do NOT proceed to ROLLBACK sections below unless reversing the migration.
-- ============================================================================


-- ============================================================================
-- ROLLBACK SECTION A — Pre-Data Schema Rollback
--   Use ONLY before any real academic records, legacy mappings, or audit
--   entries have been written. Drops all Phase 6 objects cleanly.
-- ============================================================================

/*
-- Step A1: Remove Realtime publication memberships (safe if present)
DO $$
DECLARE
    v_tbl    TEXT;
    v_tables TEXT[] := ARRAY[
        'academic_streams',
        'academic_branches',
        'global_stream_templates',
        'global_branch_templates'
    ];
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        FOREACH v_tbl IN ARRAY v_tables LOOP
            IF EXISTS (
                SELECT 1
                  FROM pg_publication_tables
                 WHERE pubname = 'supabase_realtime'
                   AND schemaname = 'public'
                   AND tablename = v_tbl
            ) THEN
                EXECUTE format('ALTER PUBLICATION supabase_realtime DROP TABLE public.%I', v_tbl);
            END IF;
        END LOOP;
    END IF;
END
$$;

-- Step A2: Remove triggers and trigger functions
DROP TRIGGER IF EXISTS trg_branches_version                ON academic_branches;
DROP TRIGGER IF EXISTS trg_streams_version                 ON academic_streams;
DROP TRIGGER IF EXISTS trg_global_stream_templates_version ON global_stream_templates;
DROP TRIGGER IF EXISTS trg_global_branch_templates_version ON global_branch_templates;
DROP TRIGGER IF EXISTS trg_academic_audit_logs_immutable   ON public.academic_audit_logs;
DROP FUNCTION IF EXISTS increment_row_version();
DROP FUNCTION IF EXISTS public.prevent_audit_log_mutation();

-- Step A3: Remove RPCs
DROP FUNCTION IF EXISTS copy_global_templates_to_college(TEXT, TEXT);
DROP FUNCTION IF EXISTS academic_upsert_college_with_audit(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS academic_create_stream_with_audit(TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS academic_update_stream_with_audit(UUID, INTEGER, TEXT, TEXT, BOOLEAN, INTEGER, TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS academic_create_branch_with_audit(UUID, TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS academic_update_branch_with_audit(UUID, INTEGER, TEXT, TEXT, BOOLEAN, INTEGER, TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS academic_create_global_stream_template_with_audit(TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS academic_update_global_stream_template_with_audit(UUID, INTEGER, TEXT, TEXT, BOOLEAN, INTEGER, TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS academic_create_global_branch_template_with_audit(UUID, TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS academic_update_global_branch_template_with_audit(UUID, INTEGER, TEXT, TEXT, BOOLEAN, INTEGER, TEXT, TEXT, TEXT);

-- Step A4: Remove composite FKs and nullable UUID columns from existing tables
ALTER TABLE college_subjects
    DROP CONSTRAINT IF EXISTS fk_subjects_branch_stream_college,
    DROP CONSTRAINT IF EXISTS fk_subjects_stream_college,
    DROP CONSTRAINT IF EXISTS chk_subjects_uuid_pair,
    DROP COLUMN IF EXISTS academic_stream_id,
    DROP COLUMN IF EXISTS academic_branch_id;

ALTER TABLE co_admins
    DROP CONSTRAINT IF EXISTS fk_coadmins_branch_college,
    DROP COLUMN IF EXISTS academic_branch_id,
    DROP COLUMN IF EXISTS academic_stream_id;

-- Step A5: Remove new tables (order matters — children first)
DROP TABLE IF EXISTS academic_legacy_mappings;
DROP TABLE IF EXISTS academic_audit_logs;
DROP TABLE IF EXISTS academic_branches;
DROP TABLE IF EXISTS academic_streams;
DROP TABLE IF EXISTS global_branch_templates;
DROP TABLE IF EXISTS global_stream_templates;

-- Step A6: Remove new colleges columns (only if no data was written there)
-- WARNING: Only run if status/version/updated_at/created_at are confirmed unused.
-- ALTER TABLE colleges
--     DROP COLUMN IF EXISTS status,
--     DROP COLUMN IF EXISTS version,
--     DROP COLUMN IF EXISTS updated_at,
--     DROP COLUMN IF EXISTS created_at;
*/


-- ============================================================================
-- ROLLBACK SECTION B — Data-Preserving Recovery (Post-Data)
--   Use AFTER academic records, mappings, or audit logs already exist.
--   NEVER drops tables or columns containing live records. Instead:
--     1. Disables the template copy RPC and write triggers if reverting APIs.
--     2. Revokes public/authenticated access to new tables while keeping all
--        academic_streams, academic_branches, academic_legacy_mappings,
--        academic_audit_logs, and nullable UUID refs intact for recovery/export.
--     3. Legacy text columns (branch_id, branch, stream) remain untouched so
--        legacy application paths continue operating without data loss.
-- ============================================================================

/*
-- Step B1: Disable the template-copy RPC so no further template copies occur
REVOKE ALL ON FUNCTION copy_global_templates_to_college(TEXT, TEXT) FROM PUBLIC, anon, authenticated, service_role;

-- Step B2: Pause Realtime broadcasts for Phase 6 tables without dropping data
DO $$
DECLARE
    v_tbl    TEXT;
    v_tables TEXT[] := ARRAY[
        'academic_streams',
        'academic_branches',
        'global_stream_templates',
        'global_branch_templates'
    ];
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        FOREACH v_tbl IN ARRAY v_tables LOOP
            IF EXISTS (
                SELECT 1
                  FROM pg_publication_tables
                 WHERE pubname = 'supabase_realtime'
                   AND schemaname = 'public'
                   AND tablename = v_tbl
            ) THEN
                EXECUTE format('ALTER PUBLICATION supabase_realtime DROP TABLE public.%I', v_tbl);
            END IF;
        END LOOP;
    END IF;
END
$$;

-- Step B3: Keep all tables, FKs, audit logs, and UUID references intact.
--   Do NOT DROP TABLE academic_streams / academic_branches / academic_audit_logs.
--   Do NOT DROP COLUMN academic_stream_id / academic_branch_id.
--   Archive any unwanted records via UPDATE ... SET is_active = false.
--   Existing 261 approved_notes, 36 college_subjects, and 6 co_admins rows
--   remain 100% functional via preserved legacy text columns.
*/
