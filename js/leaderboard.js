// Standalone Leaderboard Script — Unified Cloudflare D1 + Coding Arena Worker

let _lbPollTimer = null;

function _lbEsc(str) {
    return String(str ?? '').replace(/[&<>"']/g, (ch) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
}

function _getLbUserId() {
    const cu = window.currentUser;
    if (cu && !cu.isGuest) return cu.uid || cu.id || null;
    try {
        const stored = JSON.parse(localStorage.getItem('auth_user_full') || 'null');
        if (stored && !stored.isGuest) return stored.uid || stored.id || null;
    } catch (_) {}
    return null;
}

document.addEventListener('DOMContentLoaded', () => {
    renderLeaderboard();
});
window.addEventListener('user-profile-updated', () => {
    const activeTab = document.querySelector('.lb-tab.active')?.dataset?.type;
    if (activeTab && typeof window.loadLeaderboardData === 'function') {
        window.loadLeaderboardData(activeTab);
    }
});

function renderLeaderboard() {
    const contentArea = document.getElementById('tab-content');
    if (!contentArea) return;

    contentArea.innerHTML = `
        <div class="tab-pane active fade-in leaderboard-pane">
            <!-- Header -->
            <div class="leaderboard-header-section">
                <div style="display: flex; align-items: center; gap: 15px;">
                    <h1 class="font-heading lb-main-title" style="margin: 0; line-height: 1.1; letter-spacing: -1.5px;">
                        <span class="lb-title-emoji" style="font-size: 2.5rem; filter: drop-shadow(0 0 15px rgba(255, 215, 0, 0.4)); animation: float 3s ease-in-out infinite;">🏆</span>
                        <span class="lb-glow-text" style="font-size: 2.5rem; background: linear-gradient(135deg, #7B61FF 0%, #00F2FF 100%); -webkit-background-clip: text; -webkit-text-fill-color: transparent; font-weight: 900; text-shadow: 0 10px 20px rgba(123, 97, 255, 0.2);">Leaderboard</span>
                    </h1>
                </div>
                <p style="color: rgba(255, 255, 255, 0.5); font-size: 1.1rem; max-width: 500px; margin-left: 5px;">Compete, contribute, and track your academic standing in real-time across the network.</p>
                <!-- Controls -->
                <div class="lb-tabs-container">
                    <div class="lb-tabs">
                        <div class="lb-tab active lb-3d-tab" data-type="contributor">📤 Top Uploaders</div>
                        <div class="lb-tab lb-3d-tab" data-type="student">🎓 Academic XP</div>
                        <div class="lb-tab lb-3d-tab" data-type="college">🏫 Power Colleges</div>
                        <div class="lb-tab lb-3d-tab" data-type="referral">🔗 Referrals</div>
                        <div class="lb-tab lb-3d-tab" data-type="coders">💻 Elite Coders</div>
                        <div class="lb-tab lb-3d-tab" data-type="neurosprint">🧠 Focus</div>
                    </div>
                </div>
            </div>

            <div class="leaderboard-container">
                <!-- Main Leaderboard List -->
                <div class="leaderboard-main glass-card" style="padding: 2rem;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem; flex-wrap: wrap; gap: 0.75rem;">
                        <div class="time-filters">
                            <div class="time-filter active" data-time="all">All Time</div>
                            <div class="time-filter" data-time="month">Month</div>
                            <div class="time-filter" data-time="week">Week</div>
                            <div class="time-filter" data-time="today">Today</div>
                        </div>
                        <div id="lb-sync-status" style="font-size: 0.8rem; color: var(--text-dim);">
                            Live from Cloud D1 · Auto-refreshes every 60s
                        </div>
                    </div>

                    <div id="lb-list-container" class="leaderboard-list">
                        <p style="text-align:center; padding: 2rem; color: var(--text-dim);">Loading rankings...</p>
                    </div>
                </div>

                <!-- Sidebar / Widget Area -->
                <div class="lb-sidebar">
                    <!-- 1. Personal Rank Tracker -->
                    <div class="personal-rank-card" style="background: linear-gradient(135deg, rgba(123, 97, 255, 0.12), rgba(0, 242, 255, 0.05)); border: 1.5px solid rgba(123, 97, 255, 0.2); box-shadow: 0 15px 35px rgba(0, 0, 0, 0.4); border-radius: 24px; padding: 1.8rem; position: relative; overflow: hidden;">
                        <div style="position: absolute; top: -50px; right: -50px; width: 120px; height: 120px; background: radial-gradient(circle, rgba(0, 242, 255, 0.15) 0%, transparent 70%); pointer-events: none;"></div>
                        <div style="position: relative; z-index: 2;">
                            <h4 style="margin-bottom: 1.25rem; color: white; font-weight: 800; letter-spacing: 0.5px; text-transform: uppercase; font-size: 0.85rem; opacity: 0.8;">Your Standing</h4>
                            <div class="rank-stat">
                                <span class="label">Current Tab Rank</span>
                                <div style="display:flex; align-items:center; gap: 8px;">
                                    <span class="value" id="lb-my-rank">--</span>
                                </div>
                            </div>
                            <div class="rank-stat">
                                <span class="label">Category</span>
                                <div style="display:flex; align-items:center; gap: 8px;">
                                    <span class="value" id="lb-my-category" style="font-size:0.85rem;">Uploaders</span>
                                </div>
                            </div>
                            <div style="margin-top: 1rem; padding-top: 0.5rem; border-top: 1px solid rgba(255,255,255,0.1); display:flex; justify-content:space-between; align-items:center;">
                                <span class="label">Score</span>
                                <span class="value" id="lb-my-score" style="color: var(--secondary);">--</span>
                            </div>
                        </div>
                    </div>

                    <!-- 2. Live Activity Feed -->
                    <div class="glass-card" style="padding: 1.5rem;">
                        <h4 style="margin-bottom: 1rem; font-size: 1rem;">🔴 Live Activity</h4>
                        <div id="activity-feed" class="activity-feed">
                            <p style="font-size:0.85rem; color: var(--text-dim);">Loading recent uploads...</p>
                        </div>
                    </div>

                    <!-- 3. Badges -->
                    <div class="glass-card" style="padding: 1.5rem;">
                        <h4 style="margin-bottom: 1rem; font-size: 1rem;">🎖️ Your Badges</h4>
                        <div style="display:flex; gap: 0.5rem; flex-wrap: wrap;">
                            <span title="Early Adopter" style="font-size: 1.5rem; cursor: help;">🚀</span>
                            <span title="Top Viewer" style="font-size: 1.5rem; cursor: help;">👁️</span>
                            <span title="First Upload" style="font-size: 1.5rem; cursor: help; opacity: 0.3;">📤</span>
                            <span title="Scholar" style="font-size: 1.5rem; cursor: help; opacity: 0.3;">🎓</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;

    initLeaderboardListeners();
}

function initLeaderboardListeners() {
    const typeTabs = document.querySelectorAll('.lb-tab');
    typeTabs.forEach((tab) => {
        tab.onclick = () => {
            document.querySelectorAll('.lb-tab').forEach((t) => t.classList.remove('active'));
            tab.classList.add('active');
            const activeTime = document.querySelector('.time-filter.active')?.dataset.time || 'all';
            updateLeaderboardUI(tab.dataset.type, activeTime);
        };
    });

    const timeFilters = document.querySelectorAll('.time-filter');
    timeFilters.forEach((filter) => {
        filter.onclick = () => {
            document.querySelectorAll('.time-filter').forEach((t) => t.classList.remove('active'));
            filter.classList.add('active');
            const activeType = document.querySelector('.lb-tab.active')?.dataset.type || 'contributor';
            updateLeaderboardUI(activeType, filter.dataset.time);
        };
    });

    updateLeaderboardUI('contributor', 'all');
    startActivityFeed();
}

function _lbFormatScoreLabel(type, val) {
    const num = Number(val || 0);
    if (type === 'student' || type === 'coders') return `${num.toLocaleString()} XP`;
    if (type === 'contributor' || type === 'college') return `${num.toLocaleString()} Uploads`;
    if (type === 'referral') return `${num.toLocaleString()} Refs`;
    if (type === 'neurosprint') return window.formatFocusTime ? window.formatFocusTime(num) : `${num}m`;
    return `${num.toLocaleString()} pts`;
}

function _lbCategoryName(type) {
    const map = {
        contributor: 'Uploaders',
        student: 'Academic XP',
        college: 'Colleges',
        referral: 'Referrals',
        coders: 'Coders',
        neurosprint: 'Focus'
    };
    return map[type] || 'Ranking';
}

function updateLeaderboardUI(type, timeframe = 'all') {
    const list = document.getElementById('lb-list-container');
    if (!list) return;

    const statusEl = document.getElementById('lb-sync-status');
    if (statusEl) {
        statusEl.textContent = timeframe !== 'all'
            ? 'Showing overall totals (period tracking coming soon) · Auto-refreshes every 60s'
            : 'Live from Cloud D1 · Auto-refreshes every 60s';
    }

    if (_lbPollTimer) {
        clearInterval(_lbPollTimer);
        _lbPollTimer = null;
    }

    const catEl = document.getElementById('lb-my-category');
    if (catEl) catEl.textContent = _lbCategoryName(type);

    const renderLeaderboardData = (data, activeType, orderField) => {
        const myRankEl = document.getElementById('lb-my-rank');
        const myScoreEl = document.getElementById('lb-my-score');
        const myUid = _getLbUserId();

        if (!data || data.length === 0) {
            if (myRankEl) myRankEl.textContent = '--';
            if (myScoreEl) myScoreEl.textContent = myUid ? '0' : 'Sign in';
            list.innerHTML = '<p style="text-align:center; padding: 2rem; color: var(--text-dim);">No rankings found yet. Be the first!</p>';
            return;
        }

        if (myUid) {
            const idx = data.findIndex((item) => (item.uid || item.id) === myUid);
            const myScore = idx >= 0 ? (data[idx][orderField] || 0) : 0;
            if (myRankEl) myRankEl.textContent = idx >= 0 ? `#${idx + 1}` : 'Unranked';
            if (myScoreEl) myScoreEl.textContent = _lbFormatScoreLabel(activeType, myScore);
        } else {
            if (myRankEl) myRankEl.textContent = '--';
            if (myScoreEl) myScoreEl.textContent = 'Sign in';
        }

        list.innerHTML = data.map((item, index) => {
            const rankClass = index < 3 ? `top-3 rank-${index + 1}` : '';
            const rankIcon = index < 3 ? ['🥇', '🥈', '🥉'][index] : `#${index + 1}`;
            const borderColor = index === 0 ? 'gold' : index === 1 ? 'silver' : index === 2 ? '#cd7f32' : 'transparent';
            const borderStyle = index < 3 ? `border: 2px solid ${borderColor}; box-shadow: 0 0 15px ${borderColor}40;` : '';

            const displayName = item.full_name || item.name || 'Scholar';
            const collegeName = item.college_name || item.collegename || 'Student';
            const imgPath = item.logo || item.avatar_url || item.avatar;
            let avatarHtml = '';

            if (imgPath) {
                const resolvedPath = imgPath.startsWith('assets/') ? `../${imgPath}` : imgPath;
                avatarHtml = `<img src="${_lbEsc(resolvedPath)}" style="width:100%; height:100%; border-radius:50%; object-fit:cover;" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex'">
                              <span class="lb-avatar-letter" style="display:none">${_lbEsc(displayName[0] || '?')}</span>`;
            } else {
                avatarHtml = `<span class="lb-avatar-letter">${_lbEsc(displayName[0] || '?')}</span>`;
            }

            let metaHtml = '';
            if (activeType === 'student') {
                metaHtml = `<span class="score-val">${Number(item.xp || 0).toLocaleString()} XP</span><span class="score-label">Points</span>`;
            } else if (activeType === 'contributor') {
                metaHtml = `<span class="score-val">${Number(item.uploads || 0).toLocaleString()}</span><span class="score-label">Uploads</span>`;
            } else if (activeType === 'neurosprint') {
                metaHtml = `<span class="score-val">${window.formatFocusTime ? window.formatFocusTime(item.focusminutes || 0) : (item.focusminutes || 0) + 'm'}</span><span class="score-label">Total Time</span>`;
            } else if (activeType === 'college') {
                metaHtml = `<span class="score-val">${Number(item.uploads || 0).toLocaleString()}</span><span class="score-label">Notes Uploaded</span>`;
            } else if (activeType === 'referral') {
                metaHtml = `<span class="score-val">${Number(item.referral_count || 0).toLocaleString()}</span><span class="score-label">Referrals</span>`;
            } else if (activeType === 'coders') {
                metaHtml = `<div style="display:flex; flex-direction:column; align-items:flex-end; gap:2px;"><span class="score-val" style="color:#00d2ff">${Number(item.coding_xp || 0).toLocaleString()} XP</span><span class="score-label" style="color:#ff4757; font-weight:bold; font-size:0.8rem; text-transform:uppercase;">🔥 ${Number(item.coding_streak || 0)} Streak</span></div>`;
            }

            return `
                <div class="lb-entry ${rankClass}" style="${borderStyle} border-radius: 12px; margin-bottom: 8px;">
                    <div class="lb-rank rank-${index + 1}">${rankIcon}</div>
                    <div class="lb-user-content">
                        <div class="lb-avatar-container">
                            ${avatarHtml}
                            ${index === 0 ? '<div class="lb-badge">👑</div>' : ''}
                        </div>
                        <div class="lb-info">
                            <h4>${_lbEsc(displayName)}</h4>
                            <p>${_lbEsc(activeType === 'college' ? (item.city || 'University') : collegeName)}</p>
                        </div>
                    </div>
                    <div class="lb-score">
                        ${metaHtml}
                    </div>
                </div>
            `;
        }).join('');
    };

    const orderFieldMap = {
        student: 'xp',
        contributor: 'uploads',
        neurosprint: 'focusminutes',
        referral: 'referral_count',
        coders: 'coding_xp',
        college: 'uploads'
    };
    const orderField = orderFieldMap[type] || 'xp';

    import('./db-client.js?v=1.0').then(async ({ dbClient }) => {
        const fetchAndRender = async () => {
            try {
                if (type === 'coders') {
                    const arenaBase = (window.CA_CLOUDFLARE_API || 'https://arena-api.skilmatrix.site').replace(/\/+$/, '');
                    try {
                        const arenaRes = await fetch(`${arenaBase}/api/arena/leaderboard`, { cache: 'no-store' });
                        if (arenaRes.ok) {
                            const arenaJson = await arenaRes.json();
                            const top = (arenaJson.leaderboard || []).slice(0, 50).map((u) => ({
                                uid: u.user_id,
                                id: u.user_id,
                                full_name: u.name || 'Scholar',
                                avatar_url: u.avatar || null,
                                college_name: u.college || 'Student',
                                coding_xp: Number(u.xp || 0),
                                coding_streak: Number(u.streak || 0)
                            })).filter((u) => u.coding_xp > 0);
                            if (top.length > 0) {
                                renderLeaderboardData(top, type, 'coding_xp');
                                return;
                            }
                        }
                    } catch (e) {
                        console.warn('Arena leaderboard unavailable, falling back to D1 users:', e.message);
                    }
                    // Fallback to main D1 users.coding_xp if Arena Worker is unavailable
                    const { data } = await dbClient
                        .from('users')
                        .select('uid, full_name, avatar_url, college_name, coding_xp, coding_streak')
                        .gt('coding_xp', 0)
                        .order('coding_xp', { ascending: false })
                        .limit(50);
                    renderLeaderboardData(data || [], type, 'coding_xp');
                    return;
                }

                if (type === 'college') {
                    const { data, error } = await dbClient
                        .from('users')
                        .select('college_name, college_id, uploads, xp');
                    if (error) throw new Error(error.message);

                    const normalizeCollegeName = (name) => {
                        if (!name || name === 'Unknown') return 'Independent Scholars';
                        const lower = name.toLowerCase().replace(/[^a-z0-9]/g, '');
                        if (lower.includes('medicaps') || lower === 'mu') return 'Medicaps University';
                        if (lower.includes('svvv') || lower.includes('vaishnav')) return 'SVVV Indore';
                        if (lower.includes('ips')) return 'IPS Academy';
                        if (lower.includes('sgsits')) return 'SGSITS Indore';
                        if (lower.includes('vit') || lower.includes('vellore')) return 'VIT Vellore';
                        if (lower.includes('srm')) return 'SRM University';
                        if (lower.includes('iitd') || lower.includes('delhi')) return 'IIT Delhi';
                        if (lower.includes('lpu') || lower.includes('lovely')) return 'LPU Punjab';
                        if (lower.includes('manipal')) return 'Manipal University';
                        if (lower.includes('cdgi') || lower.includes('chameli')) return 'CDGI Indore';
                        return name.trim().split(' ').map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
                    };

                    const getCollegeLogo = (normalizedName) => {
                        const logos = {
                            'Medicaps University': 'assets/logos/medicaps.png',
                            'SVVV Indore': 'assets/logos/svvv.png',
                            'IPS Academy': 'assets/logos/ips.png',
                            'SGSITS Indore': 'assets/logos/sgsits.png',
                            'VIT Vellore': 'assets/logos/vit.png',
                            'SRM University': 'assets/logos/srm.png',
                            'IIT Delhi': 'assets/logos/iitd.png',
                            'LPU Punjab': 'assets/logos/lpu.png',
                            'Manipal University': 'assets/logos/manipal.png',
                            'CDGI Indore': 'assets/logos/cdgi.png'
                        };
                        return logos[normalizedName] || null;
                    };

                    const collMap = {};
                    (data || []).forEach((u) => {
                        const rawCol = u.college_name || u.collegename || u.college_id || '';
                        const cname = normalizeCollegeName(rawCol);
                        if (!collMap[cname]) collMap[cname] = { id: cname, name: cname, logo: getCollegeLogo(cname), uploads: 0, xp: 0 };
                        collMap[cname].uploads += Number(u.uploads || 0);
                        collMap[cname].xp += Number(u.xp || 0);
                    });
                    const aggregated = Object.values(collMap)
                        .filter((c) => c.uploads > 0 || c.xp > 0)
                        .sort((a, b) => (b.uploads - a.uploads) || (b.xp - a.xp))
                        .slice(0, 20);
                    renderLeaderboardData(aggregated, type, 'uploads');
                    return;
                }

                if (type === 'referral') {
                    const { data, error } = await dbClient
                        .from('users')
                        .select('uid, full_name, avatar_url, college_name, referral_count, referral_points, xp')
                        .gt('referral_count', 0)
                        .order('referral_count', { ascending: false })
                        .limit(20);
                    if (error) throw new Error(error.message);
                    if (!data || data.length === 0) {
                        const myRankEl = document.getElementById('lb-my-rank');
                        const myScoreEl = document.getElementById('lb-my-score');
                        if (myRankEl) myRankEl.textContent = '--';
                        if (myScoreEl) myScoreEl.textContent = '0 Refs';
                        list.innerHTML = '<p style="text-align:center; padding: 2rem; color: var(--text-dim);">No referrals yet. Be the first to invite friends! 🔗</p>';
                        return;
                    }
                    renderLeaderboardData(data, type, 'referral_count');
                    return;
                }

                const { data, error } = await dbClient
                    .from('users')
                    .select('uid, full_name, avatar_url, college_name, xp, uploads, focusminutes, referral_count, coding_xp, coding_streak');
                if (error) throw new Error(error.message);

                const rows = (data || []).map((u) => ({
                    ...u,
                    xp: Number(u.xp || 0) > 0
                        ? Number(u.xp)
                        : ((Number(u.uploads || 0) * 20) + (Number(u.referral_count || 0) * 50) + Number(u.coding_xp || 0))
                }));
                const sorted = rows
                    .filter((u) => Number(u[orderField] || 0) > 0)
                    .sort((a, b) => Number(b[orderField] || 0) - Number(a[orderField] || 0))
                    .slice(0, 20);
                renderLeaderboardData(sorted, type, orderField);
            } catch (err) {
                console.error('[Leaderboard] Fetch error:', err);
                list.innerHTML = `<p style="text-align:center; padding: 2rem; color: #f87171;">Could not load leaderboard: ${_lbEsc(err.message)}</p>`;
            }
        };

        await fetchAndRender();
        _lbPollTimer = setInterval(() => {
            if (!document.hidden) fetchAndRender();
        }, 60000);
    }).catch((err) => {
        console.error('[Leaderboard] DB client load error:', err);
        list.innerHTML = '<p style="text-align:center; padding: 2rem; color: #f87171;">Failed to connect to leaderboard service.</p>';
    });
}

