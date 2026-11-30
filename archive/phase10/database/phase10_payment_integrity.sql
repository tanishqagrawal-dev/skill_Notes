-- ============================================================================
-- SKiL MATRiX — Phase 10: Corrected Payment Integrity, Redemption & Recovery SQL
-- ============================================================================
-- IMPORTANT: PREPARED FOR REVIEW ONLY — DO NOT EXECUTE WITHOUT AUTHORIZATION.
-- Target: Primary Supabase (supabase_primary) AFTER supabase_schema.sql (Sec 1-5).
-- Do NOT re-run Phase 6 (phase6_academic_schema.sql is already applied).
-- Preserves all 6 historical coupon_TANISHQ rows untouched.
-- ============================================================================

-- 1. Backward-compatible payment_logs classification, paise precision & redemption tracking
ALTER TABLE public.payment_logs
    ADD COLUMN IF NOT EXISTS redemption_id TEXT,
    ADD COLUMN IF NOT EXISTS payment_source TEXT NOT NULL DEFAULT 'razorpay',
    ADD COLUMN IF NOT EXISTS amount_paise INTEGER,
    ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'INR';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_payment_logs_source'
          AND conrelid = 'public.payment_logs'::regclass
    ) THEN
        ALTER TABLE public.payment_logs
            ADD CONSTRAINT chk_payment_logs_source
            CHECK (payment_source IN ('razorpay', 'zero_coupon', 'legacy_synthetic'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_payment_logs_amount_paise'
          AND conrelid = 'public.payment_logs'::regclass
    ) THEN
        ALTER TABLE public.payment_logs
            ADD CONSTRAINT chk_payment_logs_amount_paise
            CHECK (amount_paise IS NULL OR amount_paise >= 0);
    END IF;
END $$;

-- Classify historical synthetic zero-payment rows explicitly (idempotent; no timestamp cutoff)
UPDATE public.payment_logs
SET payment_source = 'legacy_synthetic'
WHERE payment_source = 'razorpay'
  AND amount_paid = 0
  AND razorpay_payment_id LIKE 'coupon\_%' ESCAPE '\'
  AND razorpay_order_id LIKE 'free\_order\_%' ESCAPE '\';

-- Preserve a compatible existing uq_payment_logs_real_payment_id index; create only when absent;
-- fail fast if an incompatible existing index definition is detected.
DO $$
DECLARE
    v_idx_oid       OID;
    v_is_unique     BOOLEAN;
    v_table_name    TEXT;
    v_idx_def       TEXT;
    v_pred_expr     TEXT;
BEGIN
    SELECT c.oid, ix.indisunique, t.relname, pg_get_indexdef(c.oid), pg_get_expr(ix.indpred, ix.indrelid)
    INTO v_idx_oid, v_is_unique, v_table_name, v_idx_def, v_pred_expr
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_index ix ON ix.indexrelid = c.oid
    JOIN pg_class t ON t.oid = ix.indrelid
    WHERE n.nspname = 'public'
      AND c.relname = 'uq_payment_logs_real_payment_id'
      AND c.relkind = 'i';

    IF v_idx_oid IS NULL THEN
        CREATE UNIQUE INDEX uq_payment_logs_real_payment_id
            ON public.payment_logs (razorpay_payment_id)
            WHERE payment_source = 'razorpay';
    ELSIF v_is_unique = true
      AND v_table_name = 'payment_logs'
      AND v_idx_def ~ '\(razorpay_payment_id\)'
      AND COALESCE(v_pred_expr, '') ~ 'payment_source\s*=\s*''razorpay''::text|payment_source\s*=\s*''razorpay''' THEN
        RAISE NOTICE 'Preserving compatible existing index public.uq_payment_logs_real_payment_id';
    ELSE
        RAISE EXCEPTION 'Incompatible existing index public.uq_payment_logs_real_payment_id: %', v_idx_def;
    END IF;
END $$;

-- Enforce uniqueness for ALL new zero-payment redemption IDs
CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_logs_redemption_id
    ON public.payment_logs (redemption_id)
    WHERE redemption_id IS NOT NULL;

-- 2. Durable 100%-off redemption ledger (supports configurable maxPerUser, default 1)
CREATE TABLE IF NOT EXISTS public.coupon_redemptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    coupon_code TEXT NOT NULL,
    firebase_uid TEXT NOT NULL,
    plan_id TEXT NOT NULL,
    idempotency_key TEXT UNIQUE NOT NULL,
    redemption_id TEXT UNIQUE NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('pending', 'completed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_code_uid
    ON public.coupon_redemptions (coupon_code, firebase_uid);

ALTER TABLE public.coupon_redemptions ENABLE ROW LEVEL SECURITY;

-- Backfill historical successful zero-payment coupon redemptions (1 row per distinct coupon_code + firebase_uid)
-- Preserves all 6 original payment_logs rows and leaves pricing_config.coupons.TANISHQ.uses = 3 untouched.
INSERT INTO public.coupon_redemptions (
    coupon_code, firebase_uid, plan_id, idempotency_key, redemption_id, status, created_at, updated_at
)
SELECT
    h.coupon_code,
    h.firebase_uid,
    h.plan_id,
    'legacy_' || h.coupon_code || '_' || h.firebase_uid,
    'legacy_' || h.coupon_code || '_' || h.firebase_uid,
    'completed',
    h.first_created_at,
    NOW()
FROM (
    SELECT DISTINCT ON (substring(razorpay_payment_id FROM 8), firebase_uid)
        substring(razorpay_payment_id FROM 8) AS coupon_code,
        firebase_uid,
        plan_id,
        COALESCE(created_at, NOW()) AS first_created_at
    FROM public.payment_logs
    WHERE payment_source = 'legacy_synthetic'
      AND status = 'success'
      AND amount_paid = 0
      AND razorpay_payment_id LIKE 'coupon\_%' ESCAPE '\'
      AND length(substring(razorpay_payment_id FROM 8)) > 0
    ORDER BY substring(razorpay_payment_id FROM 8), firebase_uid, created_at ASC NULLS LAST
) AS h
ON CONFLICT (idempotency_key) DO NOTHING;

-- 3. Durable cross-instance paid coupon reservation ledger
CREATE TABLE IF NOT EXISTS public.coupon_reservations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reservation_key TEXT UNIQUE NOT NULL,
    razorpay_order_id TEXT,
    coupon_code TEXT NOT NULL,
    firebase_uid TEXT NOT NULL,
    plan_id TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('reserved', 'consumed', 'released')),
    payment_state TEXT NOT NULL DEFAULT 'none' CHECK (payment_state IN ('none', 'authorized', 'captured', 'failed')),
    recovered_after_release BOOLEAN NOT NULL DEFAULT false,
    late_auth_after_release BOOLEAN NOT NULL DEFAULT false,
    overage_recorded BOOLEAN NOT NULL DEFAULT false,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.coupon_reservations
    ADD COLUMN IF NOT EXISTS razorpay_order_id TEXT,
    ADD COLUMN IF NOT EXISTS payment_state TEXT NOT NULL DEFAULT 'none',
    ADD COLUMN IF NOT EXISTS recovered_after_release BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS late_auth_after_release BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS overage_recorded BOOLEAN NOT NULL DEFAULT false;

-- 3B. Durable Razorpay webhook idempotency ledger
CREATE TABLE IF NOT EXISTS public.razorpay_webhook_events (
    event_id TEXT PRIMARY KEY,
    event_type TEXT NOT NULL,
    razorpay_order_id TEXT,
    razorpay_payment_id TEXT,
    payload JSONB,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.razorpay_webhook_events ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_coupon_reservations_code_status
    ON public.coupon_reservations (coupon_code, status, expires_at);

-- Enforce 1-to-1 binding: one Razorpay order ID can never be bound to multiple reservations
CREATE UNIQUE INDEX IF NOT EXISTS uq_coupon_reservations_order_id
    ON public.coupon_reservations (razorpay_order_id)
    WHERE razorpay_order_id IS NOT NULL;

ALTER TABLE public.coupon_reservations ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- GLOBAL LOCK ORDERING INVARIANT (prevents deadlocks across all RPCs):
--   1. public.pricing_config (id = 1)
--   2. public.coupon_reservations
--   3. public.coupon_redemptions
--   4. public.payment_logs
--   5. public.user_plans
-- ============================================================================

-- 4. Atomic Coupon Reservation RPC
CREATE OR REPLACE FUNCTION public.reserve_coupon_usage(
    p_code TEXT,
    p_reservation_key TEXT,
    p_uid TEXT,
    p_plan_id TEXT,
    p_ttl_seconds INT DEFAULT 1800,
    p_order_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_coupons   JSONB;
    v_coupon    JSONB;
    v_existing  public.coupon_reservations%ROWTYPE;
    v_expired   INT := 0;
    v_uses      INT;
    v_max       INT;
BEGIN
    IF p_code IS NULL OR btrim(p_code) = '' THEN
        RETURN jsonb_build_object('ok', true, 'reserved', false, 'reason', 'no_coupon');
    END IF;
    IF p_reservation_key IS NULL OR btrim(p_reservation_key) = '' THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'missing_reservation_key');
    END IF;

    -- Lock 1: pricing_config
    SELECT coupons INTO v_coupons
    FROM public.pricing_config
    WHERE id = 1
    FOR UPDATE;

    -- Lock 2: coupon_reservations
    SELECT * INTO v_existing
    FROM public.coupon_reservations
    WHERE reservation_key = p_reservation_key
    FOR UPDATE;

    IF FOUND THEN
        IF v_existing.firebase_uid <> p_uid THEN
            RETURN jsonb_build_object('ok', false, 'reason', 'reservation_owner_mismatch');
        END IF;
        IF v_existing.status IN ('reserved', 'consumed') THEN
            RETURN jsonb_build_object('ok', true, 'reserved', true, 'idempotent', true, 'status', v_existing.status);
        END IF;
        RETURN jsonb_build_object('ok', false, 'reason', 'reservation_already_released');
    END IF;

    IF v_coupons IS NULL OR NOT (v_coupons ? p_code) THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'invalid_coupon');
    END IF;

    v_coupon := v_coupons -> p_code;
    IF jsonb_typeof(v_coupon) <> 'object' THEN
        RETURN jsonb_build_object('ok', true, 'reserved', false, 'reason', 'unlimited_scalar');
    END IF;
    IF COALESCE((v_coupon ->> 'active')::BOOLEAN, true) = false THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'inactive_coupon');
    END IF;

    -- Reclaim ONLY unbound expired reservations (razorpay_order_id IS NULL).
    -- Bound reservations are NEVER auto-reclaimed solely by TTL; they require
    -- explicit Razorpay state verification via /api/release-coupon, webhook, or admin reconciliation.
    WITH reclaimed AS (
        UPDATE public.coupon_reservations cr
        SET status = 'released', updated_at = NOW()
        WHERE cr.coupon_code = p_code
          AND cr.status = 'reserved'
          AND cr.razorpay_order_id IS NULL
          AND cr.payment_state IN ('none', 'failed')
          AND cr.expires_at < NOW()
          AND NOT EXISTS (
              SELECT 1 FROM public.payment_logs pl
              WHERE pl.razorpay_order_id IS NOT NULL
                AND cr.razorpay_order_id IS NOT NULL
                AND pl.razorpay_order_id = cr.razorpay_order_id
                AND pl.status IN ('authorized_pending_capture', 'captured_pending_activation', 'success')
          )
        RETURNING cr.id
    )
    SELECT COUNT(*)::INT INTO v_expired FROM reclaimed;

    v_uses := GREATEST(0, COALESCE((v_coupon ->> 'uses')::INT, 0) - v_expired);
    v_max  := NULLIF(v_coupon ->> 'maxUses', '')::INT;

    IF v_expired > 0 THEN
        v_coupon := jsonb_set(v_coupon, '{uses}', to_jsonb(v_uses), true);
        v_coupons := jsonb_set(v_coupons, ARRAY[p_code], v_coupon, true);
        UPDATE public.pricing_config SET coupons = v_coupons WHERE id = 1;
    END IF;

    IF v_max IS NOT NULL AND v_uses >= v_max THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'max_uses_reached');
    END IF;

    v_uses := v_uses + 1;
    v_coupon := jsonb_set(v_coupon, '{uses}', to_jsonb(v_uses), true);
    v_coupons := jsonb_set(v_coupons, ARRAY[p_code], v_coupon, true);
    UPDATE public.pricing_config SET coupons = v_coupons WHERE id = 1;

    INSERT INTO public.coupon_reservations (
        reservation_key, razorpay_order_id, coupon_code, firebase_uid, plan_id, status, expires_at
    ) VALUES (
        p_reservation_key, p_order_id, p_code, p_uid, p_plan_id, 'reserved',
        NOW() + make_interval(secs => GREATEST(60, COALESCE(p_ttl_seconds, 1800)))
    );

    RETURN jsonb_build_object('ok', true, 'reserved', true, 'uses', v_uses, 'maxUses', v_max);
