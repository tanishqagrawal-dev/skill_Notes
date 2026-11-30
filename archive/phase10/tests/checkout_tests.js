// ===========================================================================
// SKiL MATRiX – Hardened Razorpay Checkout End-to-End & Static Test Suite
// Tests /api/create-order, /api/verify-payment (with mocked Supabase,
// Firebase Auth, and Razorpay SDK), and js/codetantra.js AST/static checks.
// ===========================================================================
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const Module = require('module');
const path = require('path');
const acorn = require('acorn');

let pass = 0, fail = 0;
function check(label, cond, note) {
    if (cond) {
        pass++;
        console.log('  PASS: ' + label);
    } else {
        fail++;
        console.error('  FAIL: ' + label + (note ? ' -- ' + note : ''));
    }
}

// ---------------------------------------------------------------------------
// 1. In-memory Mocks (Supabase, Firebase Auth, Razorpay SDK)
// ---------------------------------------------------------------------------
const TEST_SECRET = 'test_rzp_secret_key_for_hmac_12345';
const TEST_WEBHOOK_SECRET = 'whsec_test_only_1234567890';
const TEST_KEY_ID = 'rzp_test_mock_key_id';

process.env.RAZORPAY_KEY_ID = TEST_KEY_ID;
process.env.RAZORPAY_KEY_SECRET = TEST_SECRET;
process.env.RAZORPAY_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;
process.env.GOOGLE_APPLICATION_CREDENTIALS = 'mock-service-account.json';

function createInitialDbState() {
    return {
        pricing_config: {
            id: 1,
            plans: {
                codetantra_1mo: { amount: 1900, durationDays: 30 },
                codetantra_6mo: { amount: 8900, durationDays: 180 },
                pro_1mo: { amount: 4900, durationDays: 30 }
            },
            coupons: {
                SAVE20: { discount: 20, maxUses: 5, uses: 1 },
                FREE100: { discount: 100, maxUses: 5, uses: 0 },
                EXHAUSTED: { discount: 50, maxUses: 2, uses: 2 }
            }
        },
        payment_logs: [],
        user_plans: new Map(),
        coupon_reservations: new Map(),
        coupon_redemptions: new Map(),
        webhook_events: new Set()
    };
}

let dbState = createInitialDbState();

const mockSupabase = {
    from(table) {
        if (table === 'pricing_config') {
            return {
                select() {
                    return {
                        eq() {
                            return {
                                async single() {
                                    return {
                                        data: JSON.parse(JSON.stringify(dbState.pricing_config)),
                                        error: null
                                    };
                                }
                            };
                        }
                    };
                },
                async upsert(payload) {
                    dbState.pricing_config = JSON.parse(JSON.stringify(payload));
                    return { data: payload, error: null };
                }
            };
        }

        if (table === 'payment_logs') {
            return {
                select() {
                    return {
                        eq(col, val) {
                            return {
                                async limit(n) {
                                    const matches = dbState.payment_logs
                                        .filter(row => row[col] === val)
                                        .slice(0, n);
                                    return { data: matches, error: null };
                                }
                            };
                        }
                    };
                },
                delete() {
                    return {
                        async eq(col, val) {
                            dbState.payment_logs = dbState.payment_logs.filter(r => r[col] !== val);
                            return { data: null, error: null };
                        }
                    };
                },
                update(patch) {
                    return {
                        async eq(col, val) {
                            for (const row of dbState.payment_logs) {
                                if (row[col] === val) Object.assign(row, patch);
                            }
                            return { data: null, error: null };
                        }
                    };
                },
                async insert(rows) {
                    if (mockFaults.forcePaymentLogError) {
                        return { data: null, error: { code: 'XX000', message: 'Simulated payment_logs insert failure' } };
                    }
                    for (const row of rows) {
                        const dup = dbState.payment_logs.find(
                            r => r.razorpay_payment_id === row.razorpay_payment_id
                        );
                        if (dup) {
                            return { data: null, error: { code: '23505', message: 'duplicate key value' } };
                        }
                        dbState.payment_logs.push({ id: dbState.payment_logs.length + 1, ...row });
                    }
                    return { data: rows, error: null };
                }
            };
        }

        if (table === 'coupon_reservations') {
            const filters = [];
            let orderCol = null;
            let orderAsc = true;
            const queryBuilder = {
                select() { return queryBuilder; },
                eq(col, val) { filters.push(r => r[col] === val); return queryBuilder; },
                lt(col, val) {
                    const cmpMs = Date.parse(val);
                    filters.push(r => {
                        const rv = r[col];
                        const rMs = typeof rv === 'number' ? rv : Date.parse(rv);
                        return !Number.isNaN(cmpMs) && !Number.isNaN(rMs) ? rMs < cmpMs : rv < val;
                    });
                    return queryBuilder;
                },
                order(col, opts = {}) { orderCol = col; orderAsc = opts.ascending !== false; return queryBuilder; },
                async limit(n) {
                    let rows = Array.from(dbState.coupon_reservations.values())
                        .filter(r => filters.every(fn => fn(r)))
                        .map(r => ({ ...r }));
                    if (orderCol) {
                        rows.sort((a, b) => (a[orderCol] > b[orderCol] ? 1 : -1) * (orderAsc ? 1 : -1));
                    }
                    return { data: rows.slice(0, n), error: null };
                }
            };
            return queryBuilder;
        }

        if (table === 'user_plans') {
            return {
                async upsert(payload) {
                    if (mockFaults.forceUserPlanUpsertError) {
                        return { data: null, error: { code: 'XX000', message: 'Simulated user_plans upsert failure' } };
                    }
                    userPlanUpsertCount++;
                    dbState.user_plans.set(payload.firebase_uid, { ...payload });
                    return { data: payload, error: null };
                }
            };
        }

        return {
            select() { return this; },
            eq() { return this; },
            limit: async () => ({ data: [], error: null }),
            single: async () => ({ data: null, error: null }),
            insert: async () => ({ data: null, error: null }),
            upsert: async () => ({ data: null, error: null })
        };
    },
    async rpc(fnName, params = {}) {
        if (mockFaults.forceCouponRpcFail) {
            return { data: null, error: { message: 'Simulated RPC unavailable' } };
        }
        if (fnName === 'reserve_coupon_usage') {
            const { p_code, p_reservation_key, p_uid, p_plan_id } = params;
            if (!p_code) return { data: { ok: true, reserved: false }, error: null };
            const existing = dbState.coupon_reservations.get(p_reservation_key);
            if (existing) {
                if (existing.status === 'reserved' || existing.status === 'consumed') {
                    return { data: { ok: true, reserved: true, idempotent: true }, error: null };
                }
                return { data: { ok: false, reason: 'reservation_already_released' }, error: null };
            }
            const cv = dbState.pricing_config.coupons[p_code];
            if (!cv) return { data: { ok: false, reason: 'invalid_coupon' }, error: null };
            if (typeof cv !== 'object') return { data: { ok: true, reserved: false }, error: null };
            if (cv.active === false) return { data: { ok: false, reason: 'inactive_coupon' }, error: null };
            if (cv.maxUses && (cv.uses || 0) >= cv.maxUses) {
                return { data: { ok: false, reason: 'max_uses_reached' }, error: null };
            }
            cv.uses = (cv.uses || 0) + 1;
            dbState.coupon_reservations.set(p_reservation_key, {
                reservation_key: p_reservation_key,
                razorpay_order_id: null,
                coupon_code: p_code,
                firebase_uid: p_uid,
                plan_id: p_plan_id,
                status: 'reserved',
                payment_state: 'none',
                late_auth_after_release: false,
                recovered_after_release: false,
                overage_recorded: false,
                created_at: new Date().toISOString(),
                expires_at: Date.now() + ((params.p_ttl_seconds || 1800) * 1000)
            });
            return { data: { ok: true, reserved: true, uses: cv.uses, maxUses: cv.maxUses }, error: null };
        }
        if (fnName === 'bind_coupon_reservation_order') {
            const { p_reservation_key, p_uid, p_order_id } = params;
            const existing = dbState.coupon_reservations.get(p_reservation_key);
            if (!existing) return { data: { ok: false, reason: 'reservation_not_found' }, error: null };
            if (existing.firebase_uid !== p_uid) return { data: { ok: false, reason: 'reservation_owner_mismatch' }, error: null };
            if (existing.status !== 'reserved') return { data: { ok: false, reason: 'invalid_reservation_status' }, error: null };
            if (existing.expires_at < Date.now()) return { data: { ok: false, reason: 'reservation_expired' }, error: null };
            if (existing.razorpay_order_id) {
                if (existing.razorpay_order_id === p_order_id) return { data: { ok: true, bound: true, idempotent: true }, error: null };
                return { data: { ok: false, reason: 'reservation_already_bound' }, error: null };
            }
            for (const other of dbState.coupon_reservations.values()) {
                if (other.razorpay_order_id === p_order_id) {
                    return { data: { ok: false, reason: 'order_already_bound_to_another_reservation' }, error: null };
                }
            }
            existing.razorpay_order_id = p_order_id;
            return { data: { ok: true, bound: true }, error: null };
        }
        if (fnName === 'consume_coupon_reservation') {
            const existing = dbState.coupon_reservations.get(params.p_reservation_key);
            if (!existing) return { data: { ok: true, consumed: false }, error: null };
            if (params.p_uid && existing.firebase_uid !== params.p_uid) {
                return { data: { ok: false, reason: 'reservation_owner_mismatch' }, error: null };
            }
            if (params.p_order_id && existing.razorpay_order_id && existing.razorpay_order_id !== params.p_order_id) {
                return { data: { ok: false, reason: 'reservation_order_mismatch' }, error: null };
            }
            if (existing.status === 'consumed') return { data: { ok: true, consumed: true, idempotent: true }, error: null };
            if (existing.status === 'released') {
                if (!params.p_force_on_capture) {
                    return { data: { ok: false, reason: 'reservation_released' }, error: null };
                }
                existing.status = 'consumed';
                existing.payment_state = 'captured';
                existing.recovered_after_release = true;
                const cv = dbState.pricing_config.coupons[existing.coupon_code];
                if (cv && typeof cv === 'object') {
                    if (cv.maxUses && (cv.uses || 0) >= cv.maxUses) {
                        cv.overageUses = (cv.overageUses || 0) + 1;
                        existing.overage_recorded = true;
                    } else {
                        cv.uses = (cv.uses || 0) + 1;
                    }
                }
                return { data: { ok: true, consumed: true, recovered_from_release: true }, error: null };
            }
            if (existing.expires_at && existing.expires_at < Date.now() && !params.p_force_on_capture) {
                existing.status = 'released';
                const cv = dbState.pricing_config.coupons[existing.coupon_code];
                if (cv && typeof cv === 'object') cv.uses = Math.max(0, (cv.uses || 0) - 1);
                return { data: { ok: false, reason: 'reservation_expired' }, error: null };
            }
            existing.status = 'consumed';
            return { data: { ok: true, consumed: true }, error: null };
        }
        if (fnName === 'release_coupon_reservation') {
            const existing = dbState.coupon_reservations.get(params.p_reservation_key);
            if (!existing) return { data: { ok: true, released: false }, error: null };
            if (params.p_uid && existing.firebase_uid !== params.p_uid) {
                return { data: { ok: false, reason: 'reservation_owner_mismatch' }, error: null };
            }
            if (existing.status !== 'reserved') {
                return { data: { ok: true, released: false, idempotent: true }, error: null };
            }
            if (existing.payment_state === 'authorized' || existing.payment_state === 'captured') {
                return { data: { ok: false, released: false, reason: 'cannot_release_authorized_or_captured_reservation' }, error: null };
            }
            existing.status = 'released';
            const cv = dbState.pricing_config.coupons[existing.coupon_code];
            if (cv && typeof cv === 'object') {
                cv.uses = Math.max(0, (cv.uses || 0) - 1);
            }
            return { data: { ok: true, released: true }, error: null };
        }
        if (fnName === 'redeem_zero_amount_coupon') {
            const { p_code, p_uid, p_plan_id, p_base_plan_id, p_duration_days, p_idempotency_key } = params;
            for (const r of dbState.coupon_redemptions.values()) {
                if (r.idempotency_key === p_idempotency_key) {
                    if (r.firebase_uid !== p_uid) {
                        return { data: { ok: false, status_code: 409, reason: 'idempotency_owner_mismatch' }, error: null };
                    }
                    return { data: { ok: true, already_processed: true, redemption_id: r.redemption_id, plan: p_base_plan_id }, error: null };
                }
            }
            const userKey = `${p_code}:${p_uid}`;
            const existingUser = dbState.coupon_redemptions.get(userKey);
            if (existingUser) {
                return { data: { ok: false, status_code: 409, reason: 'This 100%-off coupon has already been redeemed by your account' }, error: null };
            }
            const cv = dbState.pricing_config.coupons[p_code];
            if (!cv) return { data: { ok: false, status_code: 400, reason: 'Invalid coupon code' }, error: null };
            if (typeof cv === 'object') {
                if (cv.active === false) return { data: { ok: false, status_code: 400, reason: 'Coupon is inactive' }, error: null };
                if (cv.maxUses && (cv.uses || 0) >= cv.maxUses) {
                    return { data: { ok: false, status_code: 400, reason: 'Coupon usage limit reached' }, error: null };
                }
                cv.uses = (cv.uses || 0) + 1;
            }
            const redemptionId = `free_${p_code}_${p_uid.slice(0, 8)}_${dbState.coupon_redemptions.size + 1}`;
            dbState.coupon_redemptions.set(userKey, {
                coupon_code: p_code, firebase_uid: p_uid, plan_id: p_plan_id,
                idempotency_key: p_idempotency_key, redemption_id: redemptionId, status: 'completed'
            });
            dbState.payment_logs.push({
                id: dbState.payment_logs.length + 1,
                firebase_uid: p_uid,
                razorpay_order_id: `free_order_${redemptionId}`,
                razorpay_payment_id: redemptionId,
                redemption_id: redemptionId,
                plan_id: p_plan_id,
                amount_paid: 0,
                status: 'success'
            });
            const exp = new Date();
            exp.setDate(exp.getDate() + (p_duration_days || 30));
            dbState.user_plans.set(p_uid, { firebase_uid: p_uid, plan_id: p_base_plan_id, plan_expiry: exp.toISOString() });
            return { data: { ok: true, already_processed: false, redemption_id: redemptionId, plan: p_base_plan_id }, error: null };
        }
        if (fnName === 'activate_captured_payment') {
            if (mockFaults.forceUserPlanUpsertError) {
                return { data: null, error: { message: 'Simulated user_plans upsert failure' } };
            }
            const { p_payment_id, p_uid, p_order_id, p_plan_id, p_base_plan_id, p_expected_amount_paise, p_duration_days, p_payment_created_at, p_reservation_key, p_expected_currency } = params;
            if (p_reservation_key) {
                const cRes = await mockSupabase.rpc('consume_coupon_reservation', { p_reservation_key, p_uid, p_order_id, p_force_on_capture: true });
                if (!cRes.data || cRes.data.ok === false) {
                    return { data: { ok: false, reason: (cRes.data && cRes.data.reason) || 'coupon_consumption_failed' }, error: null };
                }
            }
            const logRow = dbState.payment_logs.find(r => r.razorpay_payment_id === p_payment_id);
            if (!logRow) return { data: { ok: false, reason: 'payment_log_not_found' }, error: null };
            if (logRow.firebase_uid !== p_uid) return { data: { ok: false, reason: 'payment_owner_mismatch' }, error: null };
            if (logRow.razorpay_order_id !== p_order_id) return { data: { ok: false, reason: 'payment_order_mismatch' }, error: null };
            if (logRow.plan_id !== p_plan_id || logRow.amount_paise !== p_expected_amount_paise || (logRow.currency || 'INR') !== (p_expected_currency || 'INR')) {
                return { data: { ok: false, reason: 'payment_metadata_mismatch' }, error: null };
            }
            if (logRow.status === 'success') {
                return { data: { ok: true, already_processed: true, plan: p_base_plan_id }, error: null };
            }
            userPlanUpsertCount++;
            const existingPlan = dbState.user_plans.get(p_uid);
            const existingMs = existingPlan && existingPlan.plan_expiry ? Date.parse(existingPlan.plan_expiry) : 0;
            const payMs = Date.parse(p_payment_created_at);
            const anchorMs = Math.max(existingMs || 0, payMs);
            const newExp = new Date(anchorMs);
            newExp.setDate(newExp.getDate() + (p_duration_days || 30));
            const finalExp = (existingMs > newExp.getTime()) ? new Date(existingMs) : newExp;
            dbState.user_plans.set(p_uid, {
                firebase_uid: p_uid, plan_id: p_base_plan_id,
                plan_expiry: finalExp.toISOString()
            });
            logRow.status = 'success';
            return { data: { ok: true, activated: true, plan: p_base_plan_id, plan_expiry: finalExp.toISOString() }, error: null };
        }
        if (fnName === 'record_razorpay_payment_state') {
            const { p_event_id, p_payment_id, p_order_id, p_uid, p_plan_id, p_amount_paise, p_currency, p_target_status } = params;
            if (p_event_id && dbState.webhook_events.has(p_event_id)) {
                return { data: { ok: true, duplicate_event: true }, error: null };
            }
            if (p_event_id) dbState.webhook_events.add(p_event_id);
            const ranks = { failed: 0, authorized_pending_capture: 1, captured_pending_activation: 2, success: 3 };
            const existingLog = dbState.payment_logs.find(r => r.razorpay_payment_id === p_payment_id);
            let opResult;
            if (!existingLog) {
                dbState.payment_logs.push({
                    id: dbState.payment_logs.length + 1,
                    firebase_uid: p_uid, razorpay_order_id: p_order_id, razorpay_payment_id: p_payment_id,
                    plan_id: p_plan_id, amount_paid: Math.round((p_amount_paise || 0) / 100),
                    amount_paise: p_amount_paise, currency: p_currency || 'INR', status: p_target_status, payment_source: 'razorpay'
                });
                opResult = { ok: true, recorded: true, status: p_target_status };
            } else if ((ranks[p_target_status] ?? 0) > (ranks[existingLog.status] ?? 0)) {
                existingLog.status = p_target_status;
                opResult = { ok: true, transitioned: true, to: p_target_status };
            } else {
                opResult = { ok: true, out_of_order_ignored: true, status: existingLog.status };
            }

            const orderLogs = dbState.payment_logs.filter(r => r.razorpay_order_id === p_order_id);
            const hasCaptured = orderLogs.some(r => r.status === 'captured_pending_activation' || r.status === 'success');
            const hasAuthorized = orderLogs.some(r => r.status === 'authorized_pending_capture');
            const hasFailed = orderLogs.some(r => r.status === 'failed');
            const orderPaymentState = hasCaptured ? 'captured' : (hasAuthorized ? 'authorized' : (hasFailed ? 'failed' : 'none'));

            for (const resRow of dbState.coupon_reservations.values()) {
                if (resRow.razorpay_order_id === p_order_id) {
                    resRow.payment_state = orderPaymentState;
                    if (resRow.status === 'released' && (orderPaymentState === 'authorized' || orderPaymentState === 'captured')) {
                        resRow.late_auth_after_release = true;
                    }
                }
            }
            return { data: { ...opResult, order_payment_state: orderPaymentState }, error: null };
        }
        return { data: null, error: { message: 'Unknown RPC' } };
    }
};

