const fs = require('fs');
const assert = require('assert');
const crypto = require('crypto');

const srv = fs.readFileSync('server/server.js', 'utf8');

// Extract queue + coupon + idempotency block from server/server.js
const startIdx = srv.indexOf('const EXACT_DAY_MS =');
const endIdx = srv.indexOf('// --- PAYMENT ENDPOINTS ---');
const block = srv.slice(startIdx, endIdx);

// Minimal in-memory mock matching cf-db.js query builder behavior
function createMockDb(initial = {}) {
  const tables = {
    user_plans: (initial.user_plans || []).map(r => ({ ...r })),
    user_subscriptions: (initial.user_subscriptions || []).map(r => ({ ...r })),
    payment_logs: (initial.payment_logs || []).map(r => ({ ...r })),
    pricing_config: (initial.pricing_config || [{ id: 1, plans: {}, coupons: {} }]).map(r => JSON.parse(JSON.stringify(r)))
  };

  function keyCol(table) {
    return table === 'user_plans' ? 'firebase_uid' : 'id';
  }

  return {
    _tables: tables,
    from(table) {
      const filters = [];
      let action = 'select';
      let payload = null;
      const qb = {
        select() { return qb; },
        eq(col, val) { filters.push([col, val]); return qb; },
        insert(rows) { action = 'insert'; payload = rows; return qb; },
        update(obj) { action = 'update'; payload = obj; return qb; },
        upsert(obj) { action = 'upsert'; payload = obj; return qb; },
        async maybeSingle() {
          const r = await qb._exec();
          return { data: Array.isArray(r.data) ? (r.data[0] || null) : r.data, error: r.error };
        },
        then(resolve, reject) {
          return qb._exec().then(resolve, reject);
        },
        async _exec() {
          const rows = tables[table];
          if (!rows) return { data: null, error: { message: 'Missing table ' + table } };
          const match = (r) => filters.every(([c, v]) => r[c] === v);
          if (action === 'select') {
            return { data: rows.filter(match).map(r => ({ ...r })), error: null };
          }
          if (action === 'insert') {
            const arr = Array.isArray(payload) ? payload : [payload];
            const inserted = [];
            for (const row of arr) {
              // Enforce unique payment_id index like D1
              if (table === 'user_subscriptions' && row.payment_id) {
                if (rows.some(e => e.payment_id === row.payment_id)) {
                  return { data: null, error: { message: 'UNIQUE constraint failed: user_subscriptions.payment_id' } };
                }
              }
              const copy = { ...row };
              rows.push(copy);
              inserted.push(copy);
            }
            return { data: inserted, error: null };
          }
          if (action === 'update') {
            rows.filter(match).forEach(r => Object.assign(r, payload));
            return { data: null, error: null };
          }
          if (action === 'upsert') {
            const kc = keyCol(table);
            const idx = rows.findIndex(r => r[kc] === payload[kc]);
            if (idx >= 0) rows[idx] = { ...rows[idx], ...payload };
            else rows.push({ ...payload });
            return { data: null, error: null };
          }
          return { data: null, error: null };
        }
      };
      return qb;
    }
  };
}

