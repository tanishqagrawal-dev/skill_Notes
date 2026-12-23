-- Coding Arena Redeem Store Table
CREATE TABLE IF NOT EXISTS arena_redemptions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    email TEXT DEFAULT '',
    reward_id TEXT NOT NULL,
    reward_title TEXT NOT NULL,
    plan_id TEXT NOT NULL,
    duration_days INTEGER NOT NULL,
    cost_xp INTEGER NOT NULL,
    plan_expiry TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_arena_redemptions_user
    ON arena_redemptions (user_id, created_at DESC);