const validTokens = {
    'valid-token-user-a': { uid: 'user_alpha_1234567890' },
    'valid-token-user-b': { uid: 'user_beta_9876543210' },
    'valid-token-superadmin': { uid: 'superadmin_uid_1', email: 'admin@skilmatrix.site' }
};

let rzpCreateCalls = [];
let rzpOrdersStore = new Map();
let rzpPaymentsStore = new Map();
let userPlanUpsertCount = 0;
let mockFaults = {
    forcePaymentLogError: false,
    forceUserPlanUpsertError: false,
    forceOrderFetchFail: false,
    forcePaymentFetchFail: false,
    forceCouponRpcFail: false
};

const mockRazorpayOrders = {
    async create(options) {
        rzpCreateCalls.push(options);
        const order = {
            id: `order_mock_${rzpCreateCalls.length}`,
            amount: options.amount,
            currency: options.currency,
            receipt: options.receipt,
            status: 'created',
            notes: options.notes || {}
        };
        rzpOrdersStore.set(order.id, order);
        return order;
    },
    async fetch(orderId) {
        if (mockFaults.forceOrderFetchFail) {
            const err = new Error('Razorpay API unavailable');
            err.statusCode = 503;
            throw err;
        }
        if (rzpOrdersStore.has(orderId)) {
            return rzpOrdersStore.get(orderId);
        }
        const err = new Error('Order not found');
        err.statusCode = 404;
        throw err;
    },
    async fetchPayments(orderId) {
        if (mockFaults.forcePaymentFetchFail) {
            const err = new Error('Razorpay Payments API unavailable');
            err.statusCode = 503;
            throw err;
        }
        const items = [];
        for (const p of rzpPaymentsStore.values()) {
            if (p.order_id === orderId) items.push(p);
        }
        return { items };
    }
};

const mockRazorpayPayments = {
    async fetch(paymentId) {
        if (mockFaults.forcePaymentFetchFail) {
            const err = new Error('Razorpay Payments API unavailable');
            err.statusCode = 503;
            throw err;
        }
        if (rzpPaymentsStore.has(paymentId)) {
            return rzpPaymentsStore.get(paymentId);
        }
        // Default captured payment matching the most recent order if not explicitly overridden
        const orders = Array.from(rzpOrdersStore.values());
        const lastOrder = orders[orders.length - 1];
        return {
            id: paymentId,
            order_id: lastOrder ? lastOrder.id : 'order_mock_1',
            status: 'captured',
            amount: lastOrder ? lastOrder.amount : 1900,
            currency: lastOrder ? lastOrder.currency : 'INR'
        };
    }
};

