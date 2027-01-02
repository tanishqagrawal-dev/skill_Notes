/**
 * SKiL MATRiX Main Platform — Cloudflare Worker (D1 + KV + R2 + Firebase JWT Auth)
 * Phase 2: Replaces Supabase REST/RPC/Storage with zero URL/key leaks.
 */

const FIREBASE_JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let cachedJwks = null;
let cachedJwksAt = 0;

const ALLOWED_ORIGINS = [
  'https://skilmatrix.site',
  'https://www.skilmatrix.site',
  'https://skil-matrix-server.onrender.com',
  'http://localhost:3000',
  'http://localhost:3005',
  'http://localhost:5000',
  'http://localhost:5500',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:3005',
  'http://127.0.0.1:5500'
];

const SUPER_ADMIN_EMAILS = new Set([
  'tanishqagrawal1103@gmail.com',
  'skilmatrix3@gmail.com'
]);

const PUBLIC_READ_TABLES = new Set([
  'colleges',
  'academic_streams',
  'academic_branches',
  'college_subjects',
  'exam_timetable',
  'global_stream_templates',
  'global_branch_templates',
  'pricing_config',
  'student_reviews',
  'dashboard_stats',
  'approved_notes',
  'notes',
  'users',
  'generated_papers'
]);

const CACHEABLE_CATALOG_TABLES = new Set([
  'college_subjects',
  'approved_notes'
]);

const _catalogMemCache = new Map();
const _catalogVersions = new Map();
const _userPlanMemCache = new Map();
const _pricingMemCache = new Map();

async function getCachedPricingConfig(env) {
  const mem = _memGet(_pricingMemCache, 'pricing_config_v1');
  if (mem) return mem;
  const row = await env.DB.prepare('SELECT id, plans, coupons FROM pricing_config WHERE id = 1 LIMIT 1').first();
  const fullPayload = {
    plans: row?.plans ? safeJsonParse(row.plans, {}) : {},
    coupons: row?.coupons ? safeJsonParse(row.coupons, {}) : {}
  };
  _memSet(_pricingMemCache, 'pricing_config_v1', fullPayload, 60000);
  return fullPayload;
}

function _memGet(map, key) {
  const entry = map.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    map.delete(key);
    return null;
  }
  return entry.value;
}

function _memSet(map, key, value, ttlMs, maxEntries = 250) {
  if (map.size >= maxEntries) {
    const firstKey = map.keys().next().value;
    if (firstKey !== undefined) map.delete(firstKey);
  }
  map.set(key, { value, expiresAt: Date.now() + ttlMs });
}

async function buildCatalogCacheKey(env, tableKey, queryObj) {
  const ver = _catalogVersions.get(tableKey) || '1';
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(JSON.stringify(queryObj))
  );
  const hashHex = Array.from(new Uint8Array(digest)).slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
  return `cat:${tableKey}:v${ver}:${hashHex}`;
}

async function invalidateCatalogCache(env, table) {
  const targets = table === 'notes' ? ['notes', 'approved_notes'] : [table];
  const nextVer = String(Date.now());
  for (const t of targets) {
    _catalogVersions.set(t, nextVer);
  }
}

const localRateMap = new Map();

async function checkRateLimit(request, env, bucket, maxPerMinute) {
  if (isInternalCall(request, env)) return { allowed: true };
  const ip = request.headers.get('CF-Connecting-IP') || 'anon';
  const minuteSlot = Math.floor(Date.now() / 60000);
  const key = `${bucket}:${ip}:${minuteSlot}`;
  const current = localRateMap.get(key) || 0;
  if (current >= maxPerMinute) return { allowed: false };
  localRateMap.set(key, current + 1);
  if (localRateMap.size > 2000) {
    const prefix = `:${minuteSlot}`;
    for (const k of localRateMap.keys()) {
      if (!k.endsWith(prefix)) localRateMap.delete(k);
    }
  }
  return { allowed: true };
}

const ADMIN_WRITE_TABLES = new Set([
  'colleges',
  'academic_streams',
  'academic_branches',
  'college_subjects',
  'exam_timetable',
  'global_stream_templates',
  'global_branch_templates',
  'pricing_config',
  'co_admins',
  'dashboard_stats'
]);

const SUPER_ADMIN_ONLY_WRITE_TABLES = new Set([
  'colleges',
  'academic_streams',
  'academic_branches',
  'global_stream_templates',
  'global_branch_templates',
  'pricing_config',
  'user_subscriptions',
  'co_admins',
  'dashboard_stats'
]);

// Safe column whitelists (prevents SQL injection on dynamic queries)
const TABLE_COLUMNS = {
  users: new Set([
    'uid', 'email', 'full_name', 'avatar_key', 'avatar_url', 'college_id', 'college_name',
    'stream_id', 'stream_name', 'branch_id', 'branch_name', 'semester', 'xp', 'streak',
    'uploads', 'focusminutes', 'referral_count', 'referral_points', 'coding_xp', 'coding_streak',
    'referral_code', 'role', 'plan_id', 'plan_status', 'plan_expiry', 'ai_coach_count',
    'ai_coach_last_reset', 'model_papers_count', 'model_papers_last_reset',
    'ai_summary_count', 'ai_summary_last_reset', 'created_at', 'updated_at'
  ]),
  user_subscriptions: new Set([
    'id', 'uid', 'plan_tier', 'duration_days', 'starts_at', 'ends_at',
    'source', 'payment_id', 'coupon_code', 'status', 'created_at', 'updated_at'
  ]),
  notes: new Set([
    'id', 'status', 'title', 'type', 'description', 'subject_id', 'subject_name', 'college_id',
    'stream_id', 'stream_key', 'branch_id', 'semester', 'unit', 'uploader_uid',
    'uploader_name', 'uploader_email', 'r2_key', 'legacy_file_url', 'file_size',
    'allow_download', 'views', 'downloads', 'likes', 'created_at', 'updated_at'
  ]),
  payment_logs: new Set([
    'id', 'firebase_uid', 'user_name', 'user_email', 'razorpay_order_id',
    'razorpay_payment_id', 'plan_id', 'amount_paid', 'status', 'created_at'
  ]),
  pricing_config: new Set(['id', 'plans', 'coupons']),
  co_admins: new Set([
    'id', 'email', 'college_id', 'college_name', 'branch_id', 'branch_name',
    'academic_branch_id', 'academic_stream_id', 'assigned_by', 'created_at'
  ]),
  referral_visits: new Set(['id', 'referral_code', 'referrer_uid', 'visitor_id', 'visitor_email', 'converted', 'created_at']),
  colleges: new Set(['id', 'name', 'logo', 'status', 'is_active', 'sort_order', 'version', 'created_at', 'updated_at']),
  academic_streams: new Set(['id', 'college_id', 'stream_key', 'name', 'icon', 'sort_order', 'is_active', 'version', 'created_at', 'updated_at']),
  academic_branches: new Set(['id', 'stream_id', 'college_id', 'branch_key', 'name', 'icon', 'sort_order', 'total_semesters', 'is_active', 'version', 'created_at', 'updated_at']),
  college_subjects: new Set([
    'id', 'college_id', 'stream_key', 'branch_id', 'semester', 'subject_name',
    'subject_code', 'description', 'syllabus', 'created_by', 'icon',
    'academic_stream_id', 'academic_branch_id', 'credits', 'created_at'
  ]),
  exam_timetable: new Set(['id', 'college', 'branch', 'semester', 'subject', 'exam_date', 'created_at']),
  global_stream_templates: new Set(['id', 'stream_key', 'name', 'icon', 'sort_order', 'is_active', 'version', 'created_at', 'updated_at']),
  global_branch_templates: new Set(['id', 'stream_template_id', 'branch_key', 'name', 'icon', 'sort_order', 'is_active', 'version', 'created_at', 'updated_at']),
  student_reviews: new Set(['id', 'name', 'photo', 'email', 'branch', 'rating', 'review', 'likes', 'verified', 'created_at']),
  dashboard_stats: new Set(['id', 'students', 'views', 'downloads', 'resources', 'updated_at']),
  generated_papers: new Set(['id', 'subject_id', 'subject_name', 'exam_type', 'content', 'generated_by', 'created_at']),
  ai_outputs: new Set(['id', 'user_uid', 'type', 'subject', 'content', 'created_at']),
  note_bookmarks: new Set(['id', 'user_uid', 'note_id', 'title', 'url', 'subject', 'semester', 'created_at']),
  note_reports: new Set(['id', 'note_id', 'reported_by', 'reason', 'status', 'created_at'])
};

function corsHeaders(requestOrigin = '', extra = {}) {
  const allowed =
    ALLOWED_ORIGINS.includes(requestOrigin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(requestOrigin)
      ? requestOrigin
      : 'https://skilmatrix.site';
  return {
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Internal-Secret',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Vary': 'Origin',
    ...extra
  };
}

async function getPdfHmacKey(secretStr) {
  const raw = new TextEncoder().encode(String(secretStr || 'skm-pdf-guard-v1'));
  return crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

async function signPdfToken(noteId, secretStr, ttlSeconds = 900) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${noteId}:${exp}`;
  const key = await getPdfHmacKey(secretStr);
  const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  const sigHex = Array.from(new Uint8Array(sigBuf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${exp}.${sigHex}`;
}

async function verifyPdfToken(noteId, token, secretStr) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return false;
  const [expStr, sigHex] = token.split('.');
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  if (!sigHex || sigHex.length !== 64 || !/^[0-9a-f]+$/i.test(sigHex)) return false;
  const payload = `${noteId}:${exp}`;
  const key = await getPdfHmacKey(secretStr);
  const sigBytes = new Uint8Array(sigHex.match(/.{2}/g).map((h) => parseInt(h, 16)));
  return crypto.subtle.verify('HMAC', key, sigBytes, new TextEncoder().encode(payload));
}

function isAllowedViewerOrigin(request) {
  const origin = request.headers.get('Origin') || '';
  const referer = request.headers.get('Referer') || '';
  const check = (val) => {
    if (!val) return false;
    try {
      const u = new URL(val);
      return (
        u.hostname === 'skilmatrix.site' ||
        u.hostname === 'www.skilmatrix.site' ||
        u.hostname === 'docs.google.com' ||
        u.hostname === 'view.officeapps.live.com' ||
        u.hostname.endsWith('.officeapps.live.com') ||
        u.hostname === 'localhost' ||
        u.hostname === '127.0.0.1'
      );
    } catch {
      return false;
    }
  };
  if (origin) return check(origin);
  if (referer) return check(referer);
  return false;
}

function jsonResponse(data, status = 200, requestOrigin = '') {
  return new Response(JSON.stringify(data), {
    status,
    headers: corsHeaders(requestOrigin, { 'Content-Type': 'application/json' })
  });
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
    throw new Error('Guest users not allowed');
  }

  const keys = await getFirebaseJwks();
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) throw new Error('Signing key not found');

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

function isInternalCall(request, env) {
  const secret = (request.headers.get('X-Internal-Secret') || '').trim();
  const expected = (env.CF_INTERNAL_SECRET || '').trim();
  return Boolean(expected && secret && secret === expected);
}

function getActiveGlobalPromo(rawPlans) {
  const p = rawPlans && typeof rawPlans === 'object' ? rawPlans.__global_promo__ : null;
  if (!p || !p.enabled) return null;
  const now = Date.now();
  if (p.startsAt && new Date(p.startsAt).getTime() > now) return null;
  if (p.expiresAt && new Date(p.expiresAt).getTime() <= now) return null;
  return p;
}