END;
$$;

-- 4B. Dedicated Atomic Order-Binding RPC (binds Razorpay order ID after creation)
CREATE OR REPLACE FUNCTION public.bind_coupon_reservation_order(
    p_reservation_key TEXT,
    p_uid TEXT,
    p_order_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_coupons  JSONB;
    v_existing public.coupon_reservations%ROWTYPE;
BEGIN
    IF p_reservation_key IS NULL OR btrim(p_reservation_key) = '' OR p_order_id IS NULL OR btrim(p_order_id) = '' THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'missing_binding_parameters');
    END IF;

    -- Lock 1: pricing_config (consistent global lock order)
    SELECT coupons INTO v_coupons
    FROM public.pricing_config
    WHERE id = 1
    FOR UPDATE;

    -- Lock 2: coupon_reservations
    SELECT * INTO v_existing
    FROM public.coupon_reservations
    WHERE reservation_key = p_reservation_key
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'reservation_not_found');
    END IF;
    IF v_existing.firebase_uid <> p_uid THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'reservation_owner_mismatch');
    END IF;
    IF v_existing.status <> 'reserved' THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'invalid_reservation_status');
    END IF;
    IF v_existing.expires_at < NOW() THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'reservation_expired');
    END IF;

    IF v_existing.razorpay_order_id IS NOT NULL THEN
        IF v_existing.razorpay_order_id = p_order_id THEN
            RETURN jsonb_build_object('ok', true, 'bound', true, 'idempotent', true);
        END IF;
        RETURN jsonb_build_object('ok', false, 'reason', 'reservation_already_bound');
    END IF;

    UPDATE public.coupon_reservations
    SET razorpay_order_id = p_order_id,
        updated_at = NOW()
    WHERE id = v_existing.id;

    RETURN jsonb_build_object('ok', true, 'bound', true);
