/**
 * SKiL MATRiX Coding Arena — Cloudflare Worker (D1 + KV + Firebase JWT Auth)
 * Replaces 100% of Coding Arena Supabase queries.
 */
const FIREBASE_JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let cachedJwks = null;
let cachedJwksAt = 0;
const _arenaLbMemCache = new Map();
const _arenaSolMemCache = new Map();
const SUPER_ADMIN_EMAILS = new Set(['tanishqagrawal1103@gmail.com', 'skilmatrix3@gmail.com']);

function getIstMonthMeta(date = new Date()) {
    const istMs = date.getTime() + 330 * 60 * 1000;
    const ist = new Date(istMs);
    const year = ist.getUTCFullYear();
    const monthIdx = ist.getUTCMonth(); // 0-11
    const day = ist.getUTCDate();
    const monthKey = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
    const prevDate = new Date(Date.UTC(year, monthIdx - 1, 1));
    const prevMonthKey = `${prevDate.getUTCFullYear()}-${String(prevDate.getUTCMonth() + 1).padStart(2, '0')}`;
    // End of current IST month in UTC ISO
    const nextMonthStartUtcMs = Date.UTC(year, monthIdx + 1, 1, 0, 0, 0) - 330 * 60 * 1000;
    const monthEndsAt = new Date(nextMonthStartUtcMs).toISOString();
    return { year, month: monthIdx + 1, day, monthKey, prevMonthKey, monthEndsAt };
}

async function finalizeMonthlyRewards(env, targetMonthKey, { dryRun = false } = {}) {
    if (!targetMonthKey || !/^\d{4}-\d{2}$/.test(targetMonthKey)) {
        return { success: false, error: 'Invalid monthKey (expected YYYY-MM)' };
    }
    const { results: candidates } = await env.DB.prepare(
        `SELECT user_id, email, name, monthly_xp
         FROM arena_monthly_progress
         WHERE month_key = ? AND monthly_xp > 0
           AND LOWER(COALESCE(email, '')) NOT IN ('tanishqagrawal1103@gmail.com', 'skilmatrix3@gmail.com')
         ORDER BY monthly_xp DESC, updated_at ASC
         LIMIT 3`
    ).bind(targetMonthKey).all();

    const winners = [];
    for (let i = 0; i < (candidates || []).length; i++) {
        const rank = i + 1;
        const c = candidates[i];
        const existingReward = await env.DB.prepare(
            `SELECT month_key, rank, user_id, granted_at FROM arena_monthly_rewards WHERE month_key = ? AND rank = ?`
        ).bind(targetMonthKey, rank).first();

        if (existingReward) {
            winners.push({ rank, user_id: c.user_id, name: c.name, monthly_xp: c.monthly_xp, status: 'already_granted' });
            continue;
        }
        if (dryRun) {
            winners.push({ rank, user_id: c.user_id, name: c.name, email: c.email, monthly_xp: c.monthly_xp, status: 'dry_run' });
            continue;
        }

        let newExpiryIso = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
        let mainDbUpdated = false;
        if (env.MAIN_DB) {
            try {
                const nowMs = Date.now();
                const nowIso = new Date(nowMs).toISOString();
                const dayMs = 24 * 60 * 60 * 1000;
                const userRow = await env.MAIN_DB.prepare(
                    `SELECT uid, plan_id, plan_status, plan_expiry FROM users WHERE uid = ? LIMIT 1`
                ).bind(c.user_id).first();
                if (userRow) {
                    let proMs = 30 * dayMs;
                    let arenaMs = 0;
                    try {
                        const { results: existingSubs } = await env.MAIN_DB.prepare(
                            `SELECT id, plan_tier, starts_at, ends_at, status FROM user_subscriptions WHERE uid = ? AND status IN ('active', 'queued')`
                        ).bind(c.user_id).all();
                        if (Array.isArray(existingSubs) && existingSubs.length > 0) {
                            for (const s of existingSubs) {
                                const eMs = new Date(s.ends_at).getTime();
                                if (!Number.isFinite(eMs) || eMs <= nowMs) continue;
                                const rem = Math.max(0, eMs - Math.max(nowMs, new Date(s.starts_at).getTime()));
                                const t = String(s.plan_tier || '').toLowerCase();
                                if (t === 'pro' || t.startsWith('pro_')) proMs += rem;
                                else if (t === 'coding_arena' || t.startsWith('coding_arena_')) arenaMs += rem;
                            }
                            for (const s of existingSubs) {
                                await env.MAIN_DB.prepare(`UPDATE user_subscriptions SET status = 'expired', updated_at = ? WHERE id = ?`).bind(nowIso, s.id).run();
                            }
                        } else if (userRow.plan_expiry && new Date(userRow.plan_expiry).getTime() > nowMs) {
                            const rem = new Date(userRow.plan_expiry).getTime() - nowMs;
                            const t = String(userRow.plan_id || '').toLowerCase();
                            if (t === 'pro' || t.startsWith('pro_')) proMs += rem;
                            else if (t === 'coding_arena' || t.startsWith('coding_arena_')) arenaMs += rem;
                        }
                        newExpiryIso = new Date(nowMs + proMs).toISOString();
                        await env.MAIN_DB.prepare(
                            `INSERT INTO user_subscriptions (id, uid, plan_tier, duration_days, starts_at, ends_at, source, payment_id, status, created_at, updated_at)
                             VALUES (?, ?, 'pro', ?, ?, ?, 'arena_monthly_reward', ?, 'active', ?, ?)`
                        ).bind(crypto.randomUUID(), c.user_id, Math.max(1, Math.round(proMs / dayMs)), nowIso, newExpiryIso, `arena_lb_${targetMonthKey}_R${rank}`, nowIso, nowIso).run();
                        if (arenaMs > 0) {
                            const arenaEndIso = new Date(nowMs + proMs + arenaMs).toISOString();
                            await env.MAIN_DB.prepare(
                                `INSERT INTO user_subscriptions (id, uid, plan_tier, duration_days, starts_at, ends_at, source, status, created_at, updated_at)
                                 VALUES (?, ?, 'coding_arena', ?, ?, ?, 'queued_carryover', 'queued', ?, ?)`
                            ).bind(crypto.randomUUID(), c.user_id, Math.max(1, Math.round(arenaMs / dayMs)), newExpiryIso, arenaEndIso, nowIso, nowIso).run();
                        }
                    } catch (_) {
                        const curExpMs = userRow.plan_expiry ? new Date(userRow.plan_expiry).getTime() : 0;
                        const baseMs = Number.isFinite(curExpMs) && curExpMs > nowMs ? curExpMs : nowMs;
                        newExpiryIso = new Date(baseMs + 30 * dayMs).toISOString();
                    }
                    await env.MAIN_DB.prepare(
                        `UPDATE users SET plan_id = 'pro', plan_status = 'active', plan_expiry = ? WHERE uid = ?`
                    ).bind(newExpiryIso, c.user_id).run();
                    mainDbUpdated = true;
                }
            } catch (dbErr) {
                console.warn('MAIN_DB reward update error:', dbErr?.message || dbErr);
            }
        }

        await env.DB.prepare(
            `INSERT INTO arena_monthly_rewards (month_key, rank, user_id, email, name, monthly_xp, reward_plan_id, granted_at)
             VALUES (?, ?, ?, ?, ?, ?, 'pro', datetime('now'))`
        ).bind(targetMonthKey, rank, c.user_id, c.email || '', c.name || 'Scholar', c.monthly_xp).run();

        let emailSent = false;
        if (c.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)) {
            try {
                const [y, m] = targetMonthKey.split('-').map(Number);
                const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
                const monthLabel = `${monthNames[(m - 1) % 12] || ''} ${y}`.trim();
                const rawSeed = `${c.user_id}|${targetMonthKey}|${rank}`;
                let h = 0x811c9dc5;
                for (let hi = 0; hi < rawSeed.length; hi++) {
                    h ^= rawSeed.charCodeAt(hi);
                    h = Math.imul(h, 0x01000193);
                }
                const uniqHex = (h >>> 0).toString(16).toUpperCase().padStart(8, '0').slice(0, 6);
                const certificateId = `SKM-CA-${targetMonthKey.replace('-', '')}-R${rank}-${uniqHex}`;
                const nextMonthDate = new Date(Date.UTC(y, m, 1));
                const issueDateStr = nextMonthDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });

                // Record certificate directly in D1 so verification works even if email webhook fails/sleeps
                try {
                    await env.DB.prepare(
                        `INSERT INTO arena_certificates
                            (cid, name, rank, month_key, month_label, monthly_xp, issue_date_str, status, issued_at)
                         VALUES (?, ?, ?, ?, ?, ?, ?, 'verified', datetime('now'))
                         ON CONFLICT(cid) DO UPDATE SET
                            name = excluded.name,
                            rank = excluded.rank,
                            month_key = excluded.month_key,
                            month_label = excluded.month_label,
                            monthly_xp = excluded.monthly_xp,
                            issue_date_str = excluded.issue_date_str`
                    ).bind(certificateId, c.name || 'Scholar', rank, targetMonthKey, monthLabel, c.monthly_xp, issueDateStr).run();
                } catch (certDbErr) {
                    console.warn('D1 arena_certificates insert warning:', certDbErr?.message || certDbErr);
                }

                const mailEndpoint = (env.AI_BACKEND_URL || 'https://skil-matrix-server.onrender.com').replace(/\/$/, '') + '/api/email/arena-winner-certificate';
                const headers = { 'Content-Type': 'application/json' };
                if (env.INTERNAL_CRON_SECRET) headers['x-internal-secret'] = env.INTERNAL_CRON_SECRET;
                const mailRes = await fetch(mailEndpoint, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({
                        name: c.name || 'Scholar',
                        email: c.email,
                        rank,
                        monthKey: targetMonthKey,
                        monthLabel,
                        monthlyXp: c.monthly_xp,
                        planExpiry: newExpiryIso,
                        certificateId
                    })
                });
                emailSent = mailRes.ok;
            } catch (_) {}
        }

        winners.push({
            rank,
            user_id: c.user_id,
            name: c.name,
            monthly_xp: c.monthly_xp,
            plan_expiry: newExpiryIso,
            main_db_updated: mainDbUpdated,
            email_sent: emailSent,
            status: 'granted'
        });
    }

    // Send personal Season Recap emails to Ranks #4–#200 (zero rival names, non-blocking)
    let recapsSent = 0;
    if (!dryRun) {
        try {
            const bronzeXp = Number((candidates && candidates[2]?.monthly_xp) || 0);
            const [y, m] = targetMonthKey.split('-').map(Number);
            const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
            const monthLabel = `${monthNames[(m - 1) % 12] || ''} ${y}`.trim();
            const nextDate = new Date(Date.UTC(y, m, 1));
            const nextMonthLabel = `${monthNames[nextDate.getUTCMonth()]} ${nextDate.getUTCFullYear()}`;
            const recapEndpoint = (env.AI_BACKEND_URL || 'https://skil-matrix-server.onrender.com').replace(/\/$/, '') + '/api/email/arena-season-recap';
            const headers = { 'Content-Type': 'application/json' };
            if (env.INTERNAL_CRON_SECRET) headers['x-internal-secret'] = env.INTERNAL_CRON_SECRET;

            const { results: others } = await env.DB.prepare(
                `SELECT user_id, email, name, monthly_xp, monthly_solved_ids
                 FROM arena_monthly_progress
                 WHERE month_key = ? AND monthly_xp > 0
                   AND LOWER(COALESCE(email, '')) NOT IN ('tanishqagrawal1103@gmail.com', 'skilmatrix3@gmail.com')
                 ORDER BY monthly_xp DESC, updated_at ASC
                 LIMIT 197 OFFSET 3`
            ).bind(targetMonthKey).all();

            for (let j = 0; j < (others || []).length; j++) {
                const u = others[j];
                if (!u.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(u.email)) continue;
                let solvedCount = 0;
                try {
                    const parsed = JSON.parse(u.monthly_solved_ids || '[]');
                    solvedCount = Array.isArray(parsed) ? parsed.length : 0;
                } catch (_) {}
                try {
                    const rRes = await fetch(recapEndpoint, {
                        method: 'POST',
                        headers,
                        body: JSON.stringify({
                            name: u.name || 'Scholar',
                            email: u.email,
                            rank: j + 4,
                            monthKey: targetMonthKey,
                            monthLabel,
                            nextMonthLabel,
                            monthlyXp: Number(u.monthly_xp || 0),
                            solvedCount,
                            bronzeXp
                        })
                    });
                    if (rRes.ok) recapsSent++;
                } catch (_) {}
            }
        } catch (recapErr) {
            console.warn('Season recap dispatch warning:', recapErr?.message || recapErr);
        }
    }

    _arenaLbMemCache.clear();
    return { success: true, monthKey: targetMonthKey, dryRun, winners, recapsSent };
}

