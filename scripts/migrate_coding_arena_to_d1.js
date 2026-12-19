/**
 * One-Time Migration Script: Supabase (Coding Arena) -> Cloudflare D1 SQL
 * Run tomorrow once Supabase unlocks:
 *   node scripts/migrate_coding_arena_to_d1.js
 * Then paste the generated SQL into Cloudflare Dashboard -> D1 -> skilmatrix-arena-db -> Console -> Execute.
 */
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
require('dotenv').config({ path: path.join(__dirname, '../server/.env') });
const { getSupabaseClients } = require('../server/storage-config');

function sqlStr(val) {
    return `'${String(val ?? '').replace(/'/g, "''")}'`;
}

async function main() {
    const clients = getSupabaseClients();
    if (!clients.length) {
        console.error('No Supabase clients configured.');
        process.exit(1);
    }

    const sb = clients[0].client;
    console.log('Fetching Coding Arena user progress from Supabase...');

    const { data: users, error } = await sb
        .from('users')
        .select('id, email, name, avatar, collegename, current_coding_level, coding_xp, coding_streak, max_coding_streak, last_coding_date, ca_solved_problems, ca_bookmarks, badges')
        .order('coding_xp', { ascending: false })
        .limit(2000);

    if (error) {
        console.error('Supabase fetch failed:', error.message || error);
        process.exit(1);
    }

    const { data: profiles } = await sb
        .from('profiles')
        .select('id, name, avatar, college')
        .limit(2000);

    const profMap = new Map((profiles || []).map(p => [p.id, p]));

    const rows = (users || []).filter(u =>
        (Number(u.coding_xp) || 0) > 0 ||
        (Number(u.current_coding_level) || 1) > 1 ||
        (u.ca_solved_problems && u.ca_solved_problems !== '[]') ||
        (u.ca_bookmarks && u.ca_bookmarks !== '[]')
    );

    const statements = rows.map(u => {
        const p = profMap.get(u.id);
        const name = p?.name || u.name || (u.email ? u.email.split('@')[0] : 'Scholar');
        const avatar = p?.avatar || u.avatar || '';
        const college = p?.college || u.collegename || '';
        const solved = Array.isArray(u.ca_solved_problems)
            ? JSON.stringify(u.ca_solved_problems)
            : (typeof u.ca_solved_problems === 'string' && u.ca_solved_problems.trim() ? u.ca_solved_problems : '[]');
        const bookmarks = Array.isArray(u.ca_bookmarks)
            ? JSON.stringify(u.ca_bookmarks)
            : (typeof u.ca_bookmarks === 'string' && u.ca_bookmarks.trim() ? u.ca_bookmarks : '[]');
        const contestBadge = Array.isArray(u.badges)
            ? u.badges.find(b => b && typeof b === 'object' && b._caContest)
            : null;
        const contestState = contestBadge ? JSON.stringify(contestBadge) : '';

        return `INSERT INTO arena_progress (user_id, email, name, avatar, college, solved_ids, bookmarks, contest_state, xp, current_level, streak, max_streak, last_coding_date, updated_at) VALUES (${sqlStr(u.id)}, ${sqlStr((u.email || '').toLowerCase())}, ${sqlStr(name)}, ${sqlStr(avatar)}, ${sqlStr(college)}, ${sqlStr(solved)}, ${sqlStr(bookmarks)}, ${sqlStr(contestState)}, ${Number(u.coding_xp) || 0}, ${Number(u.current_level || u.current_coding_level) || 1}, ${Number(u.coding_streak) || 0}, ${Number(u.max_coding_streak) || 0}, ${sqlStr(u.last_coding_date || '')}, datetime('now')) ON CONFLICT(user_id) DO UPDATE SET xp = MAX(arena_progress.xp, excluded.xp), solved_ids = excluded.solved_ids, bookmarks = excluded.bookmarks, contest_state = excluded.contest_state, current_level = MAX(arena_progress.current_level, excluded.current_level), streak = excluded.streak, max_streak = MAX(arena_progress.max_streak, excluded.max_streak);`;
    });

    const outPath = path.join(__dirname, '../database/coding_arena_seed.sql');
    fs.writeFileSync(outPath, statements.join('\n'), 'utf8');
    console.log(`Exported ${rows.length} Coding Arena user records to ${outPath}`);
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
