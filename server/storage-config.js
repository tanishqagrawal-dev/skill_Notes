const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const { createClient } = require('@supabase/supabase-js');

// Dynamically parses all Supabase keys from environment
// Expects: SUPABASE_URL_2, SUPABASE_ANON_KEY_2, SUPABASE_URL_3, etc.
// SUPABASE_URL and SUPABASE_ANON_KEY (no suffix) are treated as primary
function isValidHttpUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return false;
    try {
        const parsed = new URL(value.trim());
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
        return false;
    }
}

function getSupabaseClients() {
    const clients = [];

    // First try the default keys (Primary)
    const defaultUrl = process.env.SUPABASE_URL;
    const defaultKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_ANON_KEY;
    const defaultAnon = process.env.SUPABASE_ANON_KEY || defaultKey;

    if (isValidHttpUrl(defaultUrl) && typeof defaultKey === 'string' && defaultKey.trim()) {
        clients.push({
            id: 'supabase_primary',
            url: defaultUrl.trim(),
            anonKey: defaultAnon.trim(),
            client: createClient(defaultUrl.trim(), defaultKey.trim())
        });
    } else if (defaultUrl || defaultKey) {
        console.warn('⚠️ Invalid or incomplete primary Supabase credentials; skipping primary client.');
    }

    // Now look for numbered keys: SUPABASE_URL_2, SUPABASE_URL_3, etc.
    let index = 2;
    while (index <= 20) {
        const url = process.env[`SUPABASE_URL_${index}`];
        const key = process.env[`SUPABASE_SERVICE_ROLE_KEY_${index}`] ||
            process.env[`SUPABASE_SERVICE_KEY_${index}`] ||
            process.env[`SUPABASE_ANON_KEY_${index}`] ||
            process.env[`SUPABASE_KEY_${index}`];
        const anonKey = process.env[`SUPABASE_ANON_KEY_${index}`] || key;

        if (!url && !key) {
            index++;
            continue;
        }
        if (!isValidHttpUrl(url) || typeof key !== 'string' || !key.trim()) {
            console.warn(`⚠️ Invalid or incomplete credentials for supabase_${index}; marking unconfigured.`);
            index++;
            continue;
        }

        clients.push({
            id: `supabase_${index}`,
            url: url.trim(),
            anonKey: anonKey.trim(),
            client: createClient(url.trim(), key.trim())
        });
        index++;
    }

    return clients;
}

// Cached, non-blocking provider health state with exponential backoff recovery
const providerHealthCache = new Map();
const HEALTHY_CACHE_TTL_MS = 60 * 1000;
const BASE_RETRY_BACKOFF_MS = 30 * 1000;
const MAX_RETRY_BACKOFF_MS = 5 * 60 * 1000;

function resetHealthCache() {
    providerHealthCache.clear();
}

async function defaultProbe(url, anonKey, timeoutMs = 2500) {
    const res = await fetch(`${url.replace(/\/+$/, '')}/rest/v1/`, {
        method: 'HEAD',
        headers: { apikey: anonKey },
        signal: AbortSignal.timeout(timeoutMs)
    });
    // Any HTTP response (including 200, 401, 404) means host is reachable; 5xx means unhealthy
    if (res.status >= 500) {
        throw new Error(`HTTP ${res.status}`);
    }
    return true;
}

async function checkSupabaseProviderHealth(provider, options = {}) {
    const now = options.now ?? Date.now();
    const timeoutMs = options.timeoutMs ?? 2500;
    const probeFn = options.probeFn ?? defaultProbe;

    if (!provider || !isValidHttpUrl(provider.url) || !provider.anonKey) {
        return {
            id: provider?.id || 'unknown',
            healthy: false,
            status: 'unconfigured',
            lastCheckedAt: now,
            nextRetryAt: now + MAX_RETRY_BACKOFF_MS,
            failureCount: 0,
            lastError: 'Missing or invalid URL/anonKey'
        };
    }

    const cached = providerHealthCache.get(provider.id);
    if (cached) {
        if (cached.healthy && (now - cached.lastCheckedAt) < HEALTHY_CACHE_TTL_MS) {
            return cached;
        }
        if (!cached.healthy && now < cached.nextRetryAt) {
            return cached;
        }
    }

    try {
        await probeFn(provider.url, provider.anonKey, timeoutMs);
        const state = {
            id: provider.id,
            healthy: true,
            status: 'healthy',
            lastCheckedAt: now,
            nextRetryAt: 0,
            failureCount: 0,
            lastError: null
        };
        providerHealthCache.set(provider.id, state);
        return state;
    } catch (err) {
        const failureCount = (cached?.failureCount || 0) + 1;
        const backoff = Math.min(BASE_RETRY_BACKOFF_MS * Math.pow(2, failureCount - 1), MAX_RETRY_BACKOFF_MS);
        const message = err?.cause?.code ? `${err.cause.code}: ${err.message}` : (err?.message || 'Unreachable');
        const state = {
            id: provider.id,
            healthy: false,
            status: 'unavailable',
            lastCheckedAt: now,
            nextRetryAt: now + backoff,
            failureCount,
            lastError: message
        };
        providerHealthCache.set(provider.id, state);
        return state;
    }
}

async function getStorageProvidersWithHealth(options = {}) {
    const clients = options.clients ?? getSupabaseClients();
    const healthResults = await Promise.all(
        clients.map(c => checkSupabaseProviderHealth(c, options))
    );
    return clients.map((c, idx) => ({
        id: c.id,
        url: c.url,
        anonKey: c.anonKey,
        healthy: healthResults[idx].healthy,
        status: healthResults[idx].status,
        lastError: healthResults[idx].lastError,
        nextRetryAt: healthResults[idx].nextRetryAt
    }));
}

// Dynamically parses R2 configuration
function getR2Config() {
    // We only need one R2 config for now, but could be made array in future
    const accountId = process.env.R2_ACCOUNT_ID;
    const accessKeyId = process.env.R2_ACCESS_KEY_ID;
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
    const bucketName = process.env.R2_BUCKET_NAME;
    const publicUrlPrefix = process.env.R2_PUBLIC_URL_PREFIX || process.env.R2_PUBLIC_URL; // e.g. https://pub-xxxx.r2.dev

    if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
        return null;
    }

    const s3Client = new S3Client({
        region: 'auto',
        endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
        credentials: {
            accessKeyId,
            secretAccessKey,
        },
    });

    return {
        id: 'r2_primary',
        client: s3Client,
        bucketName,
        publicUrlPrefix
    };
}

async function generateR2UploadUrl(filename, contentType = 'application/pdf') {
    const r2 = getR2Config();
    if (!r2) throw new Error("R2 is not configured");

    const command = new PutObjectCommand({
        Bucket: r2.bucketName,
        Key: filename,
        ContentType: contentType
    });

    // URL expires in 15 minutes
    const uploadUrl = await getSignedUrl(r2.client, command, { expiresIn: 900 });
    const publicUrl = `${r2.publicUrlPrefix}/${filename}`;

    return { uploadUrl, publicUrl };
}

module.exports = {
    getSupabaseClients,
    getStorageProvidersWithHealth,
    checkSupabaseProviderHealth,
    resetHealthCache,
    isValidHttpUrl,
    getR2Config,
    generateR2UploadUrl
};
