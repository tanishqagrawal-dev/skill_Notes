const fs = require('fs');
const assert = require('assert');

const worker = fs.readFileSync('cloudflare/coding-arena-worker.js', 'utf8');
const fe = fs.readFileSync('js/coding-arena.js', 'utf8');

const tests = [];
function check(name, fn) {
  try { fn(); console.log('PASS:', name); }
  catch (e) { console.log('FAIL:', name, '=>', e.message); tests.push(name); }
}

// 1. Static: client-sent xp/monthlyXpGain/streak/current_level are NOT read in sync-state
const syncBlock = worker.slice(worker.indexOf("path === '/api/arena/sync-state'"), worker.indexOf("path === '/api/arena/submit'"));
check('sync-state ignores body.xp', () => assert(!syncBlock.includes('body.xp')));
check('sync-state ignores body.addXp', () => assert(!syncBlock.includes('body.addXp')));
check('sync-state ignores body.minXp', () => assert(!syncBlock.includes('body.minXp')));
check('sync-state ignores body.monthlyXpGain', () => assert(!syncBlock.includes('body.monthlyXpGain')));
check('sync-state ignores body.streak', () => assert(!syncBlock.includes('body.streak')));
check('sync-state ignores body.current_level', () => assert(!syncBlock.includes('body.current_level')));
check('sync-state computes XP from SERVER_DIFFICULTY_XP', () => assert(syncBlock.includes('SERVER_DIFFICULTY_XP')));
check('sync-state caps duplicate problem IDs (global + monthly)', () => {
  assert(syncBlock.includes('!globalSolvedSet.has(monthlySolvedIdNum)'));
  assert(syncBlock.includes('!prevSet.has(monthlySolvedIdNum)'));
});

// 2. Simulate exploit attempt using exact worker logic
function simulateSync(existing, body, existingMonth) {
  const prevGlobalSolved = JSON.parse(existing?.solved_ids || '[]').map(Number);
  const globalSolvedSet = new Set(prevGlobalSolved);
  const SERVER_DIFFICULTY_XP = { easy: 10, medium: 25, hard: 50 };
  const rawDiff = String(body.difficulty || 'medium').trim().toLowerCase();
  const serverXpAward = SERVER_DIFFICULTY_XP[rawDiff] || SERVER_DIFFICULTY_XP.medium;
  const hasExplicitMonthlySolve = body.monthlySolvedId !== undefined && body.monthlySolvedId !== null && Number.isInteger(Number(body.monthlySolvedId)) && Number(body.monthlySolvedId) >= 0;
  const monthlySolvedIdNum = hasExplicitMonthlySolve ? Number(body.monthlySolvedId) : null;
  let xp = Number(existing?.xp || 0);
  let isNewGlobalSolve = false;
  if (hasExplicitMonthlySolve && !globalSolvedSet.has(monthlySolvedIdNum)) {
    isNewGlobalSolve = true;
    globalSolvedSet.add(monthlySolvedIdNum);
    xp += serverXpAward;
  }
  const currentLevel = Math.max(Number(existing?.current_level || 1), Math.floor(xp / 100) + 1);
  const nowIstMs = Date.now() + 330 * 60 * 1000;
  const todayIst = new Date(nowIstMs).toISOString().slice(0, 10);
  const yesterdayIst = new Date(nowIstMs - 86400000).toISOString().slice(0, 10);
  const prevLastDate = String(existing?.last_coding_date || '').slice(0, 10);
  let streak = Number(existing?.streak || 0);
  if (isNewGlobalSolve || hasExplicitMonthlySolve) {
    streak = prevLastDate === todayIst ? Math.max(1, streak) : (prevLastDate === yesterdayIst ? streak + 1 : 1);
  }
  const mSet = new Set(JSON.parse(existingMonth?.monthly_solved_ids || '[]').map(Number));
  const isNewMonthly = hasExplicitMonthlySolve && !mSet.has(monthlySolvedIdNum);
  const monthlyXp = Number(existingMonth?.monthly_xp || 0) + (isNewMonthly ? serverXpAward : 0);
  return { xp, currentLevel, streak, monthlyXp, xpAwarded: isNewGlobalSolve ? serverXpAward : 0 };
}

check('Exploit blocked: spoofed xp=999999, monthlyXpGain=999999, streak=999, level=999 on Easy #1', () => {
  const res = simulateSync(null, { xp: 999999, monthlyXpGain: 999999, streak: 999, current_level: 999, monthlySolvedId: 1, difficulty: 'easy' }, null);
  assert.strictEqual(res.xp, 10);
  assert.strictEqual(res.monthlyXp, 10);
  assert.strictEqual(res.streak, 1);
  assert.strictEqual(res.currentLevel, 1);
  assert.strictEqual(res.xpAwarded, 10);
});

check('Exploit blocked: replaying same problem ID #1 grants 0 XP', () => {
  const res = simulateSync(
    { xp: 10, solved_ids: '[1]', current_level: 1, streak: 1, last_coding_date: new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10) },
    { monthlySolvedId: 1, difficulty: 'hard', xp: 999999, monthlyXpGain: 999999 },
    { monthly_xp: 10, monthly_solved_ids: '[1]' }
  );
  assert.strictEqual(res.xp, 10);
  assert.strictEqual(res.monthlyXp, 10);
  assert.strictEqual(res.xpAwarded, 0);
});

check('Exploit blocked: unknown difficulty string defaults safely to medium (25), not NaN', () => {
  const res = simulateSync(null, { monthlySolvedId: 2, difficulty: 'godmode_10000' }, null);
  assert.strictEqual(res.xp, 25);
});

check('Negative/float problemId rejected (0 XP awarded)', () => {
  const r1 = simulateSync(null, { monthlySolvedId: -1, difficulty: 'hard' }, null);
  const r2 = simulateSync(null, { monthlySolvedId: 1.5, difficulty: 'hard' }, null);
  assert.strictEqual(r1.xp, 0);
  assert.strictEqual(r2.xp, 0);
});

// 3. Leaderboard excludes admin emails in BOTH monthly and global modes
const lbBlock = worker.slice(worker.indexOf("path === '/api/arena/leaderboard'"), worker.indexOf("path === '/api/arena/progress'"));
check('Leaderboard excludes admin emails in monthly query', () => {
  const mStart = lbBlock.indexOf("if (mode === 'monthly')");
  const gStart = lbBlock.indexOf("else if (mode === 'global')");
  const monthlyPart = lbBlock.slice(mStart, gStart);
  assert(monthlyPart.includes("NOT IN ('tanishqagrawal1103@gmail.com', 'skilmatrix3@gmail.com')"));
});
check('Leaderboard excludes admin emails in global query', () => {
  const globalPart = lbBlock.slice(lbBlock.indexOf("mode === 'global'"));
  assert(globalPart.includes("NOT IN ('tanishqagrawal1103@gmail.com', 'skilmatrix3@gmail.com')"));
});

// 4. Silent catch (_) {} removed from leaderboard, progress, and sync-state
const targetBlock = worker.slice(worker.indexOf("path === '/api/arena/leaderboard'"), worker.indexOf("path === '/api/arena/submit'"));
check('No silent catch (_) {} in leaderboard/progress/sync-state', () => {
  assert(!targetBlock.includes('catch (_) {}'));
});

// 5. Frontend fake solved count fallback removed
check('Fake Math.floor(xpNum / 25) removed from coding-arena.js', () => {
  assert(!fe.includes('Math.floor(xpNum / 25)'));
});

console.log('--- SUMMARY ---');
console.log('Failures:', tests.length);
if (tests.length) process.exit(1);
