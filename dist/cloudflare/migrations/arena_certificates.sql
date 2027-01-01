-- Coding Arena Certificate Verification Registry (Cloudflare D1 / SQLite)
-- Single source of truth for issued & revoked winner certificates.
-- Run with:
--   npx wrangler d1 execute skilmatrix-arena-db --remote --file=./migrations/arena_certificates.sql

CREATE TABLE IF NOT EXISTS arena_certificates (
    cid TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    rank INTEGER NOT NULL,
    month_key TEXT NOT NULL DEFAULT '',
    month_label TEXT NOT NULL DEFAULT '',
    monthly_xp INTEGER NOT NULL DEFAULT 0,
    issue_date_str TEXT NOT NULL DEFAULT '',
    total_participants INTEGER,
    status TEXT NOT NULL DEFAULT 'verified',
    issued_at TEXT NOT NULL DEFAULT (datetime('now')),
    revoked_at TEXT,
    revoked_reason TEXT
);

CREATE INDEX IF NOT EXISTS idx_arena_certificates_month
    ON arena_certificates (month_key, rank);

CREATE INDEX IF NOT EXISTS idx_arena_certificates_status
    ON arena_certificates (status);