// Intercept module loading so server/server.js uses our mocks and does not bind port 3000
let capturedApp = null;
const origLoad = Module._load;
const storageConfigPath = path.resolve(__dirname, '../server/storage-config.js');
Module._load = function (request, parent, isMain) {
    if (request === 'express') {
        const realExpress = origLoad.apply(this, arguments);
        const wrappedExpress = function () {
            const app = realExpress.apply(this, arguments);
            app.listen = function () {
                capturedApp = app;
                return { close() { } };
            };
            return app;
        };
        Object.assign(wrappedExpress, realExpress);
        return wrappedExpress;
    }
    if (request === 'firebase-admin/app') {
        return {
            initializeApp: () => ({}),
            cert: () => ({}),
            applicationDefault: () => ({})
        };
    }
    if (request === 'firebase-admin/auth') {
        return {
            getAuth: () => ({
                async verifyIdToken(token) {
                    if (validTokens[token]) return validTokens[token];
                    throw new Error('Invalid token');
                }
            })
        };
    }
    if (request === 'firebase-admin/firestore') {
        return {
            getFirestore: () => ({
                collection: (col) => ({
                    doc: (id) => ({
                        async get() {
                            if (col === 'users' && id === 'superadmin_uid_1') {
                                return { exists: true, data: () => ({ role: 'superadmin', email: 'admin@skilmatrix.site' }) };
                            }
                            return { exists: false, data: () => null };
                        }
                    })
                })
            })
        };
    }
    if (request === 'razorpay') {
        return class MockRazorpay {
            constructor() {
                this.orders = mockRazorpayOrders;
                this.payments = mockRazorpayPayments;
            }
        };
    }
    if (parent && parent.filename) {
        const resolved = request.startsWith('.')
            ? path.resolve(path.dirname(parent.filename), request + (request.endsWith('.js') ? '' : '.js'))
            : request;
        if (resolved === storageConfigPath) {
            return {
                getSupabaseClients: () => [{ id: 'mock_primary', client: mockSupabase }],
                getStorageProvidersWithHealth: async () => [],
                generateR2UploadUrl: async () => ({})
            };
        }
    }
    return origLoad.apply(this, arguments);
};

require('../server/server.js');
Module._load = origLoad;

if (!capturedApp) {
    console.error('FATAL: Failed to capture Express app from server/server.js');
    process.exit(1);
}

function signRazorpay(orderId, paymentId, secret = TEST_SECRET) {
    return crypto
        .createHmac('sha256', secret)
        .update(`${orderId}|${paymentId}`)
        .digest('hex');
}

async function postJson(baseUrl, route, body, headers = {}) {
    const res = await fetch(baseUrl + route, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...headers
        },
        body: JSON.stringify(body)
    });
    const data = await res.json();
    return { status: res.status, data };
}

async function getJson(baseUrl, route, headers = {}) {
    const res = await fetch(baseUrl + route, {
        method: 'GET',
        headers: { ...headers }
    });
    const data = await res.json();
    return { status: res.status, data };
}

function resetState() {
    dbState = createInitialDbState();
    rzpCreateCalls = [];
    rzpOrdersStore = new Map();
    rzpPaymentsStore = new Map();
    userPlanUpsertCount = 0;
    mockFaults = {
        forcePaymentLogError: false,
        forceUserPlanUpsertError: false,
        forceOrderFetchFail: false,
        forcePaymentFetchFail: false,
        forceCouponRpcFail: false
    };
}