function filterPublicSeasonalCoupons(rawCoupons) {
  const coupons = (rawCoupons && typeof rawCoupons === 'object') ? rawCoupons : {};
  const now = Date.now();
  const out = {};
  for (const [code, val] of Object.entries(coupons)) {
    if (!val || typeof val !== 'object' || !val.isSeasonal) continue;
    if (val.expiresAt && new Date(val.expiresAt).getTime() <= now) continue;
    if (val.maxUses && (Number(val.uses) || 0) >= Number(val.maxUses)) continue;
    if (!(Number(val.discount) > 0) || Number(val.discount) >= 100) continue;
    out[code] = {
      discount: Number(val.discount),
      isSeasonal: true,
      label: val.label || '',
      expiresAt: val.expiresAt || null
    };
  }
  return out;
}

function isSuperAdminUser(user) {
  if (!user || !user.email) return false;
  return SUPER_ADMIN_EMAILS.has(String(user.email).trim().toLowerCase());
}

async function isAdminUser(env, user) {
  if (!user) return false;
  if (isSuperAdminUser(user)) return true;
  const co = await env.DB.prepare('SELECT id FROM co_admins WHERE LOWER(email) = ? LIMIT 1')
    .bind(user.email)
    .first();
  if (co) return true;
  const dbUser = await env.DB.prepare('SELECT role FROM users WHERE uid = ? LIMIT 1')
    .bind(user.uid)
    .first();
  const r = String(dbUser?.role || '').toLowerCase();
  return r === 'admin' || r === 'co_admin' || r === 'coadmin' || r === 'co-admin';
}

function resolveTableAlias(rawTable) {
  if (rawTable === 'profiles' || rawTable === 'user_plans') return { table: 'users', forcedFilters: [] };
  if (rawTable === 'bookmarks') return { table: 'note_bookmarks', forcedFilters: [] };
  if (rawTable === 'reports') return { table: 'note_reports', forcedFilters: [] };
  if (rawTable === 'approved_notes') return { table: 'notes', forcedFilters: [{ col: 'status', op: 'eq', val: 'approved' }] };
  if (rawTable === 'pending_notes') return { table: 'notes', forcedFilters: [{ col: 'status', op: 'eq', val: 'pending' }] };
  return { table: rawTable, forcedFilters: [] };
}

function mapColumnAlias(table, col) {
  if (table === 'users') {
    if (col === 'id' || col === 'firebase_uid') return 'uid';
    if (col === 'name' || col === 'display_name') return 'full_name';
    if (col === 'collegename') return 'college_name';
    if (col === 'college') return 'college_id';
    if (col === 'stream') return 'stream_id';
    if (col === 'branch') return 'branch_id';
    if (col === 'avatar' || col === 'photo_url') return 'avatar_url';
  }
  if (table === 'notes') {
    if (col === 'college') return 'college_id';
    if (col === 'stream') return 'stream_id';
    if (col === 'branch') return 'branch_id';
    if (col === 'subject' || col === 'subjectName') return 'subject_name';
    if (col === 'subjectId') return 'subject_id';
    if (col === 'user_id') return 'uploader_uid';
    if (col === 'file_url' || col === 'url' || col === 'pdf_url') return 'legacy_file_url';
    if (col === 'storage_key') return 'r2_key';
  }
  return col;
}

function mapRowAliasesForWrite(table, row) {
  if (!row || typeof row !== 'object') return row;
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    const mapped = mapColumnAlias(table, k);
    if (out[mapped] === undefined) out[mapped] = v;
  }
  return out;
}

