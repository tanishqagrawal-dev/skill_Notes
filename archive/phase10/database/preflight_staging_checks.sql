-- ============================================================================
-- SKiL MATRiX — Read-Only Staging Preflight Verification Script (Phase 10)
-- ============================================================================
-- SAFE TO RUN: Contains ONLY read-only SELECT statements.
-- Does NOT perform INSERT, UPDATE, DELETE, ALTER, CREATE, DROP, TRUNCATE, or RPC calls.
-- ============================================================================

-- 1. Required base tables & Phase 6/10 object existence
SELECT
    req.table_name,
    (t.table_name IS NOT NULL) AS exists_in_public
FROM (VALUES
    ('colleges'),
    ('college_subjects'),
    ('co_admins'),
    ('user_plans'),
    ('payment_logs'),
    ('pricing_config'),
    ('student_reviews'),
    ('academic_streams'),
    ('academic_branches'),
    ('global_stream_templates'),
    ('global_branch_templates'),
    ('academic_audit_logs'),
    ('coupon_reservations'),
    ('coupon_redemptions')
) AS req(table_name)
LEFT JOIN information_schema.tables t
    ON t.table_schema = 'public'
   AND t.table_name = req.table_name
ORDER BY req.table_name;

-- 2. Check for obsolete legacy Section 6 tables
SELECT
    obs.table_name,
    (EXISTS (
        SELECT 1 FROM information_schema.tables t
        WHERE t.table_schema = 'public' AND t.table_name = obs.table_name
    )) AS exists_in_public
FROM (VALUES
    ('stream_branches'),
    ('global_stream_branch_templates')
) AS obs(table_name);

-- 3. Inspect columns, types, and nullability for payment & Phase 10 tables
SELECT
    table_name,
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN (
      'payment_logs', 'user_plans', 'pricing_config',
      'co_admins', 'college_subjects', 'coupon_reservations', 'coupon_redemptions'
  )
ORDER BY table_name, ordinal_position;

-- 4. Duplicate REAL Razorpay payment IDs (excluding historical synthetic coupon_* rows)
--    MUST return 0 rows before creating uq_payment_logs_real_payment_id
SELECT
    razorpay_payment_id,
    COUNT(*) AS duplicate_count
FROM public.payment_logs
WHERE razorpay_payment_id IS NOT NULL
  AND NOT (
      amount_paid = 0
      AND razorpay_payment_id LIKE 'coupon\_%' ESCAPE '\'
      AND razorpay_order_id LIKE 'free\_order\_%' ESCAPE '\'
  )
GROUP BY razorpay_payment_id
HAVING COUNT(*) > 1;

-- 5. Historical synthetic coupon_* summary (anonymized, no UIDs exposed)
SELECT
    razorpay_payment_id,
    plan_id,
    status,
    amount_paid,
    COUNT(*) AS total_rows,
    COUNT(DISTINCT razorpay_order_id) AS distinct_orders,
    COUNT(DISTINCT firebase_uid) AS distinct_users,
    MIN(created_at) AS first_seen,
    MAX(created_at) AS last_seen
FROM public.payment_logs
WHERE razorpay_payment_id LIKE 'coupon\_%' ESCAPE '\'
GROUP BY razorpay_payment_id, plan_id, status, amount_paid
ORDER BY total_rows DESC;

-- 6. NULL/empty razorpay_payment_id check + user_plans/co_admins uniqueness checks
SELECT COUNT(*) AS null_or_empty_payment_id_rows
FROM public.payment_logs
WHERE razorpay_payment_id IS NULL OR btrim(razorpay_payment_id) = '';

SELECT firebase_uid, COUNT(*) AS duplicate_count
FROM public.user_plans
GROUP BY firebase_uid
HAVING COUNT(*) > 1;

SELECT lower(email) AS normalized_email, COUNT(*) AS duplicate_count
FROM public.co_admins
GROUP BY lower(email)
HAVING COUNT(*) > 1;

-- 7. Existing pricing_config row id=1 and coupon configuration
SELECT
    id,
    jsonb_typeof(plans) AS plans_type,
    jsonb_typeof(coupons) AS coupons_type,
    coupons
FROM public.pricing_config
WHERE id = 1;

-- 8. Existing constraints, indexes, triggers, RLS, and RPCs (detect partial migrations)
SELECT
    c.relname AS table_name,
    c.relrowsecurity AS rls_enabled
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN (
      'payment_logs', 'user_plans', 'pricing_config',
      'coupon_reservations', 'coupon_redemptions',
      'academic_streams', 'academic_branches', 'academic_audit_logs'
  )
ORDER BY c.relname;

SELECT indexname, tablename, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN ('payment_logs', 'coupon_reservations', 'coupon_redemptions')
ORDER BY tablename, indexname;

SELECT conname, conrelid::regclass AS table_name, contype
FROM pg_constraint
WHERE conrelid::regclass::text IN ('public.payment_logs', 'public.coupon_reservations', 'public.coupon_redemptions', 'public.user_plans')
ORDER BY conname;

SELECT
    p.proname AS function_name,
    pg_get_function_identity_arguments(p.oid) AS args,
    p.prosecdef AS security_definer,
    p.proconfig AS function_config
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
      'reserve_coupon_usage', 'consume_coupon_reservation', 'release_coupon_reservation',
      'redeem_zero_amount_coupon', 'activate_captured_payment'
  )
ORDER BY p.proname;

SELECT routine_name, grantee, privilege_type
FROM information_schema.routine_privileges
WHERE routine_schema = 'public'
  AND routine_name IN (
      'reserve_coupon_usage', 'consume_coupon_reservation', 'release_coupon_reservation',
      'redeem_zero_amount_coupon', 'activate_captured_payment'
  )
ORDER BY routine_name, grantee;