async function runTests() {
  const failures = [];
  async function test(name, fn) {
    try {
      await fn();
      console.log('PASS:', name);
    } catch (e) {
      console.log('BUG/FAIL:', name, '=>', e.message);
      failures.push({ name, error: e.message });
    }
  }

  function bindRuntime(mockDb, initialPricing) {
    let pricingConfig = JSON.parse(JSON.stringify(initialPricing));
    const userPlanMemoryCache = new Map();
    const loadPricingConfig = async () => {
      const row = mockDb._tables.pricing_config[0];
      pricingConfig = JSON.parse(JSON.stringify({ plans: row.plans, coupons: row.coupons }));
      return true;
    };
    const factory = new Function(
      'supabase', 'crypto', 'userPlanMemoryCache', 'loadPricingConfig', 'getPricing',
      'let pricingConfig = getPricing();\n' +
      block +
      '\nreturn { EXACT_DAY_MS, normalizeBasePlanId, getExactPlanDurationDays, computeSubscriptionSchedule, applyQueuedSubscriptionGrant, resolveUserSubscriptionState, incrementCouponUsesSafely, findExistingPaymentByPaymentId };'
    );
    return {
      fns: factory(mockDb, crypto, userPlanMemoryCache, loadPricingConfig, () => pricingConfig),
      cache: userPlanMemoryCache
    };
  }

  // Test 1: Arinjay Rao (legacy coding_arena 33d left) upgrades to Pro 1mo -> Pro active 30d, Arena queued 33d
  await test('Runtime: Legacy coding_arena user upgrades to Pro 1mo (zero lost days)', async () => {
    const exp33 = new Date(Date.now() + 33 * 86400000).toISOString();
    const db = createMockDb({ user_plans: [{ firebase_uid: 'arinjay', plan_id: 'coding_arena', plan_expiry: exp33 }] });
    const { fns } = bindRuntime(db, { plans: {}, coupons: {} });
    const sched = await fns.applyQueuedSubscriptionGrant({
      uid: 'arinjay', planTier: 'pro', durationDays: 30, source: 'razorpay', paymentId: 'pay_test_1', couponCode: 'SAVE20'
    });
    assert.strictEqual(sched.plan, 'pro');
    assert.strictEqual(sched.queuedPlans.length, 1);
    assert.strictEqual(sched.queuedPlans[0].tier, 'coding_arena');
    assert.strictEqual(db._tables.user_plans[0].plan_id, 'pro');
    assert.strictEqual(db._tables.user_subscriptions.filter(r => r.status === 'active').length, 1);
    assert.strictEqual(db._tables.user_subscriptions.filter(r => r.status === 'queued').length, 1);
    assert.strictEqual(db._tables.user_subscriptions.find(r => r.plan_tier === 'pro').coupon_code, 'SAVE20');
  });

  // Test 2: Pro expires -> resolveUserSubscriptionState auto-promotes queued Coding Arena to active!
  await test('Runtime: Auto-promotion flips queued Coding Arena to active when Pro expires', async () => {
    const past = new Date(Date.now() - 1000).toISOString();
    const future = new Date(Date.now() + 25 * 86400000).toISOString();
    const db = createMockDb({
      user_plans: [{ firebase_uid: 'u1', plan_id: 'pro', plan_expiry: past }],
      user_subscriptions: [
        { id: 's1', uid: 'u1', plan_tier: 'pro', duration_days: 30, starts_at: new Date(Date.now() - 30 * 86400000).toISOString(), ends_at: past, source: 'razorpay', status: 'active' },
        { id: 's2', uid: 'u1', plan_tier: 'coding_arena', duration_days: 25, starts_at: past, ends_at: future, source: 'queued_carryover', status: 'queued' }
      ]
    });
    const { fns } = bindRuntime(db, { plans: {}, coupons: {} });
    const state = await fns.resolveUserSubscriptionState('u1');
    assert.strictEqual(state.plan, 'coding_arena');
    assert.strictEqual(state.expiry, future);
    assert.strictEqual(state.queuedPlans.length, 0);
    assert.strictEqual(db._tables.user_subscriptions.find(r => r.id === 's1').status, 'expired');
    assert.strictEqual(db._tables.user_subscriptions.find(r => r.id === 's2').status, 'active');
    assert.strictEqual(db._tables.user_plans[0].plan_id, 'coding_arena');
  });

  // Test 3: 5 concurrent coupon increments must total 5 (no lost updates!)
  await test('Runtime: 5 concurrent incrementCouponUsesSafely calls sum to 5', async () => {
    const db = createMockDb({
      pricing_config: [{ id: 1, plans: {}, coupons: { PROMO10: { discount: 10, uses: 0, maxUses: 100 } } }]
    });
    const { fns } = bindRuntime(db, db._tables.pricing_config[0]);
    await Promise.all([
      fns.incrementCouponUsesSafely('PROMO10'),
      fns.incrementCouponUsesSafely('PROMO10'),
      fns.incrementCouponUsesSafely('PROMO10'),
      fns.incrementCouponUsesSafely('PROMO10'),
      fns.incrementCouponUsesSafely('PROMO10')
    ]);
    assert.strictEqual(db._tables.pricing_config[0].coupons.PROMO10.uses, 5);
  });

  // Test 4: Idempotency check finds existing successful payment & ignores failed one
  await test('Runtime: findExistingPaymentByPaymentId matches success and ignores failed', async () => {
    const db = createMockDb({
      payment_logs: [
        { id: '1', razorpay_payment_id: 'pay_ok', status: 'success' },
        { id: '2', razorpay_payment_id: 'pay_fail', status: 'failed' }
      ]
    });
    const { fns } = bindRuntime(db, { plans: {}, coupons: {} });
    assert(await fns.findExistingPaymentByPaymentId('pay_ok'));
    assert.strictEqual(await fns.findExistingPaymentByPaymentId('pay_fail'), null);
    assert.strictEqual(await fns.findExistingPaymentByPaymentId('pay_missing'), null);
  });

  // Test 5: Re-granting Pro while Pro is active AND Arena is queued keeps Arena queued AFTER new Pro end
  await test('Runtime: Pro + queued Arena + coupon Pro 1mo keeps Arena shifted behind extended Pro', async () => {
    const db = createMockDb({ user_plans: [] });
    const { fns } = bindRuntime(db, { plans: {}, coupons: {} });
    await fns.applyQueuedSubscriptionGrant({ uid: 'u2', planTier: 'pro', durationDays: 30, source: 'razorpay', paymentId: 'p1' });
    await fns.applyQueuedSubscriptionGrant({ uid: 'u2', planTier: 'coding_arena', durationDays: 30, source: 'razorpay', paymentId: 'p2' });
    const s3 = await fns.applyQueuedSubscriptionGrant({ uid: 'u2', planTier: 'pro', durationDays: 30, source: 'coupon', paymentId: 'c3', couponCode: 'FREEPRO' });
    assert.strictEqual(s3.plan, 'pro');
    assert.strictEqual(s3.queuedPlans.length, 1);
    assert.strictEqual(s3.queuedPlans[0].tier, 'coding_arena');
    const proDays = Math.round((new Date(s3.expiry).getTime() - Date.now()) / 86400000);
    const arenaStartDays = Math.round((new Date(s3.queuedPlans[0].startsAt).getTime() - Date.now()) / 86400000);
    const arenaEndDays = Math.round((new Date(s3.queuedPlans[0].endsAt).getTime() - Date.now()) / 86400000);
    assert.strictEqual(proDays, 60);
    assert.strictEqual(arenaStartDays, 60);
    assert.strictEqual(arenaEndDays, 90);
  });

  // Test 6: UNIQUE payment_id constraint blocks duplicate subscription insert
  await test('Runtime: Duplicate payment_id rejected by D1 unique constraint logic', async () => {
    const db = createMockDb({ user_subscriptions: [] });
    const { fns } = bindRuntime(db, { plans: {}, coupons: {} });
    await fns.applyQueuedSubscriptionGrant({ uid: 'u3', planTier: 'pro', durationDays: 30, source: 'razorpay', paymentId: 'dup_pay' });
    const dupInsert = await db.from('user_subscriptions').insert([{ id: 'x', uid: 'u3', plan_tier: 'pro', payment_id: 'dup_pay' }]);
    assert(dupInsert.error && dupInsert.error.message.includes('UNIQUE'));
  });

  console.log('--- DEEP RUNTIME SUMMARY ---');
  console.log('Failures:', failures.length);
  if (failures.length) process.exit(1);
}

runTests();
