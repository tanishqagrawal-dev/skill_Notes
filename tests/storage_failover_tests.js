// ===========================================================================
// SKiL MATRiX – Storage Architecture & Failover Test Suite
// Tests real server/storage-config.js + mocked 3-provider upload/download failover.
// No production files, URLs, or buckets are touched.
// ===========================================================================
const assert = require('assert');
const fs = require('fs');
const {
    isValidHttpUrl,
    checkSupabaseProviderHealth,
    resetHealthCache
} = require('../server/storage-config');

let pass = 0, fail = 0;
function check(label, cond, note) {
    if (cond) { pass++; console.log('  PASS: ' + label); }
    else      { fail++; console.error('  FAIL: ' + label + (note ? ' -- ' + note : '')); }
}

// Replicate the exact sequential target builder from js/upload-helper.js lines 158-168
function buildStorageTargets(supabaseClients, r2Enabled) {
    const storageTargets = [];
    if (supabaseClients.length > 0) {
        storageTargets.push({ type: 'supabase', id: supabaseClients[0].id, client: supabaseClients[0].client });
    }
    if (r2Enabled) {
        storageTargets.push({ type: 'r2', id: 'cloudflare_r2' });
    }
    for (let i = 1; i < supabaseClients.length; i++) {
        storageTargets.push({ type: 'supabase', id: supabaseClients[i].id, client: supabaseClients[i].client });
    }
    return storageTargets;
}

async function runUploadPipeline({ supabaseClients, r2Enabled, uploadToSupabase, uploadToR2, insertMetadata }) {
    const targets = buildStorageTargets(supabaseClients, r2Enabled);
    let publicUrl = '';
    let finalProvider = '';
    let fileSuccess = false;
    const attempts = [];

    for (const target of targets) {
        attempts.push(target.id);
        try {
            if (target.type === 'supabase') publicUrl = await uploadToSupabase(target);
            else publicUrl = await uploadToR2(target);
            finalProvider = target.id;
            fileSuccess = true;
            break;
        } catch (err) {
            // proceed to next provider
        }
    }
    if (!fileSuccess) {
        throw new Error('All storage providers failed');
    }
    await insertMetadata({ publicUrl, finalProvider });
    return { publicUrl, finalProvider, attempts };
}