async function runBackendTests(baseUrl) {
    console.log('\n[ 1 — /api/create-order Tests ]');

    // 1. Rejects unauthenticated requests (401)
    resetState();
    {
        const noAuth = await postJson(baseUrl, '/api/create-order', { planId: 'codetantra_1mo' });
        check('create-order rejects missing Authorization header (401)',
            noAuth.status === 401 && noAuth.data.success === false);

        const badToken = await postJson(baseUrl, '/api/create-order', { planId: 'codetantra_1mo' }, {
            Authorization: 'Bearer invalid-token'
        });
        check('create-order rejects invalid Bearer token (401)',
            badToken.status === 401 && badToken.data.success === false);
    }

    // 2. Rejects uid mismatch in body (403)
    {
        const mismatch = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo',
            uid: 'someone_else'
        }, { Authorization: 'Bearer valid-token-user-a' });
        check('create-order rejects mismatched body.uid (403)',
            mismatch.status === 403 && mismatch.data.success === false);
    }

    // 3. Rejects invalid planId (400)
    {
        const badPlan = await postJson(baseUrl, '/api/create-order', {
            planId: 'nonexistent_plan'
        }, { Authorization: 'Bearer valid-token-user-a' });
        check('create-order rejects invalid planId (400)',
            badPlan.status === 400 && badPlan.data.success === false);

        const emptyPlan = await postJson(baseUrl, '/api/create-order', {}, {
            Authorization: 'Bearer valid-token-user-a'
        });
        check('create-order rejects missing planId (400)',
            emptyPlan.status === 400 && emptyPlan.data.success === false);
    }

    // 4. Rejects invalid / exhausted coupon (400)
    {
        const badCoupon = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo',
            couponCode: 'NOPE99'
        }, { Authorization: 'Bearer valid-token-user-a' });
        check('create-order rejects invalid coupon (400)',
            badCoupon.status === 400 && badCoupon.data.success === false);

        const exhausted = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo',
            couponCode: 'exhausted'
        }, { Authorization: 'Bearer valid-token-user-a' });
        check('create-order rejects exhausted coupon (400)',
            exhausted.status === 400 && exhausted.data.success === false);
    }

    // 5. Computes discounted amount correctly & creates Razorpay order with uid from token
    resetState();
    {
        const res = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo',
            couponCode: ' save20 '
        }, { Authorization: 'Bearer valid-token-user-a' });

        check('create-order computes 20% discount (1900 -> 1520 paise) and creates order',
            res.status === 200 &&
            res.data.success === true &&
            res.data.keyId === TEST_KEY_ID &&
            res.data.order &&
            res.data.order.amount === 1520 &&
            rzpCreateCalls.length === 1);

        check('create-order binds notes.uid from verified token (not untrusted body)',
            rzpCreateCalls[0].notes.uid === 'user_alpha_1234567890' &&
            rzpCreateCalls[0].notes.planId === 'codetantra_1mo' &&
            rzpCreateCalls[0].notes.couponCode === 'SAVE20');
    }

    // 6. Handles 100%-off coupon without calling razorpay.orders.create
    resetState();
    {
        const res = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo',
            couponCode: 'free100'
        }, { Authorization: 'Bearer valid-token-user-a' });

        const userPlan = dbState.user_plans.get('user_alpha_1234567890');
        check('create-order 100%-off bypasses razorpay.orders.create and activates plan',
            res.status === 200 &&
            res.data.success === true &&
            res.data.zeroAmount === true &&
            res.data.freeActivated === true &&
            res.data.plan === 'codetantra' &&
            rzpCreateCalls.length === 0 &&
            dbState.payment_logs.length === 1 &&
            dbState.payment_logs[0].amount_paid === 0 &&
            userPlan && userPlan.plan_id === 'codetantra' &&
            dbState.pricing_config.coupons.FREE100.uses === 1);
    }

    console.log('\n[ 2 — /api/verify-payment Tests ]');

    // 1. Rejects unauthenticated requests (401)
    resetState();
    {
        const noAuth = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: 'order_1',
            razorpay_payment_id: 'pay_1',
            razorpay_signature: 'sig_1',
            planId: 'codetantra_1mo'
        });
        check('verify-payment rejects unauthenticated request (401)',
            noAuth.status === 401 && noAuth.data.success === false);
    }

    // 2. Rejects missing fields (400)
    {
        const missing = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: 'order_1',
            planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });
        check('verify-payment rejects missing Razorpay fields (400)',
            missing.status === 400 && missing.data.success === false);
    }

    // 3. Rejects invalid HMAC signature (400)
    {
        const badSig = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: 'order_mock_1',
            razorpay_payment_id: 'pay_mock_1',
            razorpay_signature: 'deadbeef'.repeat(8),
            planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });
        check('verify-payment rejects invalid HMAC signature (400)',
            badSig.status === 400 && badSig.data.success === false);

        const shortSig = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: 'order_mock_1',
            razorpay_payment_id: 'pay_mock_1',
            razorpay_signature: 'short',
            planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });
        check('verify-payment rejects different-length signature safely (400)',
            shortSig.status === 400 && shortSig.data.success === false);
    }

    // 4. Rejects order owned by a different user (403)
    resetState();
    {
        const orderRes = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const orderId = orderRes.data.order.id;
        const paymentId = 'pay_cross_user_1';
        const sig = signRazorpay(orderId, paymentId);

        const verifyRes = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: orderId,
            razorpay_payment_id: paymentId,
            razorpay_signature: sig,
            planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-b' });

        check('verify-payment rejects order belonging to another user (403)',
            verifyRes.status === 403 && verifyRes.data.success === false);
    }

    // 5. Activates user_plans and logs payment_logs on valid signature, and blocks replay (409)
    resetState();
    {
        const orderRes = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo',
            couponCode: 'SAVE20'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const orderId = orderRes.data.order.id;
        const paymentId = 'pay_valid_001';
        const sig = signRazorpay(orderId, paymentId);

        const verifyRes = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: orderId,
            razorpay_payment_id: paymentId,
            razorpay_signature: sig,
            planId: 'codetantra_1mo',
            couponCode: 'SAVE20'
        }, { Authorization: 'Bearer valid-token-user-a' });

        const userPlan = dbState.user_plans.get('user_alpha_1234567890');
        check('verify-payment activates user_plans and logs payment_logs on valid signature (200)',
            verifyRes.status === 200 &&
            verifyRes.data.success === true &&
            verifyRes.data.plan === 'codetantra' &&
            userPlan && userPlan.plan_id === 'codetantra' &&
            dbState.payment_logs.length === 1 &&
            dbState.payment_logs[0].razorpay_payment_id === paymentId &&
            dbState.payment_logs[0].amount_paise === 1520 &&
            dbState.payment_logs[0].currency === 'INR' &&
            dbState.pricing_config.coupons.SAVE20.uses === 2);

        // Same-user repeated verification is idempotent (200 alreadyProcessed)
        const idempotentRes = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: orderId,
            razorpay_payment_id: paymentId,
            razorpay_signature: sig,
            planId: 'codetantra_1mo',
            couponCode: 'SAVE20'
        }, { Authorization: 'Bearer valid-token-user-a' });

        check('verify-payment repeated call by same user is idempotent (200 alreadyProcessed)',
            idempotentRes.status === 200 &&
            idempotentRes.data.success === true &&
            idempotentRes.data.alreadyProcessed === true &&
            dbState.payment_logs.length === 1 &&
            dbState.pricing_config.coupons.SAVE20.uses === 2);

        // Cross-user or different-order replay with same razorpay_payment_id is rejected (409)
        const replayRes = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: orderId,
            razorpay_payment_id: paymentId,
            razorpay_signature: sig,
            planId: 'codetantra_1mo',
            couponCode: 'SAVE20'
        }, { Authorization: 'Bearer valid-token-user-b' });

        check('verify-payment rejects cross-user replay of processed razorpay_payment_id (409)',
            replayRes.status === 409 &&
            replayRes.data.success === false &&
            dbState.payment_logs.length === 1);
    }

    console.log('\n[ 2B — Phase 10 Payment Integrity & Concurrency Tests ]');

    // 1. Two simultaneous verification requests using the same payment ID
    resetState();
    {
        const orderRes = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const orderId = orderRes.data.order.id;
        const paymentId = 'pay_race_same_001';
        const sig = signRazorpay(orderId, paymentId);

        const [r1, r2] = await Promise.all([
            postJson(baseUrl, '/api/verify-payment', {
                razorpay_order_id: orderId,
                razorpay_payment_id: paymentId,
                razorpay_signature: sig,
                planId: 'codetantra_1mo'
            }, { Authorization: 'Bearer valid-token-user-a' }),
            postJson(baseUrl, '/api/verify-payment', {
                razorpay_order_id: orderId,
                razorpay_payment_id: paymentId,
                razorpay_signature: sig,
                planId: 'codetantra_1mo'
            }, { Authorization: 'Bearer valid-token-user-a' })
        ]);

        const statuses = [r1.status, r2.status].sort();
        const has200 = statuses.includes(200);
        const validSecond = statuses.every(s => s === 200 || s === 409);
        check('1. Two simultaneous verifications with same payment_id log payment once',
            has200 && validSecond && dbState.payment_logs.length === 1);
    }

    // 2. Two users attempting to consume the final coupon use (maxUses=2, uses=1)
    resetState();
    {
        dbState.pricing_config.coupons.LASTONE = { discount: 100, uses: 1, maxUses: 2 };
        const [u1Res, u2Res] = await Promise.all([
            postJson(baseUrl, '/api/create-order', {
                planId: 'codetantra_1mo',
                couponCode: 'LASTONE'
            }, { Authorization: 'Bearer valid-token-user-a' }),
            postJson(baseUrl, '/api/create-order', {
                planId: 'codetantra_1mo',
                couponCode: 'LASTONE'
            }, { Authorization: 'Bearer valid-token-user-b' })
        ]);
        const okCount = [u1Res, u2Res].filter(r => r.status === 200).length;
        const failCount = [u1Res, u2Res].filter(r => r.status === 400).length;
        check('2. Two users racing for final coupon slot: 1 succeeds, 1 rejected (400)',
            okCount === 1 && failCount === 1 && dbState.pricing_config.coupons.LASTONE.uses === 2);
    }

    // 3. Razorpay order-fetch failure fails closed (502)
    resetState();
    {
        const orderRes = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const orderId = orderRes.data.order.id;
        const paymentId = 'pay_fetch_fail_1';
        const sig = signRazorpay(orderId, paymentId);

        mockFaults.forceOrderFetchFail = true;
        const verifyRes = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: orderId,
            razorpay_payment_id: paymentId,
            razorpay_signature: sig,
            planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });

        check('3. Razorpay order-fetch failure fails closed (502) without activating plan',
            verifyRes.status === 502 &&
            verifyRes.data.success === false &&
            dbState.payment_logs.length === 0 &&
            !dbState.user_plans.has('user_alpha_1234567890'));
    }

    // 4. Correct signature with wrong authenticated UID (403)
    resetState();
    {
        const orderRes = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const orderId = orderRes.data.order.id;
        const paymentId = 'pay_wrong_uid_1';
        const sig = signRazorpay(orderId, paymentId);

        const verifyRes = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: orderId,
            razorpay_payment_id: paymentId,
            razorpay_signature: sig,
            planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-b' });

        check('4. Correct signature with wrong authenticated UID rejected (403)',
            verifyRes.status === 403 && dbState.payment_logs.length === 0);
    }

    // 5. Correct signature with incorrect amount or currency (400)
    resetState();
    {
        const orderRes = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const orderId = orderRes.data.order.id;

        // Tampered amount on Razorpay order
        rzpOrdersStore.set(orderId, { ...rzpOrdersStore.get(orderId), amount: 100 });
        const sigAmt = signRazorpay(orderId, 'pay_bad_amt');
        const amtRes = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: orderId,
            razorpay_payment_id: 'pay_bad_amt',
            razorpay_signature: sigAmt,
            planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });

        // Tampered currency on Razorpay order
        rzpOrdersStore.set(orderId, { ...rzpOrdersStore.get(orderId), amount: 1900, currency: 'USD' });
        const sigCur = signRazorpay(orderId, 'pay_bad_cur');
        const curRes = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: orderId,
            razorpay_payment_id: 'pay_bad_cur',
            razorpay_signature: sigCur,
            planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });

        check('5. Correct signature with incorrect amount or currency rejected (400)',
            amtRes.status === 400 && curRes.status === 400 && dbState.payment_logs.length === 0);
    }

    // 6. Malformed signature (non-hex 64 chars) rejected (400)
    resetState();
    {
        const malformedRes = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: 'order_mock_1',
            razorpay_payment_id: 'pay_malformed',
            razorpay_signature: 'z'.repeat(64),
            planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });

        check('6. Malformed non-hex 64-char signature rejected (400)',
            malformedRes.status === 400 && malformedRes.data.success === false);
    }

    // 7. Database failure during payment-log insertion (500, no plan activation)
    resetState();
    {
        const orderRes = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const orderId = orderRes.data.order.id;
        const paymentId = 'pay_log_fail_1';
        const sig = signRazorpay(orderId, paymentId);

        mockFaults.forcePaymentLogError = true;
        const verifyRes = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: orderId,
            razorpay_payment_id: paymentId,
            razorpay_signature: sig,
            planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });

        check('7. DB failure during payment_logs insert returns 500 and never activates plan',
            verifyRes.status === 500 &&
            verifyRes.data.success === false &&
            !dbState.user_plans.has('user_alpha_1234567890'));
    }

    // 8. Database failure during plan activation compensates payment_logs so retry succeeds
    resetState();
    {
        const orderRes = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const orderId = orderRes.data.order.id;
        const paymentId = 'pay_plan_fail_1';
        const sig = signRazorpay(orderId, paymentId);

        mockFaults.forceUserPlanUpsertError = true;
        const failRes = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: orderId,
            razorpay_payment_id: paymentId,
            razorpay_signature: sig,
            planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });

        const logsAfterFail = dbState.payment_logs.length;
        const statusAfterFail = dbState.payment_logs[0]?.status;

        // Retry after DB recovers (entitlement recovery without charging again)
        mockFaults.forceUserPlanUpsertError = false;
        const retryRes = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: orderId,
            razorpay_payment_id: paymentId,
            razorpay_signature: sig,
            planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });

        check('8. DB failure during plan activation preserves captured_pending_activation and recovers on retry',
            failRes.status === 500 &&
            failRes.data.recoverable === true &&
            logsAfterFail === 1 &&
            statusAfterFail === 'captured_pending_activation' &&
            retryRes.status === 200 &&
            retryRes.data.success === true &&
            retryRes.data.recovered === true &&
            dbState.payment_logs[0]?.status === 'success' &&
            dbState.user_plans.has('user_alpha_1234567890'));
    }

    // 9. Repeated zero-amount coupon activation is idempotent
    resetState();
    {
        const firstFree = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo',
            couponCode: 'FREE100'
        }, { Authorization: 'Bearer valid-token-user-a' });

        const secondFree = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo',
            couponCode: 'FREE100'
        }, { Authorization: 'Bearer valid-token-user-a' });

        check('9. Repeated zero-amount coupon activation is idempotent (1 log, 1 coupon use)',
            firstFree.status === 200 &&
            secondFree.status === 200 &&
            secondFree.data.alreadyProcessed === true &&
            dbState.payment_logs.length === 1 &&
            dbState.pricing_config.coupons.FREE100.uses === 1);
    }

    console.log('\n[ 2C — Payment Capture, Coupon Reservation & Recovery Tests ]');

    // C1. Valid signature but payment status authorized, not captured
    resetState();
    {
        const orderRes = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const orderId = orderRes.data.order.id;
        const paymentId = 'pay_auth_only_1';
        rzpPaymentsStore.set(paymentId, {
            id: paymentId, order_id: orderId, status: 'authorized', amount: 1900, currency: 'INR'
        });
        const sig = signRazorpay(orderId, paymentId);
        const res = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: sig, planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });
        check('C1. Valid signature with status=authorized (not captured) is rejected (400)',
            res.status === 400 && !dbState.user_plans.has('user_alpha_1234567890') && dbState.payment_logs.length === 0);
    }

    // C2. Captured payment belonging to a different order
    resetState();
    {
        const orderRes = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const orderId = orderRes.data.order.id;
        const paymentId = 'pay_other_order_1';
        rzpPaymentsStore.set(paymentId, {
            id: paymentId, order_id: 'order_completely_different', status: 'captured', amount: 1900, currency: 'INR'
        });
        const sig = signRazorpay(orderId, paymentId);
        const res = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: sig, planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });
        check('C2. Captured payment belonging to a different order is rejected (400)',
            res.status === 400 && !dbState.user_plans.has('user_alpha_1234567890'));
    }

    // C3. Payment amount mismatch
    resetState();
    {
        const orderRes = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const orderId = orderRes.data.order.id;
        const paymentId = 'pay_amt_mismatch_1';
        rzpPaymentsStore.set(paymentId, {
            id: paymentId, order_id: orderId, status: 'captured', amount: 100, currency: 'INR'
        });
        const sig = signRazorpay(orderId, paymentId);
        const res = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: sig, planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });
        check('C3. Captured payment with mismatched amount is rejected (400)',
            res.status === 400 && !dbState.user_plans.has('user_alpha_1234567890'));
    }

    // C4. Razorpay payment-fetch failure fails closed (502)
    resetState();
    {
        const orderRes = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const orderId = orderRes.data.order.id;
        const paymentId = 'pay_fetch_err_1';
        mockFaults.forcePaymentFetchFail = true;
        const sig = signRazorpay(orderId, paymentId);
        const res = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: sig, planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });
        check('C4. Razorpay payment-fetch failure fails closed (502) without activating plan',
            res.status === 502 && !dbState.user_plans.has('user_alpha_1234567890'));
    }

    // C5. Two concurrent users competing for final paid coupon use
    resetState();
    {
        dbState.pricing_config.coupons.FINALPAID = { discount: 50, uses: 1, maxUses: 2 };
        const [aRes, bRes] = await Promise.all([
            postJson(baseUrl, '/api/create-order', {
                planId: 'codetantra_1mo', couponCode: 'FINALPAID'
            }, { Authorization: 'Bearer valid-token-user-a' }),
            postJson(baseUrl, '/api/create-order', {
                planId: 'codetantra_1mo', couponCode: 'FINALPAID'
            }, { Authorization: 'Bearer valid-token-user-b' })
        ]);
        const wins = [aRes, bRes].filter(r => r.status === 200).length;
        const losses = [aRes, bRes].filter(r => r.status === 400).length;
        check('C5. Two concurrent users competing for final paid coupon slot: 1 reserved, 1 rejected (400)',
            wins === 1 && losses === 1 && dbState.pricing_config.coupons.FINALPAID.uses === 2);
    }

    // C6. Coupon reservation release after definitive payment failure
    resetState();
    {
        dbState.pricing_config.coupons.REL50 = { discount: 50, uses: 0, maxUses: 1 };
        const orderRes = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo', couponCode: 'REL50'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const orderId = orderRes.data.order.id;
        const paymentId = 'pay_def_failed_1';
        rzpPaymentsStore.set(paymentId, {
            id: paymentId, order_id: orderId, status: 'failed', amount: 950, currency: 'INR'
        });
        const sig = signRazorpay(orderId, paymentId);
        const verifyRes = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: sig, planId: 'codetantra_1mo', couponCode: 'REL50'
        }, { Authorization: 'Bearer valid-token-user-a' });

        check('C6. Definitive payment failure releases coupon reservation back to pool',
            verifyRes.status === 400 && dbState.pricing_config.coupons.REL50.uses === 0);
    }

    // C7. Coupon reservation retry after network timeout (idempotent consumption)
    resetState();
    {
        dbState.pricing_config.coupons.RETRY50 = { discount: 50, uses: 0, maxUses: 1 };
        const orderRes = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo', couponCode: 'RETRY50'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const orderId = orderRes.data.order.id;
        const paymentId = 'pay_retry_coupon_1';
        rzpPaymentsStore.set(paymentId, {
            id: paymentId, order_id: orderId, status: 'captured', amount: 950, currency: 'INR'
        });
        const sig = signRazorpay(orderId, paymentId);
        const r1 = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: sig, planId: 'codetantra_1mo', couponCode: 'RETRY50'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const r2 = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: sig, planId: 'codetantra_1mo', couponCode: 'RETRY50'
        }, { Authorization: 'Bearer valid-token-user-a' });
        check('C7. Retry after timeout consumes coupon reservation once (idempotent)',
            r1.status === 200 && r2.status === 200 && r2.data.alreadyProcessed === true && dbState.pricing_config.coupons.RETRY50.uses === 1);
    }

    // C8-C10. Concurrent verification during entitlement recovery (captured_pending_activation)
    resetState();
    {
        const orderRes = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const orderId = orderRes.data.order.id;
        const paymentId = 'pay_recover_race_1';
        const sig = signRazorpay(orderId, paymentId);

        mockFaults.forceUserPlanUpsertError = true;
        const failRes = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: sig, planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });

        mockFaults.forceUserPlanUpsertError = false;
        const [rec1, rec2] = await Promise.all([
            postJson(baseUrl, '/api/verify-payment', {
                razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: sig, planId: 'codetantra_1mo'
            }, { Authorization: 'Bearer valid-token-user-a' }),
            postJson(baseUrl, '/api/verify-payment', {
                razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: sig, planId: 'codetantra_1mo'
            }, { Authorization: 'Bearer valid-token-user-a' })
        ]);
        check('C8-C10. Concurrent verification during entitlement recovery succeeds cleanly with 1 log',
            failRes.status === 500 &&
            rec1.status === 200 && rec2.status === 200 &&
            dbState.payment_logs.length === 1 &&
            dbState.payment_logs[0].status === 'success' &&
            dbState.user_plans.has('user_alpha_1234567890'));
    }

    // C11. Repeated zero-amount redemption across different plans is blocked (global per-user policy)
    resetState();
    {
        const p1 = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo', couponCode: 'FREE100'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const p2 = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_6mo', couponCode: 'FREE100'
        }, { Authorization: 'Bearer valid-token-user-a' });
        check('C11. Zero-amount coupon cannot be redeemed across different plans (409)',
            p1.status === 200 && p2.status === 409 && dbState.payment_logs.length === 1);
    }

    // D1. Release-coupon rejects cross-user attempt (403) and logged/paid order (409)
    resetState();
    {
        dbState.pricing_config.coupons.OWN50 = { discount: 50, uses: 0, maxUses: 1 };
        const orderRes = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo', couponCode: 'OWN50'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const orderId = orderRes.data.order.id;

        const crossRelease = await postJson(baseUrl, '/api/release-coupon', {
            razorpay_order_id: orderId
        }, { Authorization: 'Bearer valid-token-user-b' });

        // Capture & verify as user-a, then attempt release-coupon
        const paymentId = 'pay_own_rel_1';
        rzpPaymentsStore.set(paymentId, {
            id: paymentId, order_id: orderId, status: 'captured', amount: 950, currency: 'INR', created_at: 1700000000
        });
        const sig = signRazorpay(orderId, paymentId);
        await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: sig, planId: 'codetantra_1mo', couponCode: 'OWN50'
        }, { Authorization: 'Bearer valid-token-user-a' });

        const postVerifyRelease = await postJson(baseUrl, '/api/release-coupon', {
            razorpay_order_id: orderId
        }, { Authorization: 'Bearer valid-token-user-a' });

        check('D1. Release-coupon blocks cross-user release (403) and consumed/logged order release (409)',
            crossRelease.status === 403 && postVerifyRelease.status === 409 && dbState.pricing_config.coupons.OWN50.uses === 1);
    }

    // D2. Expired coupon reservation cannot be consumed and reclaims use
    resetState();
    {
        dbState.pricing_config.coupons.EXP50 = { discount: 50, uses: 0, maxUses: 1 };
        await mockSupabase.rpc('reserve_coupon_usage', {
            p_code: 'EXP50', p_reservation_key: 'res_exp_1', p_uid: 'user_alpha_1234567890', p_plan_id: 'codetantra_1mo', p_ttl_seconds: -10
        });
        const consumeExpired = await mockSupabase.rpc('consume_coupon_reservation', {
            p_reservation_key: 'res_exp_1', p_uid: 'user_alpha_1234567890'
        });
        check('D2. Expired coupon reservation cannot be consumed and reclaims use',
            consumeExpired.data.ok === false &&
            consumeExpired.data.reason === 'reservation_expired' &&
            dbState.pricing_config.coupons.EXP50.uses === 0);
    }

    // D3. Concurrent entitlement recovery executes user_plans.upsert exactly once with deterministic expiry
    resetState();
    {
        const orderRes = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const orderId = orderRes.data.order.id;
        const paymentId = 'pay_coalesce_1';
        rzpPaymentsStore.set(paymentId, {
            id: paymentId, order_id: orderId, status: 'captured', amount: 1900, currency: 'INR', created_at: 1700000000
        });
        const sig = signRazorpay(orderId, paymentId);

        mockFaults.forceUserPlanUpsertError = true;
        await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: sig, planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });

        mockFaults.forceUserPlanUpsertError = false;
        userPlanUpsertCount = 0;
        const [c1, c2, c3] = await Promise.all([
            postJson(baseUrl, '/api/verify-payment', {
                razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: sig, planId: 'codetantra_1mo'
            }, { Authorization: 'Bearer valid-token-user-a' }),
            postJson(baseUrl, '/api/verify-payment', {
                razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: sig, planId: 'codetantra_1mo'
            }, { Authorization: 'Bearer valid-token-user-a' }),
            postJson(baseUrl, '/api/verify-payment', {
                razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: sig, planId: 'codetantra_1mo'
            }, { Authorization: 'Bearer valid-token-user-a' })
        ]);
        const expectedExpiry = new Date(1700000000 * 1000);
        expectedExpiry.setDate(expectedExpiry.getDate() + 30);
        const savedPlan = dbState.user_plans.get('user_alpha_1234567890');
        check('D3. Concurrent recovery executes user_plans.upsert once with deterministic expiry',
            c1.status === 200 && c2.status === 200 && c3.status === 200 &&
            userPlanUpsertCount === 1 &&
            savedPlan && savedPlan.plan_expiry === expectedExpiry.toISOString());
    }

    console.log('\n[ 2D — Multi-Instance & Interruption Concurrency Tests (Simulated) ]');

    // E1. Two independent simulated backend instances recovering one captured_pending_activation payment
    //     (No shared in-process Map; both hit shared DB state)
    resetState();
    {
        const orderRes = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const orderId = orderRes.data.order.id;
        const paymentId = 'pay_two_instances_1';
        rzpPaymentsStore.set(paymentId, {
            id: paymentId, order_id: orderId, status: 'captured', amount: 1900, currency: 'INR', created_at: 1700000500
        });
        const sig = signRazorpay(orderId, paymentId);

        mockFaults.forceUserPlanUpsertError = true;
        await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: sig, planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });

        // Simulate two separate instances hitting shared DB state
        mockFaults.forceUserPlanUpsertError = false;
        const rA = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: sig, planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const rB = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: sig, planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });

        const expectedExpiry = new Date(1700000500 * 1000);
        expectedExpiry.setDate(expectedExpiry.getDate() + 30);
        check('E1. Two independent simulated instances recovering one payment yield single expiry & 1 log',
            rA.status === 200 && rB.status === 200 &&
            rB.data.alreadyProcessed === true &&
            dbState.payment_logs.length === 1 &&
            dbState.user_plans.get('user_alpha_1234567890')?.plan_expiry === expectedExpiry.toISOString());
    }

    // E2. Concurrent release vs consume on the same reservation_key
    resetState();
    {
        dbState.pricing_config.coupons.RACE50 = { discount: 50, uses: 0, maxUses: 1 };
        await mockSupabase.rpc('reserve_coupon_usage', {
            p_code: 'RACE50', p_reservation_key: 'res_race_rc', p_uid: 'user_alpha_1234567890', p_plan_id: 'codetantra_1mo', p_ttl_seconds: 1800
        });
        const [relRes, conRes] = await Promise.all([
            mockSupabase.rpc('release_coupon_reservation', { p_reservation_key: 'res_race_rc', p_uid: 'user_alpha_1234567890' }),
            mockSupabase.rpc('consume_coupon_reservation', { p_reservation_key: 'res_race_rc', p_uid: 'user_alpha_1234567890' })
        ]);
        const finalStatus = dbState.coupon_reservations.get('res_race_rc')?.status;
        const consistentState =
            (finalStatus === 'released' && dbState.pricing_config.coupons.RACE50.uses === 0 && conRes.data.ok === false) ||
            (finalStatus === 'consumed' && dbState.pricing_config.coupons.RACE50.uses === 1 && relRes.data.released === false);
        check('E2. Concurrent release vs consume leaves reservation & uses count consistent', consistentState);
    }

    // E3. Expiry cleanup vs payment verification on expired reservation
    resetState();
    {
        dbState.pricing_config.coupons.EXPCLEAN = { discount: 50, uses: 0, maxUses: 1 };
        await mockSupabase.rpc('reserve_coupon_usage', {
            p_code: 'EXPCLEAN', p_reservation_key: 'res_exp_old', p_uid: 'user_alpha_1234567890', p_plan_id: 'codetantra_1mo', p_ttl_seconds: -5
        });
        // Reclaim happens on another user's reserve OR on expired consume; neither allows double-decrement
        const [consumeOld, reserveNew] = await Promise.all([
            mockSupabase.rpc('consume_coupon_reservation', { p_reservation_key: 'res_exp_old', p_uid: 'user_alpha_1234567890' }),
            mockSupabase.rpc('reserve_coupon_usage', {
                p_code: 'EXPCLEAN', p_reservation_key: 'res_new_u2', p_uid: 'user_beta_9876543210', p_plan_id: 'codetantra_1mo', p_ttl_seconds: 1800
            })
        ]);
        check('E3. Expiry cleanup vs verification rejects expired consume and keeps uses non-negative',
            consumeOld.data.ok === false &&
            consumeOld.data.reason === 'reservation_expired' &&
            reserveNew.data.ok === true &&
            dbState.pricing_config.coupons.EXPCLEAN.uses === 1);
    }

    // E4. Two simultaneous requests trying to activate the same entitlement (initial 23505 race)
    resetState();
    {
        const orderRes = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const orderId = orderRes.data.order.id;
        const paymentId = 'pay_simul_entitle_1';
        rzpPaymentsStore.set(paymentId, {
            id: paymentId, order_id: orderId, status: 'captured', amount: 1900, currency: 'INR', created_at: 1700000800
        });
        const sig = signRazorpay(orderId, paymentId);
        const [s1, s2] = await Promise.all([
            postJson(baseUrl, '/api/verify-payment', {
                razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: sig, planId: 'codetantra_1mo'
            }, { Authorization: 'Bearer valid-token-user-a' }),
            postJson(baseUrl, '/api/verify-payment', {
                razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: sig, planId: 'codetantra_1mo'
            }, { Authorization: 'Bearer valid-token-user-a' })
        ]);
        check('E4. Two simultaneous entitlement activation requests produce 1 log and valid plan',
            s1.status === 200 && s2.status === 200 &&
            dbState.payment_logs.length === 1 &&
            dbState.payment_logs[0].status === 'success');
    }

    // E5. Lost HTTP response after committed atomic DB transaction + A -> B -> delayed retry of A
    resetState();
    {
        const ordA = await postJson(baseUrl, '/api/create-order', { planId: 'codetantra_1mo' }, { Authorization: 'Bearer valid-token-user-a' });
        const payA = 'pay_seq_A';
        const tA = 1700000900;
        rzpPaymentsStore.set(payA, { id: payA, order_id: ordA.data.order.id, status: 'captured', amount: 1900, currency: 'INR', created_at: tA });
        const sigA = signRazorpay(ordA.data.order.id, payA);
        await postJson(baseUrl, '/api/verify-payment', { razorpay_order_id: ordA.data.order.id, razorpay_payment_id: payA, razorpay_signature: sigA, planId: 'codetantra_1mo' }, { Authorization: 'Bearer valid-token-user-a' });
        const expAfterA = dbState.user_plans.get('user_alpha_1234567890')?.plan_expiry;

        // Distinct second payment B extends by another 30 days
        const ordB = await postJson(baseUrl, '/api/create-order', { planId: 'codetantra_1mo' }, { Authorization: 'Bearer valid-token-user-a' });
        const payB = 'pay_seq_B';
        rzpPaymentsStore.set(payB, { id: payB, order_id: ordB.data.order.id, status: 'captured', amount: 1900, currency: 'INR', created_at: tA + 60 });
        const sigB = signRazorpay(ordB.data.order.id, payB);
        await postJson(baseUrl, '/api/verify-payment', { razorpay_order_id: ordB.data.order.id, razorpay_payment_id: payB, razorpay_signature: sigB, planId: 'codetantra_1mo' }, { Authorization: 'Bearer valid-token-user-a' });
        const expAfterB = dbState.user_plans.get('user_alpha_1234567890')?.plan_expiry;

        // Delayed retry of A after B (and lost HTTP response) returns idempotent 200 without touching expAfterB
        const retryA = await postJson(baseUrl, '/api/verify-payment', { razorpay_order_id: ordA.data.order.id, razorpay_payment_id: payA, razorpay_signature: sigA, planId: 'codetantra_1mo' }, { Authorization: 'Bearer valid-token-user-a' });

        check('E5. A activates -> B extends -> delayed retry of A is idempotent without extending or shortening',
            expAfterA && expAfterB && expAfterB > expAfterA &&
            retryA.status === 200 && retryA.data.alreadyProcessed === true &&
            dbState.user_plans.get('user_alpha_1234567890')?.plan_expiry === expAfterB);
    }

    console.log('\n[ 2E — Phase 10 Forensic, Historical, Auth & Lock-Order Checks ]');

    // F1. Two different users redeeming the same 100%-off coupon succeed independently, while concurrent same-user failsafe keeps 1
    resetState();
    {
        const [a1, a2, b1] = await Promise.all([
            postJson(baseUrl, '/api/create-order', { planId: 'codetantra_1mo', couponCode: 'FREE100' }, { Authorization: 'Bearer valid-token-user-a' }),
            postJson(baseUrl, '/api/create-order', { planId: 'codetantra_1mo', couponCode: 'FREE100' }, { Authorization: 'Bearer valid-token-user-a' }),
            postJson(baseUrl, '/api/create-order', { planId: 'codetantra_1mo', couponCode: 'FREE100' }, { Authorization: 'Bearer valid-token-user-b' })
        ]);
        check('F1. Two different users redeem FREE100 once each; concurrent same-user deduplicates (uses=2)',
            a1.status === 200 && a2.status === 200 && b1.status === 200 &&
            dbState.pricing_config.coupons.FREE100.uses === 2 &&
            dbState.payment_logs.length === 2);
    }

    // F2. Reservation release rejected when Razorpay order has authorized or captured payment
    resetState();
    {
        dbState.pricing_config.coupons.AUTH50 = { discount: 50, uses: 0, maxUses: 1 };
        const orderRes = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo', couponCode: 'AUTH50'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const orderId = orderRes.data.order.id;
        rzpPaymentsStore.set('pay_auth_block', { id: 'pay_auth_block', order_id: orderId, status: 'authorized', amount: 950, currency: 'INR' });
        const relAuth = await postJson(baseUrl, '/api/release-coupon', { razorpay_order_id: orderId }, { Authorization: 'Bearer valid-token-user-a' });
        check('F2. Release-coupon rejects authorized/captured payment on order (409)',
            relAuth.status === 409 && dbState.pricing_config.coupons.AUTH50.uses === 1);
    }

    // F3. Historical synthetic coupon_TANISHQ rows + partial unique index + lock order + Super Admin fail-closed invariants
    {
        const sql10 = fs.readFileSync(path.resolve(__dirname, '../database/phase10_payment_integrity.sql'), 'utf8');
        const srvSrc = fs.readFileSync(path.resolve(__dirname, '../server/server.js'), 'utf8');

        const consumeBody = sql10.slice(sql10.indexOf('CREATE OR REPLACE FUNCTION public.consume_coupon_reservation'));
        const lockOrderOk =
            consumeBody.indexOf('FROM public.pricing_config') < consumeBody.indexOf('FROM public.coupon_reservations');

        const partialIndexOk =
            sql10.includes("WHERE payment_source = 'razorpay'") &&
            sql10.includes("'legacy_synthetic'") &&
            sql10.includes('INSERT INTO public.coupon_redemptions') &&
            sql10.includes('ON CONFLICT (idempotency_key) DO NOTHING') &&
            sql10.includes('v_user_count >= v_max_per_user') &&
            sql10.includes('redeem_zero_amount_coupon') &&
            sql10.includes('activate_captured_payment') &&
            !sql10.includes('ADD COLUMN IF NOT EXISTS last_payment_id');

        const superAdminFailClosed =
            srvSrc.includes('if (!firebaseAdminInitialized)') &&
            srvSrc.includes('verifyIdToken(idToken, true)');

        check('F3. Phase 10 SQL uses payment_source classification, backfills coupon_redemptions, enforces lock order, and Super Admin fails closed',
            lockOrderOk && partialIndexOk && superAdminFailClosed);
    }

    // F4. Same user + same coupon + same plan + different idempotencyKey is rejected (409)
    resetState();
    {
        const first = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo', couponCode: 'FREE100', idempotencyKey: 'idem_key_1'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const sameKey = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo', couponCode: 'FREE100', idempotencyKey: 'idem_key_1'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const diffKey = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo', couponCode: 'FREE100', idempotencyKey: 'idem_key_2'
        }, { Authorization: 'Bearer valid-token-user-a' });
        check('F4. Same user + same coupon + same plan: same key is idempotent (200), different key is rejected (409)',
            first.status === 200 && sameKey.status === 200 && sameKey.data.alreadyProcessed === true &&
            diffKey.status === 409 && dbState.pricing_config.coupons.FREE100.uses === 1);
    }

    // F5. Reservation-to-order binding enforces 1-to-1 binding and prevents rebinding
    resetState();
    {
        dbState.pricing_config.coupons.BIND50 = { discount: 50, uses: 0, maxUses: 2 };
        const orderRes = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo', couponCode: 'BIND50'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const orderId = orderRes.data.order.id;
        const resKey = orderRes.data.order.notes.reservationKey;
        const boundRow = dbState.coupon_reservations.get(resKey);

        const rebindOther = await mockSupabase.rpc('bind_coupon_reservation_order', {
            p_reservation_key: resKey, p_uid: 'user_alpha_1234567890', p_order_id: 'order_different_999'
        });

        await mockSupabase.rpc('reserve_coupon_usage', {
            p_code: 'BIND50', p_reservation_key: 'res_other_user', p_uid: 'user_beta_9876543210', p_plan_id: 'codetantra_1mo', p_ttl_seconds: 1800
        });
        const dupOrderBind = await mockSupabase.rpc('bind_coupon_reservation_order', {
            p_reservation_key: 'res_other_user', p_uid: 'user_beta_9876543210', p_order_id: orderId
        });

        check('F5. Reservation binds 1-to-1 to Razorpay order and blocks rebinding or duplicate order binding',
            orderRes.status === 200 &&
            boundRow && boundRow.razorpay_order_id === orderId &&
            rebindOther.data.ok === false && rebindOther.data.reason === 'reservation_already_bound' &&
            dupOrderBind.data.ok === false && dupOrderBind.data.reason === 'order_already_bound_to_another_reservation');
    }

    console.log('\n[ 2F — Webhook Idempotency, Bound Expiry & Overage Accounting Tests ]');

    // G1. Authenticated Razorpay webhook records authorized_pending_capture, deduplicates event_id, and ignores out-of-order failed event
    resetState();
    {
        dbState.pricing_config.coupons.WH50 = { discount: 50, uses: 0, maxUses: 1 };
        const orderRes = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo', couponCode: 'WH50'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const orderId = orderRes.data.order.id;
        const resKey = orderRes.data.order.notes.reservationKey;
        const payId = 'pay_wh_auth_1';

        const makeWebhook = (eventType, status, eventId) => {
            const payload = {
                event: eventType,
                payload: {
                    payment: {
                        entity: {
                            id: payId, order_id: orderId, amount: 950, currency: 'INR', status,
                            notes: { uid: 'user_alpha_1234567890', planId: 'codetantra_1mo', reservationKey: resKey }
                        }
                    }
                }
            };
            const raw = JSON.stringify(payload);
            const sig = crypto.createHmac('sha256', TEST_WEBHOOK_SECRET).update(raw).digest('hex');
            return { payload, sig, eventId };
        };

        const badSigRes = await postJson(baseUrl, '/api/webhooks/razorpay', { event: 'payment.authorized' }, { 'X-Razorpay-Signature': '0'.repeat(64) });
        const authEvt = makeWebhook('payment.authorized', 'authorized', 'evt_wh_1');
        const r1 = await postJson(baseUrl, '/api/webhooks/razorpay', authEvt.payload, {
            'X-Razorpay-Signature': authEvt.sig, 'X-Razorpay-Event-Id': authEvt.eventId
        });
        const rDup = await postJson(baseUrl, '/api/webhooks/razorpay', authEvt.payload, {
            'X-Razorpay-Signature': authEvt.sig, 'X-Razorpay-Event-Id': authEvt.eventId
        });

        // Release blocked because reservation payment_state === 'authorized'
        const relAuth = await mockSupabase.rpc('release_coupon_reservation', {
            p_reservation_key: resKey, p_uid: 'user_alpha_1234567890'
        });

        // Capture event then out-of-order failed event
        const capEvt = makeWebhook('payment.captured', 'captured', 'evt_wh_2');
        await postJson(baseUrl, '/api/webhooks/razorpay', capEvt.payload, {
            'X-Razorpay-Signature': capEvt.sig, 'X-Razorpay-Event-Id': capEvt.eventId
        });
        const failEvt = makeWebhook('payment.failed', 'failed', 'evt_wh_3');
        const rOut = await postJson(baseUrl, '/api/webhooks/razorpay', failEvt.payload, {
            'X-Razorpay-Signature': failEvt.sig, 'X-Razorpay-Event-Id': failEvt.eventId
        });

        check('G1. Webhook verifies HMAC, deduplicates event_id, blocks release of authorized reservation, and ignores out-of-order failed',
            badSigRes.status === 400 &&
            r1.status === 200 && r1.data.status === 'authorized_pending_capture' &&
            rDup.status === 200 && rDup.data.duplicate_event === true &&
            relAuth.data.ok === false &&
            rOut.status === 200 && rOut.data.out_of_order_ignored === true);
    }

    // G2. maxUses=1 released -> User B consumes -> User A late capture activates with overageUses=1 & idempotency
    resetState();
    {
        dbState.pricing_config.coupons.CAP1 = { discount: 50, uses: 0, maxUses: 1 };
        const ordA = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo', couponCode: 'CAP1'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const resKeyA = ordA.data.order.notes.reservationKey;
        await postJson(baseUrl, '/api/release-coupon', { razorpay_order_id: ordA.data.order.id }, { Authorization: 'Bearer valid-token-user-a' });

        // User B consumes the slot
        const ordB = await postJson(baseUrl, '/api/create-order', {
            planId: 'codetantra_1mo', couponCode: 'CAP1'
        }, { Authorization: 'Bearer valid-token-user-b' });
        const payB = 'pay_cap_b';
        rzpPaymentsStore.set(payB, { id: payB, order_id: ordB.data.order.id, status: 'captured', amount: 950, currency: 'INR', created_at: 1700001000 });
        await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: ordB.data.order.id, razorpay_payment_id: payB, razorpay_signature: signRazorpay(ordB.data.order.id, payB), planId: 'codetantra_1mo', couponCode: 'CAP1'
        }, { Authorization: 'Bearer valid-token-user-b' });

        // User A's late capture still activates and records overageUses=1 (idempotent on retry)
        const payA = 'pay_cap_a_late';
        rzpPaymentsStore.set(payA, { id: payA, order_id: ordA.data.order.id, status: 'captured', amount: 950, currency: 'INR', created_at: 1700001100 });
        const verifyA1 = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: ordA.data.order.id, razorpay_payment_id: payA, razorpay_signature: signRazorpay(ordA.data.order.id, payA), planId: 'codetantra_1mo', couponCode: 'CAP1'
        }, { Authorization: 'Bearer valid-token-user-a' });
        const verifyA2 = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: ordA.data.order.id, razorpay_payment_id: payA, razorpay_signature: signRazorpay(ordA.data.order.id, payA), planId: 'codetantra_1mo', couponCode: 'CAP1'
        }, { Authorization: 'Bearer valid-token-user-a' });

        const capCoupon = dbState.pricing_config.coupons.CAP1;
        const resA = dbState.coupon_reservations.get(resKeyA);
        check('G2. Late capture after capacity reuse activates entitlement, records overageUses=1 + recovered_after_release, and is idempotent',
            verifyA1.status === 200 && verifyA2.status === 200 && verifyA2.data.alreadyProcessed === true &&
            capCoupon.uses === 1 && capCoupon.overageUses === 1 &&
            resA.recovered_after_release === true && resA.overage_recorded === true &&
            dbState.user_plans.has('user_alpha_1234567890') && dbState.user_plans.has('user_beta_9876543210'));
    }

    // G3. Webhook fails closed (503) when RAZORPAY_WEBHOOK_SECRET is missing, and rejects RAZORPAY_KEY_SECRET signature (400)
    resetState();
    {
        const payloadObj = { event: 'payment.authorized', payload: { payment: { entity: { id: 'pay_sec_1', order_id: 'order_sec_1' } } } };
        const raw = JSON.stringify(payloadObj);
        const keySecretSig = crypto.createHmac('sha256', TEST_SECRET).update(raw).digest('hex');

        const rejectKeySecretRes = await postJson(baseUrl, '/api/webhooks/razorpay', payloadObj, {
            'X-Razorpay-Signature': keySecretSig, 'X-Razorpay-Event-Id': 'evt_key_sec_1'
        });

        const savedWhSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
        delete process.env.RAZORPAY_WEBHOOK_SECRET;
        let missingSecretRes;
        try {
            const whSecretSig = crypto.createHmac('sha256', savedWhSecret).update(raw).digest('hex');
            missingSecretRes = await postJson(baseUrl, '/api/webhooks/razorpay', payloadObj, {
                'X-Razorpay-Signature': whSecretSig, 'X-Razorpay-Event-Id': 'evt_missing_sec_1'
            });
        } finally {
            process.env.RAZORPAY_WEBHOOK_SECRET = savedWhSecret;
        }

        check('G3. Webhook rejects RAZORPAY_KEY_SECRET (400) and fails closed (503) when RAZORPAY_WEBHOOK_SECRET is unset',
            rejectKeySecretRes.status === 400 && missingSecretRes.status === 503);
    }

    // G4. Multi-attempt order state: payment.failed (attempt 1) + payment.authorized (attempt 2), and authorized (attempt 1) + failed (attempt 2)
    resetState();
    {
        dbState.pricing_config.coupons.RETRY50 = { discount: 50, uses: 0, maxUses: 1 };
        const ord1 = await postJson(baseUrl, '/api/create-order', { planId: 'codetantra_1mo', couponCode: 'RETRY50' }, { Authorization: 'Bearer valid-token-user-a' });
        const orderId1 = ord1.data.order.id;
        const resKey1 = ord1.data.order.notes.reservationKey;
        const signWh = (p) => crypto.createHmac('sha256', TEST_WEBHOOK_SECRET).update(JSON.stringify(p)).digest('hex');

        // Attempt 1 fails while gateway has no active payment
        const evtFail1 = {
            event: 'payment.failed',
            payload: { payment: { entity: { id: 'pay_att_1_fail', order_id: orderId1, amount: 950, currency: 'INR', status: 'failed', notes: { uid: 'user_alpha_1234567890', planId: 'codetantra_1mo', reservationKey: resKey1 } } } }
        };
        rzpPaymentsStore.set('pay_att_1_fail', { id: 'pay_att_1_fail', order_id: orderId1, status: 'failed', amount: 950, currency: 'INR' });
        await postJson(baseUrl, '/api/webhooks/razorpay', evtFail1, { 'X-Razorpay-Signature': signWh(evtFail1), 'X-Razorpay-Event-Id': 'evt_g4_1' });
        // Attempt 2 authorizes on the same order -> late_auth_after_release = true, payment_state = 'authorized'
        const evtAuth2 = {
            event: 'payment.authorized',
            payload: { payment: { entity: { id: 'pay_att_2_auth', order_id: orderId1, amount: 950, currency: 'INR', status: 'authorized', notes: { uid: 'user_alpha_1234567890', planId: 'codetantra_1mo', reservationKey: resKey1 } } } }
        };
        rzpPaymentsStore.set('pay_att_2_auth', { id: 'pay_att_2_auth', order_id: orderId1, status: 'authorized', amount: 950, currency: 'INR' });
        await postJson(baseUrl, '/api/webhooks/razorpay', evtAuth2, { 'X-Razorpay-Signature': signWh(evtAuth2), 'X-Razorpay-Event-Id': 'evt_g4_2' });
        const res1AfterAuth = dbState.coupon_reservations.get(resKey1);

        // Order 2: attempt 1 authorized, attempt 2 fails -> order stays authorized and reservation is NOT released
        dbState.pricing_config.coupons.RETRY50B = { discount: 50, uses: 0, maxUses: 1 };
        const ord2 = await postJson(baseUrl, '/api/create-order', { planId: 'codetantra_1mo', couponCode: 'RETRY50B' }, { Authorization: 'Bearer valid-token-user-b' });
        const orderId2 = ord2.data.order.id;
        const resKey2 = ord2.data.order.notes.reservationKey;
        const evtAuthB1 = {
            event: 'payment.authorized',
            payload: { payment: { entity: { id: 'pay_b_1_auth', order_id: orderId2, amount: 950, currency: 'INR', status: 'authorized', notes: { uid: 'user_beta_9876543210', planId: 'codetantra_1mo', reservationKey: resKey2 } } } }
        };
        rzpPaymentsStore.set('pay_b_1_auth', { id: 'pay_b_1_auth', order_id: orderId2, status: 'authorized', amount: 950, currency: 'INR' });
        await postJson(baseUrl, '/api/webhooks/razorpay', evtAuthB1, { 'X-Razorpay-Signature': signWh(evtAuthB1), 'X-Razorpay-Event-Id': 'evt_g4_3' });

        const evtFailB2 = {
            event: 'payment.failed',
            payload: { payment: { entity: { id: 'pay_b_2_fail', order_id: orderId2, amount: 950, currency: 'INR', status: 'failed', notes: { uid: 'user_beta_9876543210', planId: 'codetantra_1mo', reservationKey: resKey2 } } } }
        };
        rzpPaymentsStore.set('pay_b_2_fail', { id: 'pay_b_2_fail', order_id: orderId2, status: 'failed', amount: 950, currency: 'INR' });
        await postJson(baseUrl, '/api/webhooks/razorpay', evtFailB2, { 'X-Razorpay-Signature': signWh(evtFailB2), 'X-Razorpay-Event-Id': 'evt_g4_4' });
        const res2AfterFail = dbState.coupon_reservations.get(resKey2);

        check('G4. Order-level state preserves authorized across failed attempts and records late_auth_after_release if released',
            res1AfterAuth.payment_state === 'authorized' && res1AfterAuth.late_auth_after_release === true &&
            res2AfterFail.status === 'reserved' && res2AfterFail.payment_state === 'authorized');
    }

    // G5. Multiple payment IDs under one order (pay_1 failed, pay_2 captured) -> order state captured, activates once
    resetState();
    {
        dbState.pricing_config.coupons.MULTI50 = { discount: 50, uses: 0, maxUses: 1 };
        const ord = await postJson(baseUrl, '/api/create-order', { planId: 'codetantra_1mo', couponCode: 'MULTI50' }, { Authorization: 'Bearer valid-token-user-a' });
        const orderId = ord.data.order.id;
        const resKey = ord.data.order.notes.reservationKey;
        const signWh = (p) => crypto.createHmac('sha256', TEST_WEBHOOK_SECRET).update(JSON.stringify(p)).digest('hex');

        const evtCap2 = {
            event: 'payment.captured',
            payload: { payment: { entity: { id: 'pay_multi_2', order_id: orderId, amount: 950, currency: 'INR', status: 'captured', notes: { uid: 'user_alpha_1234567890', planId: 'codetantra_1mo', reservationKey: resKey } } } }
        };
        rzpPaymentsStore.set('pay_multi_2', { id: 'pay_multi_2', order_id: orderId, status: 'captured', amount: 950, currency: 'INR', created_at: 1700002000 });
        await postJson(baseUrl, '/api/webhooks/razorpay', evtCap2, { 'X-Razorpay-Signature': signWh(evtCap2), 'X-Razorpay-Event-Id': 'evt_g5_1' });

        // Failed webhook for another payment ID on the same order must keep order payment_state === 'captured'
        const evtFail1 = {
            event: 'payment.failed',
            payload: { payment: { entity: { id: 'pay_multi_1', order_id: orderId, amount: 950, currency: 'INR', status: 'failed', notes: { uid: 'user_alpha_1234567890', planId: 'codetantra_1mo', reservationKey: resKey } } } }
        };
        await postJson(baseUrl, '/api/webhooks/razorpay', evtFail1, { 'X-Razorpay-Signature': signWh(evtFail1), 'X-Razorpay-Event-Id': 'evt_g5_2' });

        const verifyRes = await postJson(baseUrl, '/api/verify-payment', {
            razorpay_order_id: orderId, razorpay_payment_id: 'pay_multi_2', razorpay_signature: signRazorpay(orderId, 'pay_multi_2'), planId: 'codetantra_1mo', couponCode: 'MULTI50'
        }, { Authorization: 'Bearer valid-token-user-a' });

        const resRow = dbState.coupon_reservations.get(resKey);
        check('G5. Multiple payment IDs under one order keep payment_state=captured and activate entitlement once',
            resRow.payment_state === 'captured' && resRow.status === 'consumed' &&
            verifyRes.status === 200 && dbState.user_plans.has('user_alpha_1234567890'));
    }

    // G6. Late authorization after release + admin reconciliation audit endpoint reports lateAuthCount & overageCount
    resetState();
    {
        dbState.pricing_config.coupons.LATE50 = { discount: 50, uses: 0, maxUses: 1 };
        const ord = await postJson(baseUrl, '/api/create-order', { planId: 'codetantra_1mo', couponCode: 'LATE50' }, { Authorization: 'Bearer valid-token-user-a' });
        const orderId = ord.data.order.id;
        const resKey = ord.data.order.notes.reservationKey;
        await postJson(baseUrl, '/api/release-coupon', { razorpay_order_id: orderId }, { Authorization: 'Bearer valid-token-user-a' });

        const evtLateAuth = {
            event: 'payment.authorized',
            payload: { payment: { entity: { id: 'pay_late_auth_1', order_id: orderId, amount: 950, currency: 'INR', status: 'authorized', notes: { uid: 'user_alpha_1234567890', planId: 'codetantra_1mo', reservationKey: resKey } } } }
        };
        const sig = crypto.createHmac('sha256', TEST_WEBHOOK_SECRET).update(JSON.stringify(evtLateAuth)).digest('hex');
        await postJson(baseUrl, '/api/webhooks/razorpay', evtLateAuth, { 'X-Razorpay-Signature': sig, 'X-Razorpay-Event-Id': 'evt_g6_1' });

        const auditRes = await getJson(baseUrl, '/api/admin/coupon-reconciliation', { Authorization: 'Bearer valid-token-superadmin' });
        const resRow = dbState.coupon_reservations.get(resKey);
        check('G6. Late payment.authorized after release marks late_auth_after_release and surfaces in admin reconciliation endpoint',
            resRow.status === 'released' && resRow.payment_state === 'authorized' && resRow.late_auth_after_release === true &&
            auditRes.status === 200 && auditRes.data.lateAuthCount === 1 && auditRes.data.lateAuthReservations[0].reservation_key === resKey);
    }

    // G7. Bound expired reservation reconciliation fails closed when Razorpay state is unknown/unavailable
    resetState();
    {
        dbState.pricing_config.coupons.RECFAIL = { discount: 50, uses: 0, maxUses: 2 };
        const ord = await postJson(baseUrl, '/api/create-order', { planId: 'codetantra_1mo', couponCode: 'RECFAIL' }, { Authorization: 'Bearer valid-token-user-a' });
        const resKey = ord.data.order.notes.reservationKey;
        dbState.coupon_reservations.get(resKey).expires_at = Date.now() - 60000;

        mockFaults.forcePaymentFetchFail = true;
        const recRes = await postJson(baseUrl, '/api/admin/reconcile-coupon-reservations', {}, { Authorization: 'Bearer valid-token-superadmin' });
        mockFaults.forcePaymentFetchFail = false;

        const resRow = dbState.coupon_reservations.get(resKey);
        check('G7. Admin reconciliation fails closed (skippedUnknown=1) when Razorpay orders.fetchPayments is unavailable',
            recRes.status === 200 && recRes.data.summary.checked === 1 &&
            recRes.data.summary.skippedUnknown === 1 && recRes.data.summary.released === 0 &&
            resRow.status === 'reserved' && dbState.pricing_config.coupons.RECFAIL.uses === 1);
    }

    // G8. Bound expired reservation with order.status=created and 0 payments releases once and is idempotent on repeat
    resetState();
    {
        dbState.pricing_config.coupons.RECSAFE = { discount: 50, uses: 0, maxUses: 2 };
        const ord = await postJson(baseUrl, '/api/create-order', { planId: 'codetantra_1mo', couponCode: 'RECSAFE' }, { Authorization: 'Bearer valid-token-user-a' });
        const resKey = ord.data.order.notes.reservationKey;
        dbState.coupon_reservations.get(resKey).expires_at = Date.now() - 60000;

        const rec1 = await postJson(baseUrl, '/api/admin/reconcile-coupon-reservations', {}, { Authorization: 'Bearer valid-token-superadmin' });
        const rec2 = await postJson(baseUrl, '/api/admin/reconcile-coupon-reservations', {}, { Authorization: 'Bearer valid-token-superadmin' });

        const resRow = dbState.coupon_reservations.get(resKey);
        check('G8. Admin reconciliation releases abandoned bound reservation once and is idempotent on repeated runs',
            rec1.status === 200 && rec1.data.summary.released === 1 &&
            rec2.status === 200 && rec2.data.summary.checked === 0 && rec2.data.summary.released === 0 &&
            resRow.status === 'released' && dbState.pricing_config.coupons.RECSAFE.uses === 0);
    }
}