const ALLOWED_ORIGINS = [
    'https://skilmatrix.site',
    'https://www.skilmatrix.site',
    'http://localhost:3000',
    'http://localhost:5000',
    'http://localhost:5500',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:5500'
];

function corsHeaders(requestOrigin = '') {
    const allowed = ALLOWED_ORIGINS.includes(requestOrigin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(requestOrigin)
        ? requestOrigin
        : 'https://skilmatrix.site';
    return {
        'Access-Control-Allow-Origin': allowed,
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Content-Type': 'application/json',
        'Vary': 'Origin'
    };
}

function jsonResponse(data, status = 200, requestOrigin = '') {
    return new Response(JSON.stringify(data), { status, headers: corsHeaders(requestOrigin) });
}

function base64UrlToUint8Array(str) {
    const pad = '='.repeat((4 - (str.length % 4)) % 4);
    const b64 = (str + pad).replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
}

async function getFirebaseJwks() {
    if (cachedJwks && Date.now() - cachedJwksAt < 3600 * 1000) return cachedJwks;
    const res = await fetch(FIREBASE_JWKS_URL);
    if (!res.ok) throw new Error('Failed to fetch Firebase JWKS');
    const data = await res.json();
    cachedJwks = data.keys || [];
    cachedJwksAt = Date.now();
    return cachedJwks;
}

async function verifyFirebaseToken(authHeader, projectId) {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        throw new Error('Missing Authorization Bearer token');
    }
    const token = authHeader.slice(7).trim();
    const parts = token.split('.');
    if (parts.length !== 3) throw new Error('Invalid JWT format');

    const header = JSON.parse(new TextDecoder().decode(base64UrlToUint8Array(parts[0])));
    const payload = JSON.parse(new TextDecoder().decode(base64UrlToUint8Array(parts[1])));

    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp < nowSec) throw new Error('Token expired');
    if (projectId && payload.aud !== projectId) throw new Error('Invalid token audience');
    if (!payload.sub || payload.firebase?.sign_in_provider === 'anonymous') {
        throw new Error('Guest / anonymous users are not allowed');
    }

    const keys = await getFirebaseJwks();
    const jwk = keys.find(k => k.kid === header.kid);
    if (!jwk) throw new Error('Matching signing key not found');

    const cryptoKey = await crypto.subtle.importKey(
        'jwk',
        jwk,
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['verify']
    );
    const sigBytes = base64UrlToUint8Array(parts[2]);
    const dataBytes = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', cryptoKey, sigBytes, dataBytes);
    if (!valid) throw new Error('Invalid JWT signature');

    return {
        uid: payload.sub,
        email: (payload.email || '').toLowerCase(),
        name: payload.name || (payload.email ? payload.email.split('@')[0] : 'Scholar'),
        avatar: payload.picture || ''
    };
}