EXCEPTION
    WHEN unique_violation THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'order_already_bound_to_another_reservation');
END;
$$;

-- 5. Atomic Coupon Consumption RPC
DROP FUNCTION IF EXISTS public.consume_coupon_reservation(TEXT, TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.consume_coupon_reservation(
    p_reservation_key TEXT,
    p_uid TEXT DEFAULT NULL,
    p_order_id TEXT DEFAULT NULL,
    p_force_on_capture BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_coupons  JSONB;
    v_existing public.coupon_reservations%ROWTYPE;
    v_coupon   JSONB;
    v_uses     INT;
BEGIN
    IF p_reservation_key IS NULL OR btrim(p_reservation_key) = '' THEN
        RETURN jsonb_build_object('ok', true, 'consumed', false, 'reason', 'no_reservation');
    END IF;

    -- Lock 1: pricing_config
    SELECT coupons INTO v_coupons
    FROM public.pricing_config
    WHERE id = 1
    FOR UPDATE;

    -- Lock 2: coupon_reservations
    SELECT * INTO v_existing
    FROM public.coupon_reservations
    WHERE reservation_key = p_reservation_key
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', true, 'consumed', false, 'reason', 'reservation_not_found');
    END IF;
    IF p_uid IS NOT NULL AND v_existing.firebase_uid <> p_uid THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'reservation_owner_mismatch');
    END IF;
    IF p_order_id IS NOT NULL AND v_existing.razorpay_order_id IS NOT NULL AND v_existing.razorpay_order_id <> p_order_id THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'reservation_order_mismatch');
    END IF;
    IF v_existing.status = 'consumed' THEN
        RETURN jsonb_build_object('ok', true, 'consumed', true, 'idempotent', true);
    END IF;

    -- If Razorpay already captured the payment, never fail activation due to TTL/release;
    -- transition released -> consumed and track overageUses separately if maxUses is already full.
    IF v_existing.status = 'released' THEN
        IF NOT COALESCE(p_force_on_capture, FALSE) THEN
            RETURN jsonb_build_object('ok', false, 'reason', 'reservation_released');
        END IF;

        IF v_coupons IS NOT NULL AND (v_coupons ? v_existing.coupon_code) THEN
            v_coupon := v_coupons -> v_existing.coupon_code;
            IF jsonb_typeof(v_coupon) = 'object' THEN
                v_uses := COALESCE((v_coupon ->> 'uses')::INT, 0);
                IF NULLIF(v_coupon ->> 'maxUses', '')::INT IS NOT NULL
                   AND v_uses >= NULLIF(v_coupon ->> 'maxUses', '')::INT THEN
                    -- Capacity was reused after release: record auditable overage without exceeding uses cap
                    v_coupon := jsonb_set(
                        v_coupon,
                        '{overageUses}',
                        to_jsonb(COALESCE((v_coupon ->> 'overageUses')::INT, 0) + 1),
                        true
                    );
                    UPDATE public.coupon_reservations
                    SET status = 'consumed',
                        payment_state = 'captured',
                        recovered_after_release = true,
                        overage_recorded = true,
                        updated_at = NOW()
                    WHERE id = v_existing.id;
                ELSE
                    v_uses := v_uses + 1;
                    v_coupon := jsonb_set(v_coupon, '{uses}', to_jsonb(v_uses), true);
                    UPDATE public.coupon_reservations
                    SET status = 'consumed',
                        payment_state = 'captured',
                        recovered_after_release = true,
                        overage_recorded = false,
                        updated_at = NOW()
                    WHERE id = v_existing.id;
                END IF;
                v_coupons := jsonb_set(v_coupons, ARRAY[v_existing.coupon_code], v_coupon, true);
                UPDATE public.pricing_config SET coupons = v_coupons WHERE id = 1;
            ELSE
                UPDATE public.coupon_reservations
                SET status = 'consumed', payment_state = 'captured', recovered_after_release = true, updated_at = NOW()
                WHERE id = v_existing.id;
            END IF;
        ELSE
            UPDATE public.coupon_reservations
            SET status = 'consumed', payment_state = 'captured', recovered_after_release = true, updated_at = NOW()
            WHERE id = v_existing.id;
        END IF;
        RETURN jsonb_build_object('ok', true, 'consumed', true, 'recovered_from_release', true);
    END IF;

    IF v_existing.expires_at < NOW() AND NOT COALESCE(p_force_on_capture, FALSE) THEN
        IF v_existing.razorpay_order_id IS NOT NULL OR v_existing.payment_state IN ('authorized', 'captured') THEN
            RETURN jsonb_build_object('ok', false, 'reason', 'bound_or_active_reservation_requires_gateway_check');
        END IF;
        UPDATE public.coupon_reservations
        SET status = 'released', updated_at = NOW()
        WHERE id = v_existing.id;

        IF v_coupons IS NOT NULL AND (v_coupons ? v_existing.coupon_code) THEN
            v_coupon := v_coupons -> v_existing.coupon_code;
            IF jsonb_typeof(v_coupon) = 'object' THEN
                v_uses := GREATEST(0, COALESCE((v_coupon ->> 'uses')::INT, 0) - 1);
                v_coupon := jsonb_set(v_coupon, '{uses}', to_jsonb(v_uses), true);
                v_coupons := jsonb_set(v_coupons, ARRAY[v_existing.coupon_code], v_coupon, true);
                UPDATE public.pricing_config SET coupons = v_coupons WHERE id = 1;
            END IF;
        END IF;
        RETURN jsonb_build_object('ok', false, 'reason', 'reservation_expired');
    END IF;

    UPDATE public.coupon_reservations
    SET status = 'consumed',
        payment_state = CASE WHEN COALESCE(p_force_on_capture, FALSE) THEN 'captured' ELSE payment_state END,
        updated_at = NOW()
    WHERE id = v_existing.id;

    RETURN jsonb_build_object('ok', true, 'consumed', true);
