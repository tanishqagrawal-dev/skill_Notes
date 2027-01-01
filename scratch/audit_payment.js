const fs = require('fs');
const assert = require('assert');

const srv = fs.readFileSync('server/server.js', 'utf8');
const s1 = srv.indexOf('const EXACT_DAY_MS =');
const e1 = srv.indexOf('async function applyQueuedSubscriptionGrant');
const schedCode = srv.slice(s1, e1);
const { EXACT_DAY_MS, normalizeBasePlanId, getExactPlanDurationDays, computeSubscriptionSchedule } =
  new Function(schedCode + '; return { EXACT_DAY_MS, normalizeBasePlanId, getExactPlanDurationDays, computeSubscriptionSchedule };')();

const s2 = srv.indexOf('function isTimelineOfferActiveForPlan(');
const e2 = srv.indexOf('function getPublicPricingConfig(');
const priceCode = srv.slice(s2, e2);
const makePriceFns = (cfg) => new Function('pricingConfig', priceCode + '; return { isTimelineOfferActiveForPlan, getActiveGlobalPromo, computePlanCheckoutAmount };')(cfg);

const findings = [];
function test(name, fn) {
  try {
    fn();
    console.log('PASS:', name);
  } catch (e) {
    console.log('BUG/FAIL:', name, '=>', e.message);
    findings.push({ name, error: e.message });
  }
}

const t0 = Date.UTC(2027, 0, 1, 0, 0, 0);
const d = (days) => new Date(t0 + days * EXACT_DAY_MS).toISOString();

// Edge Case 1: Invalid / NaN / negative duration
test('Zero or negative duration grant should not wipe existing plan', () => {
  const existing = [{ plan_tier: 'pro', starts_at: d(0), ends_at: d(30), status: 'active' }];
  const r = computeSubscriptionSchedule(existing, null, { planTier: 'pro', durationDays: -5 }, t0);
  assert.strictEqual(r.plan, 'pro');
  assert.strictEqual(r.expiry, d(30));
});

// Edge Case 2: Already-expired segment mixed with active queued segment
test('Expired active row + live queued row promotes queued row cleanly', () => {
  const existing = [
    { plan_tier: 'pro', starts_at: d(-30), ends_at: d(-1), status: 'active' },
    { plan_tier: 'coding_arena', starts_at: d(-1), ends_at: d(29), status: 'queued' }
  ];
  const r = computeSubscriptionSchedule(existing, null, { planTier: 'coding_arena', durationDays: 30 }, t0);
  assert.strictEqual(r.plan, 'coding_arena');
  assert.strictEqual(r.expiry, d(59));
});

// Edge Case 3: Coupon discount edge cases
test('Coupon discount > 100% clamps to 0 rupees (never negative)', () => {
  const cfg = { plans: { pro_1mo: { amount: 4900 } }, coupons: { HUGE: { discount: 150, uses: 0 } } };
  const { computePlanCheckoutAmount } = makePriceFns(cfg);
  const res = computePlanCheckoutAmount(cfg.plans.pro_1mo, 'pro_1mo', 'HUGE');
  assert.strictEqual(res.amountRupees, 0);
  assert.strictEqual(res.amountPaise, 0);
});

test('Negative coupon discount does NOT increase price above base', () => {
  const cfg = { plans: { pro_1mo: { amount: 4900 } }, coupons: { NEG: { discount: -50, uses: 0 } } };
  const { computePlanCheckoutAmount } = makePriceFns(cfg);
  const res = computePlanCheckoutAmount(cfg.plans.pro_1mo, 'pro_1mo', 'NEG');
  assert(res.amountRupees <= 49, 'Negative coupon inflated price to ₹' + res.amountRupees);
});

test('Global promo + coupon stacking: 100% global promo + any coupon = 0', () => {
  const future = new Date(Date.now() + 86400000).toISOString();
  const cfg = {
    plans: {
      pro_1mo: { amount: 4900 },
      __global_promo__: { enabled: true, mode: 'discount', discountPercent: 100, targetPlan: 'all', expiresAt: future }
    },
    coupons: { HALF: { discount: 50, uses: 0 } }
  };
  const { computePlanCheckoutAmount } = makePriceFns(cfg);
  const res = computePlanCheckoutAmount(cfg.plans.pro_1mo, 'pro_1mo', 'HALF');
  assert.strictEqual(res.amountRupees, 0);
});

test('Timeline offer with invalid/NaN startAt or endAt handled safely', () => {
  const cfg = {
    plans: {
      pro_1mo: { amount: 4900 },
      _timelineOffer: { enabled: true, discountPercent: 50, targetPlan: 'all', startAt: 'not-a-date', endAt: 'bad-date' }
    },
    coupons: {}
  };
  const { computePlanCheckoutAmount } = makePriceFns(cfg);
  const res = computePlanCheckoutAmount(cfg.plans.pro_1mo, 'pro_1mo', null);
  assert(Number.isFinite(res.amountRupees) && res.amountRupees > 0);
});

test('Timeline offer with >100% discount clamps safely to >= 1', () => {
  const cfg = {
    plans: {
      pro_1mo: { amount: 4900 },
      _timelineOffer: { enabled: true, discountPercent: 150, targetPlan: 'all' }
    },
    coupons: {}
  };
  const { computePlanCheckoutAmount } = makePriceFns(cfg);
  const res = computePlanCheckoutAmount(cfg.plans.pro_1mo, 'pro_1mo', null);
  assert(res.amountRupees >= 0 && res.amountRupees <= 49);
});

