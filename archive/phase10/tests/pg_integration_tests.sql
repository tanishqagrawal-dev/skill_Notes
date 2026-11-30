-- ============================================================================
-- SKiL MATRiX — Real Disposable PostgreSQL Integration Test Suite (Phase 10)
-- ============================================================================
-- Runs ONLY against a disposable local Docker PostgreSQL container.
-- NEVER run against staging or production.
-- ============================================================================

\set ON_ERROR_STOP on

-- 1. Setup roles & base tables matching Supabase schema Sections 1-5
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.user_plans (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    firebase_uid TEXT UNIQUE NOT NULL,
    plan_id TEXT NOT NULL DEFAULT 'free',
    plan_expiry TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.payment_logs (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    firebase_uid TEXT NOT NULL,
    razorpay_order_id TEXT NOT NULL,
    razorpay_payment_id TEXT NOT NULL,
    plan_id TEXT NOT NULL,
    amount_paid INT NOT NULL,
    status TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.pricing_config (
    id INT PRIMARY KEY,
    plans JSONB NOT NULL,
    coupons JSONB NOT NULL
);

INSERT INTO public.pricing_config (id, plans, coupons) VALUES (
    1,
    '{"codetantra_1mo":{"amount":1900,"durationDays":30},"pro_1mo":{"amount":4900,"durationDays":30}}'::jsonb,
    '{"TANISHQ":{"discount":100,"uses":3,"maxUses":100},"SAVE20":{"discount":20,"uses":0,"maxUses":10},"MAX2":{"discount":100,"uses":0,"maxUses":10,"maxPerUser":2},"LIMIT1":{"discount":50,"uses":0,"maxUses":1}}'::jsonb
) ON CONFLICT (id) DO NOTHING;

-- Insert 6 historical coupon_TANISHQ rows (5 for uid_hist_1, 1 for uid_hist_2)
INSERT INTO public.payment_logs (firebase_uid, razorpay_order_id, razorpay_payment_id, plan_id, amount_paid, status, created_at) VALUES
('uid_hist_1', 'free_order_1001', 'coupon_TANISHQ', 'pro_1mo', 0, 'success', '2026-08-11T10:00:00Z'),
('uid_hist_1', 'free_order_1002', 'coupon_TANISHQ', 'pro_1mo', 0, 'success', '2026-08-12T10:00:00Z'),
('uid_hist_1', 'free_order_1003', 'coupon_TANISHQ', 'pro_1mo', 0, 'success', '2026-08-13T10:00:00Z'),
('uid_hist_1', 'free_order_1004', 'coupon_TANISHQ', 'pro_1mo', 0, 'success', '2026-08-14T10:00:00Z'),
('uid_hist_1', 'free_order_1005', 'coupon_TANISHQ', 'pro_1mo', 0, 'success', '2026-08-15T10:00:00Z'),
('uid_hist_2', 'free_order_1006', 'coupon_TANISHQ', 'pro_1mo', 0, 'success', '2026-09-01T10:00:00Z');

-- 2. Execute Phase 10 migration TWICE (fresh + idempotent retry)
\i /tmp/phase10_payment_integrity.sql
\i /tmp/phase10_payment_integrity.sql

-- 3. Assertions in PL/pgSQL
DO $$
DECLARE
    v_count INT;
    v_uses  INT;
    v_res   JSONB;
    v_res2  JSONB;
    v_exp1  TIMESTAMPTZ;
    v_exp2  TIMESTAMPTZ;
    v_priv  BOOLEAN;
BEGIN
    -- T1: Historical TANISHQ rows preserved (6) & classified as legacy_synthetic
    SELECT COUNT(*) INTO v_count FROM public.payment_logs WHERE razorpay_payment_id = 'coupon_TANISHQ' AND payment_source = 'legacy_synthetic';
    IF v_count <> 6 THEN RAISE EXCEPTION 'T1 failed: expected 6 legacy_synthetic rows, got %', v_count; END IF;

    -- T2: coupon_redemptions imported 1 per distinct user (2 total) and TANISHQ uses remains 3
    SELECT COUNT(*) INTO v_count FROM public.coupon_redemptions WHERE coupon_code = 'TANISHQ';
    IF v_count <> 2 THEN RAISE EXCEPTION 'T2 failed: expected 2 coupon_redemptions, got %', v_count; END IF;
    SELECT (coupons -> 'TANISHQ' ->> 'uses')::INT INTO v_uses FROM public.pricing_config WHERE id = 1;
    IF v_uses <> 3 THEN RAISE EXCEPTION 'T2b failed: TANISHQ uses changed to %', v_uses; END IF;

    -- T3: Historical user cannot redeem TANISHQ again
    v_res := public.redeem_zero_amount_coupon('TANISHQ', 'uid_hist_1', 'pro_1mo', 'pro', 30, 'idem_hist_retry');
    IF (v_res ->> 'ok')::BOOLEAN <> false OR (v_res ->> 'status_code')::INT <> 409 THEN
        RAISE EXCEPTION 'T3 failed: historical user was allowed to re-redeem TANISHQ: %', v_res;
    END IF;

    -- T4: Real Razorpay payment ID unique index rejects duplicate pay_real_1 (23505)
    INSERT INTO public.payment_logs (firebase_uid, razorpay_order_id, razorpay_payment_id, plan_id, amount_paid, amount_paise, currency, status, payment_source)
    VALUES ('uid_a', 'order_r1', 'pay_real_1', 'codetantra_1mo', 15, 1520, 'INR', 'captured_pending_activation', 'razorpay');
    BEGIN
        INSERT INTO public.payment_logs (firebase_uid, razorpay_order_id, razorpay_payment_id, plan_id, amount_paid, amount_paise, currency, status, payment_source)
        VALUES ('uid_b', 'order_r2', 'pay_real_1', 'codetantra_1mo', 15, 1520, 'INR', 'captured_pending_activation', 'razorpay');
        RAISE EXCEPTION 'T4 failed: duplicate real payment_id was allowed!';
    EXCEPTION WHEN unique_violation THEN
        NULL; -- expected
    END;

    -- T5: Fractional rupee (1900 * 0.8 = 1520 paise) activation + idempotent retry + renewal extension
    v_res := public.activate_captured_payment('pay_real_1', 'uid_a', 'order_r1', 'codetantra_1mo', 'codetantra', 1520, 30, '2026-11-29T10:00:00Z'::timestamptz, NULL, 'INR');
    IF (v_res ->> 'ok')::BOOLEAN <> true OR (v_res ->> 'activated')::BOOLEAN <> true THEN
        RAISE EXCEPTION 'T5a failed: %', v_res;
    END IF;
    SELECT plan_expiry INTO v_exp1 FROM public.user_plans WHERE firebase_uid = 'uid_a';

    -- Retry same payment -> idempotent, no double extension
    v_res := public.activate_captured_payment('pay_real_1', 'uid_a', 'order_r1', 'codetantra_1mo', 'codetantra', 1520, 30, '2026-11-29T10:00:00Z'::timestamptz, NULL, 'INR');
    IF (v_res ->> 'already_processed')::BOOLEAN <> true THEN RAISE EXCEPTION 'T5b failed: %', v_res; END IF;
    SELECT plan_expiry INTO v_exp2 FROM public.user_plans WHERE firebase_uid = 'uid_a';
    IF v_exp2 <> v_exp1 THEN RAISE EXCEPTION 'T5c failed: expiry changed on retry'; END IF;

    -- Second distinct payment extends by 30 more days
    INSERT INTO public.payment_logs (firebase_uid, razorpay_order_id, razorpay_payment_id, plan_id, amount_paid, amount_paise, currency, status, payment_source)
    VALUES ('uid_a', 'order_r2', 'pay_real_2', 'codetantra_1mo', 19, 1900, 'INR', 'captured_pending_activation', 'razorpay');
    v_res := public.activate_captured_payment('pay_real_2', 'uid_a', 'order_r2', 'codetantra_1mo', 'codetantra', 1900, 30, '2026-11-29T10:05:00Z'::timestamptz, NULL, 'INR');
    SELECT plan_expiry INTO v_exp2 FROM public.user_plans WHERE firebase_uid = 'uid_a';
    IF v_exp2 <> v_exp1 + INTERVAL '30 days' THEN RAISE EXCEPTION 'T5d failed: renewal did not extend by 30d'; END IF;

    -- T6: maxPerUser = 2 allows 2 distinct redemptions by same user, blocks 3rd (409)
    v_res  := public.redeem_zero_amount_coupon('MAX2', 'uid_m1', 'pro_1mo', 'pro', 30, 'idem_m1_1');
    v_res2 := public.redeem_zero_amount_coupon('MAX2', 'uid_m1', 'pro_1mo', 'pro', 30, 'idem_m1_2');
    IF (v_res ->> 'ok')::BOOLEAN <> true OR (v_res2 ->> 'ok')::BOOLEAN <> true THEN RAISE EXCEPTION 'T6a failed'; END IF;
    v_res := public.redeem_zero_amount_coupon('MAX2', 'uid_m1', 'pro_1mo', 'pro', 30, 'idem_m1_3');
    IF (v_res ->> 'ok')::BOOLEAN <> false OR (v_res ->> 'status_code')::INT <> 409 THEN RAISE EXCEPTION 'T6b failed: %', v_res; END IF;

    -- T7: Reservation -> Order Binding (1-to-1) -> Consume -> Release blocked
    v_res := public.reserve_coupon_usage('SAVE20', 'res_bind_1', 'uid_b1', 'codetantra_1mo', 1800, NULL);
    IF (v_res ->> 'ok')::BOOLEAN <> true THEN RAISE EXCEPTION 'T7a failed: %', v_res; END IF;
    v_res := public.bind_coupon_reservation_order('res_bind_1', 'uid_b1', 'order_bind_1');
    IF (v_res ->> 'ok')::BOOLEAN <> true OR (v_res ->> 'bound')::BOOLEAN <> true THEN RAISE EXCEPTION 'T7b failed: %', v_res; END IF;
    -- Rebinding same reservation to different order blocked
    v_res := public.bind_coupon_reservation_order('res_bind_1', 'uid_b1', 'order_bind_other');
    IF (v_res ->> 'ok')::BOOLEAN <> false THEN RAISE EXCEPTION 'T7c failed: %', v_res; END IF;
    -- Binding another reservation to order_bind_1 blocked
    PERFORM public.reserve_coupon_usage('SAVE20', 'res_bind_2', 'uid_b2', 'codetantra_1mo', 1800, NULL);
    v_res := public.bind_coupon_reservation_order('res_bind_2', 'uid_b2', 'order_bind_1');
    IF (v_res ->> 'ok')::BOOLEAN <> false THEN RAISE EXCEPTION 'T7d failed: %', v_res; END IF;

    -- T8: Grants & RLS verification
    SELECT has_function_privilege('anon', 'public.activate_captured_payment(text,text,text,text,text,integer,integer,timestamptz,text,text)', 'EXECUTE') INTO v_priv;
    IF v_priv THEN RAISE EXCEPTION 'T8a failed: anon has EXECUTE on activate_captured_payment'; END IF;
    SELECT has_function_privilege('service_role', 'public.activate_captured_payment(text,text,text,text,text,integer,integer,timestamptz,text,text)', 'EXECUTE') INTO v_priv;
    IF NOT v_priv THEN RAISE EXCEPTION 'T8b failed: service_role lacks EXECUTE'; END IF;

    -- T9: Bound reservation survives SQL TTL expiry (unbound expires, bound does not)
    v_res := public.reserve_coupon_usage('LIMIT1', 'res_bound_ttl', 'uid_ttl', 'codetantra_1mo', 60, NULL);
    PERFORM public.bind_coupon_reservation_order('res_bound_ttl', 'uid_ttl', 'order_bound_ttl');
    UPDATE public.coupon_reservations SET expires_at = NOW() - INTERVAL '1 hour' WHERE reservation_key = 'res_bound_ttl';
    v_res := public.reserve_coupon_usage('LIMIT1', 'res_other_ttl', 'uid_other', 'codetantra_1mo', 60, NULL);
    IF (v_res ->> 'ok')::BOOLEAN <> false OR (v_res ->> 'reason') <> 'max_uses_reached' THEN
        RAISE EXCEPTION 'T9 failed: bound reservation was auto-reclaimed by TTL! %', v_res;
    END IF;

    -- T10: Webhook monotonic state & authorized payment blocks release
    v_res := public.record_razorpay_payment_state('evt_auth_1', 'payment.authorized', 'pay_evt_1', 'order_bound_ttl', 'uid_ttl', 'codetantra_1mo', 950, 'INR', 'authorized_pending_capture');
    IF (v_res ->> 'ok')::BOOLEAN <> true THEN RAISE EXCEPTION 'T10a failed: %', v_res; END IF;
    -- Duplicate webhook event_id ignored
    v_res := public.record_razorpay_payment_state('evt_auth_1', 'payment.authorized', 'pay_evt_1', 'order_bound_ttl', 'uid_ttl', 'codetantra_1mo', 950, 'INR', 'authorized_pending_capture');
    IF (v_res ->> 'duplicate_event')::BOOLEAN <> true THEN RAISE EXCEPTION 'T10b failed: %', v_res; END IF;
    -- Release rejected for authorized reservation
    v_res := public.release_coupon_reservation('res_bound_ttl', 'uid_ttl');
    IF (v_res ->> 'ok')::BOOLEAN <> false THEN RAISE EXCEPTION 'T10c failed: authorized reservation released! %', v_res; END IF;
    -- Out-of-order failed event after captured_pending_activation is ignored
    PERFORM public.record_razorpay_payment_state('evt_cap_1', 'payment.captured', 'pay_evt_1', 'order_bound_ttl', 'uid_ttl', 'codetantra_1mo', 950, 'INR', 'captured_pending_activation');
    v_res := public.record_razorpay_payment_state('evt_fail_late', 'payment.failed', 'pay_evt_1', 'order_bound_ttl', 'uid_ttl', 'codetantra_1mo', 950, 'INR', 'failed');
    IF (v_res ->> 'out_of_order_ignored')::BOOLEAN <> true THEN RAISE EXCEPTION 'T10d failed: %', v_res; END IF;

    -- T11: Released reservation reused at maxUses=1, then late capture recovers with overageUses=1 & idempotency
    UPDATE public.pricing_config SET coupons = jsonb_set(coupons, '{LIMIT1}', '{"discount":50,"uses":0,"maxUses":1}'::jsonb) WHERE id = 1;
    PERFORM public.reserve_coupon_usage('LIMIT1', 'res_late_a', 'uid_late_a', 'codetantra_1mo', 1800, NULL);
    PERFORM public.bind_coupon_reservation_order('res_late_a', 'uid_late_a', 'order_late_a');
    PERFORM public.release_coupon_reservation('res_late_a', 'uid_late_a');
    PERFORM public.reserve_coupon_usage('LIMIT1', 'res_late_b', 'uid_late_b', 'codetantra_1mo', 1800, NULL);
    PERFORM public.bind_coupon_reservation_order('res_late_b', 'uid_late_b', 'order_late_b');
    PERFORM public.consume_coupon_reservation('res_late_b', 'uid_late_b', 'order_late_b', FALSE);

    INSERT INTO public.payment_logs (firebase_uid, razorpay_order_id, razorpay_payment_id, plan_id, amount_paid, amount_paise, currency, status, payment_source)
    VALUES ('uid_late_a', 'order_late_a', 'pay_late_a', 'codetantra_1mo', 10, 950, 'INR', 'captured_pending_activation', 'razorpay');
    v_res := public.activate_captured_payment('pay_late_a', 'uid_late_a', 'order_late_a', 'codetantra_1mo', 'codetantra', 950, 30, NOW(), 'res_late_a', 'INR');
    IF (v_res ->> 'ok')::BOOLEAN <> true THEN RAISE EXCEPTION 'T11a failed: %', v_res; END IF;
    -- Retry must be idempotent (no second overageUses increment)
    v_res := public.activate_captured_payment('pay_late_a', 'uid_late_a', 'order_late_a', 'codetantra_1mo', 'codetantra', 950, 30, NOW(), 'res_late_a', 'INR');
    IF (v_res ->> 'already_processed')::BOOLEAN <> true THEN RAISE EXCEPTION 'T11b failed: %', v_res; END IF;
    SELECT (coupons -> 'LIMIT1' ->> 'overageUses')::INT INTO v_uses FROM public.pricing_config WHERE id = 1;
    IF v_uses <> 1 THEN RAISE EXCEPTION 'T11c failed: expected overageUses=1, got %', v_uses; END IF;
    -- New ordinary reservation still blocked at maxUses=1
    v_res := public.reserve_coupon_usage('LIMIT1', 'res_late_c', 'uid_late_c', 'codetantra_1mo', 1800, NULL);
    IF (v_res ->> 'ok')::BOOLEAN <> false THEN RAISE EXCEPTION 'T11d failed: overage allowed new reservation!'; END IF;

    -- T12: Multi-attempt order-level aggregation & late authorization after release
    UPDATE public.pricing_config SET coupons = jsonb_set(coupons, '{LIMIT1}', '{"discount":50,"uses":0,"maxUses":2}'::jsonb) WHERE id = 1;
    PERFORM public.reserve_coupon_usage('LIMIT1', 'res_t12_multi', 'uid_t12_a', 'codetantra_1mo', 1800, NULL);
    PERFORM public.bind_coupon_reservation_order('res_t12_multi', 'uid_t12_a', 'order_t12_multi');
    v_res := public.record_razorpay_payment_state('evt_t12_f1', 'payment.failed', 'pay_t12_f1', 'order_t12_multi', 'uid_t12_a', 'codetantra_1mo', 950, 'INR', 'failed');
    IF (v_res ->> 'order_payment_state') <> 'failed' THEN RAISE EXCEPTION 'T12a failed: %', v_res; END IF;
    v_res := public.record_razorpay_payment_state('evt_t12_a1', 'payment.authorized', 'pay_t12_a1', 'order_t12_multi', 'uid_t12_a', 'codetantra_1mo', 950, 'INR', 'authorized_pending_capture');
    IF (v_res ->> 'order_payment_state') <> 'authorized' THEN RAISE EXCEPTION 'T12b failed: %', v_res; END IF;
    -- Second failed payment attempt on the same order must NOT mask the authorized attempt
    v_res := public.record_razorpay_payment_state('evt_t12_f2', 'payment.failed', 'pay_t12_f2', 'order_t12_multi', 'uid_t12_a', 'codetantra_1mo', 950, 'INR', 'failed');
    IF (v_res ->> 'order_payment_state') <> 'authorized' THEN RAISE EXCEPTION 'T12c failed: %', v_res; END IF;
    v_res := public.release_coupon_reservation('res_t12_multi', 'uid_t12_a');
    IF (v_res ->> 'ok')::BOOLEAN <> false THEN RAISE EXCEPTION 'T12d failed: authorized multi-attempt order released! %', v_res; END IF;

    -- Late authorization arriving after explicit release sets late_auth_after_release = true
    PERFORM public.reserve_coupon_usage('LIMIT1', 'res_t12_late', 'uid_t12_b', 'codetantra_1mo', 1800, NULL);
    PERFORM public.bind_coupon_reservation_order('res_t12_late', 'uid_t12_b', 'order_t12_late');
    PERFORM public.release_coupon_reservation('res_t12_late', 'uid_t12_b');
    v_res := public.record_razorpay_payment_state('evt_t12_late_auth', 'payment.authorized', 'pay_t12_late_auth', 'order_t12_late', 'uid_t12_b', 'codetantra_1mo', 950, 'INR', 'authorized_pending_capture');
    IF NOT EXISTS (
        SELECT 1 FROM public.coupon_reservations
        WHERE reservation_key = 'res_t12_late' AND status = 'released' AND payment_state = 'authorized' AND late_auth_after_release = true
    ) THEN
        RAISE EXCEPTION 'T12e failed: late_auth_after_release not recorded!';
    END IF;

    RAISE NOTICE 'ALL REAL POSTGRESQL INTEGRATION ASSERTIONS PASSED!';
END $$;

-- Multi-session concurrency test commands (run in two parallel psql terminals against disposable DB):
-- Session 1: SELECT public.reserve_coupon_usage('LIMIT1', 'sess_r1', 'u_s1', 'codetantra_1mo', 1800, NULL);
-- Session 2: SELECT public.reserve_coupon_usage('LIMIT1', 'sess_r2', 'u_s2', 'codetantra_1mo', 1800, NULL);
-- Session 1 & 2 parallel recovery: SELECT public.activate_captured_payment('pay_late_a', 'uid_late_a', 'order_late_a', 'codetantra_1mo', 'codetantra', 950, 30, NOW(), 'res_late_a', 'INR');
