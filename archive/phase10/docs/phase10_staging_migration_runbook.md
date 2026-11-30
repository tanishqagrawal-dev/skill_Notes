# SKiL MATRiX — Phase 10 Staging Migration Runbook

**Target Environment:** Staging Primary Supabase (`supabase_primary`)  
**Branch:** `new-feat`  
**Status:** Prepared for review — **NOT authorized for execution yet**

---

## 1. Exact Prerequisite Checks (Must All Pass Before Migration)

1. Run [scratch/phase10_staging_preflight.sql](file:///d:/Projects/skill_Notes/scratch/phase10_staging_preflight.sql) (read-only) in the Staging Primary Supabase SQL Editor.
2. Confirm all of the following conditions:
   - PostgreSQL version is `>= 13` (for built-in `gen_random_uuid()`).
   - Base tables `public.user_plans`, `public.payment_logs`, and `public.pricing_config` exist.
   - `public.pricing_config` contains row `id = 1` with `plans` and `coupons` JSONB.
   - `public.user_plans(firebase_uid)` has a `UNIQUE` constraint/index and Query 16 returns **0 duplicate rows**.
   - Query 13 (duplicate real Razorpay `razorpay_payment_id`s) returns **0 rows**.
   - Query 15 (blank/NULL `razorpay_payment_id`, `razorpay_order_id`, `firebase_uid`, `plan_id`, or negative `amount_paid`) returns **0** for every counter.
   - Query 12 confirms all 6 historical `coupon_TANISHQ` rows match `amount_paid = 0`, `razorpay_payment_id LIKE 'coupon\_%'`, `razorpay_order_id LIKE 'free\_order\_%'`, and `pricing_config.coupons.TANISHQ.uses = 3`.
3. Take a manual Supabase database backup / point-in-time snapshot before executing the migration.

---

## 2. Exact Migration File & SHA-256

- **File:** [database/phase10_payment_integrity.sql](file:///d:/Projects/skill_Notes/database/phase10_payment_integrity.sql)
- **SHA-256:** `DDC7C163E550DBBC9BF05628DD153E07EE706CAE995771EB1D2B33A005957295`

Verify the checksum locally before pasting/executing in Supabase SQL Editor.

---

## 3. Exact Execution Order

1. Confirm Staging preflight ([scratch/phase10_staging_preflight.sql](file:///d:/Projects/skill_Notes/scratch/phase10_staging_preflight.sql)) passed with 0 blockers.
2. Confirm Phase 6 (`phase6_academic_schema.sql`) is already applied — **do not re-run Phase 6**.
3. Execute [database/phase10_payment_integrity.sql](file:///d:/Projects/skill_Notes/database/phase10_payment_integrity.sql) against **Staging Primary Supabase (`supabase_primary`) only** (as `postgres` role in Supabase SQL Editor so `SECURITY DEFINER` functions are owned by `postgres`).
4. Run the post-migration verification queries (Section 6 below).
5. Configure `RAZORPAY_WEBHOOK_SECRET` in staging server environment and register the Razorpay Dashboard webhook (Section 9) before enabling checkout traffic.
6. Deploy `new-feat` application code to staging only after Sections 4–9 pass.

---

## 4. Transactional Behavior

- **Statement-by-statement idempotency (no outer `BEGIN; ... COMMIT;`):** [database/phase10_payment_integrity.sql](file:///d:/Projects/skill_Notes/database/phase10_payment_integrity.sql) does **not** wrap the entire script in an outer `BEGIN; ... COMMIT;` block; every statement (`ALTER TABLE ... ADD COLUMN IF NOT EXISTS`, `DO $$ ... $$`, `UPDATE`, `CREATE TABLE IF NOT EXISTS`, `INSERT ... ON CONFLICT DO NOTHING`, `CREATE OR REPLACE FUNCTION`, `REVOKE`/`GRANT`) is individually transaction-safe (no `CONCURRENTLY`, no `VACUUM`, no enum `ADD VALUE`).
- **Implication:** If an error occurs midway (for example, `uq_payment_logs_real_payment_id` detects duplicate real payment IDs or an incompatible pre-existing index definition), earlier committed steps remain intact and historical `payment_logs` rows are untouched. All steps are safe to re-run once the blocker is resolved, and `uq_payment_logs_real_payment_id` is preserved in place without dropping or rebuilding when a compatible definition already exists.

---

## 5. Expected Duration & Operational Risks

- **Duration:** Not estimated numerically (depends on staging `payment_logs` row count and Supabase instance load).
- **Operational Risks:**
  1. `ALTER TABLE public.payment_logs` and initial `CREATE UNIQUE INDEX uq_payment_logs_real_payment_id` (when absent) acquire table locks during execution; run during a low-traffic / maintenance window.
  2. Re-running the migration on a live populated database preserves a compatible `uq_payment_logs_real_payment_id` without dropping/rebuilding it, and fails fast if an incompatible definition exists.
  3. Existing pre-Phase-10 `payment_logs` rows retain `amount_paise = NULL` (this is intentional and safe because only new Phase 10 writes populate `amount_paise`).
  4. `coupon_redemptions`, `coupon_reservations`, and `razorpay_webhook_events` enable RLS with no `anon`/`authenticated` policies; only `service_role` (and `SECURITY DEFINER` RPCs) can access them.
  5. Deploying the new `server/server.js` **before** applying the SQL migration will break checkout/verify/webhook endpoints (`500`/`503` on missing RPCs).

---

## 6. Post-Migration Verification Queries (Read-Only)

Run these `SELECT` checks immediately after executing [database/phase10_payment_integrity.sql](file:///d:/Projects/skill_Notes/database/phase10_payment_integrity.sql):

```sql
-- A. Verify historical TANISHQ classification & preservation (expect 6 legacy_synthetic rows)
SELECT payment_source, COUNT(*)
FROM public.payment_logs
WHERE razorpay_payment_id = 'coupon_TANISHQ'
GROUP BY payment_source;

-- B. Verify coupon_redemptions backfill (expect 1 row per distinct legacy user/coupon pair)
SELECT coupon_code, firebase_uid, plan_id, idempotency_key, status
FROM public.coupon_redemptions
ORDER BY created_at ASC;

-- C. Verify TANISHQ counter in pricing_config was NOT modified (expect uses = 3)
SELECT coupons -> 'TANISHQ' AS tanishq_coupon
FROM public.pricing_config
WHERE id = 1;

-- D. Verify RLS enabled on all 3 new tables
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN ('coupon_redemptions', 'coupon_reservations', 'razorpay_webhook_events')
ORDER BY tablename;

-- E. Verify all 7 RPCs exist, are SECURITY DEFINER, and pin search_path
SELECT proname, prosecdef, proconfig, pg_get_userbyid(proowner) AS owner
FROM pg_proc
WHERE pronamespace = 'public'::regnamespace
  AND proname IN (
      'reserve_coupon_usage',
      'bind_coupon_reservation_order',
      'consume_coupon_reservation',
      'release_coupon_reservation',
      'redeem_zero_amount_coupon',
      'activate_captured_payment',
      'record_razorpay_payment_state'
  )
ORDER BY proname;

-- F. Verify anon has NO EXECUTE privilege and service_role HAS EXECUTE privilege
SELECT routine_name, grantee, privilege_type
FROM information_schema.routine_privileges
WHERE routine_schema = 'public'
  AND routine_name IN (
      'reserve_coupon_usage',
      'bind_coupon_reservation_order',
      'consume_coupon_reservation',
      'release_coupon_reservation',
      'redeem_zero_amount_coupon',
      'activate_captured_payment',
      'record_razorpay_payment_state'
  )
ORDER BY routine_name, grantee;
```

---

## 7. Detecting Partial Failure

A migration execution is **partially failed** if any of the following occur:
- Supabase SQL Editor reports an error on any statement.
- Any of the 7 RPCs is missing in Post-Migration Query E, or lacks `prosecdef = true` / `search_path=pg_catalog, public`.
- `anon` or `authenticated` retains `EXECUTE` on any of the 7 RPCs in Query F.
- `uq_payment_logs_real_payment_id` or `uq_coupon_reservations_order_id` is missing in `pg_indexes`.
- `coupon_redemptions`, `coupon_reservations`, or `razorpay_webhook_events` shows `rowsecurity = false`.

---

## 8. Data-Preserving Recovery Strategy

**NEVER** blindly `DROP TABLE payment_logs` or `DELETE` historical `coupon_TANISHQ` rows or reset `pricing_config.coupons.TANISHQ.uses`.

1. **If `CREATE UNIQUE INDEX uq_payment_logs_real_payment_id` fails:**
   - Inspect duplicate real `razorpay_payment_id` rows via Preflight Query 13.
   - Deduplicate or reclassify the specific conflicting rows only after forensic review, then re-run `database/phase10_payment_integrity.sql`.
2. **If an RPC or grant statement fails midway:**
   - Fix the permission/role issue and re-run `database/phase10_payment_integrity.sql` (DDL + `CREATE OR REPLACE FUNCTION` + `ON CONFLICT DO NOTHING` are safe to re-run, and `payment_logs` historical rows remain untouched).
3. **If full rollback to pre-migration state is required before staging app deployment:**
   - Restore from the pre-migration snapshot, OR drop only the newly created Phase 10 RPCs/tables (`DROP FUNCTION ...`, `DROP TABLE coupon_reservations, coupon_redemptions, razorpay_webhook_events`) while **preserving** `payment_logs` rows and `pricing_config` counters.

---

## 9. Payment Webhook Configuration Requirements

1. Set `RAZORPAY_WEBHOOK_SECRET` in the staging backend environment to a **dedicated** Razorpay webhook secret (distinct from `RAZORPAY_KEY_SECRET`; `server/server.js` has no fallback and returns `503` if unset).
2. In Razorpay Dashboard (Test/Staging mode), configure the webhook endpoint to `https://<staging-host>/api/webhooks/razorpay` with events:
   - `payment.authorized`
   - `payment.captured`
   - `payment.failed`
3. Verify raw request-body capture middleware is intact in `server/server.js` (`req.rawBody` used in HMAC-SHA256 verification).

---

## 10. Coupon Reconciliation Checks

After staging deployment and test checkouts:
- Query `GET /api/admin/coupon-reconciliation` (authenticated as Super Admin) and verify:
  - `overageCount` / `overageReservations`
  - `lateAuthCount` / `lateAuthReservations`
  - `recentReservations`
- If bound reservations remain `reserved` past `expires_at`, run `POST /api/admin/reconcile-coupon-reservations` (Super Admin only). Confirm it checks both `razorpay.orders.fetch` and `razorpay.orders.fetchPayments`, preserves `authorized`/`captured`/`paid` orders, and fails closed (`skippedUnknown`) if Razorpay is unreachable.

---

## 11. Conditions Required Before Allowing Application Traffic to Use New RPCs

All conditions below must be satisfied before directing staging users to Phase 10 checkout:
1. Staging preflight passed with 0 blockers.
2. [database/phase10_payment_integrity.sql](file:///d:/Projects/skill_Notes/database/phase10_payment_integrity.sql) executed cleanly on `supabase_primary` with all Post-Migration Queries A–F verified.
3. `RAZORPAY_WEBHOOK_SECRET` configured in server environment and verified with a signed test webhook event (`200` on valid signature, `400` on invalid/key-secret signature).
4. Storage fallback order verified unchanged: `supabase_primary -> cloudflare_r2 -> supabase_2`.
5. Local PostgreSQL 16 verification is **necessary but NOT sufficient** for production readiness — end-to-end staging checkout, webhook delivery, and reconciliation checks must pass before production authorization.