function startActivityFeed() {
    const feed = document.getElementById('activity-feed');
    if (!feed) return;

    import('./db-client.js?v=1.0').then(async ({ dbClient }) => {
        try {
            const { data, error } = await dbClient
                .from('approved_notes')
                .select('id, title, uploader_name, created_at')
                .order('created_at', { ascending: false })
                .limit(5);
            if (error || !data || data.length === 0) {
                feed.innerHTML = '<p style="font-size:0.85rem; color: var(--text-dim);">No recent uploads yet.</p>';
                return;
            }
            feed.innerHTML = data.map((n) => {
                const when = n.created_at ? new Date(n.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : 'Recently';
                return `
                    <div class="activity-item">
                        <div class="activity-icon">📤</div>
                        <div class="activity-text">
                            <strong>${_lbEsc(n.uploader_name || 'Scholar')}</strong> uploaded ${_lbEsc(n.title || 'Notes')}
                            <span class="activity-meta">${_lbEsc(when)}</span>
                        </div>
                    </div>
                `;
            }).join('');
        } catch (e) {
            feed.innerHTML = '<p style="font-size:0.85rem; color: var(--text-dim);">Activity feed unavailable right now.</p>';
        }
    }).catch(() => {});
}

if (!window.formatFocusTime) {
    window.formatFocusTime = (mins) => {
        if (!mins) return '0m';
        if (mins < 60) return `${mins}m`;
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        return m > 0 ? `${h}h ${m}m` : `${h}h`;
    };
}