function runFrontendStaticTests() {
    console.log('\n[ 3 — js/codetantra.js AST & Static Hardening Checks ]');
    const ctSrc = fs.readFileSync(path.resolve(__dirname, '../js/codetantra.js'), 'utf8');

    let astOk = false;
    try {
        acorn.parse(ctSrc, { ecmaVersion: 'latest', sourceType: 'module' });
        astOk = true;
    } catch (e) {
        astOk = false;
    }
    check('js/codetantra.js parses cleanly as ES module AST', astOk);

    const checkoutStart = ctSrc.indexOf('getAuthHeaders');
    const checkoutSection = checkoutStart >= 0 ? ctSrc.slice(checkoutStart) : ctSrc;

    check('js/codetantra.js retrieves Firebase ID token and sends Authorization: Bearer header',
        ctSrc.includes('getIdToken()') &&
        ctSrc.includes('Authorization') &&
        ctSrc.includes('Bearer ${idToken}') &&
        checkoutSection.includes('getAuthHeaders()'));

    check('js/codetantra.js handles modal.ondismiss and resets busy state',
        checkoutSection.includes('ondismiss:') &&
        checkoutSection.includes('setCheckoutBusy(false)'));

    check('js/codetantra.js prevents double-submit via isCheckoutInProgress + setCheckoutBusy',
        ctSrc.includes('let isCheckoutInProgress = false') &&
        checkoutSection.includes('if (isCheckoutInProgress || isVerifyingPayment) return;') &&
        checkoutSection.includes('setCheckoutBusy(true,'));

    check('js/codetantra.js handles 100%-off before Razorpay check and uses inline error feedback',
        checkoutSection.includes('data.freeActivated || data.zeroAmount') &&
        checkoutSection.indexOf('data.freeActivated || data.zeroAmount') < checkoutSection.indexOf("typeof Razorpay === 'undefined'") &&
        ctSrc.includes('ct-checkout-error') &&
        checkoutSection.includes('setCheckoutError(') &&
        !checkoutSection.includes('alert('));

    check('10. Frontend handles verification timeout safely via AbortController without unlocking mid-verify',
        checkoutSection.includes('new AbortController()') &&
        checkoutSection.includes("e.name === 'AbortError'") &&
        checkoutSection.includes('if (isVerifyingPayment || paymentHandled) return;'));

    check('11. Frontend prevents duplicate Razorpay success-handler invocation',
        checkoutSection.includes('let paymentHandled = false;') &&
        checkoutSection.includes('if (paymentHandled || isVerifyingPayment) return;') &&
        checkoutSection.includes('paymentHandled = true;'));

    check('12. Frontend persists pending verification across page refresh and reloads on success',
        checkoutSection.includes("const PENDING_VERIFY_KEY = 'ct_pending_verify'") &&
        checkoutSection.includes('sessionStorage.setItem(PENDING_VERIFY_KEY') &&
        checkoutSection.includes('sessionStorage.getItem(PENDING_VERIFY_KEY)') &&
        checkoutSection.includes('window.location.reload()'));

    check('C12. Frontend refresh recovery clears ct_pending_verify only on success/400/403/409 and stores no idToken/secret',
        checkoutSection.includes('vr.status === 400 || vr.status === 403 || vr.status === 409') &&
        !checkoutSection.includes('sessionStorage.setItem(PENDING_VERIFY_KEY, idToken') &&
        !checkoutSection.includes('KEY_SECRET'));
}

async function main() {
    const server = http.createServer(capturedApp);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
        await runBackendTests(baseUrl);
        runFrontendStaticTests();
    } finally {
        server.close();
    }

    console.log('\n' + '='.repeat(60));
    console.log(`CHECKOUT TESTS RESULT: ${pass} PASS, ${fail} FAIL`);
    process.exit(fail > 0 ? 1 : 0);
}

main().catch(err => {
    console.error('Test runner error:', err);
    process.exit(1);
});