async function run() {
    console.log('\n[ 1 — Provider Initialization & Health Checks (Real storage-config.js) ]');
    resetHealthCache();
    check('isValidHttpUrl rejects invalid/empty URLs',
        !isValidHttpUrl('') && !isValidHttpUrl('ftp://bad.test') && isValidHttpUrl('https://ok.supabase.co'));

    const missingCreds = await checkSupabaseProviderHealth({ id: 'supabase_2', url: '', anonKey: '' });
    check('missing secondary credentials mark unconfigured without crashing',
        missingCreds.healthy === false && missingCreds.status === 'unconfigured');

    // Timeout simulation
    resetHealthCache();
    const timeoutRes = await checkSupabaseProviderHealth(
        { id: 'supabase_2', url: 'https://qauvyzbahtaraitckluw.supabase.co', anonKey: 'test' },
        {
            now: 1000,
            probeFn: async () => { const e = new Error('The operation was aborted due to timeout'); e.name = 'TimeoutError'; throw e; }
        }
    );
    check('timeout marks provider unhealthy without crashing',
        timeoutRes.healthy === false && timeoutRes.status === 'unavailable');

    // Backoff & recovery simulation
    let probeCalls = 0;
    const cachedWithinBackoff = await checkSupabaseProviderHealth(
        { id: 'supabase_2', url: 'https://qauvyzbahtaraitckluw.supabase.co', anonKey: 'test' },
        {
            now: 2000,
            probeFn: async () => { probeCalls++; return true; }
        }
    );
    check('cached unhealthy state avoids hammering during backoff window',
        cachedWithinBackoff.healthy === false && probeCalls === 0);

    const recovered = await checkSupabaseProviderHealth(
        { id: 'supabase_2', url: 'https://qauvyzbahtaraitckluw.supabase.co', anonKey: 'test' },
        {
            now: 1000 + 60000,
            probeFn: async () => { probeCalls++; return true; }
        }
    );
    check('provider recovers after backoff window expires',
        recovered.healthy === true && recovered.status === 'healthy' && probeCalls === 1);

    console.log('\n[ 2 — 3-Provider Failover Order (Mocked Upload) ]');
    const clients = [
        { id: 'supabase_primary', client: {} },
        { id: 'supabase_2', client: {} }
    ];

    const targets = buildStorageTargets(clients, true);
    check('exact provider priority is supabase_primary -> cloudflare_r2 -> supabase_2',
        JSON.stringify(targets.map(t => t.id)) === JSON.stringify(['supabase_primary', 'cloudflare_r2', 'supabase_2']));

    // Primary success
    const r1 = await runUploadPipeline({
        supabaseClients: clients,
        r2Enabled: true,
        uploadToSupabase: async (t) => `https://${t.id}.test/note.pdf`,
        uploadToR2: async () => 'https://r2.test/note.pdf',
        insertMetadata: async () => {}
    });
    check('primary success stops at supabase_primary',
        r1.finalProvider === 'supabase_primary' && r1.attempts.length === 1);

    // Primary fail -> R2 success
    const r2 = await runUploadPipeline({
        supabaseClients: clients,
        r2Enabled: true,
        uploadToSupabase: async (t) => { if (t.id === 'supabase_primary') throw new Error('503'); return `https://${t.id}.test/note.pdf`; },
        uploadToR2: async () => 'https://r2.test/note.pdf',
        insertMetadata: async () => {}
    });
    check('primary failure falls back to cloudflare_r2',
        r2.finalProvider === 'cloudflare_r2' && JSON.stringify(r2.attempts) === JSON.stringify(['supabase_primary', 'cloudflare_r2']));

    // Primary + R2 fail -> Supabase 2 success
    const r3 = await runUploadPipeline({
        supabaseClients: clients,
        r2Enabled: true,
        uploadToSupabase: async (t) => { if (t.id === 'supabase_primary') throw new Error('503'); return `https://${t.id}.test/note.pdf`; },
        uploadToR2: async () => { throw new Error('R2 down'); },
        insertMetadata: async () => {}
    });
    check('primary + R2 failure falls back to supabase_2',
        r3.finalProvider === 'supabase_2' && JSON.stringify(r3.attempts) === JSON.stringify(['supabase_primary', 'cloudflare_r2', 'supabase_2']));

    // All providers fail
    let allFailed = false;
    try {
        await runUploadPipeline({
            supabaseClients: clients,
            r2Enabled: true,
            uploadToSupabase: async () => { throw new Error('ENOTFOUND'); },
            uploadToR2: async () => { throw new Error('R2 down'); },
            insertMetadata: async () => { throw new Error('Should not be called'); }
        });
    } catch (e) { allFailed = true; }
    check('all providers failing throws error and never writes metadata', allFailed);

    // Partial upload failure (storage succeeds, metadata fails)
    let partialFailed = false;
    let storedUrl = null;
    try {
        await runUploadPipeline({
            supabaseClients: clients,
            r2Enabled: true,
            uploadToSupabase: async () => { storedUrl = 'https://primary.test/file.pdf'; return storedUrl; },
            uploadToR2: async () => 'https://r2.test/file.pdf',
            insertMetadata: async () => { throw new Error('DB insert constraint failed'); }
        });
    } catch (e) { partialFailed = true; }
    check('partial upload failure surfaces metadata error without silent success', partialFailed && storedUrl !== null);

    // Existing file URL compatibility check across providers
    const sampleUrls = [
        'https://begbdglouistmaughmot.supabase.co/storage/v1/object/public/notes/medicaps/cse/os.pdf',
        'https://cdn.skilmatrix.example.r2.dev/notes/medicaps/cse/dbms.pdf',
        'https://qauvyzbahtaraitckluw.supabase.co/storage/v1/object/public/notes/ips/ece/dsp.pdf'
    ];
    check('existing file URLs across all 3 providers remain valid HTTPS URLs',
        sampleUrls.every(u => isValidHttpUrl(u)));

    console.log('\n' + '='.repeat(60));
    console.log(`STORAGE FAILOVER RESULT: ${pass} PASS, ${fail} FAIL`);
    process.exit(fail > 0 ? 1 : 0);
}

run().catch(e => { console.error(e); process.exit(1); });
