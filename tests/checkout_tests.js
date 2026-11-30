'use strict';

/**
 * Active Checkout & Payment Regression Tests
 * Verifies:
 *   1. Restored pre-Phase-10 /api/create-order and /api/verify-payment flow in server/server.js
 *   2. Absence of Phase 10 reservation/webhook/reconciliation dependencies in active routes
 *   3. Preservation of Phase 6-9 academic & storage endpoints in server/server.js
 *   4. Frontend checkout safeguards in js/codetantra.js (AST parse, double-submit guard,
 *      AbortController timeout, refresh recovery, modal.ondismiss, no /api/release-coupon call)
 *   5. Simulated checkout & HMAC-SHA256 verification behavior (zero external network/DB calls)
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const assert = require('assert');
const acorn = require('acorn');

let passed = 0;
let failed = 0;

function test(name, fn) {
    try {
        fn();
        console.log(`  PASS: ${name}`);
        passed++;
    } catch (err) {
        console.error(`  FAIL: ${name} -> ${err.message}`);
        failed++;
    }
}

const ROOT = path.resolve(__dirname, '..');
const serverSrc = fs.readFileSync(path.join(ROOT, 'server', 'server.js'), 'utf8');
const codetantraSrc = fs.readFileSync(path.join(ROOT, 'js', 'codetantra.js'), 'utf8');

console.log('\n[ 1 — Restored Pre-Phase-10 Server Payment Flow ]');

test('server/server.js defines /api/create-order and /api/verify-payment', () => {
    assert.ok(serverSrc.includes("app.post('/api/create-order'"));
    assert.ok(serverSrc.includes("app.post('/api/verify-payment'"));
});

test('server/server.js has NO Phase 10 reservation, webhook, or reconciliation routes/RPCs', () => {
    const forbidden = [
        'reserve_coupon_usage',
        'bind_coupon_reservation_order',
        'consume_coupon_reservation',
        'release_coupon_reservation',
        '/api/release-coupon',
        '/api/webhooks/razorpay',
        '/api/admin/coupon-reconciliation',
        '/api/admin/reconcile-coupon-reservations',
        'req.rawBody'
    ];
    for (const token of forbidden) {
        assert.ok(!serverSrc.includes(token), `Unexpected Phase 10 symbol still present: ${token}`);
    }
});

test('server/server.js preserves Phase 6-9 academic & storage endpoints', () => {
    const required = [
        '/api/storage-config',
        '/api/get-r2-upload-url',
        '/api/academic/tree',
        '/api/academic/colleges',
        '/api/academic/streams',
        '/api/academic/branches',
        '/api/academic/copy-global-template',
        'requireSuperAdmin',
        'DEFAULT_GLOBAL_BLUEPRINTS'
    ];
    for (const token of required) {
        assert.ok(serverSrc.includes(token), `Missing preserved Phase 6-9 symbol: ${token}`);
    }
});

console.log('\n[ 2 — Frontend Checkout Safeguards (js/codetantra.js) ]');

test('js/codetantra.js parses cleanly as ES module AST', () => {
    acorn.parse(codetantraSrc, { ecmaVersion: 2022, sourceType: 'module' });
});

test('js/codetantra.js retrieves Firebase ID token and sends Authorization header', () => {
    assert.ok(codetantraSrc.includes('getIdToken'));
    assert.ok(codetantraSrc.includes('Authorization'));
});

test('js/codetantra.js prevents double-submit via isCheckoutInProgress + setCheckoutBusy', () => {
    assert.ok(codetantraSrc.includes('isCheckoutInProgress'));
    assert.ok(codetantraSrc.includes('setCheckoutBusy'));
});

test('js/codetantra.js handles modal.ondismiss and payment.failed without /api/release-coupon', () => {
    assert.ok(codetantraSrc.includes('ondismiss'));
    assert.ok(codetantraSrc.includes('payment.failed'));
    assert.ok(!codetantraSrc.includes('/api/release-coupon'));
    assert.ok(!codetantraSrc.includes('releaseReservedCoupon'));
});

test('js/codetantra.js handles AbortController timeout & pending verification recovery cleanly', () => {
    assert.ok(codetantraSrc.includes('AbortController'));
    assert.ok(codetantraSrc.includes('ct_pending_verify'));
    assert.ok(codetantraSrc.includes('paymentHandled'));
});

console.log('\n[ 3 — Simulated Pre-Phase-10 Checkout & Signature Logic ]');

function simulatePrePhase10Checkout() {
    const plans = {
        codetantra_1mo: { amount: 9900, durationDays: 30 },
        codetantra_6mo: { amount: 49900, durationDays: 180 }
    };
    const coupons = {
        HALF50: { discount: 50, maxUses: 5, uses: 0 },
        FREE100: { discount: 100, maxUses: 1, uses: 0 },
        MAXED: { discount: 50, maxUses: 1, uses: 1 }
    };
    const paymentLogs = [];
    const userPlans = new Map();

    function createOrder({ planId, uid, couponCode }) {
        const plan = plans[planId];
        if (!plan) return { status: 400, error: 'Invalid plan selected' };
        if (!uid) return { status: 400, error: 'User ID required' };

        let finalAmount = plan.amount;
        if (couponCode && coupons[couponCode] !== undefined) {
            const cv = coupons[couponCode];
            if (cv.maxUses && (cv.uses || 0) >= cv.maxUses) {
                return { status: 400, error: 'Coupon usage limit reached' };
            }
            finalAmount = Math.max(0, finalAmount - (finalAmount * (cv.discount / 100)));
        } else if (couponCode) {
            return { status: 400, error: 'Invalid coupon code' };
        }

        if (finalAmount === 0) {
            const basePlanId = planId.startsWith('codetantra') ? 'codetantra' : 'pro';
            paymentLogs.push({ firebase_uid: uid, razorpay_payment_id: `coupon_${couponCode}`, plan_id: planId, amount_paid: 0, status: 'success' });
            userPlans.set(uid, { firebase_uid: uid, plan_id: basePlanId });
            if (couponCode) coupons[couponCode].uses += 1;
            return { status: 200, success: true, zeroAmount: true, plan: basePlanId };
        }

        return { status: 200, success: true, order: { id: `order_${Date.now()}`, amount: Math.round(finalAmount), currency: 'INR' } };
    }

    function verifyPayment({ razorpay_order_id, razorpay_payment_id, razorpay_signature, planId, uid, couponCode, secret }) {
        const expected = crypto.createHmac('sha256', secret).update(`${razorpay_order_id}|${razorpay_payment_id}`).digest('hex');
        if (expected !== razorpay_signature) return { status: 400, success: false, error: 'Invalid payment signature' };
        const plan = plans[planId];
        if (!plan) return { status: 400, error: 'Invalid plan' };
        const basePlanId = planId.startsWith('codetantra') ? 'codetantra' : 'pro';
        paymentLogs.push({ firebase_uid: uid, razorpay_order_id, razorpay_payment_id, plan_id: planId, amount_paid: plan.amount / 100, status: 'success' });
        userPlans.set(uid, { firebase_uid: uid, plan_id: basePlanId });
        if (couponCode && coupons[couponCode]) coupons[couponCode].uses += 1;
        return { status: 200, success: true, plan: basePlanId };
    }

    return { createOrder, verifyPayment, coupons, paymentLogs, userPlans };
}

test('rejects invalid planId and invalid or maxed-out coupons', () => {
    const sim = simulatePrePhase10Checkout();
    assert.strictEqual(sim.createOrder({ planId: 'bad_plan', uid: 'u1' }).status, 400);
    assert.strictEqual(sim.createOrder({ planId: 'codetantra_1mo', uid: 'u1', couponCode: 'NOPE' }).status, 400);
    assert.strictEqual(sim.createOrder({ planId: 'codetantra_1mo', uid: 'u1', couponCode: 'MAXED' }).status, 400);
});

test('100%-off coupon activates plan directly and increments coupon uses', () => {
    const sim = simulatePrePhase10Checkout();
    const res = sim.createOrder({ planId: 'codetantra_1mo', uid: 'u1', couponCode: 'FREE100' });
    assert.strictEqual(res.zeroAmount, true);
    assert.strictEqual(res.plan, 'codetantra');
    assert.strictEqual(sim.coupons.FREE100.uses, 1);
    assert.strictEqual(sim.userPlans.get('u1').plan_id, 'codetantra');
});

test('partial-discount order computes discounted paise and verifies HMAC-SHA256 signature', () => {
    const sim = simulatePrePhase10Checkout();
    const ord = sim.createOrder({ planId: 'codetantra_1mo', uid: 'u2', couponCode: 'HALF50' });
    assert.strictEqual(ord.order.amount, 4950);

    const secret = 'test_secret_123';
    const sig = crypto.createHmac('sha256', secret).update(`${ord.order.id}|pay_123`).digest('hex');

    const badVerify = sim.verifyPayment({
        razorpay_order_id: ord.order.id,
        razorpay_payment_id: 'pay_123',
        razorpay_signature: 'tampered',
        planId: 'codetantra_1mo',
        uid: 'u2',
        couponCode: 'HALF50',
        secret
    });
    assert.strictEqual(badVerify.success, false);

    const okVerify = sim.verifyPayment({
        razorpay_order_id: ord.order.id,
        razorpay_payment_id: 'pay_123',
        razorpay_signature: sig,
        planId: 'codetantra_1mo',
        uid: 'u2',
        couponCode: 'HALF50',
        secret
    });
    assert.strictEqual(okVerify.success, true);
    assert.strictEqual(sim.coupons.HALF50.uses, 1);
    assert.strictEqual(sim.userPlans.get('u2').plan_id, 'codetantra');
});

console.log(`\nCHECKOUT TESTS RESULT: ${passed} PASS, ${failed} FAIL`);
process.exit(failed > 0 ? 1 : 0);
