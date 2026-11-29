/**
 * SKiL MATRiX — Safe Existing-User `public_profiles` Backfill Script
 * ---------------------------------------------------------------------------
 * STATUS: PREPARED FOR AUTHORIZED EXECUTION ONLY — DO NOT RUN UNATTENDED.
 *
 * Usage:
 *   Dry-run (default, zero writes):  node scripts/backfill_public_profiles.js
 *   Execute (explicit flag needed):  node scripts/backfill_public_profiles.js --execute
 *
 * Guarantees:
 *   • Reads users/{uid} and writes ONLY to public_profiles/{uid}.
 *   • Never modifies or deletes users/{uid} documents.
 *   • Copies ONLY approved public fields: name, avatar, photo, xp, rank, collegeId, updatedAt.
 *   • Never copies email, role, phone, or private metadata.
 *   • Preserves existing public_profiles avatar/photo if already set.
 *   • Never overwrites newer public_profiles data (compares updatedAt).
 *   • Idempotent and batch-processed with progress reporting.
 */

const APPROVED_PUBLIC_FIELDS = ['name', 'avatar', 'photo', 'xp', 'rank', 'collegeId', 'updatedAt'];

function toMillis(val) {
    if (!val) return 0;
    if (typeof val === 'number') return val;
    if (typeof val === 'string') {
        const ms = Date.parse(val);
        return Number.isNaN(ms) ? 0 : ms;
    }
    if (typeof val.toMillis === 'function') return val.toMillis();
    return 0;
}

function buildPublicProfilePayload(userData, existingPublicData = null) {
    const u = userData || {};
    const existing = existingPublicData || {};

    const name = (typeof u.name === 'string' && u.name.trim())
        ? u.name.trim()
        : (typeof existing.name === 'string' && existing.name.trim() ? existing.name.trim() : 'Student');

    // Preserve existing profile pictures/avatars if already present on public_profiles
    const avatar = existing.avatar || u.avatar || u.photo || u.photoURL || null;
    const photo = existing.photo || u.photo || u.avatar || u.photoURL || null;
    const xp = Number.isFinite(Number(u.xp)) ? Math.max(0, Math.floor(Number(u.xp))) : 0;

    const payload = {
        name,
        xp,
        updatedAt: u.updatedAt || new Date().toISOString()
    };
    if (avatar) payload.avatar = avatar;
    if (photo) payload.photo = photo;
    if (existing.rank !== undefined && existing.rank !== null) payload.rank = existing.rank;
    else if (u.rank !== undefined && u.rank !== null) payload.rank = u.rank;
    if (existing.collegeId || u.collegeId) payload.collegeId = existing.collegeId || u.collegeId;

    return payload;
}

async function backfillPublicProfiles(db, options = {}) {
    const dryRun = options.dryRun !== false;
    const batchSize = Math.min(Math.max(Number(options.batchSize) || 200, 1), 400);
    const logger = options.logger || console;

    const stats = {
        dryRun,
        scanned: 0,
        created: 0,
        updated: 0,
        skippedNewerOrUnchanged: 0,
        errors: []
    };

    const usersSnap = await db.collection('users').get();
    const docs = usersSnap.docs || [];

    for (let i = 0; i < docs.length; i += batchSize) {
        const chunk = docs.slice(i, i + batchSize);
        const batch = (!dryRun && typeof db.batch === 'function') ? db.batch() : null;
        let batchOps = 0;

        for (const userDoc of chunk) {
            stats.scanned++;
            const uid = userDoc.id;
            const userData = typeof userDoc.data === 'function' ? userDoc.data() : {};

            try {
                const pubRef = db.collection('public_profiles').doc(uid);
                const pubSnap = await pubRef.get();
                const exists = Boolean(pubSnap && pubSnap.exists);
                const existing = exists && typeof pubSnap.data === 'function' ? pubSnap.data() : null;

                if (exists && existing) {
                    const pubTs = toMillis(existing.updatedAt);
                    const userTs = toMillis(userData.updatedAt);
                    if (pubTs > 0 && userTs > 0 && pubTs > userTs) {
                        stats.skippedNewerOrUnchanged++;
                        continue;
                    }
                }

                const payload = buildPublicProfilePayload(userData, existing);

                if (exists && existing &&
                    existing.name === payload.name &&
                    (existing.avatar || null) === (payload.avatar || null) &&
                    (existing.photo || null) === (payload.photo || null) &&
                    Number(existing.xp || 0) === Number(payload.xp || 0)) {
                    stats.skippedNewerOrUnchanged++;
                    continue;
                }

                if (!dryRun) {
                    if (batch) {
                        batch.set(pubRef, payload, { merge: true });
                        batchOps++;
                    } else {
                        await pubRef.set(payload, { merge: true });
                    }
                }

                if (exists) stats.updated++;
                else stats.created++;
            } catch (err) {
                stats.errors.push({ uid, error: err.message });
            }
        }

        if (!dryRun && batch && batchOps > 0) {
            await batch.commit();
        }

        logger.log?.(
            `[backfill_public_profiles] progress: ${Math.min(i + chunk.length, docs.length)}/${docs.length} ` +
            `(created=${stats.created}, updated=${stats.updated}, skipped=${stats.skippedNewerOrUnchanged}, errors=${stats.errors.length})`
        );
    }

    return stats;
}

if (require.main === module) {
    (async () => {
        require('dotenv').config();
        const admin = require('firebase-admin');
        const execute = process.argv.includes('--execute');

        if (!admin.apps.length) {
            admin.initializeApp({ credential: admin.credential.applicationDefault() });
        }
        const db = admin.firestore();
        const res = await backfillPublicProfiles(db, { dryRun: !execute });
        console.log('Backfill summary:', JSON.stringify(res, null, 2));
        process.exit(res.errors.length > 0 ? 1 : 0);
    })().catch((err) => {
        console.error('Backfill failed:', err.message);
        process.exit(1);
    });
}

module.exports = {
    APPROVED_PUBLIC_FIELDS,
    buildPublicProfilePayload,
    backfillPublicProfiles
};
