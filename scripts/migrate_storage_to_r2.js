/**
 * Phase 3 (Run Tonight When Supabase Storage Unlocks):
 * Migrates all PDFs (`notes.legacy_file_url`) and Supabase logo/avatar URLs
 * into Cloudflare R2 and updates D1 (`notes.r2_key`, `colleges.logo`) automatically.
 *
 * Usage:
 *   node scripts/migrate_storage_to_r2.js
 *
 * Requires in .env / server/.env:
 *   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, R2_PUBLIC_URL
 *   CF_MAIN_API_URL (default https://api.skilmatrix.site)
 *   CF_INTERNAL_SECRET
 */

const fs = require('fs');
const path = require('path');
let S3Client, PutObjectCommand;
try {
  ({ S3Client, PutObjectCommand } = require('@aws-sdk/client-s3'));
} catch {
  ({ S3Client, PutObjectCommand } = require(path.join(__dirname, '../server/node_modules/@aws-sdk/client-s3')));
}

function loadEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq === -1) continue;
    const k = t.slice(0, eq).trim();
    let v = t.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (!process.env[k]) process.env[k] = v;
  }
}
loadEnv(path.join(process.cwd(), '.env'));
loadEnv(path.join(process.cwd(), 'server', '.env'));

const CF_API = (process.env.CF_MAIN_API_URL || 'https://api.skilmatrix.site').replace(/\/+$/, '');
const CF_SECRET = process.env.CF_INTERNAL_SECRET || '';
const R2_BUCKET = process.env.R2_BUCKET_NAME;
const R2_PUBLIC = (process.env.R2_PUBLIC_URL || '').replace(/\/+$/, '');

if (!process.env.R2_ACCOUNT_ID || !process.env.R2_ACCESS_KEY_ID || !process.env.R2_SECRET_ACCESS_KEY || !R2_BUCKET) {
  console.error('❌ Missing R2 credentials in .env / server/.env');
  process.exit(1);
}

const r2 = new S3Client({
  region: 'auto',
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY
  }
});

async function cfQuery(body) {
  const res = await fetch(`${CF_API}/api/db/query`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(CF_SECRET ? { 'X-Internal-Secret': CF_SECRET } : {})
    },
    body: JSON.stringify(body)
  });
  const json = await res.json();
  if (!res.ok || json.error) throw new Error(json.error || `HTTP ${res.status}`);
  return json.data || [];
}

async function migrateUrlToR2(url, keyPrefix, id) {
  let resp;
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      resp = await fetch(url, { signal: AbortSignal.timeout(120000) });
      break;
    } catch (e) {
      lastErr = e;
      if (attempt < 3) await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
  if (!resp) throw lastErr || new Error('fetch failed');
  if (resp.status === 402) throw new Error('Supabase Storage still 402 Payment Required');
  if (!resp.ok) throw new Error(`Download HTTP ${resp.status}`);

  const contentType = resp.headers.get('content-type') || 'application/pdf';
  const buf = Buffer.from(await resp.arrayBuffer());
  const urlPath = new URL(url).pathname;
  const ext = path.extname(urlPath) || (contentType.includes('pdf') ? '.pdf' : '.bin');
  const key = `${keyPrefix}/${id}${ext}`;

  await r2.send(new PutObjectCommand({
    Bucket: R2_BUCKET,
    Key: key,
    Body: buf,
    ContentType: contentType
  }));

  return { key, size: buf.length };
}

async function main() {
  console.log('🚀 Fetching notes with legacy_file_url from D1...');
  const notes = await cfQuery({
    table: 'notes',
    action: 'select',
    columns: 'id, r2_key, legacy_file_url',
    limit: 1000
  });

  let migrated = 0;
  let skipped = 0;
  let failed = 0;
  let abort402 = false;

  const pendingNotes = [];
  for (const n of notes) {
    if (n.r2_key || !n.legacy_file_url || !n.legacy_file_url.includes('supabase.co')) {
      skipped++;
    } else {
      pendingNotes.push(n);
    }
  }
  console.log(`Found ${pendingNotes.length} Supabase notes to migrate (${skipped} skipped).`);

  const CONCURRENCY = 2;
  let idx = 0;
  async function worker() {
    while (idx < pendingNotes.length && !abort402) {
      const n = pendingNotes[idx++];
      try {
        const { key, size } = await migrateUrlToR2(n.legacy_file_url, 'notes', n.id);
        await cfQuery({
          table: 'notes',
          action: 'update',
          filters: [{ col: 'id', op: 'eq', val: n.id }],
          data: { r2_key: key, legacy_file_url: null, file_size: size }
        });
        migrated++;
        console.log(`  ✓ [${migrated + failed}/${pendingNotes.length}] Note ${n.id} -> R2 (${key}, ${Math.round(size / 1024)} KB)`);
      } catch (err) {
        failed++;
        console.warn(`  ✗ Note ${n.id}: ${err.message}`);
        if (err.message.includes('402')) {
          abort402 = true;
          console.error('\n⛔ Supabase Storage is quota-blocked (402). Stopping.');
        }
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  if (abort402) process.exit(1);

  console.log('\nChecking college logos...');
  const colleges = await cfQuery({ table: 'colleges', action: 'select', columns: 'id, logo' });
  for (const c of colleges) {
    if (c.logo && c.logo.includes('supabase.co')) {
      try {
        const { key } = await migrateUrlToR2(c.logo, 'logos', c.id);
        const newUrl = R2_PUBLIC ? `${R2_PUBLIC}/${key}` : c.logo;
        await cfQuery({
          table: 'colleges',
          action: 'update',
          filters: [{ col: 'id', op: 'eq', val: c.id }],
          data: { logo: newUrl }
        });
        console.log(`  ✓ College ${c.id} logo -> ${newUrl}`);
      } catch (err) {
        console.warn(`  ✗ College ${c.id} logo: ${err.message}`);
      }
    }
  }

  console.log('\nChecking user avatars...');
  const users = await cfQuery({ table: 'users', action: 'select', columns: 'uid, avatar_url', limit: 1000 });
  for (const u of users) {
    if (u.avatar_url && u.avatar_url.includes('supabase.co')) {
      try {
        const { key } = await migrateUrlToR2(u.avatar_url, 'avatars', u.uid);
        const newAvatarUrl = `https://api.skilmatrix.site/api/assets/${key}`;
        await cfQuery({
          table: 'users',
          action: 'update',
          filters: [{ col: 'uid', op: 'eq', val: u.uid }],
          data: { avatar_key: key, avatar_url: newAvatarUrl }
        });
        console.log(`  ✓ User ${u.uid} avatar -> ${newAvatarUrl}`);
      } catch (err) {
        console.warn(`  ✗ User ${u.uid} avatar: ${err.message}`);
      }
    }
  }

  console.log(`\n✅ Done! Migrated: ${migrated}, Skipped: ${skipped}, Failed: ${failed}`);
}

main().catch((e) => {
  console.error('❌ Error:', e.message);
  process.exit(1);
});
