-- Monthly Coding Arena Leaderboard & Automated Top-3 Reward Tables
CREATE TABLE IF NOT EXISTS arena_monthly_progress (
    month_key TEXT NOT NULL,
    user_id TEXT NOT NULL,
    email TEXT DEFAULT '',
    name TEXT DEFAULT 'Scholar',
    avatar TEXT DEFAULT '',
    college TEXT DEFAULT '',
    monthly_xp INTEGER DEFAULT 0,
    monthly_solved_ids TEXT DEFAULT '[]',
    easy_count INTEGER DEFAULT 0,
    medium_count INTEGER DEFAULT 0,
    hard_count INTEGER DEFAULT 0,
    updated_at TEXT DEFAULT (datetime('now')),
    PRIMARY KEY (month_key, user_id)
);

CREATE INDEX IF NOT EXISTS idx_arena_monthly_rank
    ON arena_monthly_progress (month_key, monthly_xp DESC, updated_at ASC);

CREATE TABLE IF NOT EXISTS arena_monthly_rewards (
    month_key TEXT NOT NULL,
    rank INTEGER NOT NULL,
    user_id TEXT NOT NULL,
    email TEXT DEFAULT '',
    name TEXT DEFAULT 'Scholar',
    monthly_xp INTEGER DEFAULT 0,
    reward_plan_id TEXT DEFAULT 'premium_scholar',
    granted_at TEXT DEFAULT (datetime('now')),
    PRIMARY KEY (month_key, rank)
);