END;
$$;

-- 6. Atomic Coupon Release RPC
CREATE OR REPLACE FUNCTION public.release_coupon_reservation(
    p_reservation_key TEXT,
    p_uid TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_coupons  JSONB;
    v_existing public.coupon_reservations%ROWTYPE;
    v_coupon   JSONB;
    v_uses     INT;
BEGIN
    IF p_reservation_key IS NULL OR btrim(p_reservation_key) = '' THEN
        RETURN jsonb_build_object('ok', true, 'released', false, 'reason', 'no_reservation');
    END IF;

    -- Lock 1: pricing_config
    SELECT coupons INTO v_coupons
    FROM public.pricing_config
    WHERE id = 1
    FOR UPDATE;

    -- Lock 2: coupon_reservations
    SELECT * INTO v_existing
    FROM public.coupon_reservations
    WHERE reservation_key = p_reservation_key
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', true, 'released', false, 'reason', 'reservation_not_found');
    END IF;
    IF p_uid IS NOT NULL AND v_existing.firebase_uid <> p_uid THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'reservation_owner_mismatch');
    END IF;
    IF v_existing.status <> 'reserved' THEN
        RETURN jsonb_build_object('ok', true, 'released', false, 'idempotent', true, 'status', v_existing.status);
    END IF;
    IF v_existing.payment_state IN ('authorized', 'captured') THEN
        RETURN jsonb_build_object('ok', false, 'released', false, 'reason', 'cannot_release_authorized_or_captured_reservation');
    END IF;

    UPDATE public.coupon_reservations
    SET status = 'released', updated_at = NOW()
    WHERE id = v_existing.id;

    IF v_coupons IS NOT NULL AND (v_coupons ? v_existing.coupon_code) THEN
        v_coupon := v_coupons -> v_existing.coupon_code;
        IF jsonb_typeof(v_coupon) = 'object' THEN
            v_uses := GREATEST(0, COALESCE((v_coupon ->> 'uses')::INT, 0) - 1);
            v_coupon := jsonb_set(v_coupon, '{uses}', to_jsonb(v_uses), true);
            v_coupons := jsonb_set(v_coupons, ARRAY[v_existing.coupon_code], v_coupon, true);
            UPDATE public.pricing_config SET coupons = v_coupons WHERE id = 1;
        END IF;
    END IF;

    RETURN jsonb_build_object('ok', true, 'released', true);
