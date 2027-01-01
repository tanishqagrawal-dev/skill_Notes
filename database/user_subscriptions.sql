-- Migration: Professional subscription queue/ledger for exact stacked & queued activations
CREATE TABLE IF NOT EXISTS user_subscriptions (
  id TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  plan_tier TEXT NOT NULL,          -- 'pro' | 'coding_arena'
  duration_days INTEGER NOT NULL,   -- exact days: 30 (1mo), 180 (6mo), etc.
  starts_at TEXT NOT NULL,          -- ISO UTC
  ends_at TEXT NOT NULL,            -- ISO UTC
  source TEXT NOT NULL DEFAULT 'razorpay', -- 'razorpay' | 'coupon' | 'referral' | 'arena_reward' | 'admin' | 'legacy'
  payment_id TEXT,                  -- Razorpay payment ID or coupon/order ref (unique when non-null)
  coupon_code TEXT,
  status TEXT NOT NULL DEFAULT 'active', -- 'active' | 'queued' | 'expired' | 'revoked'
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_user_subs_uid_status ON user_subscriptions(uid, status, ends_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_subs_payment_id ON user_subscriptions(payment_id) WHERE payment_id IS NOT NULL AND payment_id != '';
