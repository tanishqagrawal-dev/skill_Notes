const fs = require('fs');
const path = require('path');

const LOCAL_STORE_PATH = path.join(__dirname, 'certificates-registry.json');

function getArenaWorkerUrl() {
    return (process.env.CF_ARENA_API_URL || process.env.ARENA_WORKER_URL || '')
        .trim()
        .replace(/\/+$/, '')
        .replace(/\/api$/i, '');
}

function getInternalSecret() {
    return (process.env.CF_INTERNAL_SECRET || process.env.INTERNAL_CRON_SECRET || '').trim();
}

function readLocalStore() {
    try {
        if (!fs.existsSync(LOCAL_STORE_PATH)) return {};
        return JSON.parse(fs.readFileSync(LOCAL_STORE_PATH, 'utf8') || '{}');
    } catch (_) {
        return {};
    }
}

function writeLocalStore(data) {
    try {
        fs.writeFileSync(LOCAL_STORE_PATH, JSON.stringify(data, null, 2), 'utf8');
    } catch (e) {
        console.warn('Local certificate registry write failed:', e?.message || e);
    }
}

function sanitizeCid(cid) {
    return String(cid || '').trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48);
}

function toPublicRecord(doc) {
    if (!doc) return null;
    return {
        cid: doc.cid,
        name: doc.name,
        rank: Number(doc.rank) || 1,
        monthKey: doc.monthKey || '',
        monthLabel: doc.monthLabel || doc.monthKey || '',
        monthlyXp: Number(doc.monthlyXp) || 0,
        issueDateStr: doc.issueDateStr || '',
        totalParticipants: doc.totalParticipants != null ? Number(doc.totalParticipants) : null,
        status: doc.status === 'revoked' ? 'revoked' : 'verified',
        issuedAt: doc.issuedAt || null,
        revokedAt: doc.revokedAt || null,
        revokedReason: doc.revokedReason || null
    };
}

/**
 * Records an issued certificate in Cloudflare D1 (via Coding Arena Worker)
 * with local JSON fallback for offline/local development.
 */
async function recordIssuedCertificate({
    cid,
    name,
    rank,
    monthKey = '',
    monthLabel = '',
    monthlyXp = 0,
    issueDateStr = '',
    totalParticipants = null
}) {
    const cleanCid = sanitizeCid(cid);
    if (!cleanCid) throw new Error('Valid certificateId is required.');

    const record = {
        cid: cleanCid,
        name: String(name || 'Scholar').slice(0, 120),
        rank: Math.min(3, Math.max(1, Number(rank) || 1)),
        monthKey: String(monthKey || '').slice(0, 16),
        monthLabel: String(monthLabel || monthKey || '').slice(0, 40),
        monthlyXp: Number(monthlyXp || 0),
        issueDateStr: String(issueDateStr || '').slice(0, 32),
        totalParticipants: totalParticipants != null ? Number(totalParticipants) : null,
        status: 'verified',
        issuedAt: new Date().toISOString(),
        revokedAt: null,
        revokedReason: null
    };

    const workerUrl = getArenaWorkerUrl();
    const secret = getInternalSecret();
    if (workerUrl && secret) {
        try {
            const resp = await fetch(`${workerUrl}/api/arena/certificates/record`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Internal-Secret': secret
                },
                body: JSON.stringify(record)
            });
            if (resp.ok) {
                const json = await resp.json().catch(() => ({}));
                return toPublicRecord(json.certificate || record);
            }
            console.warn(`D1 certificate record HTTP ${resp.status}, falling back to local store`);
        } catch (e) {
            console.warn('D1 certificate registry write fallback to local:', e?.message || e);
        }
    }

    const store = readLocalStore();
    store[cleanCid] = record;
    writeLocalStore(store);
    return toPublicRecord(record);
}

/**
 * Looks up a certificate by ID from Cloudflare D1 (primary) or local JSON fallback.
 * Never returns private fields such as email.
 */
async function lookupCertificate(cid) {
    const cleanCid = sanitizeCid(cid);
    if (!cleanCid) {
        return { verified: false, status: 'not_found', certificate: null };
    }

    const workerUrl = getArenaWorkerUrl();
    if (workerUrl) {
        try {
            const resp = await fetch(`${workerUrl}/api/arena/certificates/verify/${encodeURIComponent(cleanCid)}`, {
                method: 'GET',
                headers: { 'Accept': 'application/json' }
            });
            if (resp.ok) {
                const json = await resp.json().catch(() => null);
                if (json && json.certificate) {
                    const pub = toPublicRecord(json.certificate);
                    return {
                        verified: pub.status === 'verified',
                        status: pub.status,
                        certificate: pub
                    };
                }
            }
            if (resp.status === 404) {
                return { verified: false, status: 'not_found', certificate: null };
            }
        } catch (e) {
            console.warn('D1 certificate lookup fallback to local:', e?.message || e);
        }
    }

    const store = readLocalStore();
    if (store[cleanCid]) {
        const pub = toPublicRecord(store[cleanCid]);
        return {
            verified: pub.status === 'verified',
            status: pub.status,
            certificate: pub
        };
    }

    return { verified: false, status: 'not_found', certificate: null };
}

/**
 * Marks a certificate as revoked in local fallback store (and Cloudflare D1
 * when called directly via the Worker's Super Admin /revoke route).
 */
async function revokeCertificate(cid, reason = '') {
    const cleanCid = sanitizeCid(cid);
    if (!cleanCid) throw new Error('Valid certificateId is required.');

    const patch = {
        status: 'revoked',
        revokedAt: new Date().toISOString(),
        revokedReason: String(reason || 'Revoked by administrator').slice(0, 200)
    };

    const store = readLocalStore();
    if (store[cleanCid]) {
        store[cleanCid] = { ...store[cleanCid], ...patch };
        writeLocalStore(store);
        return toPublicRecord(store[cleanCid]);
    }

    return null;
}

module.exports = {
    sanitizeCid,
    recordIssuedCertificate,
    lookupCertificate,
    revokeCertificate
};