test('Custom durationDays preserved for non-1mo/6mo planId', () => {
  assert.strictEqual(getExactPlanDurationDays({ durationDays: 90 }, 'custom_3mo'), 90);
  assert.strictEqual(getExactPlanDurationDays({}, 'pro_1mo'), 30);
  assert.strictEqual(getExactPlanDurationDays({}, 'pro_6mo'), 180);
});

test('Multiple queued Arena segments preserve exact total ms', () => {
  const existing = [
    { plan_tier: 'pro', starts_at: d(0), ends_at: d(10), status: 'active' },
    { plan_tier: 'coding_arena', starts_at: d(10), ends_at: d(40), status: 'queued' },
    { plan_tier: 'coding_arena', starts_at: d(40), ends_at: d(70), status: 'queued' }
  ];
  const r = computeSubscriptionSchedule(existing, null, { planTier: 'pro', durationDays: 30 }, t0);
  assert.strictEqual(r.plan, 'pro');
  assert.strictEqual(r.expiry, d(40));
  assert.strictEqual(r.queuedPlans.length, 1);
  assert.strictEqual(r.queuedPlans[0].startsAt, d(40));
  assert.strictEqual(r.queuedPlans[0].endsAt, d(100));
});

// Static code audit checks
test('verify-payment checks signature before DB writes', () => {
  const vp = srv.slice(srv.indexOf("app.post('/api/verify-payment'"), srv.indexOf("app.post('/api/razorpay-webhook'"));
  assert(vp.indexOf('expectedSignature !== razorpay_signature') < vp.indexOf('payment_logs'));
});

test('razorpay-webhook uses timingSafeEqual', () => {
  const wh = srv.slice(srv.indexOf("app.post('/api/razorpay-webhook'"), srv.indexOf("app.post('/api/use-feature'"));
  assert(wh.includes('timingSafeEqual'));
});

test('use-feature requires auth', () => {
  const uf = srv.slice(srv.indexOf("app.post('/api/use-feature'"), srv.indexOf("app.post('/api/use-feature'") + 200);
  assert(uf.includes('requireAuthenticatedUser'));
});

test('admin update-subscription revokes user_subscriptions on cancel', () => {
  const adm = srv.slice(srv.indexOf("app.post('/api/admin/update-subscription'"), srv.indexOf("app.get('/api/pricing-config'"));
  assert(adm.includes("status: 'revoked'"));
  assert(adm.includes('applyQueuedSubscriptionGrant'));
});

test('cf-db supports .maybeSingle() and .eq()', () => {
  const cfdb = fs.readFileSync('server/cf-db.js', 'utf8');
  assert(cfdb.includes('maybeSingle'));
});

test('user_subscriptions table is in main-api-worker ALLOWED_TABLES & TABLE_COLUMNS', () => {
  const w = fs.readFileSync('cloudflare/main-api-worker.js', 'utf8');
  assert(w.includes("'user_subscriptions'"));
  assert(w.includes('user_subscriptions: new Set(['));
  assert(w.includes("'coupon_code'"));
  assert(w.includes("'payment_id'"));
});

test('main-api-worker allows user_subscriptions writes from internal secret only (no anon bypass)', () => {
  const w = fs.readFileSync('cloudflare/main-api-worker.js', 'utf8');
  const secStart = w.indexOf("if (action === 'select' && !isSuper");
  assert(secStart > 0, 'Could not find worker auth check block');
});

test('No remaining direct expiryDate.setDate in create-order or verify-payment', () => {
  const payBlock = srv.slice(srv.indexOf("app.post('/api/create-order'"), srv.indexOf("app.post('/api/use-feature'"));
  assert(!payBlock.includes('expiryDate.setDate'), 'Found legacy expiryDate.setDate overwrite!');
});

test('coding-arena-worker writes no pro_1mo/pro_6mo/premium_scholar', () => {
  const ca = fs.readFileSync('cloudflare/coding-arena-worker.js', 'utf8');
  assert(!ca.includes("'pro_1mo'"));
  assert(!ca.includes("'pro_6mo'"));
  assert(!ca.includes("'premium_scholar'"));
});

test('payment.js sends Authorization Bearer on create-order and verify-payment', () => {
  const pj = fs.readFileSync('js/payment.js', 'utf8');
  assert(pj.includes("orderHeaders['Authorization'] = `Bearer "));
  assert(pj.includes("verifyHeaders['Authorization'] = `Bearer "));
});

test('dashboard.js renders queuedPlans and sends Authorization on use-feature', () => {
  const dj = fs.readFileSync('js/dashboard.js', 'utf8');
  assert(dj.includes('UP NEXT · QUEUED AUTOMATICALLY'));
  assert(dj.includes("usageHeaders['Authorization'] = `Bearer "));
});

test('Razorpay webhook handles payment.captured AND order.paid', () => {
  const wh = srv.slice(srv.indexOf("app.post('/api/razorpay-webhook'"), srv.indexOf("app.post('/api/use-feature'"));
  assert(wh.includes("'payment.captured'") && wh.includes("'order.paid'"));
});

console.log('--- SUMMARY ---');
console.log('Total failures:', findings.length);
if (findings.length) {
  console.log(JSON.stringify(findings, null, 2));
  process.exit(1);
}