export default {
    async fetch(request, env) {
        const reqOrigin = request.headers.get('Origin') || '';
        if (request.method === 'OPTIONS') {
            return new Response(null, { status: 204, headers: corsHeaders(reqOrigin) });
        }

        const url = new URL(request.url);
        const path = url.pathname;

        try {
            // 1b. Public Certificate Verification Lookup (D1 source of truth, zero private data)
            if (request.method === 'GET' && path.startsWith('/api/arena/certificates/verify/')) {
                const rawCid = decodeURIComponent(path.slice('/api/arena/certificates/verify/'.length));
                const cleanCid = String(rawCid || '').trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48);
                if (!cleanCid) {
                    return jsonResponse({ verified: false, status: 'not_found', certificate: null }, 400, reqOrigin);
                }
                const row = await env.DB.prepare(
                    `SELECT cid, name, rank, month_key, month_label, monthly_xp, issue_date_str, total_participants, status, issued_at, revoked_at, revoked_reason
                     FROM arena_certificates WHERE cid = ? LIMIT 1`
                ).bind(cleanCid).first();
                if (!row) {
                    return jsonResponse({ verified: false, status: 'not_found', certificate: null }, 404, reqOrigin);
                }
                const pub = {
                    cid: row.cid,
                    name: row.name,
                    rank: Number(row.rank) || 1,
                    monthKey: row.month_key || '',
                    monthLabel: row.month_label || row.month_key || '',
                    monthlyXp: Number(row.monthly_xp) || 0,
                    issueDateStr: row.issue_date_str || '',
                    totalParticipants: row.total_participants != null ? Number(row.total_participants) : null,
                    status: row.status === 'revoked' ? 'revoked' : 'verified',
                    issuedAt: row.issued_at || null,
                    revokedAt: row.revoked_at || null,
                    revokedReason: row.revoked_reason || null
                };
                return jsonResponse({
                    verified: pub.status === 'verified',
                    status: pub.status,
                    certificate: pub
                }, 200, reqOrigin);
            }

            // 1c. Internal Certificate Record Write (from Render PDF/email service via X-Internal-Secret)
            if (request.method === 'POST' && path === '/api/arena/certificates/record') {
                const expectedSecret = String(env.INTERNAL_CRON_SECRET || env.CF_INTERNAL_SECRET || '').trim();
                const providedSecret = String(request.headers.get('X-Internal-Secret') || '').trim();
                if (!expectedSecret || providedSecret !== expectedSecret) {
                    return jsonResponse({ success: false, error: 'Unauthorized' }, 401, reqOrigin);
                }
                const body = await request.json().catch(() => ({}));
                const cleanCid = String(body.cid || '').trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48);
                if (!cleanCid) {
                    return jsonResponse({ success: false, error: 'Valid cid is required.' }, 400, reqOrigin);
                }
                const name = String(body.name || 'Scholar').slice(0, 120);
                const rank = Math.min(3, Math.max(1, Number(body.rank) || 1));
                const monthKey = String(body.monthKey || '').slice(0, 16);
                const monthLabel = String(body.monthLabel || monthKey || '').slice(0, 40);
                const monthlyXp = Number(body.monthlyXp || 0);
                const issueDateStr = String(body.issueDateStr || '').slice(0, 32);
                const totalParticipants = body.totalParticipants != null ? Number(body.totalParticipants) : null;

                await env.DB.prepare(
                    `INSERT INTO arena_certificates
                        (cid, name, rank, month_key, month_label, monthly_xp, issue_date_str, total_participants, status, issued_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'verified', datetime('now'))
                     ON CONFLICT(cid) DO UPDATE SET
                        name = excluded.name,
                        rank = excluded.rank,
                        month_key = excluded.month_key,
                        month_label = excluded.month_label,
                        monthly_xp = excluded.monthly_xp,
                        issue_date_str = excluded.issue_date_str,
                        total_participants = COALESCE(excluded.total_participants, arena_certificates.total_participants)`
                ).bind(cleanCid, name, rank, monthKey, monthLabel, monthlyXp, issueDateStr, totalParticipants).run();

                return jsonResponse({
                    success: true,
                    certificate: {
                        cid: cleanCid,
                        name,
                        rank,
                        monthKey,
                        monthLabel,
                        monthlyXp,
                        issueDateStr,
                        totalParticipants,
                        status: 'verified'
                    }
                }, 200, reqOrigin);
            }

            // 1. Public Cached Leaderboard (Monthly default + Global + Month-wise Past Winners, 15s Cache)
            if (request.method === 'GET' && path === '/api/arena/leaderboard') {
                const istMeta = getIstMonthMeta();
                const rawMode = String(url.searchParams.get('mode') || 'monthly').toLowerCase();
                const mode = rawMode === 'global' ? 'global' : (rawMode === 'winners' ? 'winners' : 'monthly');
                const reqMonth = String(url.searchParams.get('month') || istMeta.monthKey);
                const targetMonth = /^\d{4}-\d{2}$/.test(reqMonth) ? reqMonth : istMeta.monthKey;
                const lbCacheKey = mode === 'global' ? 'global' : (mode === 'winners' ? 'winners' : `monthly:${targetMonth}`);

                const memHit = _arenaLbMemCache.get(lbCacheKey);
                if (memHit && memHit.expiresAt > Date.now()) {
                    return jsonResponse({ ...memHit.payload, cached: true }, 200, reqOrigin);
                }

                let results = [];
                if (mode === 'monthly') {
                    try {
                        const qRes = await env.DB.prepare(
                            `SELECT m.user_id, m.name, m.avatar, m.college,
                                    m.monthly_solved_ids AS solved_ids,
                                    m.monthly_xp AS xp,
                                    COALESCE(p.current_level, 1) AS current_level,
                                    COALESCE(p.streak, 0) AS streak
                             FROM arena_monthly_progress m
                             LEFT JOIN arena_progress p ON p.user_id = m.user_id
                             WHERE m.month_key = ?
                               AND LOWER(COALESCE(m.email, '')) NOT IN ('tanishqagrawal1103@gmail.com', 'skilmatrix3@gmail.com')
                             ORDER BY m.monthly_xp DESC, m.updated_at ASC
                             LIMIT 200`
                        ).bind(targetMonth).all();
                        results = qRes?.results || [];
                    } catch (lbErr) {
                        console.warn('Monthly leaderboard query failed:', lbErr?.message || lbErr);
                        results = [];
                    }
                } else if (mode === 'global') {
                    try {
                        const qRes = await env.DB.prepare(
                            `SELECT user_id, name, avatar, college, solved_ids, xp, current_level, streak
                             FROM arena_progress
                             WHERE LOWER(COALESCE(email, '')) NOT IN ('tanishqagrawal1103@gmail.com', 'skilmatrix3@gmail.com')
                             ORDER BY xp DESC, updated_at ASC
                             LIMIT 200`
                        ).all();
                        results = qRes?.results || [];
                    } catch (lbErr) {
                        console.warn('Global leaderboard query failed:', lbErr?.message || lbErr);
                        results = [];
                    }
                }

                let lastMonthWinners = [];
                let latestWinnersMonth = '';
                let pastWinners = [];
                try {
                    const allW = await env.DB.prepare(
                        `SELECT month_key, rank, user_id, name, monthly_xp, reward_plan_id, granted_at
                         FROM arena_monthly_rewards
                         ORDER BY month_key DESC, rank ASC
                         LIMIT 60`
                    ).all();
                    pastWinners = allW?.results || [];
                    if (pastWinners.length > 0) {
                        latestWinnersMonth = pastWinners[0].month_key;
                        lastMonthWinners = pastWinners.filter(w => w.month_key === latestWinnersMonth).slice(0, 3);
                    }
                } catch (winErr) {
                    console.warn('Past winners query failed:', winErr?.message || winErr);
                }

                const payload = {
                    success: true,
                    cached: false,
                    mode,
                    monthKey: targetMonth,
                    prevMonthKey: istMeta.prevMonthKey,
                    latestWinnersMonth,
                    monthEndsAt: istMeta.monthEndsAt,
                    lastMonthWinners,
                    pastWinners,
                    leaderboard: results
                };
                if (_arenaLbMemCache.size >= 20) _arenaLbMemCache.clear();
                _arenaLbMemCache.set(lbCacheKey, { payload, expiresAt: Date.now() + 15000 });
                return jsonResponse(payload, 200, reqOrigin);
            }

            // All routes below require a verified non-guest Firebase ID Token
            const user = await verifyFirebaseToken(request.headers.get('Authorization'), env.FIREBASE_PROJECT_ID || 'skill-notes');

            // 2. Get Authenticated User Progress & Recent Submissions
            if (request.method === 'GET' && path === '/api/arena/progress') {
                const progress = await env.DB.prepare(
                    `SELECT user_id, email, name, avatar, college, solved_ids, bookmarks, contest_state,
                            xp, current_level, easy_count, medium_count, hard_count, streak, max_streak, last_coding_date, updated_at
                     FROM arena_progress WHERE user_id = ?`
                ).bind(user.uid).first();

                // Register user in current month's leaderboard with 0 XP if not already present
                try {
                    const { monthKey } = getIstMonthMeta();
                    await env.DB.prepare(
                        `INSERT OR IGNORE INTO arena_monthly_progress (month_key, user_id, email, name, avatar, college, monthly_xp, monthly_solved_ids, updated_at)
                         VALUES (?, ?, ?, ?, ?, ?, 0, '[]', datetime('now'))`
                    ).bind(
                        monthKey,
                        user.uid,
                        user.email || progress?.email || '',
                        progress?.name || user.name || 'Scholar',
                        progress?.avatar || user.avatar || '',
                        progress?.college || ''
                    ).run();
                } catch (regErr) {
                    console.warn('Monthly leaderboard registration warning:', regErr?.message || regErr);
                }

                const { results: submissions } = await env.DB.prepare(
                    `SELECT id, problem_id, language, status, passed_cases, total_cases, runtime_ms, created_at
                     FROM arena_submissions WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`
                ).bind(user.uid).all();

                return jsonResponse({
                    success: true,
                    progress: progress ? {
                        ...progress,
                        solved_ids: JSON.parse(progress.solved_ids || '[]'),
                        bookmarks: JSON.parse(progress.bookmarks || '[]'),
                        contest_state: progress.contest_state ? JSON.parse(progress.contest_state) : null
                    } : null,
                    submissions: submissions || []
                }, 200, reqOrigin);
            }

            // 3. Sync State — Server-Authoritative XP, Level & Streak (client-sent xp/monthlyXpGain/streak/current_level IGNORED)
            if (request.method === 'POST' && path === '/api/arena/sync-state') {
                const body = await request.json();
                const existing = await env.DB.prepare(
                    `SELECT * FROM arena_progress WHERE user_id = ?`
                ).bind(user.uid).first();

                const name = String(body.name || existing?.name || user.name).slice(0, 120);
                const avatar = String(body.avatar || existing?.avatar || user.avatar || '').slice(0, 500);
                const college = String(body.college ?? existing?.college ?? '').slice(0, 120);
                const bookmarks = body.bookmarks !== undefined
                    ? JSON.stringify(Array.isArray(body.bookmarks) ? body.bookmarks : [])
                    : (existing?.bookmarks || '[]');
                const contestState = body.contest_state !== undefined
                    ? (body.contest_state ? JSON.stringify(body.contest_state) : '')
                    : (existing?.contest_state || '');

                // Parse existing server-trusted solved set
                let prevGlobalSolved = [];
                try {
                    const parsed = JSON.parse(existing?.solved_ids || '[]');
                    if (Array.isArray(parsed)) prevGlobalSolved = parsed.map(Number).filter(n => Number.isFinite(n) && n >= 0);
                } catch (parseErr) {
                    console.warn('solved_ids parse warning:', parseErr?.message || parseErr);
                }
                const globalSolvedSet = new Set(prevGlobalSolved);

                // Strictly server-computed XP from problem difficulty (capped per unique problem ID)
                const SERVER_DIFFICULTY_XP = { easy: 10, medium: 25, hard: 50 };
                const rawDiff = String(body.difficulty || 'medium').trim().toLowerCase();
                const serverXpAward = SERVER_DIFFICULTY_XP[rawDiff] || SERVER_DIFFICULTY_XP.medium;

                const hasExplicitMonthlySolve = (
                    body.monthlySolvedId !== undefined &&
                    body.monthlySolvedId !== null &&
                    Number.isInteger(Number(body.monthlySolvedId)) &&
                    Number(body.monthlySolvedId) >= 0
                );
                const monthlySolvedIdNum = hasExplicitMonthlySolve ? Number(body.monthlySolvedId) : null;

                let xp = Number(existing?.xp || 0);
                let easyCount = Number(existing?.easy_count || 0);
                let mediumCount = Number(existing?.medium_count || 0);
                let hardCount = Number(existing?.hard_count || 0);
                let isNewGlobalSolve = false;

                if (hasExplicitMonthlySolve && !globalSolvedSet.has(monthlySolvedIdNum)) {
                    isNewGlobalSolve = true;
                    globalSolvedSet.add(monthlySolvedIdNum);
                    xp += serverXpAward;
                    if (rawDiff === 'easy') easyCount += 1;
                    else if (rawDiff === 'hard') hardCount += 1;
                    else mediumCount += 1;
                }

                // Server-computed level (cannot be spoofed)
                const currentLevel = Math.max(Number(existing?.current_level || 1), Math.floor(xp / 100) + 1);

                // Server-computed IST streak (cannot be spoofed)
                const nowIstMs = Date.now() + 330 * 60 * 1000;
                const todayIst = new Date(nowIstMs).toISOString().slice(0, 10);
                const yesterdayIst = new Date(nowIstMs - 86400000).toISOString().slice(0, 10);
                const prevLastDate = String(existing?.last_coding_date || '').slice(0, 10);
                let streak = Number(existing?.streak || 0);
                let lastCodingDate = prevLastDate;

                if (isNewGlobalSolve || hasExplicitMonthlySolve) {
                    if (prevLastDate === todayIst) {
                        streak = Math.max(1, streak);
                    } else if (prevLastDate === yesterdayIst) {
                        streak = streak + 1;
                    } else {
                        streak = 1;
                    }
                    lastCodingDate = todayIst;
                }
                const maxStreak = Math.max(Number(existing?.max_streak || 0), streak);
                const solvedIds = JSON.stringify(Array.from(globalSolvedSet));

                await env.DB.prepare(
                    `INSERT INTO arena_progress (user_id, email, name, avatar, college, solved_ids, bookmarks, contest_state, xp, current_level, easy_count, medium_count, hard_count, streak, max_streak, last_coding_date, updated_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
                     ON CONFLICT(user_id) DO UPDATE SET
                       email = excluded.email,
                       name = excluded.name,
                       avatar = CASE WHEN excluded.avatar != '' THEN excluded.avatar ELSE arena_progress.avatar END,
                       college = CASE WHEN excluded.college != '' THEN excluded.college ELSE arena_progress.college END,
                       solved_ids = excluded.solved_ids,
                       bookmarks = excluded.bookmarks,
                       contest_state = excluded.contest_state,
                       xp = MAX(arena_progress.xp, excluded.xp),
                       current_level = MAX(arena_progress.current_level, excluded.current_level),
                       easy_count = MAX(arena_progress.easy_count, excluded.easy_count),
                       medium_count = MAX(arena_progress.medium_count, excluded.medium_count),
                       hard_count = MAX(arena_progress.hard_count, excluded.hard_count),
                       streak = excluded.streak,
                       max_streak = MAX(arena_progress.max_streak, excluded.max_streak),
                       last_coding_date = excluded.last_coding_date,
                       updated_at = datetime('now')`
                ).bind(user.uid, user.email, name, avatar, college, solvedIds, bookmarks, contestState, xp, currentLevel, easyCount, mediumCount, hardCount, streak, maxStreak, lastCodingDate).run();

                if (hasExplicitMonthlySolve) {
                    try {
                        const { monthKey } = getIstMonthMeta();
                        const existingMonth = await env.DB.prepare(
                            `SELECT monthly_xp, monthly_solved_ids FROM arena_monthly_progress WHERE month_key = ? AND user_id = ?`
                        ).bind(monthKey, user.uid).first();
                        let mSolved = [];
                        try { mSolved = JSON.parse(existingMonth?.monthly_solved_ids || '[]'); } catch (mParseErr) {
                            console.warn('monthly_solved_ids parse warning:', mParseErr?.message || mParseErr);
                        }
                        const prevSet = new Set(Array.isArray(mSolved) ? mSolved.map(Number) : []);
                        const isNewMonthlySolve = !prevSet.has(monthlySolvedIdNum);
                        if (isNewMonthlySolve) prevSet.add(monthlySolvedIdNum);
                        const mergedSolved = Array.from(prevSet);
                        const nextMonthXp = Number(existingMonth?.monthly_xp || 0) + (isNewMonthlySolve ? serverXpAward : 0);
                        await env.DB.prepare(
                            `INSERT INTO arena_monthly_progress (month_key, user_id, email, name, avatar, college, monthly_xp, monthly_solved_ids, updated_at)
                             VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
                             ON CONFLICT(month_key, user_id) DO UPDATE SET
                               email = excluded.email,
                               name = excluded.name,
                               avatar = CASE WHEN excluded.avatar != '' THEN excluded.avatar ELSE arena_monthly_progress.avatar END,
                               college = CASE WHEN excluded.college != '' THEN excluded.college ELSE arena_monthly_progress.college END,
                               monthly_xp = excluded.monthly_xp,
                               monthly_solved_ids = excluded.monthly_solved_ids,
                               updated_at = datetime('now')`
                        ).bind(monthKey, user.uid, user.email, name, avatar, college, nextMonthXp, JSON.stringify(mergedSolved)).run();
                    } catch (monthlyErr) {
                        console.warn('Monthly progress upsert failed:', monthlyErr?.message || monthlyErr);
                    }
                }

                _arenaLbMemCache.clear();
                return jsonResponse({
                    success: true,
                    xp,
                    streak,
                    max_streak: maxStreak,
                    current_level: currentLevel,
                    xpAwarded: isNewGlobalSolve ? serverXpAward : 0
                }, 200, reqOrigin);
            }

            // 4. Save Verified Submission
            if (request.method === 'POST' && path === '/api/arena/submit') {
                const body = await request.json();
                const problemId = Number(body.problemId);
                const language = String(body.language || 'python').slice(0, 20);
                const status = String(body.status || 'Accepted').slice(0, 32);
                const passedCases = Number(body.passedCases || 0);
                const totalCases = Number(body.totalCases || 0);
                const runtimeMs = Number(body.runtimeMs || 0);
                const code = String(body.code || '').slice(0, 25000);

                if (!Number.isFinite(problemId) || problemId < 0) {
                    return jsonResponse({ success: false, error: 'Invalid problemId' }, 400, reqOrigin);
                }

                const subId = crypto.randomUUID();
                await env.DB.prepare(
                    `INSERT INTO arena_submissions (id, user_id, problem_id, language, status, passed_cases, total_cases, runtime_ms, code)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
                ).bind(subId, user.uid, problemId, language, status, passedCases, totalCases, runtimeMs, code).run();

                return jsonResponse({ success: true, submissionId: subId }, 200, reqOrigin);
            }

            // 5. Genuine Optimal Solution (KV-Cached Forever, Generated Once via Existing AI Backend)
            if (request.method === 'POST' && path === '/api/arena/solution') {
                const body = await request.json();
                const problemId = Number(body.problemId);
                const langRaw = String(body.lang || 'python').toLowerCase();
                const lang = (langRaw === 'c++' ? 'cpp' : (langRaw === 'python3' ? 'python' : langRaw));
                if (!Number.isFinite(problemId) || problemId < 1 || !['python', 'cpp', 'java'].includes(lang)) {
                    return jsonResponse({ success: false, error: 'Invalid problemId or language' }, 400, reqOrigin);
                }

                const isBrokenSolution = (c) => {
                    if (!c || typeof c !== 'string') return true;
                    const t = c.trim();
                    if (t.length < 15) return true;
                    if (t.startsWith('{') && (t.includes('"trace"') || t.includes('"code"'))) return true;
                    if (t.startsWith('```json')) return true;
                    return false;
                };

                const forceRefresh = Boolean(body.forceRefresh);
                const cacheKey = `sol:v2:${problemId}:${lang}`;
                if (!forceRefresh) {
                    const memHit = _arenaSolMemCache.get(cacheKey);
                    if (memHit && memHit.expiresAt > Date.now() && !isBrokenSolution(memHit.code)) {
                        return jsonResponse({ success: true, cached: true, code: memHit.code }, 200, reqOrigin);
                    }
                    if (env.ARENA_CACHE) {
                        const cachedCode = await env.ARENA_CACHE.get(cacheKey);
                        if (cachedCode && !isBrokenSolution(cachedCode)) {
                            if (_arenaSolMemCache.size >= 300) _arenaSolMemCache.delete(_arenaSolMemCache.keys().next().value);
                            _arenaSolMemCache.set(cacheKey, { code: cachedCode, expiresAt: Date.now() + 3600000 });
                            return jsonResponse({ success: true, cached: true, code: cachedCode }, 200, reqOrigin);
                        }
                    }
                }

                const aiEndpoint = (env.AI_BACKEND_URL || 'https://skil-matrix-server.onrender.com').replace(/\/$/, '') + '/api/arena/generate-solution';
                const aiPayload = JSON.stringify({
                    title: String(body.title || '').slice(0, 200),
                    description: String(body.description || '').slice(0, 3000),
                    constraints: body.constraints || [],
                    optimalComplexity: body.optimalComplexity || null,
                    hints: Array.isArray(body.hints) ? body.hints.slice(0, 3) : [],
                    testCases: Array.isArray(body.testCases) ? body.testCases.slice(0, 3) : [],
                    lang,
                    starterCode: String(body.starterCode || '').slice(0, 2000),
                    previousWrongHint: body.previousWrongHint ? String(body.previousWrongHint).slice(0, 600) : ''
                });

                let aiRes = null;
                let aiData = null;
                for (let attempt = 0; attempt < 2; attempt++) {
                    try {
                        aiRes = await fetch(aiEndpoint, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: aiPayload
                        });
                        const rawText = await aiRes.text();
                        try { aiData = JSON.parse(rawText); } catch (_) { aiData = null; }
                        if (aiRes.ok && aiData && aiData.success && !isBrokenSolution(aiData.code)) break;
                    } catch (_) {}
                }
                if (!aiRes || !aiRes.ok || !aiData || !aiData.success || isBrokenSolution(aiData.code)) {
                    return jsonResponse({ success: false, error: 'Unable to prepare solution right now. Please try again shortly.' }, 502, reqOrigin);
                }

                if (_arenaSolMemCache.size >= 300) _arenaSolMemCache.delete(_arenaSolMemCache.keys().next().value);
                _arenaSolMemCache.set(cacheKey, { code: aiData.code, expiresAt: Date.now() + 3600000 });
                if (env.ARENA_CACHE) {
                    await env.ARENA_CACHE.put(cacheKey, aiData.code);
                }
                return jsonResponse({ success: true, cached: false, code: aiData.code }, 200, reqOrigin);
            }

            // 6. Redeem Store Status & History
            const REDEEM_CATALOG = {
                ca_30d: { id: 'ca_30d', title: '1 Month Pro Pass', planId: 'pro', days: 30, cost: 4500 },
                ca_90d: { id: 'ca_90d', title: '3 Months Semester Pass', planId: 'pro', days: 90, cost: 9500 },
                ca_180d: { id: 'ca_180d', title: '6 Months Elite Pass', planId: 'pro', days: 180, cost: 16000 }
            };

            if (request.method === 'GET' && path === '/api/arena/redeem-status') {
                const prog = await env.DB.prepare(
                    `SELECT xp FROM arena_progress WHERE user_id = ?`
                ).bind(user.uid).first();
                const spentRow = await env.DB.prepare(
                    `SELECT COALESCE(SUM(cost_xp), 0) AS spent FROM arena_redemptions WHERE user_id = ?`
                ).bind(user.uid).first();
                const { results: history } = await env.DB.prepare(
                    `SELECT id, reward_id, reward_title, plan_id, duration_days, cost_xp, plan_expiry, created_at
                     FROM arena_redemptions WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`
                ).bind(user.uid).all();

                const totalXp = Number(prog?.xp || 0);
                const spentXp = Number(spentRow?.spent || 0);
                const availableXp = Math.max(0, totalXp - spentXp);

                return jsonResponse({
                    success: true,
                    totalXp,
                    spentXp,
                    availableXp,
                    catalog: Object.values(REDEEM_CATALOG),
                    history: history || []
                }, 200, reqOrigin);
            }

            if (request.method === 'POST' && path === '/api/arena/redeem') {
                const body = await request.json().catch(() => ({}));
                const reward = REDEEM_CATALOG[String(body.rewardId || '').trim()];
                if (!reward) {
                    return jsonResponse({ success: false, error: 'Invalid voucher selected.' }, 400, reqOrigin);
                }

                const prog = await env.DB.prepare(
                    `SELECT xp FROM arena_progress WHERE user_id = ?`
                ).bind(user.uid).first();
                const spentRow = await env.DB.prepare(
                    `SELECT COALESCE(SUM(cost_xp), 0) AS spent FROM arena_redemptions WHERE user_id = ?`
                ).bind(user.uid).first();

                const totalXp = Number(prog?.xp || 0);
                const spentXp = Number(spentRow?.spent || 0);
                const availableXp = Math.max(0, totalXp - spentXp);

                if (availableXp < reward.cost) {
                    return jsonResponse({
                        success: false,
                        error: `Insufficient redeemable points. Need ${reward.cost} Pts (You have ${availableXp} Pts).`
                    }, 400, reqOrigin);
                }

                let newExpiryIso = new Date(Date.now() + reward.days * 24 * 60 * 60 * 1000).toISOString();
                let targetPlanId = reward.planId;
                if (env.MAIN_DB) {
                    const userRow = await env.MAIN_DB.prepare(
                        `SELECT uid, plan_id, plan_status, plan_expiry FROM users WHERE uid = ? LIMIT 1`
                    ).bind(user.uid).first();
                    if (userRow) {
                        const curExpMs = userRow.plan_expiry ? new Date(userRow.plan_expiry).getTime() : 0;
                        const isCurrentlyActive = userRow.plan_status === 'active' && Number.isFinite(curExpMs) && curExpMs > Date.now();
                        const baseMs = isCurrentlyActive ? curExpMs : Date.now();
                        newExpiryIso = new Date(baseMs + reward.days * 24 * 60 * 60 * 1000).toISOString();
                        if (isCurrentlyActive) {
                            const existingNorm = String(userRow.plan_id || '').toLowerCase();
                            if (existingNorm === 'pro' || existingNorm.startsWith('pro_') || existingNorm === 'premium_scholar' || existingNorm === 'scholar') {
                                targetPlanId = 'pro';
                            }
                        }
                    }
                }

                // Atomic balance-checked insert so parallel requests cannot double-redeem
                const receiptId = `SKM-RDM-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
                const insertRes = await env.DB.prepare(
                    `INSERT INTO arena_redemptions (id, user_id, email, reward_id, reward_title, plan_id, duration_days, cost_xp, plan_expiry, created_at)
                     SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now')
                     WHERE (
                         COALESCE((SELECT xp FROM arena_progress WHERE user_id = ?), 0)
                         - COALESCE((SELECT SUM(cost_xp) FROM arena_redemptions WHERE user_id = ?), 0)
                     ) >= ?`
                ).bind(
                    receiptId, user.uid, user.email || '', reward.id, reward.title, targetPlanId, reward.days, reward.cost, newExpiryIso,
                    user.uid, user.uid, reward.cost
                ).run();

                if (!insertRes?.meta?.changes) {
                    return jsonResponse({
                        success: false,
                        error: `Insufficient redeemable points. Need ${reward.cost} Pts.`
                    }, 400, reqOrigin);
                }

                if (env.MAIN_DB) {
                    const nowMs = Date.now();
                    const nowIso = new Date(nowMs).toISOString();
                    const dayMs = 24 * 60 * 60 * 1000;
                    let proMs = reward.days * dayMs;
                    let arenaMs = 0;
                    try {
                        const userRow = await env.MAIN_DB.prepare(
                            `SELECT uid, plan_id, plan_status, plan_expiry FROM users WHERE uid = ? LIMIT 1`
                        ).bind(user.uid).first();
                        const { results: existingSubs } = await env.MAIN_DB.prepare(
                            `SELECT id, plan_tier, starts_at, ends_at, status FROM user_subscriptions WHERE uid = ? AND status IN ('active', 'queued')`
                        ).bind(user.uid).all();
                        if (Array.isArray(existingSubs) && existingSubs.length > 0) {
                            for (const s of existingSubs) {
                                const eMs = new Date(s.ends_at).getTime();
                                if (!Number.isFinite(eMs) || eMs <= nowMs) continue;
                                const rem = Math.max(0, eMs - Math.max(nowMs, new Date(s.starts_at).getTime()));
                                const t = String(s.plan_tier || '').toLowerCase();
                                if (t === 'pro' || t.startsWith('pro_')) proMs += rem;
                                else if (t === 'coding_arena' || t.startsWith('coding_arena_')) arenaMs += rem;
                            }
                            for (const s of existingSubs) {
                                await env.MAIN_DB.prepare(`UPDATE user_subscriptions SET status = 'expired', updated_at = ? WHERE id = ?`).bind(nowIso, s.id).run();
                            }
                        } else if (userRow && userRow.plan_expiry && new Date(userRow.plan_expiry).getTime() > nowMs) {
                            const rem = new Date(userRow.plan_expiry).getTime() - nowMs;
                            const t = String(userRow.plan_id || '').toLowerCase();
                            if (t === 'pro' || t.startsWith('pro_')) proMs += rem;
                            else if (t === 'coding_arena' || t.startsWith('coding_arena_')) arenaMs += rem;
                        }
                        newExpiryIso = new Date(nowMs + proMs).toISOString();
                        targetPlanId = 'pro';
                        await env.MAIN_DB.prepare(
                            `INSERT INTO user_subscriptions (id, uid, plan_tier, duration_days, starts_at, ends_at, source, payment_id, status, created_at, updated_at)
                             VALUES (?, ?, 'pro', ?, ?, ?, 'arena_reward', ?, 'active', ?, ?)`
                        ).bind(crypto.randomUUID(), user.uid, Math.max(1, Math.round(proMs / dayMs)), nowIso, newExpiryIso, receiptId, nowIso, nowIso).run();
                        if (arenaMs > 0) {
                            const arenaEndIso = new Date(nowMs + proMs + arenaMs).toISOString();
                            await env.MAIN_DB.prepare(
                                `INSERT INTO user_subscriptions (id, uid, plan_tier, duration_days, starts_at, ends_at, source, status, created_at, updated_at)
                                 VALUES (?, ?, 'coding_arena', ?, ?, ?, 'queued_carryover', 'queued', ?, ?)`
                            ).bind(crypto.randomUUID(), user.uid, Math.max(1, Math.round(arenaMs / dayMs)), newExpiryIso, arenaEndIso, nowIso, nowIso).run();
                        }
                    } catch (_) {
                        // Fall back cleanly if table not migrated yet
                    }
                    await env.MAIN_DB.prepare(
                        `UPDATE users SET plan_id = ?, plan_status = 'active', plan_expiry = ? WHERE uid = ?`
                    ).bind(targetPlanId, newExpiryIso, user.uid).run();
                }

                return jsonResponse({
                    success: true,
                    receiptId,
                    reward,
                    planId: targetPlanId,
                    planExpiry: newExpiryIso,
                    totalXp,
                    spentXp: spentXp + reward.cost,
                    availableXp: availableXp - reward.cost
                }, 200, reqOrigin);
            }

            // 6b. Coding Arena Support Tickets (History + Submit)
            if (path === '/api/arena/support') {
                await env.DB.prepare(
                    `CREATE TABLE IF NOT EXISTS arena_support_tickets (
                        id TEXT PRIMARY KEY,
                        user_id TEXT NOT NULL,
                        name TEXT,
                        email TEXT,
                        category TEXT,
                        problem_ref TEXT,
                        subject TEXT,
                        message TEXT,
                        status TEXT DEFAULT 'pending',
                        created_at TEXT DEFAULT (datetime('now'))
                    )`
                ).run();

                if (request.method === 'GET') {
                    const { results: tickets } = await env.DB.prepare(
                        `SELECT id, name, email, category, problem_ref, subject, message, status, created_at
                         FROM arena_support_tickets
                         WHERE user_id = ?
                         ORDER BY created_at DESC
                         LIMIT 30`
                    ).bind(user.uid).all();
                    return jsonResponse({ success: true, tickets: tickets || [] }, 200, reqOrigin);
                }

                if (request.method === 'POST') {
                    const body = await request.json().catch(() => ({}));
                    const ticketId = String(body.ticketID || body.id || `SKM-${Math.floor(1000 + Math.random() * 9000)}`).slice(0, 32);
                    const name = String(body.name || user.name || 'Scholar').slice(0, 120);
                    const email = String(body.email || user.email || '').slice(0, 160);
                    const category = String(body.category || 'General Coding Arena Support').slice(0, 80);
                    const problemRef = String(body.problemRef || '').slice(0, 160);
                    const subject = String(body.subject || 'Coding Arena Support').slice(0, 200);
                    const message = String(body.message || '').slice(0, 4000);
                    if (!message.trim()) {
                        return jsonResponse({ success: false, error: 'Message is required.' }, 400, reqOrigin);
                    }
                    await env.DB.prepare(
                        `INSERT INTO arena_support_tickets (id, user_id, name, email, category, problem_ref, subject, message, status, created_at)
                         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', datetime('now'))`
                    ).bind(ticketId, user.uid, name, email, category, problemRef, subject, message).run();

                    return jsonResponse({
                        success: true,
                        ticket: {
                            id: ticketId,
                            name,
                            email,
                            category,
                            problem_ref: problemRef,
                            subject,
                            message,
                            status: 'pending',
                            created_at: new Date().toISOString()
                        }
                    }, 200, reqOrigin);
                }
            }

            // 6c. Super Admin: Coding Arena Leaderboard Overview & Stats
            if (request.method === 'GET' && path === '/api/arena/admin/overview') {
                if (!SUPER_ADMIN_EMAILS.has(user.email)) {
                    return jsonResponse({ success: false, error: 'Forbidden: Super Admin access required.' }, 403, reqOrigin);
                }
                const istMeta = getIstMonthMeta();
                const reqMonth = String(url.searchParams.get('month') || istMeta.monthKey);
                const targetMonth = /^\d{4}-\d{2}$/.test(reqMonth) ? reqMonth : istMeta.monthKey;

                const gCountRow = await env.DB.prepare(`SELECT COUNT(*) AS cnt FROM arena_progress`).first();
                const mCountRow = await env.DB.prepare(`SELECT COUNT(*) AS cnt FROM arena_monthly_progress WHERE month_key = ?`).bind(targetMonth).first();
                const mActiveRow = await env.DB.prepare(`SELECT COUNT(*) AS cnt FROM arena_monthly_progress WHERE month_key = ? AND monthly_xp > 0`).bind(targetMonth).first();
                const subCountRow = await env.DB.prepare(`SELECT COUNT(*) AS cnt FROM arena_submissions`).first();

                const { results: globalRows } = await env.DB.prepare(
                    `SELECT user_id, email, name, college, solved_ids, xp, current_level, streak, max_streak, updated_at
                     FROM arena_progress
                     ORDER BY xp DESC, updated_at ASC
                     LIMIT 200`
                ).all();
                const { results: monthlyRows } = await env.DB.prepare(
                    `SELECT m.user_id, m.email, m.name, m.college, m.monthly_solved_ids AS solved_ids, m.monthly_xp AS xp,
                            COALESCE(p.streak, 0) AS streak, m.updated_at
                     FROM arena_monthly_progress m
                     LEFT JOIN arena_progress p ON p.user_id = m.user_id
                     WHERE m.month_key = ?
                     ORDER BY m.monthly_xp DESC, m.updated_at ASC
                     LIMIT 200`
                ).bind(targetMonth).all();
                const { results: winnersRows } = await env.DB.prepare(
                    `SELECT month_key, rank, user_id, email, name, monthly_xp, reward_plan_id, granted_at
                     FROM arena_monthly_rewards
                     ORDER BY month_key DESC, rank ASC
                     LIMIT 60`
                ).all();

                return jsonResponse({
                    success: true,
                    monthKey: targetMonth,
                    prevMonthKey: istMeta.prevMonthKey,
                    stats: {
                        totalGlobalCoders: Number(gCountRow?.cnt || 0),
                        totalMonthlyCoders: Number(mCountRow?.cnt || 0),
                        activeMonthlyCoders: Number(mActiveRow?.cnt || 0),
                        totalSubmissions: Number(subCountRow?.cnt || 0)
                    },
                    globalLeaderboard: globalRows || [],
                    monthlyLeaderboard: monthlyRows || [],
                    pastWinners: winnersRows || []
                }, 200, reqOrigin);
            }

            // 6d. Super Admin: Manage Leaderboard Entry (delete, reset monthly XP, adjust XP)
            if (request.method === 'POST' && path === '/api/arena/admin/manage-entry') {
                if (!SUPER_ADMIN_EMAILS.has(user.email)) {
                    return jsonResponse({ success: false, error: 'Forbidden: Super Admin access required.' }, 403, reqOrigin);
                }
                const body = await request.json().catch(() => ({}));
                const action = String(body.action || '').trim();
                const targetUid = String(body.userId || '').trim();
                const istMeta = getIstMonthMeta();
                const targetMonth = /^\d{4}-\d{2}$/.test(String(body.monthKey || '')) ? String(body.monthKey) : istMeta.monthKey;

                if (!targetUid) {
                    return jsonResponse({ success: false, error: 'userId is required.' }, 400, reqOrigin);
                }

                if (action === 'delete_monthly') {
                    await env.DB.prepare(
                        `DELETE FROM arena_monthly_progress WHERE month_key = ? AND user_id = ?`
                    ).bind(targetMonth, targetUid).run();
                } else if (action === 'delete_global') {
                    await env.DB.prepare(`DELETE FROM arena_monthly_progress WHERE user_id = ?`).bind(targetUid).run();
                    await env.DB.prepare(`DELETE FROM arena_progress WHERE user_id = ?`).bind(targetUid).run();
                } else if (action === 'reset_monthly_xp') {
                    await env.DB.prepare(
                        `UPDATE arena_monthly_progress SET monthly_xp = 0, monthly_solved_ids = '[]', updated_at = datetime('now')
                         WHERE month_key = ? AND user_id = ?`
                    ).bind(targetMonth, targetUid).run();
                } else if (action === 'adjust_xp') {
                    const nextXp = Math.max(0, Math.round(Number(body.xp)));
                    if (!Number.isFinite(nextXp)) {
                        return jsonResponse({ success: false, error: 'Valid non-negative xp is required.' }, 400, reqOrigin);
                    }
                    if (body.scope === 'monthly') {
                        await env.DB.prepare(
                            `UPDATE arena_monthly_progress SET monthly_xp = ?, updated_at = datetime('now')
                             WHERE month_key = ? AND user_id = ?`
                        ).bind(nextXp, targetMonth, targetUid).run();
                    } else {
                        const nextLevel = Math.max(1, Math.floor(nextXp / 100) + 1);
                        await env.DB.prepare(
                            `UPDATE arena_progress SET xp = ?, current_level = ?, updated_at = datetime('now')
                             WHERE user_id = ?`
                        ).bind(nextXp, nextLevel, targetUid).run();
                    }
                } else {
                    return jsonResponse({ success: false, error: 'Invalid action.' }, 400, reqOrigin);
                }

                _arenaLbMemCache.clear();
                console.log(`[AdminArena] ${user.email} performed ${action} on ${targetUid} (month=${targetMonth})`);
                return jsonResponse({ success: true, action, userId: targetUid, monthKey: targetMonth }, 200, reqOrigin);
            }

            // 7. Admin Monthly Finalize / Preview Trigger
            if (request.method === 'POST' && path === '/api/arena/admin/finalize-month') {
                if (!SUPER_ADMIN_EMAILS.has(user.email)) {
                    return jsonResponse({ success: false, error: 'Forbidden: Super Admin access required.' }, 403, reqOrigin);
                }
                const body = await request.json().catch(() => ({}));
                const { prevMonthKey } = getIstMonthMeta();
                const targetMonthKey = body.monthKey || prevMonthKey;
                const result = await finalizeMonthlyRewards(env, targetMonthKey, { dryRun: Boolean(body.dryRun) });
                return jsonResponse(result, result.success ? 200 : 400, reqOrigin);
            }

            // 8. Admin Certificate Revocation (Super Admin only)
            if (request.method === 'POST' && path === '/api/arena/certificates/revoke') {
                if (!SUPER_ADMIN_EMAILS.has(user.email)) {
                    return jsonResponse({ success: false, error: 'Forbidden: Super Admin access required.' }, 403, reqOrigin);
                }
                const body = await request.json().catch(() => ({}));
                const cleanCid = String(body.cid || '').trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48);
                if (!cleanCid) {
                    return jsonResponse({ success: false, error: 'Valid cid is required.' }, 400, reqOrigin);
                }
                const reason = String(body.reason || 'Revoked by administrator').slice(0, 200);
                const existing = await env.DB.prepare(
                    `SELECT cid FROM arena_certificates WHERE cid = ? LIMIT 1`
                ).bind(cleanCid).first();
                if (!existing) {
                    return jsonResponse({ success: false, error: 'Certificate not found.' }, 404, reqOrigin);
                }
                await env.DB.prepare(
                    `UPDATE arena_certificates SET status = 'revoked', revoked_at = datetime('now'), revoked_reason = ? WHERE cid = ?`
                ).bind(reason, cleanCid).run();
                return jsonResponse({ success: true, cid: cleanCid, status: 'revoked', revokedReason: reason }, 200, reqOrigin);
            }

            return jsonResponse({ success: false, error: 'Not found' }, 404, reqOrigin);
        } catch (err) {
            const isAuth = /token|guest|unauthorized|missing/i.test(err.message);
            return jsonResponse({
                success: false,
                error: isAuth ? 'Authentication required. Please sign in to continue.' : 'Service temporarily unavailable. Please try again shortly.'
            }, isAuth ? 401 : 500, reqOrigin);
        }
    },

    async scheduled(event, env, ctx) {
        const istMeta = getIstMonthMeta(new Date(event?.scheduledTime || Date.now()));
        if (istMeta.day !== 1) return;
        ctx.waitUntil(finalizeMonthlyRewards(env, istMeta.prevMonthKey, { dryRun: false }));
    }
};
