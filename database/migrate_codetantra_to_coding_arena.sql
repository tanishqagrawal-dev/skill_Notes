-- Migration: Replace legacy 'codetantra' plan IDs with 'coding_arena' (Coding Arena Premium)
-- Safe to run multiple times (idempotent).

-- === CLOUDFLARE D1 (SQLite) ===
UPDATE users
SET plan_id = 'coding_arena', updated_at = datetime('now')
WHERE plan_id = 'codetantra';

UPDATE payment_logs
SET plan_id = 'coding_arena_1mo'
WHERE plan_id = 'codetantra_1mo';

UPDATE payment_logs
SET plan_id = 'coding_arena_6mo'
WHERE plan_id = 'codetantra_6mo';

-- Note: Check pricing_config row 1 before updating:
-- SELECT id, plans, coupons FROM pricing_config WHERE id = 1;
-- Replace "codetantra_1mo" -> "coding_arena_1mo" and "codetantra_6mo" -> "coding_arena_6mo"
-- and update display names to "Coding Arena Premium - 1 Month" / "6 Months".
