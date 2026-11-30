-- ============================================================================
-- SKiL MATRiX — Phase 10 Read-Only Staging Preflight Inspection Script
-- ============================================================================
-- STRICTLY READ-ONLY (SELECT / catalog inspection only).
-- Contains NO INSERT, UPDATE, DELETE, ALTER, CREATE, DROP, TRUNCATE, or RPC calls.
-- Execute in Staging Primary Supabase SQL Editor before authorizing Phase 10.
-- ============================================================================

-- 1. PostgreSQL version & database identity
SELECT
    version() AS pg_version,
    current_database() AS database_name,
    current_user AS session_user,
    session_user AS auth_user,
    NOW() AS inspected_at;

-- 2. Installed extensions
SELECT extname, extversion
FROM pg_extension
ORDER BY extname;

-- 3. Required Supabase roles
SELECT rolname, rolsuper, rolbypassrls, rolcanlogin
FROM pg_roles
WHERE rolname IN ('postgres', 'anon', 'authenticated', 'service_role')
ORDER BY rolname;

-- 4. Base & Phase 10 table existence + RLS status
SELECT
    t.tablename,
    t.tableowner,
    t.rowsecurity AS rls_enabled
FROM pg_tables t
WHERE t.schemaname = 'public'
  AND t.tablename IN (
      'user_plans',
      'payment_logs',
      'pricing_config',
      'coupon_redemptions',
      'coupon_reservations',
      'razorpay_webhook_events'
  )
ORDER BY t.tablename;

-- 5. Existing columns on payment_logs, user_plans, pricing_config, coupon_reservations, coupon_redemptions
SELECT
    table_name,
    ordinal_position,
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN (
      'payment_logs',
      'user_plans',
      'pricing_config',
      'coupon_reservations',
      'coupon_redemptions',
      'razorpay_webhook_events'
  )
ORDER BY table_name, ordinal_position;

-- 6. Existing indexes & unique constraints on payment_logs, user_plans, coupon_reservations, coupon_redemptions
SELECT
    t.relname AS table_name,
    i.relname AS index_name,
    ix.indisunique AS is_unique,
    ix.indisprimary AS is_primary,
    pg_get_indexdef(ix.indexrelid) AS index_definition
FROM pg_class t
JOIN pg_index ix ON t.oid = ix.indrelid
JOIN pg_class i ON i.oid = ix.indexrelid
JOIN pg_namespace n ON n.oid = t.relnamespace
WHERE n.nspname = 'public'
  AND t.relname IN (
      'payment_logs',
      'user_plans',
      'pricing_config',
      'coupon_redemptions',
      'coupon_reservations',
      'razorpay_webhook_events'
  )
ORDER BY t.relname, i.relname;

-- 7. Existing CHECK / UNIQUE / FK constraints on payment-related tables
SELECT
    c.relname AS table_name,
    con.conname AS constraint_name,
    con.contype AS constraint_type,
    pg_get_constraintdef(con.oid) AS constraint_definition
FROM pg_constraint con
JOIN pg_class c ON c.oid = con.conrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN (
    'payment_logs',
    'user_plans',
    'pricing_config',
    'coupon_redemptions',
    'coupon_reservations',
    'razorpay_webhook_events'
  )
ORDER BY c.relname, con.conname;

-- 8. Existing RLS policies on payment-related tables
SELECT
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    qual,
    with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN (
      'payment_logs',
      'user_plans',
      'pricing_config',
      'coupon_redemptions',
      'coupon_reservations',
      'razorpay_webhook_events'
  )
ORDER BY tablename, policyname;

-- 9. Existing functions & potentially conflicting signatures for Phase 10 RPCs
SELECT
    p.proname AS function_name,
    pg_get_function_identity_arguments(p.oid) AS identity_args,
    pg_get_userbyid(p.proowner) AS owner,
    p.prosecdef AS is_security_definer,
    p.proconfig AS config_settings
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
      'reserve_coupon_usage',
      'bind_coupon_reservation_order',
      'consume_coupon_reservation',
      'release_coupon_reservation',
      'redeem_zero_amount_coupon',
      'activate_captured_payment',
      'record_razorpay_payment_state'
  )
ORDER BY p.proname, identity_args;

-- 10. Existing function EXECUTE grants
SELECT
    routine_name,
    grantee,
    privilege_type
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

-- 11. Pricing & coupon configuration inspection (verifies id = 1 exists and TANISHQ counter)
SELECT
    id,
    jsonb_object_keys(plans) AS plan_keys
FROM public.pricing_config
WHERE id = 1;

SELECT
    id,
    coupons -> 'TANISHQ' AS tanishq_config,
    coupons
FROM public.pricing_config;

-- 12. Historical TANISHQ & synthetic zero-payment rows in payment_logs
SELECT
    id,
    firebase_uid,
    razorpay_order_id,
    razorpay_payment_id,
    plan_id,
    amount_paid,
    status,
    created_at
FROM public.payment_logs
WHERE razorpay_payment_id LIKE 'coupon\_%' ESCAPE '\'
   OR amount_paid = 0
ORDER BY created_at ASC NULLS LAST;

-- 13. Duplicate real Razorpay payment IDs (would block uq_payment_logs_real_payment_id)
SELECT
    razorpay_payment_id,
    COUNT(*) AS row_count,
    ARRAY_AGG(id ORDER BY created_at ASC NULLS LAST) AS row_ids
FROM public.payment_logs
WHERE NOT (
    amount_paid = 0
    AND razorpay_payment_id LIKE 'coupon\_%' ESCAPE '\'
    AND razorpay_order_id LIKE 'free\_order\_%' ESCAPE '\'
)
GROUP BY razorpay_payment_id
HAVING COUNT(*) > 1;

-- 14. Duplicate Razorpay order IDs across payment_logs (diagnostic for multi-attempt orders)
SELECT
    razorpay_order_id,
    COUNT(*) AS attempt_count,
    ARRAY_AGG(razorpay_payment_id || ':' || status ORDER BY created_at ASC NULLS LAST) AS attempts
FROM public.payment_logs
GROUP BY razorpay_order_id
HAVING COUNT(*) > 1;

-- 15. NULL or blank identifiers in payment_logs
SELECT
    COUNT(*) FILTER (WHERE razorpay_payment_id IS NULL OR btrim(razorpay_payment_id) = '') AS blank_payment_ids,
    COUNT(*) FILTER (WHERE razorpay_order_id IS NULL OR btrim(razorpay_order_id) = '') AS blank_order_ids,
    COUNT(*) FILTER (WHERE firebase_uid IS NULL OR btrim(firebase_uid) = '') AS blank_uids,
    COUNT(*) FILTER (WHERE plan_id IS NULL OR btrim(plan_id) = '') AS blank_plan_ids,
    COUNT(*) FILTER (WHERE amount_paid IS NULL OR amount_paid < 0) AS invalid_amount_paid_rows
FROM public.payment_logs;

-- 16. Verify user_plans(firebase_uid) has no duplicate UIDs (prerequisite for ON CONFLICT (firebase_uid))
SELECT
    firebase_uid,
    COUNT(*) AS row_count
FROM public.user_plans
GROUP BY firebase_uid
HAVING COUNT(*) > 1;
