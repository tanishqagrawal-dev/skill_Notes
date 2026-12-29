-- ============================================================================
-- SKiL MATRiX – Add optional delivery_mode to academic_streams
-- ============================================================================
-- Safe, idempotent migration (no existing columns/rows dropped or altered).
-- Allowed values: 'on-campus', 'online', 'hybrid', 'online-hybrid'
-- ============================================================================

ALTER TABLE academic_streams
    ADD COLUMN IF NOT EXISTS delivery_mode TEXT NOT NULL DEFAULT 'on-campus';

-- Optional constraint (run on PostgreSQL / Supabase if desired):
-- ALTER TABLE academic_streams
--     ADD CONSTRAINT chk_academic_streams_delivery_mode
--     CHECK (delivery_mode IN ('on-campus', 'online', 'hybrid', 'online-hybrid'));