END;
$$;

-- 7. Atomic Zero-Payment Coupon Redemption RPC
--    Policy: Same idempotency_key -> idempotent; different idempotency_key or different plan -> 409.
--    Supports future per-coupon maxPerUser config while defaulting to 1 (strict global protection).
CREATE OR REPLACE FUNCTION public.redeem_zero_amount_coupon(
    p_code TEXT,
    p_uid TEXT,
    p_plan_id TEXT,
    p_base_plan_id TEXT,
    p_duration_days INT,
    p_idempotency_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_coupons        JSONB;
    v_coupon         JSONB;
    v_existing_idem  public.coupon_redemptions%ROWTYPE;
    v_user_count     INT;
    v_redemption_id  TEXT;
    v_uses           INT;
    v_max            INT;
    v_max_per_user   INT;
    v_existing_exp   TIMESTAMPTZ;
    v_new_exp        TIMESTAMPTZ;
BEGIN
    -- Lock 1: pricing_config
    SELECT coupons INTO v_coupons
    FROM public.pricing_config
    WHERE id = 1
    FOR UPDATE;

    -- Lock 3: coupon_redemptions (idempotency check)
    SELECT * INTO v_existing_idem
    FROM public.coupon_redemptions
    WHERE idempotency_key = p_idempotency_key
    FOR UPDATE;

    IF FOUND THEN
        IF v_existing_idem.firebase_uid <> p_uid THEN
            RETURN jsonb_build_object('ok', false, 'status_code', 409, 'reason', 'idempotency_owner_mismatch');
        END IF;
        RETURN jsonb_build_object(
            'ok', true,
            'already_processed', true,
            'redemption_id', v_existing_idem.redemption_id,
            'plan', p_base_plan_id
        );
    END IF;

    IF v_coupons IS NULL OR NOT (v_coupons ? p_code) THEN
        RETURN jsonb_build_object('ok', false, 'status_code', 400, 'reason', 'Invalid coupon code');
    END IF;

    v_coupon := v_coupons -> p_code;
    v_max_per_user := 1;
    IF jsonb_typeof(v_coupon) = 'object' THEN
        v_max_per_user := GREATEST(1, COALESCE(NULLIF(v_coupon ->> 'maxPerUser', '')::INT, 1));
    END IF;

    -- Enforce per-user redemption limit (default 1 globally; serialized by pricing_config FOR UPDATE)
    SELECT COUNT(*)::INT INTO v_user_count
    FROM public.coupon_redemptions
    WHERE coupon_code = p_code
      AND firebase_uid = p_uid
      AND status = 'completed';

    IF v_user_count >= v_max_per_user THEN
        RETURN jsonb_build_object(
            'ok', false,
            'status_code', 409,
            'reason', 'This 100%-off coupon has reached its per-user redemption limit'
        );
    END IF;

    IF jsonb_typeof(v_coupon) = 'object' THEN
        IF COALESCE((v_coupon ->> 'active')::BOOLEAN, true) = false THEN
            RETURN jsonb_build_object('ok', false, 'status_code', 400, 'reason', 'Coupon is inactive');
        END IF;
        v_uses := COALESCE((v_coupon ->> 'uses')::INT, 0);
        v_max  := NULLIF(v_coupon ->> 'maxUses', '')::INT;
        IF v_max IS NOT NULL AND v_uses >= v_max THEN
            RETURN jsonb_build_object('ok', false, 'status_code', 400, 'reason', 'Coupon usage limit reached');
        END IF;
        v_uses := v_uses + 1;
        v_coupon := jsonb_set(v_coupon, '{uses}', to_jsonb(v_uses), true);
        v_coupons := jsonb_set(v_coupons, ARRAY[p_code], v_coupon, true);
        UPDATE public.pricing_config SET coupons = v_coupons WHERE id = 1;
    END IF;

    v_redemption_id := 'free_' || p_code || '_' || left(p_uid, 12) || '_' || replace(gen_random_uuid()::TEXT, '-', '');

    INSERT INTO public.coupon_redemptions (
        coupon_code, firebase_uid, plan_id, idempotency_key, redemption_id, status
    ) VALUES (
        p_code, p_uid, p_plan_id, p_idempotency_key, v_redemption_id, 'completed'
    );

    INSERT INTO public.payment_logs (
        firebase_uid, razorpay_order_id, razorpay_payment_id, plan_id, amount_paid, amount_paise, currency, status, redemption_id, payment_source
    ) VALUES (
        p_uid, 'free_order_' || v_redemption_id, v_redemption_id, p_plan_id, 0, 0, 'INR', 'success', v_redemption_id, 'zero_coupon'
    );

    SELECT plan_expiry INTO v_existing_exp
    FROM public.user_plans
    WHERE firebase_uid = p_uid
    FOR UPDATE;

    v_new_exp := GREATEST(COALESCE(v_existing_exp, NOW()), NOW()) + make_interval(days => GREATEST(1, p_duration_days));

    INSERT INTO public.user_plans (firebase_uid, plan_id, plan_expiry, updated_at)
    VALUES (p_uid, p_base_plan_id, v_new_exp, NOW())
    ON CONFLICT (firebase_uid) DO UPDATE
    SET plan_id     = EXCLUDED.plan_id,
        plan_expiry = GREATEST(COALESCE(public.user_plans.plan_expiry, EXCLUDED.plan_expiry), EXCLUDED.plan_expiry),
        updated_at  = NOW();

    RETURN jsonb_build_object(
        'ok', true,
        'already_processed', false,
        'redemption_id', v_redemption_id,
        'plan', p_base_plan_id,
        'plan_expiry', v_new_exp
    );
END;
$$;

-- 8. Atomic Paid-Payment Activation & Recovery RPC (Canonical Integer Paise)
DROP FUNCTION IF EXISTS public.activate_captured_payment(TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, INT, TIMESTAMPTZ, TEXT);

CREATE OR REPLACE FUNCTION public.activate_captured_payment(
    p_payment_id            TEXT,
    p_uid                   TEXT,
    p_order_id              TEXT,
    p_plan_id               TEXT,
    p_base_plan_id          TEXT,
    p_expected_amount_paise INTEGER,
    p_duration_days         INT,
    p_payment_created_at    TIMESTAMPTZ,
    p_reservation_key       TEXT DEFAULT NULL,
    p_expected_currency     TEXT DEFAULT 'INR'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_log            public.payment_logs%ROWTYPE;
    v_existing_exp   TIMESTAMPTZ;
    v_anchor         TIMESTAMPTZ;
    v_new_exp        TIMESTAMPTZ;
    v_coupon_res     JSONB;
BEGIN
    -- Lock order: pricing_config -> coupon_reservations -> payment_logs -> user_plans
    IF p_reservation_key IS NOT NULL AND btrim(p_reservation_key) <> '' THEN
        v_coupon_res := public.consume_coupon_reservation(p_reservation_key, p_uid, p_order_id, TRUE);
        IF COALESCE((v_coupon_res ->> 'ok')::BOOLEAN, false) = false THEN
            RETURN jsonb_build_object('ok', false, 'reason', COALESCE(v_coupon_res ->> 'reason', 'coupon_consumption_failed'));
        END IF;
    END IF;

    SELECT * INTO v_log
    FROM public.payment_logs
    WHERE razorpay_payment_id = p_payment_id
      AND payment_source = 'razorpay'
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'payment_log_not_found');
    END IF;
    IF v_log.firebase_uid <> p_uid THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'payment_owner_mismatch');
    END IF;
    IF v_log.razorpay_order_id <> p_order_id THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'payment_order_mismatch');
    END IF;
    IF v_log.plan_id <> p_plan_id
       OR v_log.amount_paise IS DISTINCT FROM p_expected_amount_paise
       OR COALESCE(v_log.currency, 'INR') <> COALESCE(p_expected_currency, 'INR') THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'payment_metadata_mismatch');
    END IF;

    IF v_log.status = 'success' THEN
        RETURN jsonb_build_object('ok', true, 'already_processed', true, 'plan', p_base_plan_id);
    END IF;
    IF v_log.status <> 'captured_pending_activation' THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'invalid_payment_state');
    END IF;

    SELECT plan_expiry INTO v_existing_exp
    FROM public.user_plans
    WHERE firebase_uid = p_uid
    FOR UPDATE;

    v_anchor := GREATEST(COALESCE(v_existing_exp, p_payment_created_at), p_payment_created_at);
    v_new_exp := v_anchor + make_interval(days => GREATEST(1, p_duration_days));

    INSERT INTO public.user_plans (firebase_uid, plan_id, plan_expiry, updated_at)
    VALUES (p_uid, p_base_plan_id, v_new_exp, NOW())
    ON CONFLICT (firebase_uid) DO UPDATE
    SET plan_id     = EXCLUDED.plan_id,
        plan_expiry = GREATEST(COALESCE(public.user_plans.plan_expiry, EXCLUDED.plan_expiry), EXCLUDED.plan_expiry),
        updated_at  = NOW();

    UPDATE public.payment_logs
    SET status = 'success'
    WHERE id = v_log.id;

    RETURN jsonb_build_object('ok', true, 'activated', true, 'plan', p_base_plan_id, 'plan_expiry', v_new_exp);
