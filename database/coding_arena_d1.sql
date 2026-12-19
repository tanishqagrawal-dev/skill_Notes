-- SKiL MATRiX Coding Arena — Cloudflare D1 (SQLite) Schema
-- Completely independent of Supabase.

CREATE TABLE IF NOT EXISTS arena_progress (
    user_id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    name TEXT NOT NULL DEFAULT 'Scholar',
    avatar TEXT DEFAULT '',
    college TEXT DEFAULT '',
    solved_ids TEXT NOT NULL DEFAULT '[]',
    bookmarks TEXT NOT NULL DEFAULT '[]',
    contest_state TEXT DEFAULT '',
    xp INTEGER NOT NULL DEFAULT 0,
    current_level INTEGER NOT NULL DEFAULT 1,
    easy_count INTEGER NOT NULL DEFAULT 0,
    medium_count INTEGER NOT NULL DEFAULT 0,
    hard_count INTEGER NOT NULL DEFAULT 0,
    streak INTEGER NOT NULL DEFAULT 0,
    max_streak INTEGER NOT NULL DEFAULT 0,
    last_coding_date TEXT DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_arena_progress_xp ON arena_progress (xp DESC);

CREATE TABLE IF NOT EXISTS arena_submissions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    problem_id INTEGER NOT NULL,
    language TEXT NOT NULL,
    status TEXT NOT NULL,
    passed_cases INTEGER NOT NULL DEFAULT 0,
    total_cases INTEGER NOT NULL DEFAULT 0,
    runtime_ms INTEGER NOT NULL DEFAULT 0,
    code TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_arena_submissions_user ON arena_submissions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_arena_submissions_problem ON arena_submissions (user_id, problem_id, created_at DESC);
