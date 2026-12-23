/**
 * SKiL MATRiX Coding Arena — Cloudflare Worker (D1 + KV + Firebase JWT Auth)
 * Replaces 100% of Coding Arena Supabase queries.
 */
const FIREBASE_JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let cachedJwks = null;
let cachedJwksAt = 0;
let _arenaLbMemCache = null;
const _arenaSolMemCache = new Map();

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
            // 1. Public Cached Leaderboard (60s In-Isolate Memory Cache — zero KV write quota usage)
            if (request.method === 'GET' && path === '/api/arena/leaderboard') {
                if (_arenaLbMemCache && _arenaLbMemCache.expiresAt > Date.now()) {
                    return jsonResponse({ success: true, cached: true, leaderboard: _arenaLbMemCache.data }, 200, reqOrigin);
                }
                const { results } = await env.DB.prepare(
                    `SELECT user_id, name, avatar, college, solved_ids, xp, current_level, streak
                     FROM arena_progress
                     ORDER BY xp DESC, updated_at ASC
                     LIMIT 200`
                ).all();
                _arenaLbMemCache = { data: results || [], expiresAt: Date.now() + 60000 };
                return jsonResponse({ success: true, cached: false, leaderboard: results || [] }, 200, reqOrigin);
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

            // 3. Sync State (bookmarks, contest_state, streak, xp, solved_ids)
            if (request.method === 'POST' && path === '/api/arena/sync-state') {
                const body = await request.json();
                const existing = await env.DB.prepare(
                    `SELECT * FROM arena_progress WHERE user_id = ?`
                ).bind(user.uid).first();

                const name = String(body.name || existing?.name || user.name).slice(0, 120);
                const avatar = String(body.avatar || existing?.avatar || user.avatar || '').slice(0, 500);
                const college = String(body.college ?? existing?.college ?? '').slice(0, 120);
                const solvedIds = body.solved_ids !== undefined
                    ? JSON.stringify(Array.isArray(body.solved_ids) ? body.solved_ids : [])
                    : (existing?.solved_ids || '[]');
                const bookmarks = body.bookmarks !== undefined
                    ? JSON.stringify(Array.isArray(body.bookmarks) ? body.bookmarks : [])
                    : (existing?.bookmarks || '[]');
                const contestState = body.contest_state !== undefined
                    ? (body.contest_state ? JSON.stringify(body.contest_state) : '')
                    : (existing?.contest_state || '');

                const baseExistingXp = Math.max(existing?.xp || 0, typeof body.minXp === 'number' ? Math.max(0, body.minXp) : 0);
                let xp = baseExistingXp;
                if (typeof body.xp === 'number') xp = Math.max(baseExistingXp, body.xp);
                else if (typeof body.addXp === 'number') xp = Math.max(0, baseExistingXp + body.addXp);

                const currentLevel = Math.max(
                    existing?.current_level || 1,
                    typeof body.current_level === 'number' ? body.current_level : 1
                );
                const streak = typeof body.streak === 'number' ? body.streak : (existing?.streak || 0);
                const maxStreak = typeof body.max_streak === 'number' ? Math.max(body.max_streak, existing?.max_streak || 0) : (existing?.max_streak || 0);
                const lastCodingDate = body.last_coding_date !== undefined ? String(body.last_coding_date) : (existing?.last_coding_date || '');
                const easyCount = typeof body.easy_count === 'number' ? Math.max(existing?.easy_count || 0, body.easy_count) : (existing?.easy_count || 0);
                const mediumCount = typeof body.medium_count === 'number' ? Math.max(existing?.medium_count || 0, body.medium_count) : (existing?.medium_count || 0);
                const hardCount = typeof body.hard_count === 'number' ? Math.max(existing?.hard_count || 0, body.hard_count) : (existing?.hard_count || 0);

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
                       max_streak = excluded.max_streak,
                       last_coding_date = excluded.last_coding_date,
                       updated_at = datetime('now')`
                ).bind(user.uid, user.email, name, avatar, college, solvedIds, bookmarks, contestState, xp, currentLevel, easyCount, mediumCount, hardCount, streak, maxStreak, lastCodingDate).run();

                _arenaLbMemCache = null;
                return jsonResponse({ success: true, xp, streak, current_level: currentLevel }, 200, reqOrigin);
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

            return jsonResponse({ success: false, error: 'Not found' }, 404, reqOrigin);
        } catch (err) {
            const isAuth = /token|guest|unauthorized|missing/i.test(err.message);
            return jsonResponse({
                success: false,
                error: isAuth ? 'Authentication required. Please sign in to continue.' : 'Service temporarily unavailable. Please try again shortly.'
            }, isAuth ? 401 : 500, reqOrigin);
        }
    }
};