END;
$$;

-- 9. Idempotent Monotonic Razorpay Webhook & Payment-Attempt State RPC
CREATE OR REPLACE FUNCTION public.record_razorpay_payment_state(
    p_event_id TEXT,
    p_event_type TEXT,
    p_payment_id TEXT,
    p_order_id TEXT,
    p_uid TEXT,
    p_plan_id TEXT,
    p_amount_paise INTEGER,
    p_currency TEXT,
    p_target_status TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_coupons       JSONB;
    v_res           public.coupon_reservations%ROWTYPE;
    v_log           public.payment_logs%ROWTYPE;
    v_cur_rank      INT := -1;
    v_target_rank   INT := -1;
    v_inserted_evt  TEXT;
    v_log_found     BOOLEAN := false;
BEGIN
    IF p_event_id IS NOT NULL AND btrim(p_event_id) <> '' THEN
        INSERT INTO public.razorpay_webhook_events (
            event_id, event_type, razorpay_order_id, razorpay_payment_id
        ) VALUES (
            p_event_id, COALESCE(p_event_type, 'unknown'), p_order_id, p_payment_id
        )
        ON CONFLICT (event_id) DO NOTHING
        RETURNING event_id INTO v_inserted_evt;

        IF v_inserted_evt IS NULL THEN
            RETURN jsonb_build_object('ok', true, 'duplicate_event', true);
        END IF;
    END IF;

    v_target_rank := CASE p_target_status
        WHEN 'failed' THEN 0
        WHEN 'authorized_pending_capture' THEN 1
        WHEN 'captured_pending_activation' THEN 2
        WHEN 'success' THEN 3
        ELSE -1
    END;
    IF v_target_rank < 0 THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'invalid_target_status');
    END IF;

    -- Lock 1: pricing_config, Lock 2: coupon_reservations
    SELECT coupons INTO v_coupons FROM public.pricing_config WHERE id = 1 FOR UPDATE;

    SELECT * INTO v_res
    FROM public.coupon_reservations
    WHERE razorpay_order_id = p_order_id
    FOR UPDATE;

    -- Lock 4: payment_logs (monotonic state transition per individual payment_id)
    SELECT * INTO v_log
    FROM public.payment_logs
    WHERE razorpay_payment_id = p_payment_id
      AND payment_source = 'razorpay'
    FOR UPDATE;

    IF NOT FOUND THEN
        INSERT INTO public.payment_logs (
            firebase_uid, razorpay_order_id, razorpay_payment_id, plan_id,
            amount_paid, amount_paise, currency, status, payment_source
        ) VALUES (
            p_uid, p_order_id, p_payment_id, p_plan_id,
            ROUND(COALESCE(p_amount_paise, 0) / 100.0)::INT, p_amount_paise,
            COALESCE(p_currency, 'INR'), p_target_status, 'razorpay'
        );
    ELSE
        v_log_found := true;
        v_cur_rank := CASE v_log.status
            WHEN 'failed' THEN 0
            WHEN 'authorized_pending_capture' THEN 1
            WHEN 'captured_pending_activation' THEN 2
            WHEN 'success' THEN 3
            ELSE 0
        END;
        IF v_target_rank > v_cur_rank THEN
            UPDATE public.payment_logs
            SET status = p_target_status
            WHERE id = v_log.id;
        END IF;
    END IF;

    -- Compute aggregate order-level state across ALL attempts for p_order_id
    -- so a failed attempt never masks an authorized/captured attempt on the same order.
    DECLARE
        v_order_state TEXT := 'none';
    BEGIN
        SELECT CASE
            WHEN BOOL_OR(status IN ('captured_pending_activation', 'success')) THEN 'captured'
            WHEN BOOL_OR(status = 'authorized_pending_capture') THEN 'authorized'
            WHEN BOOL_OR(status = 'failed') THEN 'failed'
            ELSE 'none'
        END INTO v_order_state
        FROM public.payment_logs
        WHERE razorpay_order_id = p_order_id;

        IF v_res.id IS NOT NULL THEN
            UPDATE public.coupon_reservations
            SET payment_state = COALESCE(v_order_state, 'none'),
                late_auth_after_release = CASE
                    WHEN status = 'released' AND COALESCE(v_order_state, 'none') IN ('authorized', 'captured') THEN true
                    ELSE late_auth_after_release
                END,
                updated_at = NOW()
            WHERE id = v_res.id;
        END IF;

        IF v_log_found AND v_target_rank <= v_cur_rank THEN
            RETURN jsonb_build_object(
                'ok', true,
                'out_of_order_ignored', true,
                'status', v_log.status,
                'order_payment_state', COALESCE(v_order_state, 'none')
            );
        END IF;

        RETURN jsonb_build_object(
            'ok', true,
            'recorded', true,
            'status', p_target_status,
            'order_payment_state', COALESCE(v_order_state, 'none')
        );
    END;
END;
$$;

REVOKE ALL ON FUNCTION public.record_razorpay_payment_state(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_razorpay_payment_state(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT) TO service_role;

-- Least-privilege execution grants (service_role only)
REVOKE ALL ON FUNCTION public.reserve_coupon_usage(TEXT, TEXT, TEXT, TEXT, INT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reserve_coupon_usage(TEXT, TEXT, TEXT, TEXT, INT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.bind_coupon_reservation_order(TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.bind_coupon_reservation_order(TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.consume_coupon_reservation(TEXT, TEXT, TEXT, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.consume_coupon_reservation(TEXT, TEXT, TEXT, BOOLEAN) TO service_role;

REVOKE ALL ON FUNCTION public.release_coupon_reservation(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.release_coupon_reservation(TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.redeem_zero_amount_coupon(TEXT, TEXT, TEXT, TEXT, INT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.redeem_zero_amount_coupon(TEXT, TEXT, TEXT, TEXT, INT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.activate_captured_payment(TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INT, TIMESTAMPTZ, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.activate_captured_payment(TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INT, TIMESTAMPTZ, TEXT, TEXT) TO service_role;