function safeJsonParse(val, fallback = {}) {
  if (val && typeof val === 'object') return val;
  if (typeof val !== 'string' || !val.trim()) return fallback;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

function normalizeRowForClient(table, row, internal = false) {
  if (!row || typeof row !== 'object') return row;
  if (table === 'notes') {
    const out = internal ? { ...row } : sanitizeNoteRow(row);
    out.allow_download = out.allow_download !== 0 && out.allow_download !== false;
    return out;
  }
  if (table === 'users') {
    return enrichUserRow(row);
  }
  if (table === 'pricing_config') {
    return {
      ...row,
      plans: safeJsonParse(row.plans, {}),
      coupons: safeJsonParse(row.coupons, {})
    };
  }
  if (
    table === 'colleges' ||
    table === 'academic_streams' ||
    table === 'academic_branches' ||
    table === 'global_stream_templates' ||
    table === 'global_branch_templates'
  ) {
    return { ...row, is_active: row.is_active !== 0 && row.is_active !== false };
  }
  if (table === 'student_reviews') {
    return { ...row, verified: row.verified !== 0 && row.verified !== false };
  }
  if (table === 'referral_visits') {
    return { ...row, converted: row.converted !== 0 && row.converted !== false };
  }
  return row;
}

function enrichUserRow(row) {
  if (!row || typeof row !== 'object') return row;
  return {
    ...row,
    id: row.uid,
    firebase_uid: row.uid,
    name: row.full_name || 'Scholar',
    collegename: row.college_name || row.college_id || 'Student',
    avatar: row.avatar_url || null
  };
}

function sanitizeNoteRow(row) {
  if (!row || typeof row !== 'object') return row;
  const copy = { ...row };
  delete copy.r2_key;
  delete copy.legacy_file_url;
  const proxyPdfUrl = copy.id ? `https://api.skilmatrix.site/api/notes/${encodeURIComponent(copy.id)}/pdf` : '';
  return {
    ...copy,
    subject: copy.subject_name || '',
    subjectName: copy.subject_name || '',
    subjectId: copy.subject_id || '',
    college: copy.college_id || '',
    stream: copy.stream_id || copy.stream_key || '',
    branch: copy.branch_id || '',
    user_id: copy.uploader_uid || '',
    file_url: proxyPdfUrl,
    url: proxyPdfUrl
  };
}

function parseOrExpr(table, allowedCols, orExpr) {
  if (!orExpr || typeof orExpr !== 'string') return { sql: '', params: [] };
  const parts = orExpr.split(',').map((s) => s.trim()).filter(Boolean);
  const subClauses = [];
  const params = [];
  for (const part of parts) {
    const m = part.match(/^([a-zA-Z0-9_]+)\.(eq|neq|ilike|like|gt|gte|lt|lte)\.(.*)$/);
    if (!m) continue;
    const col = mapColumnAlias(table, m[1]);
    if (!allowedCols.has(col)) continue;
    const op = m[2];
    let val = m[3].trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (op === 'eq') subClauses.push(`${col} = ?`), params.push(val);
    else if (op === 'neq') subClauses.push(`${col} != ?`), params.push(val);
    else if (op === 'ilike' || op === 'like') subClauses.push(`LOWER(${col}) LIKE LOWER(?)`), params.push(val);
    else if (op === 'gt') subClauses.push(`${col} > ?`), params.push(val);
    else if (op === 'gte') subClauses.push(`${col} >= ?`), params.push(val);
    else if (op === 'lt') subClauses.push(`${col} < ?`), params.push(val);
    else if (op === 'lte') subClauses.push(`${col} <= ?`), params.push(val);
  }
  return {
    sql: subClauses.length ? `(${subClauses.join(' OR ')})` : '',
    params
  };
}

function buildWhere(table, allowedCols, filters = [], orExpr = null) {
  const clauses = [];
  const params = [];
  for (const f of filters) {
    const col = mapColumnAlias(table, f.col);
    if (!allowedCols.has(col)) continue;
    const op = (f.op || 'eq').toLowerCase();
    if (f.val === undefined && op !== 'is_null' && op !== 'not_null') {
      clauses.push('1 = 0');
      continue;
    }
    if (op === 'eq') {
      if (f.val === null) clauses.push(`${col} IS NULL`);
      else {
        clauses.push(`${col} = ?`);
        params.push(f.val);
      }
    } else if (op === 'is_null') {
      clauses.push(`${col} IS NULL`);
    } else if (op === 'not_null') {
      clauses.push(`${col} IS NOT NULL`);
    } else if (op === 'neq') {
      clauses.push(`${col} != ?`);
      params.push(f.val);
    } else if (op === 'in' && Array.isArray(f.val) && f.val.length) {
      clauses.push(`${col} IN (${f.val.map(() => '?').join(', ')})`);
      params.push(...f.val);
    } else if (op === 'ilike' || op === 'like') {
      clauses.push(`LOWER(${col}) LIKE LOWER(?)`);
      params.push(f.val);
    } else if (op === 'gt') {
      clauses.push(`${col} > ?`);
      params.push(f.val);
    } else if (op === 'gte') {
      clauses.push(`${col} >= ?`);
      params.push(f.val);
    } else if (op === 'lt') {
      clauses.push(`${col} < ?`);
      params.push(f.val);
    } else if (op === 'lte') {
      clauses.push(`${col} <= ?`);
      params.push(f.val);
    }
  }
  if (orExpr) {
    const orParsed = parseOrExpr(table, allowedCols, orExpr);
    if (orParsed.sql) {
      clauses.push(orParsed.sql);
      params.push(...orParsed.params);
    }
  }
  return {
    sql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '',
    params
  };
}

export default {
  async fetch(request, env, ctx) {
    const reqOrigin = request.headers.get('Origin') || '';
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(reqOrigin) });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    try {
      // 0. Health Check
      if (request.method === 'GET' && path === '/api/health') {
        return jsonResponse({ ok: true, service: 'skilmatrix-main-api', ts: Date.now() }, 200, reqOrigin);
      }

      // 1. Retire /api/storage-config (Zero Supabase URLs/Keys)
      if (path === '/api/storage-config') {
        return jsonResponse({ error: 'Retired endpoint' }, 410, reqOrigin);
      }

      // 1.5 Private/Asset R2 Upload & Serving (Avatars, Logos, Notes)
      if (request.method === 'POST' && path === '/api/storage/upload') {
        const rl = await checkRateLimit(request, env, 'upload', 30);
        if (!rl.allowed) return jsonResponse({ error: 'Too many uploads. Please wait a minute.' }, 429, reqOrigin);
        const user = await verifyFirebaseToken(request.headers.get('Authorization'), env.FIREBASE_PROJECT_ID || 'skill-notes');
        if (!env.NOTES_BUCKET) return jsonResponse({ error: 'R2 bucket not bound' }, 500, reqOrigin);
        const bucket = (url.searchParams.get('bucket') || 'uploads').replace(/[^a-zA-Z0-9_-]/g, '');
        const rawPath = (url.searchParams.get('path') || `${user.uid}_${Date.now()}`).replace(/^\/+/, '').replace(/\.\./g, '');
        const key = rawPath.startsWith(`${bucket}/`) ? rawPath : `${bucket}/${rawPath}`;
        if (key.startsWith('deleted-colleges/') || key.startsWith('logos/')) {
          if (!isInternalCall(request, env) && !SUPER_ADMIN_EMAILS.has(String(user?.email || '').toLowerCase())) {
            return jsonResponse({ error: 'Super Admin access required for this storage path' }, 403, reqOrigin);
          }
        }
        const contentType = request.headers.get('Content-Type') || 'application/octet-stream';
        const buf = await request.arrayBuffer();
        if (!buf || buf.byteLength === 0 || buf.byteLength > 25 * 1024 * 1024) {
          return jsonResponse({ error: 'Invalid file size (max 25MB)' }, 400, reqOrigin);
        }
        await env.NOTES_BUCKET.put(key, buf, { httpMetadata: { contentType } });
        return jsonResponse({ success: true, key, publicUrl: `https://api.skilmatrix.site/api/assets/${key}` }, 200, reqOrigin);
      }

      // 1.6 Super Admin: Delete college + cascade streams/branches + move notes into R2 folder + remove logo(s)
      if (request.method === 'POST' && path === '/api/admin/colleges/archive-storage') {
        const internal = isInternalCall(request, env);
        let user = null;
        if (!internal) {
          user = await verifyFirebaseToken(request.headers.get('Authorization'), env.FIREBASE_PROJECT_ID || 'skill-notes');
          if (!SUPER_ADMIN_EMAILS.has(String(user?.email || '').toLowerCase())) {
            return jsonResponse({ error: 'Super Admin access required' }, 403, reqOrigin);
          }
        }
        const body = await request.json().catch(() => ({}));
        const collegeId = String(body.college_id || '').trim().toLowerCase();
        const rawCollegeName = String(body.college_name || collegeId).trim();
        const skipMissing = body.skip_missing === true;
        if (!collegeId) return jsonResponse({ error: 'college_id is required' }, 400, reqOrigin);

        const safeFolderName = (rawCollegeName || collegeId)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '') || collegeId;
        const archiveFolder = `deleted-colleges/${safeFolderName}`;

        let movedNotes = 0;
        let failedMoves = 0;
        let skippedMissing = 0;
        const missingNotes = [];
        const failedKeys = [];
        let remainingNotes = 0;
        let deletedLogos = 0;
        let deletedBranches = 0;
        let deletedStreams = 0;
        let deletedCollege = false;
        const BATCH_LIMIT = 50;

        // A. Move up to BATCH_LIMIT R2 note files for this college into deleted-colleges/<college-name>/
        //    Uses strict college_id match, collision-safe <noteId>_<filename> key, streaming obj.body, and rollback on DB error
        if (env.NOTES_BUCKET) {
          const { results: collegeNotes } = await env.DB.prepare(
            `SELECT id, r2_key, file_url FROM notes
             WHERE LOWER(college_id) = LOWER(?)
               AND r2_key IS NOT NULL AND TRIM(r2_key) != ''
               AND r2_key NOT LIKE ?
             LIMIT ?`
          ).bind(collegeId, `${archiveFolder}/%`, BATCH_LIMIT).all();

          for (const note of (collegeNotes || [])) {
            const oldKey = String(note.r2_key || '').trim();
            if (!oldKey || oldKey.startsWith(`${archiveFolder}/`)) continue;
            let putDone = false;
            let newKey = '';
            try {
              const obj = await env.NOTES_BUCKET.get(oldKey);
              if (!obj) {
                if (skipMissing) {
                  // Mark stale missing key with archived prefix so it no longer deadlocks deletion
                  await env.DB.prepare(
                    `UPDATE notes SET r2_key = ?, file_url = NULL WHERE id = ?`
                  ).bind(`${archiveFolder}/missing_${String(note.id).replace(/[^a-zA-Z0-9_-]/g, '_')}`, note.id).run();
                  skippedMissing += 1;
                } else {
                  missingNotes.push({ id: note.id, r2_key: oldKey });
                  failedKeys.push(oldKey);
                  failedMoves += 1;
                }
                continue;
              }
              const baseName = (oldKey.split('/').pop() || 'file.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
              const safeNoteId = String(note.id || crypto.randomUUID()).replace(/[^a-zA-Z0-9_-]/g, '_');
              newKey = `${archiveFolder}/${safeNoteId}_${baseName}`;
              await env.NOTES_BUCKET.put(newKey, obj.body, {
                httpMetadata: obj.httpMetadata || undefined,
                customMetadata: {
                  ...(obj.customMetadata || {}),
                  archived_from_college_id: collegeId,
                  archived_from_college_name: rawCollegeName,
                  original_key: oldKey
                }
              });
              putDone = true;
              const updatedUrl = note.file_url && String(note.file_url).includes('/api/assets/')
                ? `https://api.skilmatrix.site/api/assets/${newKey}`
                : note.file_url;
              await env.DB.prepare(
                `UPDATE notes SET r2_key = ?, file_url = ? WHERE id = ?`
              ).bind(newKey, updatedUrl ?? null, note.id).run();
              await env.NOTES_BUCKET.delete(oldKey);
              movedNotes += 1;
            } catch (moveErr) {
              if (putDone && newKey) {
                await env.NOTES_BUCKET.delete(newKey).catch(() => {});
              }
              console.warn(`Failed moving R2 object ${oldKey}:`, moveErr?.message || moveErr);
              failedKeys.push(oldKey);
              failedMoves += 1;
            }
          }

          const remRow = await env.DB.prepare(
            `SELECT COUNT(*) AS cnt FROM notes
             WHERE LOWER(college_id) = LOWER(?)
               AND r2_key IS NOT NULL AND TRIM(r2_key) != ''
               AND r2_key NOT LIKE ?`
          ).bind(collegeId, `${archiveFolder}/%`).first();
          remainingNotes = Number(remRow?.cnt || 0);

          // B. Only finalize logo + DB deletion once every note has been moved cleanly
          if (remainingNotes === 0 && failedMoves === 0) {
            try {
              let cursor = undefined;
              do {
                const listed = await env.NOTES_BUCKET.list({ prefix: `logos/${collegeId}_`, cursor });
                for (const obj of (listed?.objects || [])) {
                  await env.NOTES_BUCKET.delete(obj.key);
                  deletedLogos += 1;
                }
                cursor = listed?.truncated ? listed.cursor : undefined;
              } while (cursor);
            } catch (logoErr) {
              console.warn(`Failed cleaning logos for ${collegeId}:`, logoErr?.message || logoErr);
            }
          }
        }

        // C. Cascade-delete dependent rows and college row atomically once archive is complete
        let deletedSubjects = 0;
        let deletedCoAdmins = 0;
        let deletedTimetable = 0;
        if (remainingNotes === 0 && failedMoves === 0) {
          const batchRes = await env.DB.batch([
            env.DB.prepare('DELETE FROM academic_branches WHERE LOWER(college_id) = LOWER(?)').bind(collegeId),
            env.DB.prepare('DELETE FROM academic_streams WHERE LOWER(college_id) = LOWER(?)').bind(collegeId),
            env.DB.prepare('DELETE FROM college_subjects WHERE LOWER(college_id) = LOWER(?)').bind(collegeId),
            env.DB.prepare('DELETE FROM co_admins WHERE LOWER(college_id) = LOWER(?)').bind(collegeId),
            env.DB.prepare('DELETE FROM exam_timetable WHERE LOWER(college) = LOWER(?)').bind(collegeId),
            env.DB.prepare('DELETE FROM colleges WHERE LOWER(id) = LOWER(?)').bind(collegeId)
          ]);
          deletedBranches = Number(batchRes?.[0]?.meta?.changes || 0);
          deletedStreams = Number(batchRes?.[1]?.meta?.changes || 0);
          deletedSubjects = Number(batchRes?.[2]?.meta?.changes || 0);
          deletedCoAdmins = Number(batchRes?.[3]?.meta?.changes || 0);
          deletedTimetable = Number(batchRes?.[4]?.meta?.changes || 0);
          deletedCollege = true;
        }

        await invalidateCatalogCache(env, 'colleges');
        await invalidateCatalogCache(env, 'academic_streams');
        await invalidateCatalogCache(env, 'academic_branches');
        await invalidateCatalogCache(env, 'college_subjects');
        await invalidateCatalogCache(env, 'notes');

        const errorMsg = failedMoves > 0
          ? `${failedMoves} note file(s) failed to move (${missingNotes.length} missing in R2).`
          : null;

        return jsonResponse({
          success: failedMoves === 0,
          error: errorMsg,
          archive_folder: archiveFolder,
          moved_notes: movedNotes,
          skipped_missing: skippedMissing,
          failed_moves: failedMoves,
          missing_notes: missingNotes,
          failed_keys: failedKeys,
          remaining_notes: remainingNotes,
          deleted_logos: deletedLogos,
          deleted_branches: deletedBranches,
          deleted_streams: deletedStreams,
          deleted_subjects: deletedSubjects,
          deleted_co_admins: deletedCoAdmins,
          deleted_timetable: deletedTimetable,
          deleted_college: deletedCollege
        }, failedMoves > 0 && movedNotes === 0 ? 409 : 200, reqOrigin);
      }

      // 1.7 Super Admin: Atomic stream delete (deletes all child branches + stream in one D1 batch)
      if (request.method === 'POST' && path === '/api/admin/streams/delete') {
        const internal = isInternalCall(request, env);
        if (!internal) {
          const user = await verifyFirebaseToken(request.headers.get('Authorization'), env.FIREBASE_PROJECT_ID || 'skill-notes');
          if (!SUPER_ADMIN_EMAILS.has(String(user?.email || '').toLowerCase())) {
            return jsonResponse({ error: 'Super Admin access required' }, 403, reqOrigin);
          }
        }
        const body = await request.json().catch(() => ({}));
        const streamId = String(body.stream_id || '').trim();
        if (!streamId) return jsonResponse({ error: 'stream_id is required' }, 400, reqOrigin);
        const batchRes = await env.DB.batch([
          env.DB.prepare('DELETE FROM academic_branches WHERE stream_id = ?').bind(streamId),
          env.DB.prepare('DELETE FROM academic_streams WHERE id = ?').bind(streamId)
        ]);
        const deletedBranches = Number(batchRes?.[0]?.meta?.changes || 0);
        const deletedStreams = Number(batchRes?.[1]?.meta?.changes || 0);
        await invalidateCatalogCache(env, 'academic_branches');
        await invalidateCatalogCache(env, 'academic_streams');
        return jsonResponse({
          success: true,
          deleted_branches: deletedBranches,
          deleted_streams: deletedStreams
        }, 200, reqOrigin);
      }

      const assetMatch = path.match(/^\/api\/assets\/(.+)$/);
      if ((request.method === 'GET' || request.method === 'HEAD') && assetMatch) {
        const key = decodeURIComponent(assetMatch[1]).replace(/\.\./g, '');
        if (key.startsWith('deleted-colleges/')) {
          const internal = isInternalCall(request, env);
          if (!internal) {
            const user = await verifyFirebaseToken(request.headers.get('Authorization'), env.FIREBASE_PROJECT_ID || 'skill-notes');
            if (!SUPER_ADMIN_EMAILS.has(String(user?.email || '').toLowerCase())) {
              return jsonResponse({ error: 'Archived college assets require Super Admin access' }, 403, reqOrigin);
            }
          }
        }
        if (!env.NOTES_BUCKET) return jsonResponse({ error: 'R2 bucket not bound' }, 500, reqOrigin);
        const obj = await env.NOTES_BUCKET.get(key);
        if (!obj) return jsonResponse({ error: 'Asset not found' }, 404, reqOrigin);
        return new Response(request.method === 'HEAD' ? null : obj.body, {
          status: 200,
          headers: corsHeaders(reqOrigin, {
            'Content-Type': obj.httpMetadata?.contentType || 'application/octet-stream',
            'Cache-Control': 'public, max-age=86400'
          })
        });
      }

      // 2. Private PDF / File Stream (Phase A: 15-min Signed HMAC Token + Origin Guard, Zero R2/Supabase URLs)
      const pdfMatch = path.match(/^\/api\/notes\/([^/]+)\/(?:pdf|file\.[a-z0-9]+)$/);
      if ((request.method === 'GET' || request.method === 'HEAD') && pdfMatch) {
        const rl = await checkRateLimit(request, env, 'pdf', 120);
        if (!rl.allowed) return jsonResponse({ error: 'Too many PDF requests. Please wait a minute.' }, 429, reqOrigin);
        const noteId = decodeURIComponent(pdfMatch[1]);
        const token = url.searchParams.get('t') || '';
        const pdfSecret = (env.PDF_SIGNING_SECRET || env.CF_INTERNAL_SECRET || 'skm-pdf-guard-v1').trim();
        const hasValidToken = await verifyPdfToken(noteId, token, pdfSecret);
        if (!hasValidToken && !isInternalCall(request, env)) {
          return jsonResponse({ error: 'Valid viewer token required or expired. Please refresh viewer.' }, 403, reqOrigin);
        }
        if ((request.headers.get('Origin') || request.headers.get('Referer')) && !isAllowedViewerOrigin(request) && !isInternalCall(request, env)) {
          return jsonResponse({ error: 'Hotlinking not permitted' }, 403, reqOrigin);
        }

        const note = await env.DB.prepare(
          'SELECT id, status, title, r2_key, legacy_file_url FROM notes WHERE id = ? LIMIT 1'
        )
          .bind(noteId)
          .first();

        if (!note) return jsonResponse({ error: 'Resource not found' }, 404, reqOrigin);

        // Private R2 stream first
        if (note.r2_key && env.NOTES_BUCKET) {
          const obj = await env.NOTES_BUCKET.get(note.r2_key);
          if (!obj) return jsonResponse({ error: 'PDF object not found' }, 404, reqOrigin);
          const safeTitle = String(note.title || 'document').replace(/[^a-zA-Z0-9._ -]/g, '_');
          const extMatch = String(note.r2_key).match(/\.(pdf|pptx|ppt|docx|doc|xlsx|xls)$/i);
          const ext = extMatch ? `.${extMatch[1].toLowerCase()}` : '.pdf';
          const mimeMap = {
            '.pdf': 'application/pdf',
            '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
            '.ppt': 'application/vnd.ms-powerpoint',
            '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            '.doc': 'application/msword',
            '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            '.xls': 'application/vnd.ms-excel'
          };
          const contentType = obj.httpMetadata?.contentType || mimeMap[ext] || 'application/pdf';
          const fileHeaders = {
            'Content-Type': contentType,
            'Content-Disposition': `inline; filename="${safeTitle}${ext}"`,
            'Cache-Control': 'public, max-age=300',
            'Accept-Ranges': 'bytes',
            'X-Content-Type-Options': 'nosniff'
          };
          if (typeof obj.size === 'number') fileHeaders['Content-Length'] = String(obj.size);
          return new Response(request.method === 'HEAD' ? null : obj.body, {
            status: 200,
            headers: corsHeaders(reqOrigin, fileHeaders)
          });
        }

        // Server-side proxy fallback for legacy_file_url (still hides raw URL from browser!)
        if (note.legacy_file_url) {
          const upstream = await fetch(note.legacy_file_url);
          if (!upstream.ok) return jsonResponse({ error: 'Unable to load document' }, 502, reqOrigin);
          const safeTitle = String(note.title || 'document').replace(/[^a-zA-Z0-9._ -]/g, '_');
          return new Response(request.method === 'HEAD' ? null : upstream.body, {
            status: 200,
            headers: corsHeaders(reqOrigin, {
              'Content-Type': upstream.headers.get('Content-Type') || 'application/pdf',
              'Content-Disposition': `inline; filename="${safeTitle}.pdf"`,
              'Cache-Control': 'private, no-store',
              'X-Content-Type-Options': 'nosniff'
            })
          });
        }

        return jsonResponse({ error: 'PDF source unavailable' }, 404, reqOrigin);
      }

      // 3. Safe Note Metadata + 15-min Signed PDF Token (Never returns r2_key or legacy_file_url)
      const noteMetaMatch = path.match(/^\/api\/notes\/([^/]+)$/);
      if (request.method === 'GET' && noteMetaMatch) {
        const noteId = decodeURIComponent(noteMetaMatch[1]);
        const note = await env.DB.prepare(
          `SELECT id, status, title, description, subject_id, subject_name, college_id, stream_id, stream_key,
                  branch_id, semester, unit, uploader_name, allow_download, views, downloads, likes, created_at, r2_key, legacy_file_url
           FROM notes WHERE id = ? LIMIT 1`
        )
          .bind(noteId)
          .first();
        if (!note) return jsonResponse({ error: 'Note not found' }, 404, reqOrigin);
        const srcHint = String(note.r2_key || note.legacy_file_url || '');
        const extMatch = srcHint.split(/[?#]/)[0].match(/\.(pdf|pptx|ppt|docx|doc|xlsx|xls)$/i);
        const fileExt = extMatch ? `.${extMatch[1].toLowerCase()}` : '.pdf';
        delete note.r2_key;
        delete note.legacy_file_url;
        // Increment views reliably in D1 without blocking response
        const viewUpdate = env.DB.prepare('UPDATE notes SET views = COALESCE(views, 0) + 1 WHERE id = ?').bind(noteId).run().catch(() => {});
        if (ctx && typeof ctx.waitUntil === 'function') {
          ctx.waitUntil(viewUpdate);
        } else {
          await viewUpdate;
        }
        const pdfSecret = (env.PDF_SIGNING_SECRET || env.CF_INTERNAL_SECRET || 'skm-pdf-guard-v1').trim();
        const pdfToken = await signPdfToken(noteId, pdfSecret, 900);
        return jsonResponse({ success: true, note: { ...note, fileExt, allow_download: note.allow_download !== 0, views: (note.views || 0) + 1, pdfToken } }, 200, reqOrigin);
      }

      // 4. Fast In-Memory + D1 Cached Pricing Config (0 KV ops; public callers only receive active seasonal coupons)
      if (request.method === 'GET' && path === '/api/pricing-config') {
        const internalReq = isInternalCall(request, env);
        const fullPayload = await getCachedPricingConfig(env);
        const exposedCoupons = internalReq ? (fullPayload.coupons || {}) : filterPublicSeasonalCoupons(fullPayload.coupons);
        const activeGlobalPromo = getActiveGlobalPromo(fullPayload.plans);
        const payload = {
          plans: fullPayload.plans || {},
          coupons: exposedCoupons,
          globalPromo: activeGlobalPromo,
          config: { plans: fullPayload.plans || {}, coupons: exposedCoupons, globalPromo: activeGlobalPromo }
        };
        return jsonResponse({ success: true, cached: true, ...payload }, 200, reqOrigin);
      }

      // 5. Fast In-Memory Cached User Plan with Queued Subscription Resolution (Instant Paid UI Hydration, 0 KV ops)
      if (request.method === 'GET' && path === '/api/user-plan') {
        const user = await verifyFirebaseToken(request.headers.get('Authorization'), env.FIREBASE_PROJECT_ID || 'skill-notes');
        const cacheKey = `user_plan:${user.uid}`;
        let activePromo = null;
        try {
          const pData = await getCachedPricingConfig(env);
          activePromo = getActiveGlobalPromo(pData.plans);
        } catch (_) {}

        if (!activePromo) {
          const cached = _memGet(_userPlanMemCache, cacheKey);
          if (cached) return jsonResponse({ success: true, cached: true, ...cached }, 200, reqOrigin);
        }

        const nowMs = Date.now();
        const nowIso = new Date(nowMs).toISOString();
        const row = await env.DB.prepare(
          'SELECT uid, plan_id, plan_status, plan_expiry, ai_coach_count, model_papers_count FROM users WHERE uid = ? LIMIT 1'
        )
          .bind(user.uid)
          .first();

        const rawPlanId = String(row?.plan_id || 'free').trim().toLowerCase();
        let planId = (rawPlanId === 'pro' || rawPlanId.startsWith('pro_') || rawPlanId === 'premium_scholar' || rawPlanId === 'scholar')
          ? 'pro'
          : ((rawPlanId === 'coding_arena' || rawPlanId.startsWith('coding_arena_') || rawPlanId.startsWith('arena')) ? 'coding_arena' : 'free');
        let planExpiry = row?.plan_expiry || null;
        let queuedPlans = [];

        // Resolve from user_subscriptions queue (auto-promotes queued Coding Arena after Pro ends)
        try {
          const { results: subRows } = await env.DB.prepare(
            `SELECT id, plan_tier, duration_days, starts_at, ends_at, source, status
             FROM user_subscriptions
             WHERE uid = ? AND status IN ('active', 'queued')
             ORDER BY starts_at ASC`
          ).bind(user.uid).all();

          if (Array.isArray(subRows) && subRows.length > 0) {
            const liveRows = [];
            for (const s of subRows) {
              const eMs = new Date(s.ends_at).getTime();
              if (!Number.isFinite(eMs) || eMs <= nowMs) {
                await env.DB.prepare(
                  `UPDATE user_subscriptions SET status = 'expired', updated_at = ? WHERE id = ?`
                ).bind(nowIso, s.id).run();
              } else {
                liveRows.push(s);
              }
            }
            if (liveRows.length > 0) {
              const first = liveRows[0];
              if (first.status !== 'active') {
                await env.DB.prepare(
                  `UPDATE user_subscriptions SET status = 'active', updated_at = ? WHERE id = ?`
                ).bind(nowIso, first.id).run();
              }
              planId = first.plan_tier;
              planExpiry = first.ends_at;
              queuedPlans = liveRows.slice(1).map(q => ({
                tier: q.plan_tier,
                startsAt: q.starts_at,
                endsAt: q.ends_at,
                durationDays: q.duration_days,
                source: q.source
              }));
              if (row && (row.plan_id !== planId || row.plan_expiry !== planExpiry)) {
                await env.DB.prepare(
                  `UPDATE users SET plan_id = ?, plan_expiry = ?, updated_at = ? WHERE uid = ?`
                ).bind(planId, planExpiry, nowIso, user.uid).run();
              }
            } else {
              planId = 'free';
              planExpiry = null;
            }
          } else if (planExpiry && new Date(planExpiry).getTime() <= nowMs) {
            planId = 'free';
            planExpiry = null;
          }
        } catch (_) {
          // Table may not be migrated yet; fall back cleanly to users row
          if (planExpiry && new Date(planExpiry).getTime() <= nowMs) {
            planId = 'free';
            planExpiry = null;
          }
        }

        let isGlobalPromo = false;
        let promoExpiresAt = null;
        if (activePromo && activePromo.mode === 'free_plan') {
          const target = activePromo.targetPlan || 'pro';
          if (target === 'pro' || (target === 'coding_arena' && planId === 'free')) {
            planId = target;
            isGlobalPromo = true;
            promoExpiresAt = activePromo.expiresAt || null;
          }
        }
        const payload = {
          plan_id: planId,
          plan_status: row?.plan_status || 'active',
          plan_expiry: isGlobalPromo ? promoExpiresAt : planExpiry,
          queued_plans: queuedPlans,
          is_global_promo: isGlobalPromo,
          promo_expires_at: promoExpiresAt,
          ai_coach_count: row?.ai_coach_count || 0,
          model_papers_count: row?.model_papers_count || 0
        };
        if (!isGlobalPromo) {
          _memSet(_userPlanMemCache, cacheKey, payload, 60000, 500);
        }
        return jsonResponse({ success: true, cached: false, ...payload }, 200, reqOrigin);
      }

      // 6. RPC Replacements
      const rpcMatch = path.match(/^\/api\/db\/rpc\/([^/]+)$/);
      if (request.method === 'POST' && rpcMatch) {
        const rpcName = rpcMatch[1];
        const internal = isInternalCall(request, env);
        const body = await request.json().catch(() => ({}));

        // Public note engagement RPCs (allowed for signed-in or guest readers)
        if (rpcName === 'increment_note_view') {
          const nid = body.p_note_id || body.note_id || body.id;
          if (nid) {
            await env.DB.prepare('UPDATE notes SET views = COALESCE(views, 0) + 1 WHERE id = ?').bind(nid).run();
            await invalidateCatalogCache(env, 'notes');
          }
          return jsonResponse({ success: true }, 200, reqOrigin);
        }

        if (rpcName === 'vote_note') {
          const nid = body.p_note_id || body.note_id || body.id;
          const voteVal = Number(body.p_vote_type ?? 0);
          if (nid && voteVal !== 0) {
            const delta = voteVal > 0 ? 1 : -1;
            await env.DB.prepare('UPDATE notes SET likes = MAX(0, COALESCE(likes, 0) + ?) WHERE id = ?')
              .bind(delta, nid)
              .run();
            await invalidateCatalogCache(env, 'notes');
          }
          return jsonResponse({ success: true }, 200, reqOrigin);
        }

        if (rpcName === 'like_review') {
          const rid = String(body.p_review_id || body.review_id || body.id || '').trim();
          const rText = String(body.p_review_text || body.review_text || '').trim();
          if (!rid && !rText) {
            return jsonResponse({ success: false, error: 'Missing review id' }, 400, reqOrigin);
          }
          let updated = null;
          if (rid) {
            const res = await env.DB.prepare('UPDATE student_reviews SET likes = COALESCE(likes, 0) + 1 WHERE id = ?')
              .bind(rid)
              .run();
            if (res?.meta?.changes > 0) {
              updated = await env.DB.prepare('SELECT id, likes FROM student_reviews WHERE id = ? LIMIT 1')
                .bind(rid)
                .first();
            }
          }
          if (!updated && rText) {
            await env.DB.prepare('UPDATE student_reviews SET likes = COALESCE(likes, 0) + 1 WHERE TRIM(review) = ?')
              .bind(rText)
              .run();
            updated = await env.DB.prepare('SELECT id, likes FROM student_reviews WHERE TRIM(review) = ? LIMIT 1')
              .bind(rText)
              .first();
          }
          if (!updated) {
            return jsonResponse({ success: false, error: 'Review not found' }, 404, reqOrigin);
          }
          await invalidateCatalogCache(env, 'student_reviews');
          return jsonResponse({ success: true, id: updated.id, likes: Number(updated.likes || 0) }, 200, reqOrigin);
        }

        const user = internal ? null : await verifyFirebaseToken(request.headers.get('Authorization'), env.FIREBASE_PROJECT_ID || 'skill-notes');

        if (rpcName === 'increment_user_stats') {
          const targetUid = internal ? (body.uid || body.user_id) : user.uid;
          const xpDelta = Number(body.xp_delta ?? body.xp_amount ?? body.xp ?? 0) || 0;
          const uploadsDelta = Number(body.uploads_delta ?? body.uploads_amount ?? body.uploads ?? 0) || 0;
          const focusDelta = Number(body.focus_delta ?? body.focusminutes_amount ?? body.focus_amount ?? body.focusminutes ?? 0) || 0;
          const streakVal = body.streak !== undefined ? Number(body.streak) : null;
          await env.DB.prepare(
            `UPDATE users
             SET xp = COALESCE(xp, 0) + ?,
                 uploads = COALESCE(uploads, 0) + ?,
                 focusminutes = COALESCE(focusminutes, 0) + ?,
                 streak = COALESCE(?, streak),
                 updated_at = datetime('now')
             WHERE uid = ?`
          )
            .bind(xpDelta, uploadsDelta, focusDelta, streakVal, targetUid)
            .run();
          return jsonResponse({ success: true }, 200, reqOrigin);
        }

        if (!internal && !(await isAdminUser(env, user))) {
          return jsonResponse({ error: 'Admin access required' }, 403, reqOrigin);
        }

        if (rpcName === 'academic_create_stream_with_audit') {
          const id = body.p_id || body.id || crypto.randomUUID();
          const collegeId = body.p_college_id || body.college_id;
          const streamKey = body.p_stream_key || body.stream_key;
          const name = body.p_name || body.name;
          const icon = body.p_icon || body.icon || '🎓';
          const sortOrder = Number(body.p_sort_order ?? body.sort_order ?? 0);
          const isActive = (body.p_is_active ?? body.is_active) === false ? 0 : 1;
          await env.DB.prepare(
            `INSERT INTO academic_streams (id, college_id, stream_key, name, icon, sort_order, is_active, version)
             VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
          )
            .bind(id, collegeId, streamKey, name, icon, sortOrder, isActive)
            .run();
          const created = await env.DB.prepare('SELECT * FROM academic_streams WHERE id = ?').bind(id).first();
          await invalidateCatalogCache(env, 'academic_streams');
          return jsonResponse({
            status: 'ok',
            success: true,
            id,
            stream: created ? normalizeRowForClient('academic_streams', created, true) : { id, college_id: collegeId, stream_key: streamKey, name, icon, sort_order: sortOrder, is_active: isActive === 1, version: 1 },
            request_id: body.p_request_id || body.request_id || null
          }, 200, reqOrigin);
        }

        if (rpcName === 'academic_update_stream_with_audit') {
          const targetId = body.p_id || body.id;
          const existing = await env.DB.prepare('SELECT * FROM academic_streams WHERE id = ?').bind(targetId).first();
          if (!existing) {
            return jsonResponse({ status: 'not_found', error: 'Stream not found.' }, 200, reqOrigin);
          }
          const activeFlag = body.p_is_active ?? body.is_active;
          await env.DB.prepare(
            `UPDATE academic_streams
             SET name = COALESCE(?, name), icon = COALESCE(?, icon),
                 sort_order = COALESCE(?, sort_order), is_active = COALESCE(?, is_active),
                 version = version + 1, updated_at = datetime('now')
             WHERE id = ?`
          )
            .bind(body.p_name ?? body.name ?? null, body.p_icon ?? body.icon ?? null, body.p_sort_order ?? body.sort_order ?? null, activeFlag === undefined ? null : (activeFlag ? 1 : 0), targetId)
            .run();
          const updated = await env.DB.prepare('SELECT * FROM academic_streams WHERE id = ?').bind(targetId).first();
          await invalidateCatalogCache(env, 'academic_streams');
          return jsonResponse({
            status: 'ok',
            success: true,
            stream: updated ? normalizeRowForClient('academic_streams', updated, true) : null,
            request_id: body.p_request_id || body.request_id || null
          }, 200, reqOrigin);
        }

        if (rpcName === 'academic_create_branch_with_audit') {
          const id = body.p_id || body.id || crypto.randomUUID();
          const streamId = body.p_stream_id || body.stream_id || null;
          let collegeId = body.p_college_id || body.college_id || null;
          if (!collegeId && streamId) {
            const parentStream = await env.DB.prepare('SELECT id, college_id, is_active FROM academic_streams WHERE id = ?').bind(streamId).first();
            if (!parentStream) {
              return jsonResponse({ status: 'not_found', error: 'Parent stream not found.' }, 200, reqOrigin);
            }
            if (parentStream.is_active === 0) {
              return jsonResponse({ status: 'archived_parent', error: 'Parent stream is archived.' }, 200, reqOrigin);
            }
            collegeId = parentStream.college_id;
          }
          if (!collegeId) {
            return jsonResponse({ status: 'error', error: 'college_id or valid stream_id is required.' }, 200, reqOrigin);
          }
          const branchKey = body.p_branch_key || body.branch_key;
          const name = body.p_name || body.name;
          const icon = body.p_icon || body.icon || '💻';
          const sortOrder = Number(body.p_sort_order ?? body.sort_order ?? 0);
          const totalSemesters = Math.min(12, Math.max(1, parseInt(body.p_total_semesters ?? body.total_semesters ?? 8, 10) || 8));
          const isActive = (body.p_is_active ?? body.is_active) === false ? 0 : 1;
          await env.DB.prepare(
            `INSERT INTO academic_branches (id, stream_id, college_id, branch_key, name, icon, sort_order, total_semesters, is_active, version)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
          )
            .bind(id, streamId, collegeId, branchKey, name, icon, sortOrder, totalSemesters, isActive)
            .run();
          const created = await env.DB.prepare('SELECT * FROM academic_branches WHERE id = ?').bind(id).first();
          await invalidateCatalogCache(env, 'academic_branches');
          return jsonResponse({
            status: 'ok',
            success: true,
            id,
            branch: created ? normalizeRowForClient('academic_branches', created, true) : { id, stream_id: streamId, college_id: collegeId, branch_key: branchKey, name, icon, sort_order: sortOrder, total_semesters: totalSemesters, is_active: isActive === 1, version: 1 },
            request_id: body.p_request_id || body.request_id || null
          }, 200, reqOrigin);
        }

        if (rpcName === 'academic_update_branch_with_audit') {
          const targetId = body.p_id || body.id;
          const existing = await env.DB.prepare('SELECT * FROM academic_branches WHERE id = ?').bind(targetId).first();
          if (!existing) {
            return jsonResponse({ status: 'not_found', error: 'Branch not found.' }, 200, reqOrigin);
          }
          const activeFlag = body.p_is_active ?? body.is_active;
          const rawSems = body.p_total_semesters ?? body.total_semesters;
          const totalSemesters = rawSems !== undefined && rawSems !== null
            ? Math.min(12, Math.max(1, parseInt(rawSems, 10) || 8))
            : null;
          await env.DB.prepare(
            `UPDATE academic_branches
             SET name = COALESCE(?, name), icon = COALESCE(?, icon),
                 sort_order = COALESCE(?, sort_order), total_semesters = COALESCE(?, total_semesters),
                 is_active = COALESCE(?, is_active),
                 version = version + 1, updated_at = datetime('now')
             WHERE id = ?`
          )
            .bind(body.p_name ?? body.name ?? null, body.p_icon ?? body.icon ?? null, body.p_sort_order ?? body.sort_order ?? null, totalSemesters, activeFlag === undefined ? null : (activeFlag ? 1 : 0), targetId)
            .run();
          const updated = await env.DB.prepare('SELECT * FROM academic_branches WHERE id = ?').bind(targetId).first();
          await invalidateCatalogCache(env, 'academic_branches');
          return jsonResponse({
            status: 'ok',
            success: true,
            branch: updated ? normalizeRowForClient('academic_branches', updated, true) : null,
            request_id: body.p_request_id || body.request_id || null
          }, 200, reqOrigin);
        }

        if (rpcName === 'copy_global_templates_to_college') {
          const collegeId = body.p_college_id || body.college_id;
          if (!collegeId) return jsonResponse({ error: 'college_id required' }, 400, reqOrigin);
          const { results: gStreams } = await env.DB.prepare('SELECT * FROM global_stream_templates WHERE is_active = 1').all();
          const { results: gBranches } = await env.DB.prepare('SELECT * FROM global_branch_templates WHERE is_active = 1').all();
          const streamIdMap = new Map();
          for (const gs of (gStreams || [])) {
            const existing = await env.DB.prepare('SELECT id FROM academic_streams WHERE college_id = ? AND stream_key = ?').bind(collegeId, gs.stream_key).first();
            const sid = existing?.id || crypto.randomUUID();
            streamIdMap.set(gs.id, sid);
            if (!existing) {
              await env.DB.prepare(
                `INSERT INTO academic_streams (id, college_id, stream_key, name, icon, sort_order, is_active, version)
                 VALUES (?, ?, ?, ?, ?, ?, 1, 1)`
              ).bind(sid, collegeId, gs.stream_key, gs.name, gs.icon || '🎓', gs.sort_order || 0).run();
            }
          }
          for (const gb of (gBranches || [])) {
            const targetStreamId = streamIdMap.get(gb.stream_template_id);
            if (!targetStreamId) continue;
            await env.DB.prepare(
              `INSERT OR IGNORE INTO academic_branches (id, stream_id, college_id, branch_key, name, icon, sort_order, is_active, version)
               VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1)`
            ).bind(crypto.randomUUID(), targetStreamId, collegeId, gb.branch_key, gb.name, gb.icon || '💻', gb.sort_order || 0).run();
          }
          await invalidateCatalogCache(env, 'academic_streams');
          await invalidateCatalogCache(env, 'academic_branches');
          return jsonResponse({ success: true, copied: true }, 200, reqOrigin);
        }

        if (rpcName === 'academic_upsert_college_with_audit') {
          const collegeId = body.p_id || body.id;
          const collegeName = body.p_name || body.name;
          const collegeLogo = body.p_logo ?? body.logo ?? null;
          const collegeStatus = body.p_status || body.status || 'active';
          await env.DB.prepare(
            `INSERT INTO colleges (id, name, logo, status, version, created_at, updated_at)
             VALUES (?, ?, ?, ?, 1, datetime('now'), datetime('now'))
             ON CONFLICT(id) DO UPDATE SET
               name = excluded.name,
               logo = COALESCE(excluded.logo, colleges.logo),
               status = COALESCE(excluded.status, colleges.status),
               version = colleges.version + 1,
               updated_at = datetime('now')`
          )
            .bind(collegeId, collegeName, collegeLogo, collegeStatus)
            .run();
          const saved = await env.DB.prepare('SELECT * FROM colleges WHERE id = ?').bind(collegeId).first();
          await invalidateCatalogCache(env, 'colleges');
          return jsonResponse({
            status: 'ok',
            success: true,
            college: saved || { id: collegeId, name: collegeName, logo: collegeLogo, status: collegeStatus },
            request_id: body.p_request_id || body.request_id || null
          }, 200, reqOrigin);
        }

        if (rpcName === 'academic_create_global_stream_template_with_audit') {
          const id = body.p_id || body.id || crypto.randomUUID();
          await env.DB.prepare(
            `INSERT INTO global_stream_templates (id, stream_key, name, icon, sort_order, is_active, version)
             VALUES (?, ?, ?, ?, ?, ?, 1)`
          )
            .bind(id, body.p_stream_key || body.stream_key, body.p_name || body.name, body.p_icon || body.icon || '🎓', Number(body.p_sort_order ?? body.sort_order ?? 0), body.p_is_active === false ? 0 : 1)
            .run();
          const created = await env.DB.prepare('SELECT * FROM global_stream_templates WHERE id = ?').bind(id).first();
          return jsonResponse({
            status: 'ok',
            success: true,
            id,
            stream: created ? normalizeRowForClient('global_stream_templates', created, true) : null,
            request_id: body.p_request_id || body.request_id || null
          }, 200, reqOrigin);
        }

        if (rpcName === 'academic_update_global_stream_template_with_audit') {
          const targetId = body.p_id || body.id;
          const existing = await env.DB.prepare('SELECT * FROM global_stream_templates WHERE id = ?').bind(targetId).first();
          if (!existing) {
            return jsonResponse({ status: 'not_found', error: 'Global stream template not found.' }, 200, reqOrigin);
          }
          await env.DB.prepare(
            `UPDATE global_stream_templates
             SET name = COALESCE(?, name), icon = COALESCE(?, icon),
                 sort_order = COALESCE(?, sort_order), is_active = COALESCE(?, is_active),
                 version = version + 1, updated_at = datetime('now')
             WHERE id = ?`
          )
            .bind(body.p_name ?? body.name ?? null, body.p_icon ?? body.icon ?? null, body.p_sort_order ?? body.sort_order ?? null, body.p_is_active === undefined ? null : (body.p_is_active ? 1 : 0), targetId)
            .run();
          const updated = await env.DB.prepare('SELECT * FROM global_stream_templates WHERE id = ?').bind(targetId).first();
          return jsonResponse({
            status: 'ok',
            success: true,
            stream: updated ? normalizeRowForClient('global_stream_templates', updated, true) : null,
            request_id: body.p_request_id || body.request_id || null
          }, 200, reqOrigin);
        }

        if (rpcName === 'academic_create_global_branch_template_with_audit') {
          const id = body.p_id || body.id || crypto.randomUUID();
          await env.DB.prepare(
            `INSERT INTO global_branch_templates (id, stream_template_id, branch_key, name, icon, sort_order, is_active, version)
             VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
          )
            .bind(id, body.p_stream_template_id || body.stream_template_id || null, body.p_branch_key || body.branch_key, body.p_name || body.name, body.p_icon || body.icon || '💻', Number(body.p_sort_order ?? body.sort_order ?? 0), body.p_is_active === false ? 0 : 1)
            .run();
          const created = await env.DB.prepare('SELECT * FROM global_branch_templates WHERE id = ?').bind(id).first();
          return jsonResponse({
            status: 'ok',
            success: true,
            id,
            branch: created ? normalizeRowForClient('global_branch_templates', created, true) : null,
            request_id: body.p_request_id || body.request_id || null
          }, 200, reqOrigin);
        }

        if (rpcName === 'academic_update_global_branch_template_with_audit') {
          const targetId = body.p_id || body.id;
          const existing = await env.DB.prepare('SELECT * FROM global_branch_templates WHERE id = ?').bind(targetId).first();
          if (!existing) {
            return jsonResponse({ status: 'not_found', error: 'Global branch template not found.' }, 200, reqOrigin);
          }
          await env.DB.prepare(
            `UPDATE global_branch_templates
             SET name = COALESCE(?, name), icon = COALESCE(?, icon),
                 sort_order = COALESCE(?, sort_order), is_active = COALESCE(?, is_active),
                 version = version + 1, updated_at = datetime('now')
             WHERE id = ?`
          )
            .bind(body.p_name ?? body.name ?? null, body.p_icon ?? body.icon ?? null, body.p_sort_order ?? body.sort_order ?? null, body.p_is_active === undefined ? null : (body.p_is_active ? 1 : 0), targetId)
            .run();
          const updated = await env.DB.prepare('SELECT * FROM global_branch_templates WHERE id = ?').bind(targetId).first();
          return jsonResponse({
            status: 'ok',
            success: true,
            branch: updated ? normalizeRowForClient('global_branch_templates', updated, true) : null,
            request_id: body.p_request_id || body.request_id || null
          }, 200, reqOrigin);
        }

        return jsonResponse({ error: `Unknown RPC: ${rpcName}` }, 404, reqOrigin);
      }

      // 7. Generic Compatibility Query Route (Used by js/db-client.js & server.js)
      // ─── Public Referral Code Lookup (safe — no email/uid exposed) ───
      if (path === '/api/referral/lookup' && request.method === 'GET') {
        const code = String(url.searchParams.get('code') || '').trim().toUpperCase();
        if (!code || code.length < 4 || code.length > 20) {
          return jsonResponse({ valid: false }, 200, reqOrigin);
        }
        try {
          const row = await env.DB.prepare(
            'SELECT full_name, referral_code FROM users WHERE UPPER(referral_code) = ? LIMIT 1'
          ).bind(code).first();
          if (!row) return jsonResponse({ valid: false }, 200, reqOrigin);
          const firstName = String(row.full_name || 'Member').trim().split(/\s+/)[0];
          return jsonResponse({ valid: true, referral_code: row.referral_code, name: firstName }, 200, reqOrigin);
        } catch (err) {
          return jsonResponse({ valid: false, error: err.message }, 500, reqOrigin);
        }
      }

      // ─── Authenticated Atomic Referral Claim (NO XP/SP · 15 unique email => 1 Mo Scholar Pro) ───
      if (path === '/api/referral/claim' && request.method === 'POST') {
        let user = null;
        try {
          user = await verifyFirebaseToken(request.headers.get('Authorization'), env.FIREBASE_PROJECT_ID || 'skill-notes');
        } catch (authErr) {
          return jsonResponse({ success: false, error: authErr.message || 'Unauthorized' }, 401, reqOrigin);
        }
        if (!user || !user.uid || !user.email) {
          return jsonResponse({ success: false, error: 'Unauthorized' }, 401, reqOrigin);
        }
        let body = {};
        try { body = await request.json(); } catch (_) {}
        const code = String(body.referral_code || '').trim().toUpperCase();
        const visitorEmail = String(user.email).trim().toLowerCase();
        if (!code) return jsonResponse({ success: false, skipped: true, reason: 'missing_code' }, 200, reqOrigin);

        try {
          const owner = await env.DB.prepare(
            'SELECT uid, email, full_name, referral_count, plan_id, plan_expiry FROM users WHERE UPPER(referral_code) = ? LIMIT 1'
          ).bind(code).first();
          if (!owner) return jsonResponse({ success: false, skipped: true, reason: 'invalid_code' }, 200, reqOrigin);
          if (owner.uid === user.uid || String(owner.email || '').toLowerCase() === visitorEmail) {
            return jsonResponse({ success: false, skipped: true, reason: 'self_referral' }, 200, reqOrigin);
          }

          const priorEmail = await env.DB.prepare(
            'SELECT id FROM referral_visits WHERE LOWER(visitor_email) = ? LIMIT 1'
          ).bind(visitorEmail).first();
          if (priorEmail) {
            return jsonResponse({ success: false, skipped: true, reason: 'email_already_referred' }, 200, reqOrigin);
          }

          const visitId = crypto.randomUUID();
          const nowIso = new Date().toISOString();
          await env.DB.prepare(
            'INSERT INTO referral_visits (id, referral_code, referrer_uid, visitor_id, visitor_email, converted, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)'
          ).bind(visitId, code, owner.uid, user.uid, visitorEmail, nowIso).run();

          const newCount = Number(owner.referral_count || 0) + 1;
          let proUnlocked = false;
          if (newCount >= 15) {
            const nowMs = Date.now();
            const nowIsoRef = new Date(nowMs).toISOString();
            const dayMs = 24 * 60 * 60 * 1000;
            let proMs = 30 * dayMs;
            let arenaMs = 0;

            try {
              const { results: existingSubs } = await env.DB.prepare(
                `SELECT id, plan_tier, starts_at, ends_at, status FROM user_subscriptions WHERE uid = ? AND status IN ('active', 'queued')`
              ).bind(owner.uid).all();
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
                  await env.DB.prepare(`UPDATE user_subscriptions SET status = 'expired', updated_at = ? WHERE id = ?`).bind(nowIsoRef, s.id).run();
                }
              } else if (owner.plan_expiry && new Date(owner.plan_expiry).getTime() > nowMs) {
                const rem = new Date(owner.plan_expiry).getTime() - nowMs;
                const t = String(owner.plan_id || '').toLowerCase();
                if (t === 'pro' || t.startsWith('pro_')) proMs += rem;
                else if (t === 'coding_arena' || t.startsWith('coding_arena_')) arenaMs += rem;
              }
              const proEndIso = new Date(nowMs + proMs).toISOString();
              await env.DB.prepare(
                `INSERT INTO user_subscriptions (id, uid, plan_tier, duration_days, starts_at, ends_at, source, payment_id, status, created_at, updated_at)
                 VALUES (?, ?, 'pro', ?, ?, ?, 'referral', ?, 'active', ?, ?)`
              ).bind(crypto.randomUUID(), owner.uid, Math.max(1, Math.round(proMs / dayMs)), nowIsoRef, proEndIso, `ref_${owner.uid}_${newCount}`, nowIsoRef, nowIsoRef).run();
              if (arenaMs > 0) {
                const arenaEndIso = new Date(nowMs + proMs + arenaMs).toISOString();
                await env.DB.prepare(
                  `INSERT INTO user_subscriptions (id, uid, plan_tier, duration_days, starts_at, ends_at, source, status, created_at, updated_at)
                   VALUES (?, ?, 'coding_arena', ?, ?, ?, 'queued_carryover', 'queued', ?, ?)`
                ).bind(crypto.randomUUID(), owner.uid, Math.max(1, Math.round(arenaMs / dayMs)), proEndIso, arenaEndIso, nowIsoRef, nowIsoRef).run();
              }
              await env.DB.prepare(
                'UPDATE users SET referral_count = ?, plan_id = ?, plan_status = ?, plan_expiry = ?, updated_at = ? WHERE uid = ?'
              ).bind(newCount, 'pro', 'active', proEndIso, nowIsoRef, owner.uid).run();
              proUnlocked = true;
            } catch (_) {
              const expIso = new Date(nowMs + proMs).toISOString();
              await env.DB.prepare(
                'UPDATE users SET referral_count = ?, plan_id = ?, plan_status = ?, plan_expiry = ?, updated_at = ? WHERE uid = ?'
              ).bind(newCount, 'pro', 'active', expIso, nowIso, owner.uid).run();
              proUnlocked = true;
            }
          } else {
            await env.DB.prepare(
              'UPDATE users SET referral_count = ?, updated_at = ? WHERE uid = ?'
            ).bind(newCount, nowIso, owner.uid).run();
          }

          // Immediately invalidate user plan & leaderboard/catalog cache so Leaderboard, Profile & Admin update live!
          _userPlanMemCache.delete(`user_plan:${owner.uid}`);
          await invalidateCatalogCache(env, 'users');

          return jsonResponse({
            success: true,
            referral_count: newCount,
            goal: 15,
            pro_unlocked: proUnlocked
          }, 200, reqOrigin);
        } catch (err) {
          return jsonResponse({ success: false, error: err.message }, 500, reqOrigin);
        }
      }

      if (request.method === 'POST' && path === '/api/db/query') {
        const rl = await checkRateLimit(request, env, 'query', 300);
        if (!rl.allowed) return jsonResponse({ error: 'Too many requests. Please slow down a moment.' }, 429, reqOrigin);
        const body = await request.json();
        const {
          table: rawTable,
          action = 'select',
          columns = '*',
          filters = [],
          orExpr = null,
          order = null,
          limit = null,
          offset = null,
          data = null,
          single = false,
          countOnly = false
        } = body;

        const { table, forcedFilters } = resolveTableAlias(rawTable);
        const allowedCols = TABLE_COLUMNS[table];
        if (!allowedCols) return jsonResponse({ error: 'Invalid table' }, 400, reqOrigin);

        if (table === 'generated_papers' && !globalThis._skmGenPapersReady) {
          await env.DB.prepare(
            `CREATE TABLE IF NOT EXISTS generated_papers (
              id TEXT PRIMARY KEY,
              subject_id TEXT,
              subject_name TEXT NOT NULL,
              exam_type TEXT NOT NULL,
              content TEXT NOT NULL,
              generated_by TEXT,
              created_at TEXT DEFAULT (datetime('now'))
            )`
          ).run();
          await env.DB.prepare(
            `CREATE INDEX IF NOT EXISTS idx_gen_papers_lookup ON generated_papers(subject_name, exam_type)`
          ).run().catch(() => {});
          globalThis._skmGenPapersReady = true;
        }
        if (table === 'ai_outputs' && !globalThis._skmAiOutputsReady) {
          await env.DB.prepare(
            `CREATE TABLE IF NOT EXISTS ai_outputs (
              id TEXT PRIMARY KEY,
              user_uid TEXT NOT NULL,
              type TEXT,
              subject TEXT,
              content TEXT,
              created_at TEXT DEFAULT (datetime('now'))
            )`
          ).run();
          await env.DB.prepare(
            `CREATE INDEX IF NOT EXISTS idx_ai_outputs_user ON ai_outputs(user_uid, created_at)`
          ).run().catch(() => {});
          globalThis._skmAiOutputsReady = true;
        }
        if (table === 'note_bookmarks' && !globalThis._skmBookmarksReady) {
          await env.DB.prepare(
            `CREATE TABLE IF NOT EXISTS note_bookmarks (
              id TEXT PRIMARY KEY,
              user_uid TEXT NOT NULL,
              note_id TEXT NOT NULL,
              title TEXT,
              url TEXT,
              subject TEXT,
              semester TEXT,
              created_at TEXT DEFAULT (datetime('now'))
            )`
          ).run();
          await env.DB.prepare(
            `CREATE INDEX IF NOT EXISTS idx_bookmarks_user ON note_bookmarks(user_uid, note_id)`
          ).run().catch(() => {});
          globalThis._skmBookmarksReady = true;
        }
        if (table === 'note_reports' && !globalThis._skmReportsReady) {
          await env.DB.prepare(
            `CREATE TABLE IF NOT EXISTS note_reports (
              id TEXT PRIMARY KEY,
              note_id TEXT NOT NULL,
              reported_by TEXT,
              reason TEXT,
              status TEXT DEFAULT 'pending',
              created_at TEXT DEFAULT (datetime('now'))
            )`
          ).run();
          await env.DB.prepare(
            `CREATE INDEX IF NOT EXISTS idx_reports_user ON note_reports(reported_by, note_id)`
          ).run().catch(() => {});
          globalThis._skmReportsReady = true;
        }

        const internal = isInternalCall(request, env);
        let user = null;
        if (!internal && request.headers.get('Authorization')) {
          user = await verifyFirebaseToken(request.headers.get('Authorization'), env.FIREBASE_PROJECT_ID || 'skill-notes');
        }
        const isSuper = internal || isSuperAdminUser(user);

        // Auth checks
        if (action === 'select') {
          if (!internal && !PUBLIC_READ_TABLES.has(rawTable) && !PUBLIC_READ_TABLES.has(table)) {
            if (!user) return jsonResponse({ error: 'Authentication required' }, 401, reqOrigin);
          }
        } else {
          if (!internal && !user) return jsonResponse({ error: 'Authentication required' }, 401, reqOrigin);
          if (!internal && SUPER_ADMIN_ONLY_WRITE_TABLES.has(table)) {
            if (!isSuper) return jsonResponse({ error: 'Super Admin permission required' }, 403, reqOrigin);
          } else if (!internal && ADMIN_WRITE_TABLES.has(table)) {
            const admin = await isAdminUser(env, user);
            if (!admin) return jsonResponse({ error: 'Admin permission required' }, 403, reqOrigin);
          }
        }

        const allFilters = [...forcedFilters, ...(Array.isArray(filters) ? filters : [])];
        if (action === 'select' && !isSuper && table === 'payment_logs') {
          allFilters.push({ col: 'firebase_uid', op: 'eq', val: user.uid });
        }
        if (action === 'select' && !isSuper && table === 'note_bookmarks') {
          allFilters.push({ col: 'user_uid', op: 'eq', val: user.uid });
        }
        if (action === 'select' && !isSuper && table === 'ai_outputs') {
          allFilters.push({ col: 'user_uid', op: 'eq', val: user.uid });
        }
        if (action === 'select' && !isSuper && table === 'note_reports') {
          if (!(await isAdminUser(env, user))) {
            allFilters.push({ col: 'reported_by', op: 'eq', val: user.uid });
          }
        }

        if (action === 'select') {
          const { sql: whereSql, params } = buildWhere(table, allowedCols, allFilters, orExpr);
          if (countOnly) {
            const cStmt = env.DB.prepare(`SELECT COUNT(*) AS cnt FROM ${table} ${whereSql}`);
            const cRow = params.length ? await cStmt.bind(...params).first() : await cStmt.first();
            return jsonResponse({ data: [], count: cRow?.cnt || 0, error: null }, 200, reqOrigin);
          }

          let selectCols = '*';
          if (columns && columns !== '*') {
            const picked = String(columns)
              .split(',')
              .map((c) => mapColumnAlias(table, c.trim()))
              .filter((c) => allowedCols.has(c));
            if (table === 'notes' && picked.length && !picked.includes('id')) picked.unshift('id');
            if (table === 'users' && picked.length && !picked.includes('uid')) picked.unshift('uid');
            if (picked.length) selectCols = [...new Set(picked)].join(', ');
          }
          // Public leaderboard safety: never expose emails/plan tokens on unauthenticated users select
          if (!internal && table === 'users' && !user) {
            selectCols = 'uid, full_name, avatar_url, college_id, college_name, branch_id, xp, streak, uploads, focusminutes, referral_count, referral_points, coding_xp, coding_streak';
          }

          let orderSql = '';
          if (order && order.col) {
            const orderCol = mapColumnAlias(table, order.col);
            if (allowedCols.has(orderCol)) {
              orderSql = `ORDER BY ${orderCol} ${order.ascending === false ? 'DESC' : 'ASC'}`;
            }
          }
          const cacheTableKey = CACHEABLE_CATALOG_TABLES.has(rawTable) ? rawTable : (CACHEABLE_CATALOG_TABLES.has(table) ? table : null);
          let cacheKey = null;
          if (!internal && cacheTableKey) {
            cacheKey = await buildCatalogCacheKey(env, cacheTableKey, { rawTable, selectCols, allFilters, orExpr, order, limit, offset, single });
            const cachedPayload = _memGet(_catalogMemCache, cacheKey);
            if (cachedPayload) {
              return jsonResponse({ ...cachedPayload, cached: true }, 200, reqOrigin);
            }
          }

          const limitSql = limit ? `LIMIT ${Math.min(1000, Math.max(1, Number(limit)))}` : '';
          const offsetSql = offset ? `OFFSET ${Math.max(0, Number(offset))}` : '';
          const stmt = env.DB.prepare(`SELECT ${selectCols} FROM ${table} ${whereSql} ${orderSql} ${limitSql} ${offsetSql}`);
          const { results } = params.length ? await stmt.bind(...params).all() : await stmt.all();

          const isCallerAdmin = isSuper || (user ? await isAdminUser(env, user) : false);
          const cleanResults = (results || []).map((r) => {
            const norm = normalizeRowForClient(table, r, internal);
            if (!isSuper && table === 'pricing_config' && norm && typeof norm === 'object') {
              norm.coupons = filterPublicSeasonalCoupons(norm.coupons);
            }
            if (!isSuper && table === 'users' && norm && typeof norm === 'object') {
              const rowUid = norm.uid || norm.id;
              if (!user || rowUid !== user.uid) {
                delete norm.plan_id;
                delete norm.plan_status;
                delete norm.plan_expiry;
                delete norm.role;
                delete norm.ai_coach_count;
                delete norm.ai_coach_last_reset;
                delete norm.model_papers_count;
                delete norm.model_papers_last_reset;
                if (!isCallerAdmin) delete norm.email;
              }
            }
            return norm;
          });
          const responsePayload = { data: single ? (cleanResults[0] || null) : cleanResults, count: cleanResults.length, error: null };
          if (cacheKey) {
            const ttlMs = cacheTableKey === 'approved_notes' ? 60000 : 120000;
            _memSet(_catalogMemCache, cacheKey, responsePayload, ttlMs, 250);
          }
          return jsonResponse(responsePayload, 200, reqOrigin);
        }

        if (action === 'insert' || action === 'upsert') {
          const rows = Array.isArray(data) ? data : [data];
          const savedRows = [];
          for (const rawRow of rows) {
            if (!rawRow || typeof rawRow !== 'object') continue;
            const row = mapRowAliasesForWrite(table, rawRow);
            if (!isSuper && table === 'users') {
              if (!(await isAdminUser(env, user))) {
                row.uid = user.uid;
              }
              delete row.plan_id;
              delete row.plan_status;
              delete row.plan_expiry;
              delete row.role;
            }
            if (table === 'note_bookmarks' && !internal && user) {
              row.user_uid = user.uid;
              if (!row.id && row.note_id) row.id = `${user.uid}_${row.note_id}`;
            }
            if (table === 'ai_outputs' && !internal && user) {
              row.user_uid = user.uid;
            }
            if (table === 'note_reports' && !internal && user) {
              row.reported_by = user.uid;
              row.status = 'pending';
            }
            if (table === 'notes') {
              if (rawTable === 'approved_notes') row.status = 'approved';
              else if (rawTable === 'pending_notes') {
                row.status = 'pending';
                if (!internal && user) row.uploader_uid = user.uid;
              }
            }
            if (table === 'payment_logs') {
              if (!row.id) row.id = crypto.randomUUID();
              if (row.firebase_uid && (!row.user_name || !row.user_email)) {
                const uRow = await env.DB.prepare('SELECT full_name, email FROM users WHERE uid = ? LIMIT 1')
                  .bind(row.firebase_uid)
                  .first();
                if (uRow) {
                  row.user_name = row.user_name || uRow.full_name || null;
                  row.user_email = row.user_email || uRow.email || null;
                }
              }
            }
            if (!row.id && table !== 'users' && table !== 'pricing_config' && table !== 'dashboard_stats') {
              row.id = crypto.randomUUID();
            }
            const keys = Object.keys(row).filter((k) => allowedCols.has(k));
            if (!keys.length) continue;
            const vals = keys.map((k) => {
              const v = row[k];
              if (typeof v === 'boolean') return v ? 1 : 0;
              if (v !== null && typeof v === 'object') return JSON.stringify(v);
              return v;
            });
            const verb = (action === 'upsert' || (table === 'notes' && rawTable === 'approved_notes')) ? 'INSERT' : 'INSERT';
            const pkCol = table === 'users' ? 'uid' : 'id';
            let handledEmailConflict = false;
            if (table === 'users' && action === 'upsert' && row.email) {
              const emailOwner = await env.DB.prepare('SELECT uid FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1')
                .bind(String(row.email).trim())
                .first();
              if (emailOwner && emailOwner.uid !== row.uid) {
                const callerOwnsEmail = internal || (user?.email && String(user.email).trim().toLowerCase() === String(row.email).trim().toLowerCase());
                if (callerOwnsEmail) {
                  const updateKeys = keys.filter((k) => k !== 'uid' && k !== 'email');
                  if (updateKeys.length) {
                    const uVals = updateKeys.map((k) => {
                      const v = row[k];
                      if (typeof v === 'boolean') return v ? 1 : 0;
                      if (v !== null && typeof v === 'object') return JSON.stringify(v);
                      return v;
                    });
                    await env.DB.prepare(`UPDATE users SET ${updateKeys.map((k) => `${k} = ?`).join(', ')} WHERE uid = ?`)
                      .bind(...uVals, emailOwner.uid)
                      .run();
                  }
                  handledEmailConflict = true;
                  const saved = await env.DB.prepare('SELECT * FROM users WHERE uid = ? LIMIT 1').bind(emailOwner.uid).first();
                  savedRows.push(saved ? normalizeRowForClient(table, saved, internal) : row);
                } else {
                  delete row.email;
                }
              }
            }
            if (!handledEmailConflict) {
              const finalKeys = Object.keys(row).filter((k) => allowedCols.has(k));
              const finalVals = finalKeys.map((k) => {
                const v = row[k];
                if (typeof v === 'boolean') return v ? 1 : 0;
                if (v !== null && typeof v === 'object') return JSON.stringify(v);
                return v;
              });
              if (action === 'upsert' || (table === 'notes' && rawTable === 'approved_notes')) {
                const updateKeys = finalKeys.filter((k) => k !== pkCol);
                const conflictSql = updateKeys.length
                  ? `ON CONFLICT(${pkCol}) DO UPDATE SET ${updateKeys.map((k) => `${k} = excluded.${k}`).join(', ')}`
                  : `ON CONFLICT(${pkCol}) DO NOTHING`;
                await env.DB.prepare(`${verb} INTO ${table} (${finalKeys.join(', ')}) VALUES (${finalKeys.map(() => '?').join(', ')}) ${conflictSql}`)
                  .bind(...finalVals)
                  .run();
              } else {
                await env.DB.prepare(`${verb} INTO ${table} (${finalKeys.join(', ')}) VALUES (${finalKeys.map(() => '?').join(', ')})`)
                  .bind(...finalVals)
                  .run();
              }
              const pkVal = row[pkCol];
              if ((single || table === 'payment_logs') && pkVal !== undefined && pkVal !== null) {
                const saved = await env.DB.prepare(`SELECT * FROM ${table} WHERE ${pkCol} = ? LIMIT 1`).bind(pkVal).first();
                savedRows.push(saved ? normalizeRowForClient(table, saved, internal) : row);
              } else {
                savedRows.push(row);
              }
            }
          }
          if (table === 'pricing_config') {
            _pricingMemCache.clear();
            _userPlanMemCache.clear();
          }
          if (table === 'users') {
            for (const rawRow of rows) {
              const targetUid = rawRow?.uid || rawRow?.id || rawRow?.firebase_uid;
              if (targetUid) _userPlanMemCache.delete(`user_plan:${targetUid}`);
            }
          }
          await invalidateCatalogCache(env, table);
          return jsonResponse({ data: single ? (savedRows[0] || null) : savedRows, error: null }, 200, reqOrigin);
        }

        if (action === 'update') {
          if (!data || typeof data !== 'object') return jsonResponse({ error: 'Missing update data' }, 400, reqOrigin);
          const mappedData = mapRowAliasesForWrite(table, data);
          if (!isSuper && table === 'users') {
            if (!(await isAdminUser(env, user))) {
              allFilters.push({ col: 'uid', op: 'eq', val: user.uid });
            }
            delete mappedData.plan_id;
            delete mappedData.plan_status;
            delete mappedData.plan_expiry;
            delete mappedData.role;
          }
          const keys = Object.keys(mappedData).filter((k) => allowedCols.has(k));
          if (!keys.length) return jsonResponse({ error: 'No valid columns to update' }, 400, reqOrigin);
          const setVals = keys.map((k) => {
            const v = mappedData[k];
            if (typeof v === 'boolean') return v ? 1 : 0;
            if (v !== null && typeof v === 'object') return JSON.stringify(v);
            return v;
          });
          const setClauses = keys.map((k) => `${k} = ?`);
          if (
            (table === 'colleges' || table === 'academic_streams' || table === 'academic_branches' ||
             table === 'global_stream_templates' || table === 'global_branch_templates')
          ) {
            if (!keys.includes('version') && allowedCols.has('version')) {
              setClauses.push('version = version + 1');
            }
            if (!keys.includes('updated_at') && allowedCols.has('updated_at')) {
              setClauses.push("updated_at = datetime('now')");
            }
          }
          const { sql: whereSql, params } = buildWhere(table, allowedCols, allFilters, orExpr);
          if (!whereSql) return jsonResponse({ error: 'Update requires a filter' }, 400, reqOrigin);
          await env.DB.prepare(`UPDATE ${table} SET ${setClauses.join(', ')} ${whereSql}`)
            .bind(...setVals, ...params)
            .run();
          if (table === 'pricing_config') {
            _pricingMemCache.clear();
            _userPlanMemCache.clear();
          }
          if (table === 'users') {
            const uidFilter = allFilters.find((f) => mapColumnAlias('users', f?.col) === 'uid' && f?.op === 'eq' && f?.val);
            if (uidFilter) _userPlanMemCache.delete(`user_plan:${uidFilter.val}`);
          }
          await invalidateCatalogCache(env, table);
          return jsonResponse({ data: [mappedData], error: null }, 200, reqOrigin);
        }

        if (action === 'delete') {
          let extraOwnerSql = '';
          const extraOwnerParams = [];
          if (!internal && !(await isAdminUser(env, user))) {
            if (table === 'note_bookmarks' && !internal && user) {
              row.user_uid = user.uid;
              if (!row.id && row.note_id) row.id = `${user.uid}_${row.note_id}`;
            }
            if (table === 'ai_outputs' && !internal && user) {
              row.user_uid = user.uid;
            }
            if (table === 'note_reports' && !internal && user) {
              row.reported_by = user.uid;
              row.status = 'pending';
            }
            if (table === 'notes') {
              if (user.email) {
                extraOwnerSql = ' (uploader_uid = ? OR LOWER(uploader_email) = LOWER(?))';
                extraOwnerParams.push(user.uid, user.email);
              } else {
                allFilters.push({ col: 'uploader_uid', op: 'eq', val: user.uid });
              }
            } else if (table === 'note_bookmarks') {
              allFilters.push({ col: 'user_uid', op: 'eq', val: user.uid });
            } else {
              return jsonResponse({ error: 'Admin permission required' }, 403, reqOrigin);
            }
          }
          const { sql: whereSql, params } = buildWhere(table, allowedCols, allFilters, orExpr);
          if (!whereSql) return jsonResponse({ error: 'Delete requires a filter' }, 400, reqOrigin);
          const finalWhere = extraOwnerSql ? `${whereSql} AND${extraOwnerSql}` : whereSql;
          await env.DB.prepare(`DELETE FROM ${table} ${finalWhere}`).bind(...params, ...extraOwnerParams).run();
          await invalidateCatalogCache(env, table);
          return jsonResponse({ data: [], error: null }, 200, reqOrigin);
        }
      }

      return jsonResponse({ error: 'Not Found' }, 404, reqOrigin);
    } catch (err) {
      const msg = err?.message || 'Internal Error';
      const status = /token|auth|guest|expired|bearer/i.test(msg) ? 401 : 500;
      return jsonResponse({ error: msg }, status, reqOrigin);
    }
  }
};
