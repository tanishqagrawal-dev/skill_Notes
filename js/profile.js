/**
 * SKiL MATRiX - Advanced Profile System
 * Handles data persistence, real-time sync, and interactive UI logic.
 */

class ProfileManager {
    constructor() {
        this.userData = null;
        this.saveTimeout = null;
        this.radarChart = null;
        this.isInitialized = false;
        this.parallaxInitialized = false;
        this._isSaving = false; // Guard flag to block re-renders during save
        this._badgeFilter = 'all';
        this._inspectedBadgeId = null;
        window.addEventListener('user-plan-updated', (ev) => {
            const detail = (ev && ev.detail) || {};
            const nextPlan = detail.plan || 'free';
            this._userPlanData = { plan_id: nextPlan, plan_expiry: detail.expiry || null };
            this.updateActiveTabUI();
            this.updateProfileNavBadge();
        });
        this.init();
    }

    _esc(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    _getResolvedPlanInfo() {
        let cachedAuth = null;
        try { cachedAuth = JSON.parse(localStorage.getItem('auth_user_full') || 'null'); } catch (_) {}
        const planData = this._userPlanData || null;
        const rawPlan = String(
            planData?.plan_id ||
            this.userData?.plan_id ||
            cachedAuth?.plan_id ||
            cachedAuth?.planId ||
            cachedAuth?.plan ||
            'free'
        ).toLowerCase();
        const expiryRaw = planData?.plan_expiry || this.userData?.plan_expiry || cachedAuth?.plan_expiry || cachedAuth?.planExpiry || null;
        const expiry = expiryRaw ? new Date(expiryRaw) : null;
        const isExpired = !!(expiry && !isNaN(expiry.getTime()) && expiry < new Date());
        const email = String(this.userData?.email || cachedAuth?.email || '').toLowerCase();
        const isAdmin = this.userData?.role === 'admin' || cachedAuth?.role === 'admin' || ['tanishqagrawal1103@gmail.com', 'skilmatrix3@gmail.com'].includes(email);

        let normalized = 'free';
        if (rawPlan.startsWith('pro') || isAdmin) normalized = 'pro';
        else if (rawPlan.startsWith('codetantra')) normalized = 'codetantra';

        const isActive = (normalized !== 'free' && !isExpired) || isAdmin;
        return { planId: isActive ? normalized : 'free', rawPlanId: rawPlan, expiry, isExpired, isActive, isAdmin };
    }

    _renderMetaChipsHtml(u) {
        const items = [];
        if (u?.college) items.push(`<span class="pf-meta-chip"><i class="fas fa-university"></i>${this._esc(u.college)}</span>`);
        if (u?.program || u?.year) {
            const yrLabel = u?.year ? `Year ${this._esc(u.year)}` : '';
            const txt = [u?.program ? this._esc(u.program) : '', yrLabel].filter(Boolean).join(' • ');
            if (txt) items.push(`<span class="pf-meta-chip"><i class="fas fa-graduation-cap"></i>${txt}</span>`);
        }
        if (u?.branch || u?.semester) {
            const txt = [u?.branch ? this._esc(u.branch) : '', u?.semester ? this._esc(u.semester) : ''].filter(Boolean).join(' • ');
            if (txt) items.push(`<span class="pf-meta-chip"><i class="fas fa-code-branch"></i>${txt}</span>`);
        }
        if (!items.length) {
            items.push(`<span class="pf-meta-chip"><i class="fas fa-sparkles"></i>Complete academic details to verify dossier</span>`);
        }
        return items.join('');
    }

    render() {
        // Auth Guard: Check for either an active Firebase user or a cached session
        const hasActiveAuth = window.firebaseServices?.auth?.currentUser;
        const hasCachedSession = localStorage.getItem('auth_user_full') || localStorage.getItem('guest_session');

        if (!hasActiveAuth && !hasCachedSession) {
            return this.renderAuthGuard();
        }

        // If data is still loading
        if (!this.userData) {
            return `
                <div class="profile-loader-container" style="display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: calc(100vh - 200px); gap: 1.25rem;">
                    <div class="loader-pro"></div>
                    <p style="color: #e5c17b; font-weight: 600; font-family: 'JetBrains Mono', monospace; letter-spacing: 2px; font-size: 0.8rem;">SYNCING SCHOLAR DOSSIER...</p>
                </div>
            `;
        }

        const u = this.userData;
        const planInfo = this._getResolvedPlanInfo();
        const tierPillClass = planInfo.planId === 'pro' ? 'tier-pro' : (planInfo.planId === 'codetantra' ? 'tier-ct' : 'tier-free');
        const tierPillLabel = planInfo.planId === 'pro' ? '✦ Scholar PRO' : (planInfo.planId === 'codetantra' ? '⚡ CodeTantra' : 'Free Tier');
        const xp = Number(u.xp || 0);
        const level = Math.floor(xp / 100) + 1;
        const rankLabel = level > 10 ? 'Elite Scholar' : (level > 5 ? 'Pro Scholar' : 'Scholar Rank');
        const focusMins = Number(u.focusminutes || 0);
        const uploadsCount = Number(u.uploads || u.stats?.notesUploaded || 0);
        const savedCount = window.savedNoteIds ? window.savedNoteIds.size : Number(u.stats?.saved || 0);

        return `
            <div class="profile-wrapper fade-in" id="profile-wrapper-root">
                <div class="pf-shell">
                    <!-- ══════ BAND 1: EXECUTIVE HERO DOSSIER ══════ -->
                    <div class="profile-header-card">
                        <div class="pf-hero-main">
                            <div class="pf-avatar-col">
                                <div class="profile-avatar-container profile-photo-container" id="avatar-click-zone" onclick="window.profileManager.onAvatarClick()" style="cursor: default;">
                                    <input type="file" id="profile-photo-upload" accept="image/*" style="display: none;" onchange="window.profileManager.handlePhotoUpload(event)">
                                    <div id="avatar-fallback" class="avatar-fallback" style="${u.photo ? 'display:none' : 'display:flex'}">
                                        ${this._esc((u.name || 'S').charAt(0).toUpperCase())}
                                    </div>
                                    <img src="${this._esc(u.photo || '')}" class="avatar-main" id="profile-avatar-img"
                                         referrerpolicy="no-referrer"
                                         style="${u.photo ? 'display:block' : 'display:none'}"
                                         onerror="this.style.display='none'; document.getElementById('avatar-fallback').style.display='flex'">
                                    <div class="pf-avatar-cam" title="Change Profile Photo">
                                        <i class="fas fa-camera"></i>
                                    </div>
                                </div>
                                <span class="pf-tier-pill ${tierPillClass}" id="pf-hero-tier-pill">${tierPillLabel}</span>
                            </div>

                            <div class="profile-info">
                                <div class="greeting-row">
                                    <div class="greeting-text" id="dynamic-greeting">${this.getGreeting()}</div>
                                    <span class="pf-edit-state-chip" id="pf-edit-state-chip"><i class="fas fa-shield-alt"></i> View Mode</span>
                                </div>
                                <h1 class="user-name" id="profile-name">${this._esc(u.name || 'Scholar')}</h1>
                                <p class="user-email" id="profile-email">${this._esc(u.email || 'Student ID')}</p>
                                <div class="pf-meta-chips" id="pf-meta-chips">
                                    ${this._renderMetaChipsHtml(u)}
                                </div>
                            </div>

                            <div class="profile-header-btns">
                                <button type="button" class="pf-btn pf-btn-primary" id="edit-profile-btn" onclick="window.profileManager.enterEditMode()">
                                    <i class="fas fa-pen"></i> Edit Profile
                                </button>
                                <button type="button" class="pf-btn pf-btn-save" id="save-profile-btn" onclick="window.profileManager.saveData()" style="display:none;">
                                    <i class="fas fa-check"></i> Save Changes
                                </button>
                                <button type="button" class="pf-btn pf-btn-ghost" id="cancel-edit-btn" onclick="window.profileManager.cancelEditMode()" style="display:none;">
                                    <i class="fas fa-times"></i> Cancel
                                </button>
                                <button type="button" class="pf-btn pf-btn-logout" onclick="handleLogout()">
                                    <i class="fas fa-sign-out-alt"></i> Logout
                                </button>
                            </div>

                            <div class="completion-container">
                                <div class="pf-ring-wrap">
                                    <svg class="ring-svg" width="78" height="78" viewBox="0 0 100 100">
                                        <defs>
                                            <linearGradient id="gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                                                <stop offset="0%" stop-color="#e5c17b" />
                                                <stop offset="100%" stop-color="#f8fafc" />
                                            </linearGradient>
                                        </defs>
                                        <circle class="ring-bg" cx="50" cy="50" r="45"></circle>
                                        <circle class="ring-progress" id="completion-progress" cx="50" cy="50" r="45" stroke-dasharray="283" stroke-dashoffset="283"></circle>
                                    </svg>
                                    <span id="completion-text">0%</span>
                                </div>
                                <span class="pf-completion-lbl">Completion</span>
                            </div>
                        </div>

                        <div class="pf-kpi-ribbon">
                            <div class="pf-kpi-cell">
                                <div class="pf-kpi-top"><span>Scholar XP</span><i class="fas fa-bolt"></i></div>
                                <div class="pf-kpi-val" id="stat-xp">${(!this._statsLoaded && xp === 0) ? '<span style="opacity:0.65;font-size:0.9rem;"><i class="fas fa-spinner fa-spin"></i> Loading...</span>' : `${xp.toLocaleString('en-IN')} XP`}</div>
                                <div class="pf-kpi-sub"><span id="stat-level">LVL ${level}</span> &bull; <span id="stat-rank">${rankLabel}</span></div>
                            </div>
                            <div class="pf-kpi-cell">
                                <div class="pf-kpi-top"><span>Uploads</span><i class="fas fa-cloud-upload-alt"></i></div>
                                <div class="pf-kpi-val" id="stat-uploads">${!this._statsLoaded ? '<span style="opacity:0.65;font-size:0.9rem;"><i class="fas fa-spinner fa-spin"></i> Loading...</span>' : uploadsCount}</div>
                                <div class="pf-kpi-sub">Approved &amp; Pending Notes</div>
                            </div>
                            <div class="pf-kpi-cell">
                                <div class="pf-kpi-top"><span>Note Views</span><i class="fas fa-eye"></i></div>
                                <div class="pf-kpi-val" id="stat-downloads">${!this._statsLoaded ? '<span style="opacity:0.65;font-size:0.9rem;"><i class="fas fa-spinner fa-spin"></i> Loading...</span>' : Number(u.stats?.downloads || 0)}</div>
                                <div class="pf-kpi-sub">Total Peer Reach</div>
                            </div>
                            <div class="pf-kpi-cell">
                                <div class="pf-kpi-top"><span>Saved</span><i class="fas fa-bookmark"></i></div>
                                <div class="pf-kpi-val" id="stat-saved">${(!this._statsLoaded && savedCount === 0) ? '<span style="opacity:0.65;font-size:0.9rem;"><i class="fas fa-spinner fa-spin"></i> Loading...</span>' : savedCount}</div>
                                <div class="pf-kpi-sub">${focusMins}m Deep Focus Logged</div>
                            </div>
                        </div>
                    </div>

                    <!-- Edit Mode Sticky/Inline Banner -->
                    <div class="pf-edit-banner">
                        <div class="pf-edit-banner-txt">
                            <i class="fas fa-pen-nib" style="color: var(--pf-gold);"></i>
                            <span>Editing mode active — update fields or tap your avatar to upload a new photo.</span>
                        </div>
                        <div class="pf-edit-banner-actions">
                            <button type="button" class="pf-btn pf-btn-save" onclick="window.profileManager.saveData()">
                                <i class="fas fa-check"></i> Save
                            </button>
                            <button type="button" class="pf-btn pf-btn-ghost" onclick="window.profileManager.cancelEditMode()">
                                Cancel
                            </button>
                        </div>
                    </div>

                    <!-- ══════ MAIN PROFILE GRID ══════ -->
                    <div class="profile-grid">
                        <!-- Subscription Status -->
                        ${this.renderSubscriptionCard()}

                        <!-- Personal & Contact Info -->
                        <div class="glass-card pf-card">
                            <div class="pf-card-head">
                                <div class="section-title">
                                    <span class="pf-section-icon"><i class="fas fa-id-card"></i></span>
                                    <span>Personal &amp; Contact</span>
                                </div>
                                <span class="pf-lock-badge">Identity</span>
                            </div>
                            <div class="form-row">
                                <div class="input-group">
                                    <label class="input-label">Full Name</label>
                                    <input type="text" id="name-input" class="cyber-input" placeholder="Your Name" value="${this._esc(u.name || '')}">
                                </div>
                            </div>
                            <div class="form-row contact-row">
                                <div class="input-group country-group">
                                    <label class="input-label">Code</label>
                                    <select id="country-code" class="cyber-input cyber-select">
                                        <option value="" disabled selected>Code</option>
                                        <option value="+91">🇮🇳 +91</option>
                                        <option value="+1">🇺🇸 +1 (US)</option>
                                        <option value="+44">🇬🇧 +44</option>
                                        <option value="+61">🇦🇺 +61</option>
                                        <option value="+1">🇨🇦 +1 (CA)</option>
                                        <option value="+971">🇦🇪 +971</option>
                                        <option value="+86">🇨🇳 +86</option>
                                        <option value="+49">🇩🇪 +49</option>
                                        <option value="+33">🇫🇷 +33</option>
                                        <option value="+81">🇯🇵 +81</option>
                                        <option value="+7">🇷🇺 +7</option>
                                        <option value="+65">🇸🇬 +65</option>
                                        <option value="+27">🇿🇦 +27</option>
                                        <option value="+82">🇰🇷 +82</option>
                                        <option value="+55">🇧🇷 +55</option>
                                        <option value="+52">🇲🇽 +52</option>
                                        <option value="+34">🇪🇸 +34</option>
                                        <option value="+39">🇮🇹 +39</option>
                                        <option value="+92">🇵🇰 +92</option>
                                        <option value="+880">🇧🇩 +880</option>
                                    </select>
                                </div>
                                <div class="input-group phone-group">
                                    <label class="input-label">Phone Number</label>
                                    <input type="text" id="phone-input" class="cyber-input" placeholder="Enter number">
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="input-group">
                                    <label class="input-label">Gender</label>
                                    <select id="gender-select" class="cyber-input cyber-select">
                                        <option value="" disabled selected>Select Gender</option>
                                        <option value="Male">Male</option>
                                        <option value="Female">Female</option>
                                        <option value="Other">Other</option>
                                    </select>
                                </div>
                            </div>
                        </div>

                        <!-- Academic Info -->
                        <div class="glass-card pf-card">
                            <div class="pf-card-head">
                                <div class="section-title">
                                    <span class="pf-section-icon"><i class="fas fa-graduation-cap"></i></span>
                                    <span>Academic Credentials</span>
                                </div>
                                <span class="pf-lock-badge">Institution</span>
                            </div>
                            <div class="form-row">
                                <div class="input-group">
                                    <label class="input-label">Institution</label>
                                    <input type="text" id="college-input" class="cyber-input" placeholder="College Name">
                                </div>
                            </div>
                            <div class="form-row academic-details">
                                <div class="input-group">
                                    <label class="input-label">Program</label>
                                    <select id="program-select" class="cyber-input cyber-select">
                                        <option value="" disabled selected>Program</option>
                                        <option value="B.Tech">B.Tech</option>
                                        <option value="BCA">BCA</option>
                                        <option value="MCA">MCA</option>
                                        <option value="MBA">MBA</option>
                                    </select>
                                </div>
                                <div class="input-group">
                                    <label class="input-label">Year of Study</label>
                                    <select id="year-select" class="cyber-input cyber-select">
                                        <option value="" disabled selected>Year</option>
                                        <option value="1">1st Year</option>
                                        <option value="2">2nd Year</option>
                                        <option value="3">3rd Year</option>
                                        <option value="4">4th Year</option>
                                    </select>
                                </div>
                            </div>
                            <div class="form-row academic-details">
                                <div class="input-group">
                                    <label class="input-label">Branch / Degree</label>
                                    <input type="text" id="branch-input" class="cyber-input" placeholder="e.g. CSE">
                                </div>
                                <div class="input-group">
                                    <label class="input-label">Semester</label>
                                    <select id="semester-select" class="cyber-input cyber-select">
                                        <option value="" disabled selected>Semester</option>
                                        <option value="Sem 1">Sem 1</option>
                                        <option value="Sem 2">Sem 2</option>
                                        <option value="Sem 3">Sem 3</option>
                                        <option value="Sem 4">Sem 4</option>
                                        <option value="Sem 5">Sem 5</option>
                                        <option value="Sem 6">Sem 6</option>
                                        <option value="Sem 7">Sem 7</option>
                                        <option value="Sem 8">Sem 8</option>
                                    </select>
                                </div>
                            </div>
                        </div>

                        <!-- Skill Matrix -->
                        <div class="glass-card pf-card skill-matrix-container">
                            <div class="pf-card-head">
                                <div class="section-title">
                                    <span class="pf-section-icon"><i class="fas fa-brain"></i></span>
                                    <span>Skill Matrix &amp; Radar</span>
                                </div>
                                <span class="pf-lock-badge">${(u.skills || []).length} Skills Mapped</span>
                            </div>
                            <div class="skills-layout">
                                <div class="radar-wrapper">
                                    <canvas id="skills-radar"></canvas>
                                </div>
                                <div class="skills-manager">
                                    <div class="skill-tags" id="skill-tags-container">
                                        <!-- Dynamic -->
                                    </div>
                                    <div class="skill-input-row">
                                        <div class="input-group">
                                            <label class="input-label">Add Skill</label>
                                            <div class="skills-entry">
                                                <input type="text" id="skill-input" class="cyber-input" placeholder="e.g. Python, System Design">
                                                <button type="button" class="pf-btn pf-btn-primary" onclick="window.profileManager.addSkill()">Add</button>
                                            </div>
                                        </div>
                                        <div class="input-group skill-level-group">
                                            <label class="input-label">Level: <span id="skill-level-label" style="color: var(--pf-gold);">Intermediate</span></label>
                                            <input type="range" id="skill-level" min="1" max="5" value="3">
                                        </div>
                                        <button type="button" class="pf-btn pf-btn-primary btn-add-skill-mobile" onclick="window.profileManager.addSkill()">
                                            <i class="fas fa-plus"></i> Add Skill
                                        </button>
                                    </div>
                                    <p class="pf-skill-hint"><i class="fas fa-sparkles"></i> Map at least 5 technical skills in Edit Mode for an accurate proficiency radar.</p>
                                </div>
                            </div>
                        </div>

                        <!-- Referral Hub -->
                        ${this.renderReferralCard()}

                        <!-- Badges Showcase -->
                        ${this.renderBadgesCard()}
                    </div>
                </div>

                <!-- Save Toast -->
                <div id="saved-indicator" class="saved-indicator">
                    <i class="fas fa-check-circle"></i> Profile Auto-Saved
                </div>
            </div>
        `;
    }

    // ────────────────────────────────────────────────────
    //  SUBSCRIPTION STATUS CARD
    // ────────────────────────────────────────────────────
    renderSubscriptionCard() {
        const info = this._getResolvedPlanInfo();
        const planId = info.rawPlanId;
        const expiry = info.expiry;
        const isExpired = info.isExpired;
        const isActive = info.isActive;

        const planNames = {
            'pro': 'Scholar PRO',
            'codetantra': 'CodeTantra Solutions',
            'free': 'Free Tier'
        };
        const planIcons = { 'pro': 'fa-crown', 'codetantra': 'fa-code', 'free': 'fa-layer-group' };
        const planName = planNames[planId] || planId;
        const planIcon = planIcons[planId] || 'fa-crown';

        const formatDate = (d) => {
            if (!d || isNaN(d.getTime())) return '—';
            if (d.getFullYear() >= 2090) return 'Lifetime Access';
            return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
        };

        const openSubTab = "window.switchTab ? window.switchTab('subscription') : (window.location.search='?tab=subscription')";

        if (isActive) {
            const now = new Date();
            const isLifetime = expiry && expiry.getFullYear() >= 2090;
            const daysLeft = expiry ? Math.max(0, Math.ceil((expiry - now) / (1000 * 60 * 60 * 24))) : 0;
            const totalDays = daysLeft > 35 ? 180 : 30;
            const progressPct = isLifetime ? 100 : Math.max(8, Math.min(100, Math.round((daysLeft / totalDays) * 100)));

            return `
            <div class="glass-card pf-sub-card sub-card-active is-active-sub">
                <div class="sub-card-inner">
                    <div class="sub-card-left">
                        <div class="pf-sub-icon">
                            <i class="fas ${planIcon}"></i>
                        </div>
                        <div class="sub-card-info" style="min-width:0; flex:1;">
                            <div class="pf-sub-badge-row">
                                <span class="pf-sub-pill"><i class="fas fa-check-circle"></i> Active Membership</span>
                                <span class="pf-sub-days-pill">${isLifetime ? 'LIFETIME' : `${daysLeft}d left`}</span>
                            </div>
                            <h3 class="sub-title">${this._esc(planName)}</h3>
                            <p class="sub-expiry">Valid until <strong style="color:#ffffff;">${formatDate(expiry)}</strong> &bull; Plan ID: <span style="font-family:'JetBrains Mono',monospace;color:var(--pf-gold);">${this._esc(planId.toUpperCase())}</span></p>
                            <div class="pf-sub-progress"><div class="pf-sub-progress-fill" style="width:${progressPct}%;"></div></div>
                        </div>
                    </div>
                    <div class="sub-card-actions">
                        ${planId === 'codetantra' ? `<button type="button" class="pf-btn pf-btn-primary sub-card-btn" onclick="window.handlePayment ? window.handlePayment('pro_1mo') : (${openSubTab})"><i class="fas fa-arrow-up"></i> Upgrade to PRO</button>` : ''}
                        <button type="button" class="pf-btn pf-btn-ghost sub-card-btn" onclick="${openSubTab}">
                            <i class="fas fa-file-invoice"></i> Manage &amp; Invoices
                        </button>
                    </div>
                </div>
            </div>`;
        }

        return `
        <div class="glass-card pf-sub-card subscription-card sub-card-free is-free-sub">
            <div class="sub-card-inner">
                <div class="sub-card-left">
                    <div class="pf-sub-icon">
                        <i class="fas fa-layer-group"></i>
                    </div>
                    <div class="sub-card-info" style="min-width:0; flex:1;">
                        <div class="pf-sub-badge-row">
                            <span class="pf-sub-pill">Subscription</span>
                            ${isExpired ? `<span class="pf-sub-days-pill" style="color:#fca5a5;border-color:rgba(248,113,113,0.35);background:rgba(248,113,113,0.1);">EXPIRED</span>` : ''}
                        </div>
                        <h3 class="sub-title">Free Tier</h3>
                        <p class="sub-expiry">${isExpired ? `<span style="color:#fca5a5;">Your ${this._esc(planName)} plan expired on ${formatDate(expiry)}.</span>` : 'Unlock unlimited AI Coach, Coding Arena Pro, and CodeTantra lab solutions.'}</p>
                    </div>
                </div>
                <div class="sub-card-actions">
                    <button type="button" class="pf-btn pf-btn-primary sub-card-btn" onclick="window.handlePayment ? window.handlePayment('pro_1mo') : (${openSubTab})">
                        <i class="fas fa-crown"></i> Upgrade to PRO
                    </button>
                    <button type="button" class="pf-btn pf-btn-ghost sub-card-btn" onclick="${openSubTab}">
                        <i class="fas fa-receipt"></i> View Plans &amp; Invoices
                    </button>
                </div>
            </div>
        </div>`;
    }


    // ────────────────────────────────────────────────────
    //  FETCH USER PLAN (Backend API first + Supabase fallback)
    // ────────────────────────────────────────────────────
    async fetchUserPlan(uid) {
        if (!uid || uid === 'guest') return;
        let resolvedPlan = null;
        try {
            const h = window.location.hostname;
            const apiUrl = (h === 'localhost' || h === '127.0.0.1') ? ((window.location.port === '5500' || window.location.port === '5501') ? 'http://localhost:3000' : window.location.origin) : 'https://skil-matrix-server.onrender.com';
            const res = await fetch(`${apiUrl}/api/user-plan?uid=${encodeURIComponent(uid)}&_t=${Date.now()}`, { cache: 'no-store' });
            if (res.ok) {
                const json = await res.json();
                if (json && json.success && json.plan) {
                    resolvedPlan = { plan_id: json.plan, plan_expiry: json.expiry || null };
                }
            }
        } catch (_) {}

        if (!resolvedPlan) {
            try {
                const { supabase } = await import('./supabase-config.js?v=1.0');
                const { data, error } = await supabase
                    .from('user_plans')
                    .select('*')
                    .eq('firebase_uid', uid)
                    .single();

                if (!error && data) {
                    if (data.plan_expiry && new Date(data.plan_expiry) < new Date()) {
                        data.plan_id = 'free';
                    }
                    resolvedPlan = data;
                }
            } catch (err) {
                console.warn('Could not fetch user plan:', err);
            }
        }

        this._userPlanData = resolvedPlan || { plan_id: window._activeUserPlan || 'free', plan_expiry: window._activeUserExpiry || null };
        // Re-render the subscription card if visible
        this.updateActiveTabUI();
        // Update the sidebar nav Profile badge
        this.updateProfileNavBadge();
    }

    updateProfileNavBadge() {
        const planData = this._userPlanData || null;
        const planId = planData?.plan_id || 'free';
        const expiry = planData?.plan_expiry ? new Date(planData.plan_expiry) : null;
        const isExpired = expiry && expiry < new Date();
        const isActive = planId !== 'free' && !isExpired;

        if (typeof window.updateSidebarSubscriptionBranding === 'function') {
            window.updateSidebarSubscriptionBranding(isActive ? planId : 'free', planData?.plan_expiry);
        }

        // 1. Remove from nav item if it exists
        const profileNavItem = document.querySelector('.nav-item[data-tab="profile"]');
        if (profileNavItem) {
            const existingNavBadge = profileNavItem.querySelector('.sub-badge');
            if (existingNavBadge) existingNavBadge.remove();
        }

        // 2. Add to user info box at the bottom of sidebar
        const userInfoBox = document.querySelector('.sidebar .user-info');
        if (!userInfoBox) return;

        const profileMini = userInfoBox.closest('.user-profile-mini');

        // Remove any existing subscription badge in the entire profile block
        if (profileMini) {
            profileMini.querySelectorAll('.sub-badge').forEach(b => b.remove());
        } else {
            const existingInfoBadge = userInfoBox.querySelector('.sub-badge');
            if (existingInfoBadge) existingInfoBadge.remove();
        }

        if (isActive) {
            const planLabels = { 'pro': 'PRO', 'codetantra': 'CT' };
            const label = planLabels[planId] || 'PRO';

            const badge = document.createElement('span');
            badge.className = 'sub-badge';
            badge.innerHTML = `<i class="fa-solid fa-crown" style="margin-right: 3px; font-size: 0.5rem;"></i>${label}`;
            badge.style.cssText = `
                font-size: 0.52rem;
                font-weight: 800;
                letter-spacing: 0.55px;
                color: #1f2937;
                background: linear-gradient(135deg, #fde68a 0%, #f59e0b 100%);
                padding: 2px 8px;
                border-radius: 999px;
                text-transform: uppercase;
                border: 1.5px solid #06070a;
                box-shadow: 0 2px 8px rgba(245, 158, 11, 0.45);
                animation: pulsePremiumBadge 2s ease-in-out infinite;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                line-height: 1.1;
                white-space: nowrap;
                flex-shrink: 0;
                position: absolute;
                top: 0;
                left: 50%;
                transform: translate(-50%, -50%);
                z-index: 10;
            `;

            // Add animations if not already present
            if (!document.getElementById('sub-badge-style')) {
                const style = document.createElement('style');
                style.id = 'sub-badge-style';
                style.textContent = `
                    @keyframes pulsePremiumBadge {
                        0%, 100% { box-shadow: 0 0 6px rgba(245, 158, 11, 0.4); }
                        50% { box-shadow: 0 0 14px rgba(245, 158, 11, 0.8); }
                    }
                    @keyframes premiumBorderPulse {
                        0%, 100% { border-color: rgba(255, 215, 0, 0.3); box-shadow: 0 0 8px rgba(255, 215, 0, 0.1); }
                        50% { border-color: rgba(255, 215, 0, 0.8); box-shadow: 0 0 15px rgba(255, 215, 0, 0.4); }
                    }
                    .premium-profile-box {
                        animation: premiumBorderPulse 3s ease-in-out infinite !important;
                    }
                `;
                document.head.appendChild(style);
            }

            // Clean up old styles from previous attempts on the role element
            const roleEl = userInfoBox.querySelector('#instant-role');
            if (roleEl) {
                roleEl.style.display = '';
                roleEl.style.alignItems = '';
                roleEl.style.justifyContent = '';
                roleEl.style.gap = '';
                roleEl.style.overflow = '';
            }

            // Place the PRO pill centered squarely on the top border of the profile box
            if (profileMini) {
                profileMini.style.position = 'relative';
                profileMini.style.overflow = 'visible';
                profileMini.classList.add('premium-profile-box');
                profileMini.appendChild(badge);
            } else {
                userInfoBox.appendChild(badge);
            }
        }
    }




    // ────────────────────────────────────────────────────
    //  REFERRAL CODE GENERATOR
    // ────────────────────────────────────────────────────
    generateReferralCode(email) {
        if (!email) return '';
        if (window.generateReferralCode) return window.generateReferralCode(email);
        const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        const cleaned = email.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
        
        let hash = 0;
        for (let i = 0; i < cleaned.length; i++) {
            hash = Math.imul(31, hash) + cleaned.charCodeAt(i) | 0;
        }
        hash = Math.abs(hash);
        
        let code = '';
        for (let i = 0; i < 8; i++) {
            const idx = (hash ^ (i * 37)) % charset.length;
            code += charset[idx];
            hash = Math.floor(hash / 2) || (Math.abs(hash) * 3);
        }
        return code;
    }

    getReferralLink() {
        const code = this.userData?.referral_code || '';
        if (!code) return '';
        const origin = window.location.origin.includes('localhost') || window.location.origin.includes('127.0.0.1') ? window.location.origin : 'https://skilmatrix.site';
        return `${origin}/?ref=${code}`;
    }

    // ────────────────────────────────────────────────────
    //  RENDER REFERRAL CARD
    // ────────────────────────────────────────────────────
    renderReferralCard() {
        const code = this.userData?.referral_code || '—';
        const link = this.getReferralLink();
        const count = this.userData?.referral_count || 0;
        const pts = this.userData?.referral_points || 0;
        const msg = encodeURIComponent('🎓 Join me on SKiL MATRiX — the ultimate student study hub! Use my referral link to get started: ' + link);
        const waLink = `https://wa.me/?text=${msg}`;
        const tgLink = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent('🎓 Join me on SKiL MATRiX — the ultimate student study hub!')}`;
        const twLink = `https://twitter.com/intent/tweet?text=${encodeURIComponent('📚 Studying smarter with SKiL MATRiX! Join using my link and unlock exclusive resources 🚀')}&url=${encodeURIComponent(link)}`;
        const liLink = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(link)}`;
        const mailLink = `mailto:?subject=${encodeURIComponent('Join me on SKiL MATRiX!')}&body=${encodeURIComponent('Hey! 👋\n\nI\'ve been using SKiL MATRiX for my studies and it\'s amazing! Sign up using my referral link and we both earn bonus XP:\n\n' + link + '\n\nSee you inside! 🚀')}`;

        return `
        <div class="referral-card pf-span-2">
            <div class="referral-card-glow"></div>
            <div class="referral-card-inner">
                <div class="referral-header">
                    <div class="pf-ref-title-group">
                        <div class="referral-icon-wrap">
                            <i class="fas fa-link"></i>
                        </div>
                        <div>
                            <div class="section-title" style="margin-bottom:0.15rem">Referral Lounge</div>
                            <p style="color:var(--pf-muted);font-size:0.78rem;margin:0">Invite peers &amp; earn <strong style="color:var(--pf-gold);">+50 XP</strong> per verified referral</p>
                        </div>
                    </div>
                    <span class="pf-lock-badge">+50 XP / Invite</span>
                </div>

                <div class="referral-stats-row">
                    <div class="ref-stat-pill">
                        <span class="ref-stat-num" style="color:var(--pf-platinum)">${count}</span>
                        <span class="ref-stat-lbl">Friends Referred</span>
                    </div>
                    <div class="ref-stat-pill">
                        <span class="ref-stat-num" style="color:var(--pf-emerald)">+${pts}</span>
                        <span class="ref-stat-lbl">Referral XP</span>
                    </div>
                    <div class="ref-stat-pill">
                        <span class="ref-stat-num" style="color:var(--pf-gold)">${count < 1 ? `${count}/1` : (count < 5 ? `${count}/5` : (count < 10 ? `${count}/10` : 'MAX ✓'))}</span>
                        <span class="ref-stat-lbl">${count < 1 ? 'Connector Goal' : (count < 5 ? 'Recruiter Goal' : (count < 10 ? 'Ambassador Goal' : 'Ambassador Tier'))}</span>
                    </div>
                </div>

                <div class="pf-ref-console">
                    <div class="referral-code-section">
                        <div class="referral-code-label">YOUR INVITE CODE</div>
                        <div class="referral-code-display" id="ref-code-display">${this._esc(code)}</div>
                    </div>

                    <div class="referral-link-section">
                        <div class="referral-code-label">DIRECT INVITE LINK</div>
                        <div class="referral-link-row">
                            <input type="text" class="referral-link-input" id="ref-link-input" value="${this._esc(link)}" readonly onclick="this.select()">
                            <button type="button" class="ref-copy-btn" id="ref-copy-btn" onclick="window.profileManager.copyReferralCode()" title="Copy link">
                                <i class="fas fa-copy"></i> <span>Copy</span>
                            </button>
                        </div>
                    </div>
                </div>

                <div class="referral-share-btns">
                    <a href="${waLink}" target="_blank" rel="noopener" class="ref-share-btn ref-wa" title="Share on WhatsApp">
                        <i class="fa-brands fa-whatsapp"></i> WhatsApp
                    </a>
                    <a href="${tgLink}" target="_blank" rel="noopener" class="ref-share-btn ref-tg" title="Share on Telegram">
                        <i class="fa-brands fa-telegram"></i> Telegram
                    </a>
                    <a href="${twLink}" target="_blank" rel="noopener" class="ref-share-btn ref-tw" title="Share on X">
                        <i class="fa-brands fa-x-twitter"></i> X
                    </a>
                    <a href="${liLink}" target="_blank" rel="noopener" class="ref-share-btn ref-li" title="Share on LinkedIn">
                        <i class="fa-brands fa-linkedin-in"></i> LinkedIn
                    </a>
                    <a href="${mailLink}" class="ref-share-btn ref-mail" title="Share via Email">
                        <i class="fas fa-envelope"></i> Email
                    </a>
                    <button type="button" class="ref-share-btn ref-native" onclick="window.profileManager.nativeShare()" id="ref-native-share" style="display:none" title="More options">
                        <i class="fas fa-share-alt"></i> More
                    </button>
                </div>
            </div>
        </div>`;
    }

    copyReferralCode() {
        const input = document.getElementById('ref-link-input');
        const btn = document.getElementById('ref-copy-btn');
        if (!input) return;
        const copyFallback = () => {
            if (btn) {
                btn.innerHTML = '<i class="fas fa-check"></i> <span>Copied</span>';
                btn.style.background = '#34d399';
                btn.style.color = '#05070a';
                btn.style.borderColor = '#34d399';
                setTimeout(() => {
                    btn.innerHTML = '<i class="fas fa-copy"></i> <span>Copy</span>';
                    btn.style.background = '';
                    btn.style.color = '';
                    btn.style.borderColor = '';
                }, 2000);
            }
            this.showSavedIndicator('Link copied! ✓');
        };
        navigator.clipboard.writeText(input.value).then(copyFallback).catch(() => {
            if (input) { input.select(); document.execCommand('copy'); copyFallback(); }
        });
    }

    nativeShare() {
        const link = this.getReferralLink();
        if (navigator.share) {
            navigator.share({
                title: 'Join me on SKiL MATRiX',
                text: '🎓 The ultimate student study platform! Use my referral link:',
                url: link
            }).catch(() => { });
        }
    }

    // ────────────────────────────────────────────────────
    //  BADGE DEFINITIONS & LOGIC
    // ────────────────────────────────────────────────────
    getBadgeDefinitions() {
        return [
            // ── BASIC TIER (Blue) ──
            {
                id: 'early_bird', tier: 'basic', name: 'Early Adopter', desc: 'Joined the SKiL MATRiX revolution',
                condition: (u) => true,
                svg: `<svg viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <defs><radialGradient id="bg_eb" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#1a3a5c"/><stop offset="100%" stop-color="#0a1628"/></radialGradient></defs>
                    <circle cx="28" cy="28" r="27" fill="url(#bg_eb)" stroke="#00d2ff" stroke-width="1.5"/>
                    <path d="M28 12 L32 24 L44 24 L34 32 L38 44 L28 36 L18 44 L22 32 L12 24 L24 24 Z" fill="#00d2ff" opacity="0.9"/>
                    <circle cx="28" cy="28" r="6" fill="#fff" opacity="0.15"/>
                </svg>`
            },
            {
                id: 'scholar_50', tier: 'basic', name: 'Scholar', desc: 'Earned 50+ XP on the platform',
                condition: (u) => (u.xp || 0) >= 50,
                svg: `<svg viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <defs><linearGradient id="bg_s50" x1="0" y1="0" x2="56" y2="56"><stop offset="0%" stop-color="#0d2137"/><stop offset="100%" stop-color="#0a1628"/></linearGradient></defs>
                    <circle cx="28" cy="28" r="27" fill="url(#bg_s50)" stroke="#60a5fa" stroke-width="1.5"/>
                    <path d="M28 15 L34 22 H44 L36 29 L39 40 L28 33 L17 40 L20 29 L12 22 H22 Z" fill="none" stroke="#60a5fa" stroke-width="2" stroke-linejoin="round"/>
                    <circle cx="28" cy="28" r="5" fill="#60a5fa" opacity="0.8"/>
                </svg>`
            },
            {
                id: 'uploader_1', tier: 'basic', name: 'First Upload', desc: 'Uploaded your first note to the hub',
                condition: (u) => (u.uploads || 0) >= 1,
                svg: `<svg viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <defs><linearGradient id="bg_u1" x1="0" y1="0" x2="56" y2="56"><stop offset="0%" stop-color="#0d2a1f"/><stop offset="100%" stop-color="#0a1628"/></linearGradient></defs>
                    <circle cx="28" cy="28" r="27" fill="url(#bg_u1)" stroke="#34d399" stroke-width="1.5"/>
                    <rect x="18" y="22" width="20" height="16" rx="3" fill="none" stroke="#34d399" stroke-width="2"/>
                    <path d="M28 18 L28 30 M24 22 L28 18 L32 22" stroke="#34d399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                    <path d="M22 34 H34" stroke="#34d399" stroke-width="1.5" stroke-linecap="round"/>
                </svg>`
            },
            {
                id: 'referral_1', tier: 'basic', name: 'Connector', desc: 'Successfully referred your first friend',
                condition: (u) => (u.referral_count || 0) >= 1,
                svg: `<svg viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <defs><linearGradient id="bg_r1" x1="0" y1="0" x2="56" y2="56"><stop offset="0%" stop-color="#1a1a3e"/><stop offset="100%" stop-color="#0a1628"/></linearGradient></defs>
                    <circle cx="28" cy="28" r="27" fill="url(#bg_r1)" stroke="#a78bfa" stroke-width="1.5"/>
                    <circle cx="20" cy="24" r="5" fill="none" stroke="#a78bfa" stroke-width="2"/>
                    <circle cx="36" cy="24" r="5" fill="none" stroke="#a78bfa" stroke-width="2"/>
                    <circle cx="28" cy="36" r="5" fill="#a78bfa" opacity="0.9"/>
                    <path d="M24 26 L26 32 M32 26 L30 32" stroke="#a78bfa" stroke-width="1.5" stroke-linecap="round"/>
                </svg>`
            },
            {
                id: 'focus_60', tier: 'basic', name: 'Focus Monk', desc: 'Logged 60+ minutes of deep focus',
                condition: (u) => (u.focusminutes || 0) >= 60,
                svg: `<svg viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <defs><linearGradient id="bg_f60" x1="0" y1="0" x2="56" y2="56"><stop offset="0%" stop-color="#1a2a1a"/><stop offset="100%" stop-color="#0a1628"/></linearGradient></defs>
                    <circle cx="28" cy="28" r="27" fill="url(#bg_f60)" stroke="#4ade80" stroke-width="1.5"/>
                    <circle cx="28" cy="28" r="12" fill="none" stroke="#4ade80" stroke-width="2"/>
                    <path d="M28 20 L28 28 L33 31" stroke="#4ade80" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                    <circle cx="28" cy="15" r="2" fill="#4ade80"/>
                    <circle cx="28" cy="41" r="2" fill="#4ade80"/>
                </svg>`
            },
            {
                id: 'coder_novice', tier: 'basic', name: 'Code Novice', desc: 'Earned 100+ Coding XP in the Arena',
                condition: (u) => (u.coding_xp || 0) >= 100,
                svg: `<svg viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <defs><linearGradient id="bg_cn" x1="0" y1="0" x2="56" y2="56"><stop offset="0%" stop-color="#1e3a8a"/><stop offset="100%" stop-color="#0a1628"/></linearGradient></defs>
                    <circle cx="28" cy="28" r="27" fill="url(#bg_cn)" stroke="#3b82f6" stroke-width="1.5"/>
                    <path d="M22 20 L16 28 L22 36 M34 20 L40 28 L34 36" stroke="#3b82f6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                    <path d="M30 18 L26 38" stroke="#3b82f6" stroke-width="2" stroke-linecap="round"/>
                </svg>`
            },
            // ── PREMIUM TIER (Purple) ──
            {
                id: 'uploader_5', tier: 'premium', name: 'Note Guru', desc: 'Uploaded 5+ notes — a true knowledge sharer',
                condition: (u) => (u.uploads || 0) >= 5,
                svg: `<svg viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <defs><linearGradient id="bg_u5" x1="0" y1="0" x2="56" y2="56"><stop offset="0%" stop-color="#2a1a3e"/><stop offset="100%" stop-color="#1a0a28"/></linearGradient><linearGradient id="grad_u5" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#c084fc"/><stop offset="100%" stop-color="#9d50bb"/></linearGradient></defs>
                    <circle cx="28" cy="28" r="27" fill="url(#bg_u5)" stroke="url(#grad_u5)" stroke-width="2"/>
                    <path d="M18 20 H38 V38 H18 Z" fill="none" stroke="url(#grad_u5)" stroke-width="1.5" rx="3"/>
                    <path d="M22 26 H34 M22 30 H34 M22 34 H30" stroke="#c084fc" stroke-width="1.5" stroke-linecap="round"/>
                    <circle cx="38" cy="18" r="6" fill="#9d50bb"/>
                    <path d="M35 18 L37 20 L41 16" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>`
            },
            {
                id: 'referral_5', tier: 'premium', name: 'Recruiter', desc: 'Referred 5 friends to SKiL MATRiX',
                condition: (u) => (u.referral_count || 0) >= 5,
                svg: `<svg viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <defs><linearGradient id="bg_r5" x1="0" y1="0" x2="56" y2="56"><stop offset="0%" stop-color="#2a1a3e"/><stop offset="100%" stop-color="#1a0a28"/></linearGradient><linearGradient id="gr_r5" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f0abfc"/><stop offset="100%" stop-color="#a855f7"/></linearGradient></defs>
                    <circle cx="28" cy="28" r="27" fill="url(#bg_r5)" stroke="url(#gr_r5)" stroke-width="2"/>
                    <circle cx="28" cy="22" r="7" fill="none" stroke="url(#gr_r5)" stroke-width="2"/>
                    <path d="M16 40 C16 34 21 30 28 30 C35 30 40 34 40 40" stroke="url(#gr_r5)" stroke-width="2" stroke-linecap="round"/>
                    <circle cx="18" cy="24" r="4" fill="none" stroke="#c084fc" stroke-width="1.5"/>
                    <circle cx="38" cy="24" r="4" fill="none" stroke="#c084fc" stroke-width="1.5"/>
                </svg>`
            },
            {
                id: 'scholar_500', tier: 'premium', name: 'Pro Scholar', desc: 'Reached 500+ XP — a dedicated learner',
                condition: (u) => (u.xp || 0) >= 500,
                svg: `<svg viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <defs><linearGradient id="bg_s500" x1="0" y1="56" x2="56" y2="0"><stop offset="0%" stop-color="#1a0a28"/><stop offset="100%" stop-color="#2a1a3e"/></linearGradient><linearGradient id="g_s500" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#e879f9"/><stop offset="100%" stop-color="#9333ea"/></linearGradient></defs>
                    <circle cx="28" cy="28" r="27" fill="url(#bg_s500)" stroke="url(#g_s500)" stroke-width="2"/>
                    <path d="M28 14 L31.5 22 L40 22 L33.5 27.5 L36 36 L28 31 L20 36 L22.5 27.5 L16 22 L24.5 22 Z" fill="url(#g_s500)" opacity="0.9"/>
                    <circle cx="28" cy="24" r="3" fill="#fff" opacity="0.3"/>
                </svg>`
            },
            {
                id: 'focus_300', tier: 'premium', name: 'Deep Worker', desc: 'Logged 5+ hours of focused study sessions',
                condition: (u) => (u.focusminutes || 0) >= 300,
                svg: `<svg viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <defs><linearGradient id="bg_f300" x1="0" y1="0" x2="56" y2="56"><stop offset="0%" stop-color="#2a1a0a"/><stop offset="100%" stop-color="#1a0a28"/></linearGradient><linearGradient id="g_f300" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fb923c"/><stop offset="100%" stop-color="#ea580c"/></linearGradient></defs>
                    <circle cx="28" cy="28" r="27" fill="url(#bg_f300)" stroke="url(#g_f300)" stroke-width="2"/>
                    <path d="M28 14 C19 14 13 20 13 28 C13 36 19 42 28 42" stroke="url(#g_f300)" stroke-width="2" stroke-linecap="round"/>
                    <path d="M28 14 C37 14 43 20 43 28 C43 36 37 42 28 42" stroke="#fb923c" stroke-width="2" stroke-linecap="round" opacity="0.5"/>
                    <path d="M28 20 L28 30 L34 34" stroke="url(#g_f300)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                    <circle cx="28" cy="28" r="3" fill="#fb923c"/>
                </svg>`
            },
            {
                id: 'coder_ninja', tier: 'premium', name: 'Code Ninja', desc: 'Maintained a 7-day coding streak',
                condition: (u) => (u.max_coding_streak || u.coding_streak || 0) >= 7,
                svg: `<svg viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <defs><linearGradient id="bg_cni" x1="0" y1="0" x2="56" y2="56"><stop offset="0%" stop-color="#3b0764"/><stop offset="100%" stop-color="#1a0a28"/></linearGradient><linearGradient id="g_cni" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#d946ef"/><stop offset="100%" stop-color="#9333ea"/></linearGradient></defs>
                    <circle cx="28" cy="28" r="27" fill="url(#bg_cni)" stroke="url(#g_cni)" stroke-width="2"/>
                    <path d="M28 14 L34 24 L44 26 L36 34 L38 44 L28 38 L18 44 L20 34 L12 26 L22 24 Z" fill="url(#g_cni)" opacity="0.8"/>
                    <path d="M28 20 L30 26 L36 28 L30 30 L28 36 L26 30 L20 28 L26 26 Z" fill="#fff" opacity="0.9"/>
                </svg>`
            },
            // ── ADVANCED TIER (Gold) ──
            {
                id: 'uploader_10', tier: 'advanced', name: 'Knowledge Titan', desc: 'Uploaded 10+ notes — a pillar of the community',
                condition: (u) => (u.uploads || 0) >= 10,
                svg: `<svg viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <defs><linearGradient id="bg_u10" x1="0" y1="56" x2="56" y2="0"><stop offset="0%" stop-color="#1a1200"/><stop offset="100%" stop-color="#2a2000"/></linearGradient><linearGradient id="g_u10" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fde68a"/><stop offset="50%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#d97706"/></linearGradient></defs>
                    <circle cx="28" cy="28" r="27" fill="url(#bg_u10)" stroke="url(#g_u10)" stroke-width="2"/>
                    <circle cx="28" cy="28" r="14" fill="none" stroke="url(#g_u10)" stroke-width="1.5" opacity="0.4"/>
                    <path d="M28 13 L31 22 H42 L33 28 L36 39 L28 33 L20 39 L23 28 L14 22 H25 Z" fill="url(#g_u10)"/>
                    <circle cx="28" cy="28" r="4" fill="#fff" opacity="0.2"/>
                </svg>`
            },
            {
                id: 'referral_10', tier: 'advanced', name: 'Ambassador', desc: 'Referred 10 friends — a true SKiL MATRiX ambassador',
                condition: (u) => (u.referral_count || 0) >= 10,
                svg: `<svg viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <defs><linearGradient id="bg_r10" x1="0" y1="56" x2="56" y2="0"><stop offset="0%" stop-color="#1a1200"/><stop offset="100%" stop-color="#2a2000"/></linearGradient><linearGradient id="g_r10" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fcd34d"/><stop offset="100%" stop-color="#f59e0b"/></linearGradient></defs>
                    <circle cx="28" cy="28" r="27" fill="url(#bg_r10)" stroke="url(#g_r10)" stroke-width="2"/>
                    <path d="M28 12 L28 22 M20 16 L24 24 M12 22 L22 26 M14 32 L24 30 M20 40 L26 32 M28 42 L28 32 M36 40 L30 32 M42 32 L32 30 M44 22 L34 26 M36 16 L32 24" stroke="url(#g_r10)" stroke-width="1.5" stroke-linecap="round"/>
                    <circle cx="28" cy="28" r="7" fill="url(#g_r10)"/>
                    <circle cx="28" cy="28" r="3" fill="#fff"/>
                </svg>`
            },
            {
                id: 'scholar_1000', tier: 'advanced', name: 'Elite Scholar', desc: 'Reached 1000+ XP — you are at the apex',
                condition: (u) => (u.xp || 0) >= 1000,
                svg: `<svg viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <defs><linearGradient id="bg_s1k" x1="0" y1="56" x2="56" y2="0"><stop offset="0%" stop-color="#1a1200"/><stop offset="100%" stop-color="#2a2a00"/></linearGradient><linearGradient id="g_s1k" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fef08a"/><stop offset="40%" stop-color="#fbbf24"/><stop offset="100%" stop-color="#b45309"/></linearGradient></defs>
                    <circle cx="28" cy="28" r="27" fill="url(#bg_s1k)" stroke="url(#g_s1k)" stroke-width="2"/>
                    <path d="M18 32 L22 20 L28 14 L34 20 L38 32 L28 36 Z" fill="url(#g_s1k)"/>
                    <path d="M20 36 L28 40 L36 36" fill="url(#g_s1k)" opacity="0.7"/>
                    <path d="M20 36 L20 42 L28 46 L36 42 L36 36" fill="url(#g_s1k)" opacity="0.4"/>
                    <circle cx="28" cy="25" r="4" fill="#fff" opacity="0.25"/>
                </svg>`
            },
            {
                id: 'focus_1000', tier: 'advanced', name: 'NeuroSprint Pro', desc: 'Logged 1000+ focus minutes — a true deep work master',
                condition: (u) => (u.focusminutes || 0) >= 1000,
                svg: `<svg viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <defs><linearGradient id="bg_f1k" x1="0" y1="56" x2="56" y2="0"><stop offset="0%" stop-color="#001a1a"/><stop offset="100%" stop-color="#1a2a00"/></linearGradient><linearGradient id="g_f1k" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#6ee7b7"/><stop offset="50%" stop-color="#fbbf24"/><stop offset="100%" stop-color="#f59e0b"/></linearGradient></defs>
                    <circle cx="28" cy="28" r="27" fill="url(#bg_f1k)" stroke="url(#g_f1k)" stroke-width="2"/>
                    <path d="M28 10 C20 14 16 20 18 26 C20 32 16 36 20 40 C24 44 32 44 36 40 C40 36 36 32 38 26 C40 20 36 14 28 10 Z" fill="url(#g_f1k)" opacity="0.8"/>
                    <path d="M24 28 L27 24 L30 28 L33 22" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>`
            },
            {
                id: 'coder_master', tier: 'advanced', name: 'Code Master', desc: 'Earned 1000+ Coding XP in the Arena',
                condition: (u) => (u.coding_xp || 0) >= 1000,
                svg: `<svg viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <defs><linearGradient id="bg_cma" x1="0" y1="56" x2="56" y2="0"><stop offset="0%" stop-color="#1a1200"/><stop offset="100%" stop-color="#2a2a00"/></linearGradient><linearGradient id="g_cma" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fde047"/><stop offset="50%" stop-color="#eab308"/><stop offset="100%" stop-color="#ca8a04"/></linearGradient></defs>
                    <circle cx="28" cy="28" r="27" fill="url(#bg_cma)" stroke="url(#g_cma)" stroke-width="2"/>
                    <path d="M28 12 L33 22 L44 22 L35 28 L38 38 L28 32 L18 38 L21 28 L12 22 L23 22 Z" fill="url(#g_cma)" opacity="0.9"/>
                    <path d="M23 26 L19 32 L23 38 M33 26 L37 32 L33 38" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity="0.8"/>
                    <path d="M29 24 L27 40" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity="0.8"/>
                </svg>`
            },
            // ── CODING ARENA EXCLUSIVE ──
            {
                id: 'coder_500xp', tier: 'premium', name: 'Arena Climber', desc: 'Earned 500+ Coding XP — halfway to mastery',
                condition: (u) => (u.coding_xp || 0) >= 500,
                svg: `<svg viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <defs><linearGradient id="bg_c5" x1="0" y1="0" x2="56" y2="56"><stop offset="0%" stop-color="#1a0040"/><stop offset="100%" stop-color="#0a1a28"/></linearGradient><linearGradient id="g_c5" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#a78bfa"/><stop offset="100%" stop-color="#6366f1"/></linearGradient></defs>
                    <circle cx="28" cy="28" r="27" fill="url(#bg_c5)" stroke="url(#g_c5)" stroke-width="2"/>
                    <path d="M14 38 L20 26 L28 14 L36 26 L42 38" stroke="url(#g_c5)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
                    <path d="M24 26 L32 26" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>
                </svg>`
            },
            {
                id: 'coder_365_elite', tier: 'advanced', name: '365 Days Elite', desc: 'Conquered the 365 Days of Code Challenge',
                condition: (u) => {
                    const userEmail = (u?.email || u?.user_metadata?.email || '').toLowerCase();
                    const adminEmails = ['tanishqagrawal1103@gmail.com', 'skilmatrix3@gmail.com'];
                    const isAdmin = u?.role?.toLowerCase() === 'admin' || u?.role?.toLowerCase() === 'co-admin' || adminEmails.includes(userEmail);
                    const solvedCount = Array.isArray(u?.ca_solved_problems) ? u.ca_solved_problems.length : 0;
                    return (u?.current_coding_level || u?.coding_level || 0) >= 365 || solvedCount >= 365 || (u?.max_coding_streak || u?.coding_streak || 0) >= 365 || isAdmin;
                },
                svg: `<svg viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <defs><linearGradient id="bg_365" x1="0" y1="0" x2="56" y2="56"><stop offset="0%" stop-color="#1a1200"/><stop offset="100%" stop-color="#2a2000"/></linearGradient><linearGradient id="g_365" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#d97706"/></linearGradient></defs>
                    <circle cx="28" cy="28" r="27" fill="url(#bg_365)" stroke="url(#g_365)" stroke-width="2"/>
                    <path d="M14 36 L18 16 L28 26 L38 16 L42 36 Z" fill="url(#g_365)"/>
                    <path d="M16 40 L40 40 L38 36 L18 36 Z" fill="url(#g_365)" opacity="0.8"/>
                    <circle cx="18" cy="14" r="3" fill="#fff" opacity="0.5"/>
                    <circle cx="28" cy="22" r="3" fill="#fff" opacity="0.5"/>
                    <circle cx="38" cy="14" r="3" fill="#fff" opacity="0.5"/>
                </svg>`
            },
            {
                id: 'coder_2500xp', tier: 'advanced', name: 'Code Legend', desc: 'Earned 2500+ Coding XP — a true Arena Legend',
                condition: (u) => (u.coding_xp || 0) >= 2500,
                svg: `<svg viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <defs><linearGradient id="bg_cl" x1="0" y1="56" x2="56" y2="0"><stop offset="0%" stop-color="#0a0a00"/><stop offset="100%" stop-color="#1a1a00"/></linearGradient><linearGradient id="g_cl" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fef9c3"/><stop offset="50%" stop-color="#fde047"/><stop offset="100%" stop-color="#f59e0b"/></linearGradient></defs>
                    <circle cx="28" cy="28" r="27" fill="url(#bg_cl)" stroke="url(#g_cl)" stroke-width="2.5"/>
                    <circle cx="28" cy="28" r="20" fill="none" stroke="url(#g_cl)" stroke-width="0.8" opacity="0.3"/>
                    <path d="M28 12 L31 22 H41 L33 28 L36 38 L28 32 L20 38 L23 28 L15 22 H25 Z" fill="url(#g_cl)"/>
                    <path d="M23 26 L20 32 L23 37 M33 26 L36 32 L33 37" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.9"/>
                    <path d="M29 23 L27 37" stroke="#fff" stroke-width="1.5" stroke-linecap="round" opacity="0.9"/>
                </svg>`
            },
            {
                id: 'streak_3', tier: 'basic', name: 'On a Roll', desc: 'Maintained a 3-day coding streak',
                condition: (u) => (u.max_coding_streak || u.coding_streak || 0) >= 3,
                svg: `<svg viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <defs><linearGradient id="bg_s3" x1="0" y1="0" x2="56" y2="56"><stop offset="0%" stop-color="#1a1000"/><stop offset="100%" stop-color="#200a00"/></linearGradient></defs>
                    <circle cx="28" cy="28" r="27" fill="url(#bg_s3)" stroke="#fb923c" stroke-width="1.5"/>
                    <path d="M28 12 C24 18 18 22 20 30 C22 36 26 34 26 30 C26 27 28 24 30 28 C32 32 30 38 34 40 C40 36 42 26 36 18 C34 14 30 12 28 12Z" fill="#fb923c" opacity="0.85"/>
                    <circle cx="28" cy="38" r="3" fill="#fff" opacity="0.6"/>
                </svg>`
            },
            {
                id: 'streak_30', tier: 'advanced', name: 'Iron Coder', desc: 'Maintained a 30-day coding streak — unstoppable!',
                condition: (u) => (u.max_coding_streak || u.coding_streak || 0) >= 30,
                svg: `<svg viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <defs><linearGradient id="bg_s30" x1="0" y1="56" x2="56" y2="0"><stop offset="0%" stop-color="#1a0400"/><stop offset="100%" stop-color="#2a0800"/></linearGradient><linearGradient id="g_s30" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fde68a"/><stop offset="50%" stop-color="#f97316"/><stop offset="100%" stop-color="#ef4444"/></linearGradient></defs>
                    <circle cx="28" cy="28" r="27" fill="url(#bg_s30)" stroke="url(#g_s30)" stroke-width="2"/>
                    <path d="M28 8 C20 16 14 22 16 32 C18 40 22 38 22 32 C22 28 24 24 26 28 C28 32 26 40 30 42 C38 38 42 26 36 16 C33 10 30 8 28 8Z" fill="url(#g_s30)" opacity="0.9"/>
                    <path d="M22 36 C22 40 28 44 32 42 C28 40 26 36 28 32 C29 36 32 38 34 36 C36 32 34 26 30 22 C32 28 28 30 26 28 C24 24 24 18 28 12 C20 20 18 30 22 36Z" fill="#fff" opacity="0.2"/>
                    <circle cx="28" cy="40" r="3" fill="#fff" opacity="0.7"/>
                </svg>`
            },
            {
                id: 'coder_level5', tier: 'premium', name: 'Level 5 Coder', desc: 'Reached Level 5 in the Coding Arena',
                condition: (u) => (u.current_coding_level || 0) >= 5,
                svg: `<svg viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <defs><linearGradient id="bg_lv5" x1="0" y1="0" x2="56" y2="56"><stop offset="0%" stop-color="#0a1a2a"/><stop offset="100%" stop-color="#0a0a20"/></linearGradient><linearGradient id="g_lv5" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#818cf8"/></linearGradient></defs>
                    <circle cx="28" cy="28" r="27" fill="url(#bg_lv5)" stroke="url(#g_lv5)" stroke-width="2"/>
                    <text x="28" y="34" text-anchor="middle" font-family="monospace" font-size="16" font-weight="bold" fill="url(#g_lv5)">LV5</text>
                    <path d="M14 42 L28 14 L42 42" fill="none" stroke="url(#g_lv5)" stroke-width="1.5" opacity="0.3"/>
                    <path d="M18 36 L38 36" stroke="url(#g_lv5)" stroke-width="1.5" opacity="0.3"/>
                </svg>`
            },
            {
                id: 'coder_level10', tier: 'advanced', name: 'Level 10 Legend', desc: 'Reached Level 10 in the Coding Arena — elite tier!',
                condition: (u) => (u.current_coding_level || 0) >= 10,
                svg: `<svg viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <defs><linearGradient id="bg_lv10" x1="0" y1="56" x2="56" y2="0"><stop offset="0%" stop-color="#0a0808"/><stop offset="100%" stop-color="#1a0a0a"/></linearGradient><linearGradient id="g_lv10" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f9a8d4"/><stop offset="50%" stop-color="#fb7185"/><stop offset="100%" stop-color="#e11d48"/></linearGradient></defs>
                    <circle cx="28" cy="28" r="27" fill="url(#bg_lv10)" stroke="url(#g_lv10)" stroke-width="2.5"/>
                    <circle cx="28" cy="28" r="20" fill="none" stroke="url(#g_lv10)" stroke-width="0.8" opacity="0.25"/>
                    <text x="28" y="34" text-anchor="middle" font-family="monospace" font-size="13" font-weight="bold" fill="url(#g_lv10)">LV10</text>
                    <path d="M28 10 L31 18 L40 18 L33 23 L36 32 L28 27 L20 32 L23 23 L16 18 L25 18 Z" fill="url(#g_lv10)" opacity="0.25"/>
                </svg>`
            }
        ];
    }

    computeEarnedBadges() {
        const u = this.userData || {};
        return this.getBadgeDefinitions()
            .filter(b => b.condition(u))
            .map(b => b.id);
    }

    async saveEarnedBadges(earnedIds) {
        if (!this.userData || !earnedIds.length) return;
        const uid = this.userData.uid || this.getCurrentUid();
        if (!uid || uid === 'guest') return;
        try {
            this.userData.badges = earnedIds;
            const { supabase } = await import('./supabase-config.js?v=1.0');
            await supabase.from('profiles').update({ badges: earnedIds }).eq('id', uid);
        } catch (e) { console.warn('Badge save skipped:', e); }
    }

    // ────────────────────────────────────────────────────
    //  RENDER BADGES CARD
    // ────────────────────────────────────────────────────
    filterBadges(tier) {
        this._badgeFilter = tier || 'all';
        document.querySelectorAll('.pf-badge-filter').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.tier === this._badgeFilter);
        });
        document.querySelectorAll('.badges-tier-section').forEach((sec) => {
            const show = this._badgeFilter === 'all' || sec.dataset.tier === this._badgeFilter;
            sec.style.display = show ? 'block' : 'none';
        });
    }

    inspectBadge(badgeId) {
        const box = document.getElementById('pf-badge-inspector');
        const def = this.getBadgeDefinitions().find((b) => b.id === badgeId);
        if (!box || !def) return;
        const earnedIds = this.computeEarnedBadges();
        const storedBadges = this.userData?.badges || [];
        const isEarned = earnedIds.includes(badgeId) || storedBadges.includes(badgeId);
        box.innerHTML = `
            <div style="min-width:0;">
                <strong style="color:var(--pf-gold);font-size:0.84rem;">${this._esc(def.name)}</strong>
                <span style="color:#cbd5e1;font-size:0.78rem;display:block;margin-top:0.15rem;">${this._esc(def.desc)}</span>
            </div>
            <span class="pf-sub-pill" style="flex-shrink:0;${isEarned ? 'background:rgba(52,211,153,0.16);border-color:rgba(52,211,153,0.45);color:#6ee7b7;' : 'background:rgba(255,255,255,0.05);border-color:rgba(255,255,255,0.14);color:var(--pf-muted);'}">
                ${isEarned ? '✓ Unlocked' : '🔒 Locked'}
            </span>
        `;
        box.classList.add('visible');
    }

    renderBadgesCard() {
        const definitions = this.getBadgeDefinitions();
        const earnedIds = this.computeEarnedBadges();
        const storedBadges = this.userData?.badges || [];
        const allEarned = new Set([...earnedIds, ...storedBadges]);

        if (earnedIds.length > storedBadges.length) {
            setTimeout(() => this.saveEarnedBadges([...allEarned]), 500);
        }

        const tierColors = {
            basic: { border: '#38bdf8', glow: 'rgba(56,189,248,0.22)', label: 'BASIC', labelColor: '#7dd3fc' },
            premium: { border: '#c084fc', glow: 'rgba(192,132,252,0.24)', label: 'PREMIUM', labelColor: '#d8b4fe' },
            advanced: { border: '#e5c17b', glow: 'rgba(229,193,123,0.28)', label: 'ADVANCED', labelColor: '#f3d598' }
        };

        const activeFilter = this._badgeFilter || 'all';
        const tiersOrder = ['basic', 'premium', 'advanced'];

        let html = `
        <div class="badges-card pf-span-2">
            <div class="pf-badges-top">
                <div class="section-title">
                    <span class="pf-section-icon"><i class="fas fa-award"></i></span>
                    <span>Achievement Vault</span>
                </div>
                <div class="pf-badges-summary">
                    <span class="pf-badges-count-pill">${allEarned.size} / ${definitions.length} Unlocked</span>
                </div>
            </div>
            <div class="pf-badges-filter-row">
                <button type="button" class="pf-badge-filter ${activeFilter === 'all' ? 'active' : ''}" data-tier="all" onclick="window.profileManager.filterBadges('all')">All (${definitions.length})</button>
                <button type="button" class="pf-badge-filter ${activeFilter === 'basic' ? 'active' : ''}" data-tier="basic" onclick="window.profileManager.filterBadges('basic')">◆ Basic</button>
                <button type="button" class="pf-badge-filter ${activeFilter === 'premium' ? 'active' : ''}" data-tier="premium" onclick="window.profileManager.filterBadges('premium')">◈ Premium</button>
                <button type="button" class="pf-badge-filter ${activeFilter === 'advanced' ? 'active' : ''}" data-tier="advanced" onclick="window.profileManager.filterBadges('advanced')">✦ Advanced</button>
            </div>
            <div id="pf-badge-inspector" class="pf-badge-inspector"></div>`;

        for (const tier of tiersOrder) {
            const tc = tierColors[tier];
            const tierBadges = definitions
                .filter(b => b.tier === tier)
                .sort((a, b) => (allEarned.has(a.id) ? 0 : 1) - (allEarned.has(b.id) ? 0 : 1));
            const tierEarned = tierBadges.filter(b => allEarned.has(b.id)).length;
            const visibleStyle = (activeFilter === 'all' || activeFilter === tier) ? '' : 'display:none;';
            html += `<div class="badges-tier-section" data-tier="${tier}" style="${visibleStyle}">`;
            html += `<div class="badges-tier-label" style="color:${tc.labelColor}">`;
            const tierIcon = tier === 'basic' ? '◆' : tier === 'premium' ? '◈' : '✦';
            html += `<span>${tierIcon}</span> ${tc.label} TIER <span style="opacity:0.65;font-weight:600;">(${tierEarned}/${tierBadges.length})</span></div>`;
            html += `<div class="badges-grid">`;
            for (const badge of tierBadges) {
                const earned = allEarned.has(badge.id);
                const cls = earned ? 'badge-tile earned' : 'badge-tile locked';
                const glowStyle = earned ? `box-shadow: 0 8px 24px ${tc.glow}; border-color: ${tc.border};` : '';
                html += `<div class="${cls}" style="${glowStyle}" onclick="window.profileManager.inspectBadge('${badge.id}')" title="${this._esc(badge.name)}: ${this._esc(badge.desc)}">`;
                html += `<div class="badge-svg-wrap">${badge.svg}</div>`;
                if (!earned) html += `<div class="badge-lock-overlay"><i class="fas fa-lock"></i></div>`;
                html += `<div class="badge-name">${this._esc(badge.name)}</div>`;
                html += `<div class="badge-tier-pill" style="color:${tc.labelColor};border-color:${tc.border}">${tc.label}</div>`;
                if (earned) html += `<div class="badge-earned-check" style="background:${tc.border}"><i class="fas fa-check"></i></div>`;
                html += `<div class="badge-tooltip"><strong>${this._esc(badge.name)}</strong><span>${this._esc(badge.desc)}</span></div>`;
                html += `</div>`;
            }
            html += `</div></div>`;
        }
        html += `</div>`;
        return html;
    }

    async init() {
        if (this.isInitialized) return;
        console.log("👤 Initializing Profile System...");
        this.setupEventListeners();

        // Instant Load from Cache (Before Auth)
        this.loadProfileFromCache();
        this.updateActiveTabUI();

        // Wait for Auth (attach listener immediately if ready, else poll briefly until firebaseServices.auth mounts)
        const attachAuthWatcher = () => {
            if (window.firebaseServices && window.firebaseServices.auth) {
                if (!this._authWatcherAttached) {
                    this._authWatcherAttached = true;
                    window.firebaseServices.auth.onAuthStateChanged(user => {
                        if (user) {
                            this.loadProfile(user.uid);
                        } else {
                            this.loadGuestProfile();
                        }
                    });
                }
                const cur = window.firebaseServices.auth.currentUser;
                if (cur && cur.uid && !this._dbLoaded) {
                    this.loadProfile(cur.uid);
                }
                return true;
            }
            return false;
        };

        if (!attachAuthWatcher()) {
            const fallbackUid = this.getCurrentUid();
            if (fallbackUid && fallbackUid !== 'guest') {
                this.loadProfile(fallbackUid);
            } else {
                this.loadGuestProfile();
            }
            let authPoll = 0;
            const authTimer = setInterval(() => {
                authPoll++;
                if (attachAuthWatcher() || authPoll >= 40) {
                    clearInterval(authTimer);
                }
            }, 150);
        }
        this.createParticles();
        this.isInitialized = true;
    }

    setupEventListeners() {
        // Auto-save on any input change
        document.addEventListener('input', (e) => {
            if (e.target.closest('.profile-wrapper') && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) {
                this.handleAutoSave();
            }
        });

        // Skill level slider sync
        document.addEventListener('input', (e) => {
            if (e.target.id === 'skill-level') {
                const label = document.getElementById('skill-level-label');
                const levels = ["Beginner", "Elementary", "Intermediate", "Advanced", "Expert"];
                if (label) label.innerText = levels[e.target.value - 1];
            }
        });

        // Enter key for adding skills
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && e.target.id === 'skill-input') {
                this.addSkill();
            }
        });

        // Auth Sync: Re-load whenever authentication is ready
        window.addEventListener('auth-ready', (e) => {
            console.log("🔐 Profile System: Auth-Ready signal received. Re-syncing cache...");
            this.loadProfileFromCache();
            const uid = e.detail?.user?.uid || e.detail?.id;
            if (uid) {
                this.loadProfile(uid);
            }
        });
    }

    // Removed duplicate legacy renderAuthGuard (unified below)

    getCacheKey() {
        const uid = this.getCurrentUid();
        return uid ? `profile_cache_${uid}` : 'profile_cache_guest';
    }

    loadProfileFromCache() {
        const cacheKey = this.getCacheKey();
        const cached = localStorage.getItem(cacheKey);

        if (cached) {
            try {
                this.userData = JSON.parse(cached);
                console.log("⚡ Profile loaded from cache:", cacheKey);
            } catch (e) {
                console.error("Cache parse error:", e);
                localStorage.removeItem(cacheKey);
            }
        }

        // If no profile specific cache, try to pull basic info from auth session
        if (!this.userData || (!this.userData.phone && !this.userData.college)) {
            const lastAuth = JSON.parse(localStorage.getItem('auth_user_full')) || {};
            if (lastAuth.uid || lastAuth.id) {
                const initial = this.getInitialData(lastAuth.uid || lastAuth.id);
                // Merge but DON'T overwrite existing fields if we had a partial cache
                this.userData = { ...initial, ...this.userData, ...lastAuth };
            }
        }

        if (this.userData) {
            this.updateActiveTabUI();
        }
    }

    loadGuestProfile() {
        console.log("👤 Loading Guest Profile...");
        const cacheKey = 'profile_cache_guest';
        const cached = localStorage.getItem(cacheKey);

        if (cached) {
            try {
                this.userData = JSON.parse(cached);
            } catch (e) {
                console.error("Guest cache error:", e);
                this.userData = this.getInitialData('guest');
            }
        } else {
            const guestFromSession = JSON.parse(localStorage.getItem('guest_session'));
            if (guestFromSession) {
                this.userData = { ...this.getInitialData(guestFromSession.id), ...guestFromSession };
            } else {
                this.userData = this.getInitialData('guest');
            }
        }
        this.updateActiveTabUI();
    }

    getCurrentUid() {
        if (window.firebaseServices?.auth?.currentUser) {
            return window.firebaseServices.auth.currentUser.uid;
        }
        try {
            const lastUser = JSON.parse(localStorage.getItem('auth_user_full')) || JSON.parse(localStorage.getItem('guest_session')) || {};
            return lastUser.id || lastUser.uid || (lastUser.id ? lastUser.id : null);
        } catch (e) {
            return null;
        }
    }

    updateActiveTabUI() {
        // Don't re-render while a save is in progress (prevents photo wipe race condition)
        if (this._isSaving) {
            console.log('⏸ updateActiveTabUI blocked during save');
            return;
        }
        const activeTab = document.querySelector('.nav-item.active')?.dataset.tab || window._currentDashboardTab || window.pendingTab;
        console.log('🎯 Profile UI Update Triggered. Active Tab:', activeTab);

        if (activeTab === 'profile') {
            const contentArea = document.getElementById('tab-content');
            if (contentArea) {
                if (contentArea.querySelector('.profile-wrapper') && this.userData) {
                    this.hydrateUI(this.userData);
                } else {
                    contentArea.innerHTML = this.render();
                    if (this.userData) {
                        this.hydrateUI(this.userData);
                    }
                }
            } else {
                console.warn('⚠️ Profile UI Update failed: #tab-content not found in DOM');
            }
        }
    }

    _syncUserAcrossApp(profileData) {
        if (!profileData || !profileData.uid || profileData.uid === 'guest') return;
        try {
            localStorage.setItem(`profile_cache_${profileData.uid}`, JSON.stringify(profileData));
        } catch (_) {}
        try {
            const authCache = JSON.parse(localStorage.getItem('auth_user_full') || '{}') || {};
            const mergedAuth = {
                ...authCache,
                id: profileData.uid,
                uid: profileData.uid,
                name: profileData.name || authCache.name || '',
                displayName: profileData.name || authCache.displayName || authCache.name || '',
                email: profileData.email || authCache.email || '',
                photo: profileData.photo !== undefined ? profileData.photo : (authCache.photo || ''),
                photoURL: profileData.photo !== undefined ? profileData.photo : (authCache.photoURL || ''),
                college: profileData.college !== undefined ? profileData.college : (authCache.college || ''),
                collegeName: profileData.college !== undefined ? profileData.college : (authCache.collegeName || ''),
                branch: profileData.branch !== undefined ? profileData.branch : (authCache.branch || ''),
                year: profileData.year !== undefined ? profileData.year : (authCache.year || ''),
                semester: profileData.semester !== undefined ? profileData.semester : (authCache.semester || ''),
                program: profileData.program !== undefined ? profileData.program : (authCache.program || ''),
                phone: profileData.phone !== undefined ? profileData.phone : (authCache.phone || ''),
                countryCode: profileData.countryCode !== undefined ? profileData.countryCode : (authCache.countryCode || ''),
                gender: profileData.gender !== undefined ? profileData.gender : (authCache.gender || ''),
                skills: Array.isArray(profileData.skills) ? profileData.skills : (authCache.skills || []),
                role: profileData.role || authCache.role || '',
                xp: profileData.xp ?? authCache.xp ?? 0,
                uploads: profileData.uploads ?? authCache.uploads ?? 0
            };
            localStorage.setItem('auth_user_full', JSON.stringify(mergedAuth));
        } catch (_) {}
        if (window.currentUser && typeof window.currentUser === 'object') {
            Object.assign(window.currentUser, {
                id: profileData.uid,
                uid: profileData.uid,
                name: profileData.name || window.currentUser.name || '',
                displayName: profileData.name || window.currentUser.displayName || '',
                email: profileData.email || window.currentUser.email || '',
                photo: profileData.photo !== undefined ? profileData.photo : (window.currentUser.photo || ''),
                photoURL: profileData.photo !== undefined ? profileData.photo : (window.currentUser.photoURL || ''),
                college: profileData.college !== undefined ? profileData.college : (window.currentUser.college || ''),
                collegeName: profileData.college !== undefined ? profileData.college : (window.currentUser.collegeName || ''),
                branch: profileData.branch !== undefined ? profileData.branch : (window.currentUser.branch || ''),
                year: profileData.year !== undefined ? profileData.year : (window.currentUser.year || ''),
                semester: profileData.semester !== undefined ? profileData.semester : (window.currentUser.semester || ''),
                program: profileData.program !== undefined ? profileData.program : (window.currentUser.program || ''),
                role: profileData.role || window.currentUser.role || ''
            });
        }
        const instantNameEl = document.getElementById('instant-name');
        if (instantNameEl && profileData.name) instantNameEl.innerText = profileData.name;
        if (typeof window.updateUserProfileUI === 'function') {
            try { window.updateUserProfileUI(window.currentUser || profileData); } catch (_) {}
        }
        if (profileData.photo) this.updateSidebarAvatar(profileData.photo);
        if (typeof window.hydrateDashboardUI === 'function') {
            try { window.hydrateDashboardUI(); } catch (_) {}
        }
        if (typeof window.refreshNavbarAuth === 'function') {
            try { window.refreshNavbarAuth(); } catch (_) {}
        }
        try {
            window.dispatchEvent(new CustomEvent('user-profile-updated', { detail: profileData }));
        } catch (_) {}
    }

    async loadProfile(uid) {
        if (!uid || uid === 'guest') {
            this.loadGuestProfile();
            return;
        }
        if (this._isSaving) {
            console.log('⏸ loadProfile blocked during save');
            return;
        }
        if (this._loadingProfilePromise && this._loadingProfileUid === uid) {
            return this._loadingProfilePromise;
        }
        if (this._dbLoaded && this._loadedUid === uid && (Date.now() - (this._lastDbFetchAt || 0) < 15000)) {
            return;
        }

        this._loadingProfileUid = uid;
        this._loadingProfilePromise = this._doLoadProfile(uid).finally(() => {
            this._loadingProfilePromise = null;
            this._loadingProfileUid = null;
        });
        return this._loadingProfilePromise;
    }

    async _doLoadProfile(uid) {

        let cachedAuth = null;
        try { cachedAuth = JSON.parse(localStorage.getItem('auth_user_full') || 'null'); } catch (_) {}
        let cachedProfile = null;
        try { cachedProfile = JSON.parse(localStorage.getItem(`profile_cache_${uid}`) || 'null'); } catch (_) {}

        const fbAuthUser = window.firebaseServices?.auth?.currentUser;
        const cu = window.currentUser || {};

        // Fetch D1 users + Firestore users doc in parallel so neither wipes the other's fields
        let d1Data = null;
        let fsData = null;

        await Promise.allSettled([
            (async () => {
                const { supabase } = await import('./supabase-config.js?v=1.0');
                const { data, error } = await supabase
                    .from('users')
                    .select('*')
                    .eq('uid', uid)
                    .maybeSingle();
                if (!error && data) {
                    d1Data = data;
                } else if (uid && (cu.email || fbAuthUser?.email || cachedAuth?.email)) {
                    const seedEmail = (cu.email || fbAuthUser?.email || cachedAuth?.email || '').toLowerCase();
                    const seedName = (typeof window.formatProperName === 'function')
                        ? window.formatProperName(cu.name || fbAuthUser?.displayName || cachedAuth?.name || '', seedEmail)
                        : (cu.name || fbAuthUser?.displayName || cachedAuth?.name || seedEmail.split('@')[0] || 'Scholar');
                    const seedPhoto = cu.photo || fbAuthUser?.photoURL || cachedAuth?.photo || '';
                    try {
                        await supabase.from('users').upsert({
                            uid,
                            email: seedEmail,
                            full_name: seedName,
                            avatar_url: seedPhoto,
                            college_name: cu.collegeName || cu.college || cachedAuth?.college || ''
                        }, { onConflict: 'uid' });
                    } catch (_) {}
                }
            })(),
            (async () => {
                if (!window.firebaseServices?.db) return;
                const { db, auth, doc, getDoc } = window.firebaseServices;
                const isOwner = auth?.currentUser?.uid === uid;
                const docRef = doc(db, isOwner ? 'users' : 'public_profiles', uid);
                const docSnap = await getDoc(docRef);
                if (docSnap.exists()) fsData = docSnap.data();
            })()
        ]);

        const cleanField = (val, placeholders = []) => {
            const s = typeof val === 'string' ? val.trim() : '';
            if (!s || placeholders.includes(s.toLowerCase())) return '';
            return s;
        };

        const base = this.getInitialData(uid);
        const mergedEmail = (d1Data?.email || fsData?.email || fbAuthUser?.email || cu.email || cachedAuth?.email || cachedProfile?.email || '').trim();
        const rawName = cleanField(d1Data?.full_name, ['scholar'])
            || cleanField(d1Data?.name, ['scholar'])
            || cleanField(fsData?.name, ['scholar'])
            || cleanField(fbAuthUser?.displayName, ['scholar'])
            || cleanField(cu.name, ['scholar'])
            || cleanField(cachedProfile?.name, ['scholar'])
            || cleanField(cachedAuth?.name, ['scholar'])
            || '';
        const mergedName = (typeof window.formatProperName === 'function')
            ? window.formatProperName(rawName, mergedEmail)
            : (rawName || (mergedEmail ? mergedEmail.split('@')[0] : 'Scholar'));

        const googlePhoto = fbAuthUser?.photoURL || fbAuthUser?.providerData?.find(p => p.providerId === 'google.com')?.photoURL || cu.photoURL || '';
        const photoCands = [
            d1Data?.avatar_url,
            d1Data?.avatar,
            fsData?.photo,
            fsData?.avatar,
            cu.photo,
            cachedProfile?.photo,
            cachedAuth?.photo,
            googlePhoto
        ].map(v => (typeof v === 'string' ? v.trim() : '')).filter(v => v && v !== 'null' && v !== 'undefined' && !v.startsWith('blob:'));
        const customPhoto = photoCands.find(v => v.includes('api.skilmatrix.site/api/assets/') || v.includes('supabase'));
        const mergedPhoto = customPhoto || photoCands[0] || '';

        let refCode = d1Data?.referral_code || fsData?.referral_code || cachedProfile?.referral_code || '';
        if (!refCode && mergedEmail) {
            refCode = this.generateReferralCode(mergedEmail);
            if (d1Data?.uid) {
                import('./supabase-config.js?v=1.0')
                    .then(({ supabase }) => supabase.from('users').update({ referral_code: refCode }).eq('uid', uid))
                    .catch(() => {});
            }
        }

        let solvedArr = [];
        const rawSolved = fsData?.ca_solved_problems ?? d1Data?.ca_solved_problems ?? cachedProfile?.ca_solved_problems;
        try {
            solvedArr = Array.isArray(rawSolved) ? rawSolved : (typeof rawSolved === 'string' ? JSON.parse(rawSolved || '[]') : []);
        } catch (_) { solvedArr = []; }

        const mergedUploads = Math.max(Number(d1Data?.uploads || 0), Number(fsData?.uploads || 0), Number(cachedProfile?.uploads || 0));
        const mergedCodingXp = Math.max(Number(d1Data?.coding_xp || 0), Number(fsData?.coding_xp || 0));
        const mergedFocus = Math.max(Number(d1Data?.focusminutes || 0), Number(fsData?.focusminutes || 0));
        const refCount = Math.max(Number(d1Data?.referral_count || 0), Number(fsData?.referral_count || 0));
        const computedXp = (mergedUploads * 20) + (refCount * 50) + mergedCodingXp;
        const trueXp = Math.max(Number(d1Data?.xp || 0), Number(fsData?.xp || 0), computedXp);

        if (d1Data?.uid && Number(d1Data.xp || 0) !== trueXp && trueXp > Number(d1Data.xp || 0)) {
            import('./supabase-config.js?v=1.0')
                .then(({ supabase }) => supabase.from('users').update({ xp: trueXp }).eq('uid', uid))
                .catch(() => {});
        }

        const codingLevel = Math.max(Number(fsData?.current_coding_level || 0), Number(d1Data?.current_coding_level || 0));
        const mergedSkills = Array.isArray(fsData?.skills) && fsData.skills.length
            ? fsData.skills
            : (Array.isArray(cachedProfile?.skills) ? cachedProfile.skills : base.skills);
        const mergedBadges = Array.isArray(fsData?.badges) && fsData.badges.length
            ? fsData.badges
            : (Array.isArray(cachedProfile?.badges) ? cachedProfile.badges : []);

        const profileData = {
            ...base,
            uid,
            name: mergedName,
            email: mergedEmail,
            role: d1Data?.role || fsData?.role || cu.role || cachedAuth?.role || '',
            plan_id: d1Data?.plan_id || fsData?.plan_id || cachedAuth?.plan_id || 'free',
            plan_expiry: d1Data?.plan_expiry || fsData?.plan_expiry || cachedAuth?.plan_expiry || null,
            photo: mergedPhoto,
            phone: fsData?.phone || cachedProfile?.phone || '',
            countryCode: fsData?.countryCode || fsData?.country_code || cachedProfile?.countryCode || '+91',
            gender: fsData?.gender || cachedProfile?.gender || '',
            college: cleanField(d1Data?.college_name, ['student', 'skil matrix scholar'])
                || cleanField(d1Data?.collegename, ['student', 'skil matrix scholar'])
                || cleanField(fsData?.college, ['student', 'skil matrix scholar'])
                || cleanField(cu.collegeName, ['student', 'skil matrix scholar'])
                || cleanField(cu.college, ['student', 'skil matrix scholar'])
                || cleanField(cachedProfile?.college, ['student', 'skil matrix scholar'])
                || cleanField(cachedAuth?.college, ['student', 'skil matrix scholar'])
                || '',
            program: fsData?.program || cachedProfile?.program || cachedAuth?.program || '',
            year: fsData?.year || cachedProfile?.year || cachedAuth?.year || '',
            branch: d1Data?.branch_name || d1Data?.branch_id || fsData?.branch || cu.branch || cachedProfile?.branch || cachedAuth?.branch || '',
            semester: d1Data?.semester || fsData?.semester || cu.semester || cachedProfile?.semester || cachedAuth?.semester || '',
            skills: mergedSkills,
            xp: trueXp,
            uploads: mergedUploads,
            focusminutes: mergedFocus,
            coding_xp: mergedCodingXp,
            coding_streak: Math.max(Number(d1Data?.coding_streak || 0), Number(fsData?.coding_streak || 0)),
            max_coding_streak: Math.max(Number(d1Data?.coding_streak || 0), Number(fsData?.coding_streak || 0)),
            current_coding_level: codingLevel,
            coding_level: Math.max(codingLevel, solvedArr.length),
            ca_solved_problems: solvedArr,
            referral_code: refCode,
            referral_count: refCount,
            referral_points: Math.max(Number(d1Data?.referral_points || 0), Number(fsData?.referral_points || 0)),
            badges: mergedBadges,
            stats: { notesUploaded: mergedUploads, downloads: 0, saved: window.savedNoteIds ? window.savedNoteIds.size : 0 }
        };

        this.userData = profileData;
        this._dbLoaded = true;
        this._loadedUid = uid;
        this._lastDbFetchAt = Date.now();
        this._statsLoaded = true;
        this._syncUserAcrossApp(profileData);

        this.updateActiveTabUI();
        this.checkRankAndApplyCrown();
        this.fetchUserPlan(uid);
        console.log('✅ Profile loaded & merged (D1 + Firestore):', uid);
    }


    async checkRankAndApplyCrown() {
        if (!this.userData || !this.userData.email) return;
        try {
            let isRank1 = false;
            
            // Prefer Supabase for the true current leaderboard
            if (window.supabase) {
                const { data, error } = await window.supabase
                    .from('users')
                    .select('email, id, uid')
                    .order('xp', { ascending: false })
                    .limit(1);
                    
                if (!error && data && data.length > 0) {
                    const topUser = data[0];
                    isRank1 = (this.userData.email && topUser.email === this.userData.email) || 
                              (this.userData.uid && (topUser.id === this.userData.uid || topUser.uid === this.userData.uid));
                }
            } else if (window.firebaseServices) {
                const { db, collection, query, orderBy, limit, getDocs } = window.firebaseServices;
                const q = query(collection(db, 'public_profiles'), orderBy('xp', 'desc'), limit(1));
                const snapshot = await getDocs(q);
                if (!snapshot.empty) {
                    const topUser = snapshot.docs[0].data();
                    isRank1 = (this.userData.email && topUser.email === this.userData.email) || 
                              (this.userData.uid && topUser.uid === this.userData.uid);
                }
            }

            // ✅ PERSIST rank status in localStorage so crown survives refresh
            try {
                const cache = JSON.parse(localStorage.getItem('auth_user_full')) || {};
                cache.isRank1 = isRank1;
                localStorage.setItem('auth_user_full', JSON.stringify(cache));
            } catch (e) { }

            const wrapperEl = document.getElementById('sidebar-avatar-wrapper');
            const avEl = document.getElementById('instant-avatar');
            const profileImgContainer = document.querySelector('.profile-avatar-container, .profile-photo-container');

            if (isRank1) {
                // --- Sidebar Crown (via new wrapper structure) ---
                if (wrapperEl && !wrapperEl.querySelector('.sidebar-crown')) {
                    const crownEl = document.createElement('div');
                    crownEl.className = 'sidebar-crown';
                    crownEl.innerText = '\uD83D\uDC51'; // 👑
                    wrapperEl.appendChild(crownEl);
                    // Gold glow ring on avatar
                    if (avEl) {
                        avEl.style.border = '2px solid gold';
                        avEl.style.boxShadow = '0 0 12px rgba(255,200,0,0.7), 0 0 24px rgba(255,200,0,0.4)';
                    }
                }

                // --- Profile Page Crown ---
                if (profileImgContainer && !profileImgContainer.querySelector('.premium-crown')) {
                    const profileCrown = document.createElement('div');
                    profileCrown.className = 'premium-crown';
                    profileCrown.innerText = '\uD83D\uDC51';
                    profileCrown.style.cssText = [
                        'position: absolute',
                        'top: -18px',
                        'left: 50%',
                        'transform: translateX(-50%)',
                        'font-size: 2.2rem',
                        'line-height: 1',
                        'filter: drop-shadow(0 0 10px gold) drop-shadow(0 2px 12px rgba(255,200,0,0.9))',
                        'z-index: 10',
                        'pointer-events: none',
                        'animation: crownFloat 2.5s ease-in-out infinite'
                    ].join('; ');
                    profileImgContainer.style.position = 'relative';
                    profileImgContainer.style.overflow = 'visible';
                    profileImgContainer.appendChild(profileCrown);
                }
            } else {
                // User is NO LONGER Rank 1. Remove the crown if it exists!
                if (wrapperEl) {
                    const existingCrown = wrapperEl.querySelector('.sidebar-crown');
                    if (existingCrown) existingCrown.remove();
                    if (avEl) {
                        avEl.style.border = '';
                        avEl.style.boxShadow = '';
                    }
                }
                if (profileImgContainer) {
                    const existingProfileCrown = profileImgContainer.querySelector('.premium-crown');
                    if (existingProfileCrown) existingProfileCrown.remove();
                }
            }
        } catch (e) {
            console.warn('Crown check failed', e);
        }
    }


    getInitialData(uid) {
        const authData = JSON.parse(localStorage.getItem('auth_user_full')) || {};
        const email = authData.email || '';
        return {
            uid: uid,
            name: authData.name || '',
            email: email,
            countryCode: '',
            phone: '',
            gender: '',
            college: '',
            program: '',
            year: '',
            branch: '',
            semester: '',
            skills: [],
            xp: 0,
            uploads: 0,
            focusminutes: 0,
            referral_code: email ? this.generateReferralCode(email) : '',
            referral_count: 0,
            referral_points: 0,
            badges: [],
            stats: {
                notesUploaded: 0,
                downloads: 0,
                saved: 0
            }
        };
    }

    hydrateUI(data) {
        if (!data) return;

        // Header
        const greetingEl = document.getElementById('dynamic-greeting');
        if (greetingEl) greetingEl.innerText = this.getGreeting();

        const nameEl = document.getElementById('profile-name');
        if (nameEl) nameEl.innerText = data.name || 'Scholar';

        const emailEl = document.getElementById('profile-email');
        if (emailEl) emailEl.innerText = data.email || 'Email Address';

        const avatarImg = document.getElementById('profile-avatar-img');
        const fallback = document.getElementById('avatar-fallback');
        if (avatarImg && data.photo) {
            avatarImg.src = data.photo;
            avatarImg.style.display = 'block';
            if (fallback) fallback.style.display = 'none';
        } else if (fallback) {
            fallback.style.display = 'flex';
            fallback.innerText = (data.name || 'S').charAt(0).toUpperCase();
            if (avatarImg) avatarImg.style.display = 'none';
        }

        const chipsEl = document.getElementById('pf-meta-chips');
        if (chipsEl) chipsEl.innerHTML = this._renderMetaChipsHtml(data);

        const tierPillEl = document.getElementById('pf-hero-tier-pill');
        if (tierPillEl) {
            const pInfo = this._getResolvedPlanInfo();
            tierPillEl.className = `pf-tier-pill ${pInfo.planId === 'pro' ? 'tier-pro' : (pInfo.planId === 'codetantra' ? 'tier-ct' : 'tier-free')}`;
            tierPillEl.textContent = pInfo.planId === 'pro' ? '✦ Scholar PRO' : (pInfo.planId === 'codetantra' ? '⚡ CodeTantra' : 'Free Tier');
        }

        // Form Fields
        this.setFieldValue('name-input', data.name);
        this.setFieldValue('country-code', data.countryCode);
        this.setFieldValue('phone-input', data.phone);
        this.setFieldValue('gender-select', data.gender);
        this.setFieldValue('college-input', data.college);
        this.setFieldValue('program-select', data.program);
        this.setFieldValue('year-select', data.year);
        this.setFieldValue('branch-input', data.branch);
        this.setFieldValue('semester-select', data.semester);

        // Skills
        this.renderSkills();
        this.updateRadarChart();

        // Show native share button when browser supports Web Share API
        const nativeShareBtn = document.getElementById('ref-native-share');
        if (nativeShareBtn && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
            nativeShareBtn.style.display = 'inline-flex';
        }

        // Completion
        this.updateCompletionRing();

        // Parallax Effect
        this.initParallax();

        // Load Activity Stats
        this.loadActivityStats();
    }

    async handlePhotoUpload(event) {
        const file = event.target.files[0];
        if (!file) return;
        try { event.target.value = ''; } catch (_) {}

        this.showSavedIndicator('Uploading photo...');

        const reader = new FileReader();
        reader.onload = async (e) => {
            const img = new Image();
            img.onload = async () => {
                const canvas = document.createElement('canvas');
                const MAX_SIZE = 300;
                let width = img.width;
                let height = img.height;

                if (width > height) {
                    if (width > MAX_SIZE) { height *= MAX_SIZE / width; width = MAX_SIZE; }
                } else {
                    if (height > MAX_SIZE) { width *= MAX_SIZE / height; height = MAX_SIZE; }
                }

                canvas.width = width;
                canvas.height = height;
                canvas.getContext('2d').drawImage(img, 0, 0, width, height);
                const dataUrl = canvas.toDataURL('image/jpeg', 0.85);

                // Show preview immediately
                const avatarImg = document.getElementById('profile-avatar-img');
                const fallback = document.getElementById('avatar-fallback');
                if (avatarImg) { avatarImg.src = dataUrl; avatarImg.style.display = 'block'; }
                if (fallback) fallback.style.display = 'none';

                // Try to upload to Supabase Storage for a permanent URL
                try {
                    const uid = this.getCurrentUid() || 'guest';
                    const publicUrl = await this.uploadToSupabase(dataUrl, uid);
                    this.userData.photo = publicUrl;
                    // Also update sidebar avatar immediately
                    this.updateSidebarAvatar(publicUrl);
                    this.showSavedIndicator('Photo uploaded ✓ Click Save Changes');
                } catch (uploadErr) {
                    console.warn('Supabase upload failed, using base64 locally:', uploadErr);
                    // Fallback: store base64 locally until save
                    this.userData.photo = dataUrl;
                    this.showSavedIndicator('Photo ready – Click Save Changes');
                }

                // Ensure edit mode UI is active because we require clicking Save
                this.enterEditMode();
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    }

    async uploadToSupabase(dataUrl, uid) {
        const { supabase } = await import('./supabase-config.js?v=1.0');

        // Convert base64 data URL to blob
        const res = await fetch(dataUrl);
        const blob = await res.blob();
        const fileName = `avatar_${uid}_${Date.now()}.jpg`;

        const { data, error } = await supabase.storage
            .from('avatars')
            .upload(fileName, blob, {
                contentType: 'image/jpeg',
                upsert: true,
                cacheControl: '31536000'
            });

        if (error) throw error;

        // Get permanent public URL
        const { data: urlData } = supabase.storage
            .from('avatars')
            .getPublicUrl(fileName);

        return urlData.publicUrl;
    }

    updateSidebarAvatar(photoUrl) {
        // Update sidebar user avatar (handles both class-based and id-based avatars)
        const sidebarAvatars = document.querySelectorAll('.user-avatar, .sidebar-avatar, [data-user-avatar]');
        sidebarAvatars.forEach(el => {
            if (el.tagName === 'IMG') el.src = photoUrl;
            else el.style.backgroundImage = `url('${photoUrl}')`;
        });

        // Update any avatar in the bottom sidebar user card
        const sidebarUserImg = document.querySelector('.sidebar-user-info img, .user-card img, .nav-user img');
        if (sidebarUserImg) sidebarUserImg.src = photoUrl;

        // NEW: Update instant-avatar used in pro dashboard
        const instantAvatar = document.getElementById('instant-avatar');
        if (instantAvatar) {
            const fallbackChar = (this.userData?.name || 'U').charAt(0).toUpperCase();
            instantAvatar.innerHTML = `<img src="${photoUrl}" referrerpolicy="no-referrer" style="width:100%; height:100%; border-radius:50%; object-fit:cover;" onerror="this.style.display='none'; this.parentElement.innerText='${fallbackChar}'">`;
        }

        // Store in auth cache so it persists on reload
        try {
            const authCache = JSON.parse(localStorage.getItem('auth_user_full')) || {};
            authCache.photo = photoUrl;
            authCache.photoURL = photoUrl;
            localStorage.setItem('auth_user_full', JSON.stringify(authCache));
            // Notify navbar to refresh avatar instantly (same tab)
            window.dispatchEvent(new Event('navbar:refresh'));
            // Also trigger for other tabs via storage event simulation
            if (window.refreshNavbarAuth) window.refreshNavbarAuth();
        } catch (e) { }
    }

    async loadActivityStats() {
        if (!this.userData) return;

        let uploadsCount = Number(this.userData.uploads || 0);
        let noteViews = 0;
        let savedCount = window.savedNoteIds ? window.savedNoteIds.size : Number(this.userData.stats?.saved || 0);
        let xpVal = Number(this.userData.xp || 0);

        const email = this.userData.email;
        const uid = this.userData.uid || this.userData.id;

        const tasks = [];
        if (email || uid) {
            tasks.push((async () => {
                const { dbClient } = await import('./db-client.js?v=1.0');
                const subCalls = [];
                if (email) {
                    subCalls.push(dbClient.from('notes').select('id, status, views').eq('uploader_email', email));
                } else {
                    subCalls.push(Promise.resolve({ data: [] }));
                }
                if (uid) {
                    subCalls.push(dbClient.from('users').select('uid, xp, streak, uploads, focusminutes, plan_id, plan_expiry, role').eq('uid', uid).maybeSingle());
                } else {
                    subCalls.push(Promise.resolve({ data: null }));
                }
                const [notesRes, userRes] = await Promise.allSettled(subCalls);
                if (notesRes.status === 'fulfilled' && Array.isArray(notesRes.value?.data)) {
                    const allNotes = notesRes.value.data;
                    uploadsCount = Math.max(uploadsCount, allNotes.length);
                    allNotes.forEach(n => {
                        if (n.status === 'approved') noteViews += Number(n.views || 0);
                    });
                }
                if (userRes.status === 'fulfilled' && userRes.value?.data) {
                    const row = userRes.value.data;
                    xpVal = Math.max(xpVal, Number(row.xp || 0));
                    this.userData.xp = xpVal;
                    this.userData.plan_id = row.plan_id || this.userData.plan_id;
                    this.userData.plan_expiry = row.plan_expiry || this.userData.plan_expiry;
                    this.userData.role = row.role || this.userData.role;
                    this._userPlanData = { plan_id: row.plan_id, plan_expiry: row.plan_expiry };
                }
            })());
        }

        if ((!window.savedNoteIds || window.savedNoteIds.size === 0) && window.firebaseServices && uid) {
            tasks.push((async () => {
                const { db, collection, query, where, getDocs } = window.firebaseServices;
                const savedRef = collection(db, 'privateDrive', uid, 'files');
                const snap = await getDocs(query(savedRef, where('type', '==', 'saved')));
                savedCount = snap.size;
            })());
        }

        await Promise.allSettled(tasks);

        this._statsLoaded = true;
        this.userData.uploads = uploadsCount;
        this.userData.stats = { notesUploaded: uploadsCount, downloads: noteViews, saved: savedCount };

        const uploadEl = document.getElementById('stat-uploads');
        const downloadEl = document.getElementById('stat-downloads');
        const savedEl = document.getElementById('stat-saved');
        const xpEl = document.getElementById('stat-xp');
        const levelEl = document.getElementById('stat-level');
        const rankEl = document.getElementById('stat-rank');
        const tierPillEl = document.getElementById('pf-hero-tier-pill');

        if (uploadEl) uploadEl.innerText = uploadsCount;
        if (downloadEl) downloadEl.innerText = noteViews;
        if (savedEl) savedEl.innerText = savedCount;
        if (xpEl) xpEl.innerText = `${xpVal.toLocaleString('en-IN')} XP`;
        if (levelEl || rankEl) {
            const lvl = Math.floor(xpVal / 100) + 1;
            const rLbl = lvl > 10 ? 'Elite Scholar' : (lvl > 5 ? 'Pro Scholar' : 'Scholar Rank');
            if (levelEl) levelEl.innerText = `LVL ${lvl}`;
            if (rankEl) rankEl.innerText = rLbl;
        }
        if (tierPillEl) {
            const pInfo = this._getResolvedPlanInfo();
            tierPillEl.className = `pf-tier-pill ${pInfo.planId === 'pro' ? 'tier-pro' : (pInfo.planId === 'codetantra' ? 'tier-ct' : 'tier-free')}`;
            tierPillEl.textContent = pInfo.planId === 'pro' ? '✦ Scholar PRO' : (pInfo.planId === 'codetantra' ? '⚡ CodeTantra' : 'Free Tier');
        }

        const xp = Number(this.userData.xp || 0);
        const level = Math.floor(xp / 100) + 1;
        if (xpEl) xpEl.innerText = `${xp.toLocaleString('en-IN')} XP`;
        if (levelEl) levelEl.innerText = `LVL ${level}`;
        if (rankEl) rankEl.innerText = level > 10 ? 'Elite Scholar' : (level > 5 ? 'Pro Scholar' : 'Scholar Rank');
    }

    setFieldValue(id, value) {
        const el = document.getElementById(id);
        if (el) el.value = value || '';
    }

    getGreeting() {
        const hour = new Date().getHours();
        if (hour < 12) return "GOOD MORNING 🌅";
        if (hour < 17) return "GOOD AFTERNOON 🌤️";
        if (hour < 21) return "GOOD EVENING 🌆";
        return "GOOD NIGHT 🌙";
    }

    renderSkills() {
        const container = document.getElementById('skill-tags-container');
        if (!container) return;

        const skills = this.userData?.skills || [];
        if (!skills.length) {
            container.innerHTML = `<div class="pf-skill-empty">No skills mapped yet. Click <strong>Edit Profile</strong> to add your technical stack.</div>`;
            return;
        }

        container.innerHTML = skills.map((s, idx) => `
            <div class="skill-tag" data-idx="${idx}">
                <span>${this._esc(s.name)}</span>
                <span class="pf-skill-lvl-pill">Lvl ${Number(s.level) || 1}</span>
                <i class="fas fa-times" onclick="window.profileManager.removeSkill(${idx})" title="Remove skill"></i>
            </div>
        `).join('');
    }

    addSkill() {
        const nameInput = document.getElementById('skill-input');
        const levelInput = document.getElementById('skill-level');

        if (!nameInput || !nameInput.value.trim()) return;

        this.userData.skills.push({
            name: nameInput.value.trim(),
            level: parseInt(levelInput.value)
        });

        nameInput.value = '';
        this.renderSkills();
        this.updateRadarChart();
        this.handleAutoSave();
    }

    removeSkill(idx) {
        this.userData.skills.splice(idx, 1);
        this.renderSkills();
        this.updateRadarChart();
        this.saveData();
    }

    updateRadarChart() {
        const canvas = document.getElementById('skills-radar');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');

        const labels = this.userData.skills.map(s => s.name);
        const values = this.userData.skills.map(s => s.level);

        // If no skills, show a placeholder triangle
        const chartLabels = labels.length > 0 ? labels : ['Skill A', 'Skill B', 'Skill C'];
        const chartValues = values.length > 0 ? values : [3, 3, 3];

        // PRO FIX: Destroy old chart to avoid rendering artifacts or invisible canvases
        if (this.radarChart) {
            this.radarChart.destroy();
            this.radarChart = null;
        }

        this.radarChart = new Chart(ctx, {
            type: 'radar',
            data: {
                labels: chartLabels,
                datasets: [{
                    label: 'Skill Level',
                    data: chartValues,
                    backgroundColor: 'rgba(229, 193, 123, 0.16)',
                    borderColor: '#e5c17b',
                    pointBackgroundColor: '#e5c17b',
                    pointBorderColor: '#0b0d12',
                    pointHoverBackgroundColor: '#ffffff',
                    pointHoverBorderColor: '#e5c17b',
                    borderWidth: 2.5,
                    tension: 0.22
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    r: {
                        min: 0,
                        max: 5,
                        ticks: { display: false, stepSize: 1 },
                        grid: { color: 'rgba(255,255,255,0.09)' },
                        angleLines: { color: 'rgba(255,255,255,0.09)' },
                        pointLabels: {
                            color: '#cbd5e1',
                            font: {
                                size: 11,
                                family: 'Inter, sans-serif',
                                weight: '600'
                            }
                        }
                    }
                },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: 'rgba(11, 13, 18, 0.96)',
                        titleColor: '#e5c17b',
                        bodyColor: '#f8fafc',
                        borderColor: 'rgba(229, 193, 123, 0.45)',
                        borderWidth: 1
                    }
                }
            }
        });
    }

    enterEditMode() {
        const wrapper = document.getElementById('profile-wrapper-root');
        if (wrapper) wrapper.classList.add('mode-editing');
        const chip = document.getElementById('pf-edit-state-chip');
        if (chip) chip.innerHTML = '<i class="fas fa-pen"></i> Edit Mode';
        const editBtn = document.getElementById('edit-profile-btn');
        const saveBtn = document.getElementById('save-profile-btn');
        const cancelBtn = document.getElementById('cancel-edit-btn');
        if (editBtn) editBtn.style.display = 'none';
        if (saveBtn) saveBtn.style.display = 'inline-flex';
        if (cancelBtn) cancelBtn.style.display = 'inline-flex';
        // Allow avatar click in edit mode
        const avatarZone = document.getElementById('avatar-click-zone');
        if (avatarZone) avatarZone.style.cursor = 'pointer';
        // Store snapshot for cancel
        this._editSnapshot = JSON.stringify(this.userData);
    }

    cancelEditMode() {
        // Restore snapshot only if user clicked Cancel (not after save)
        if (this._editSnapshot) {
            this.userData = JSON.parse(this._editSnapshot);
            this.hydrateUI(this.userData);
        }
        this._exitEditModeUI();
    }

    _exitEditModeUI() {
        const wrapper = document.getElementById('profile-wrapper-root');
        if (wrapper) wrapper.classList.remove('mode-editing');
        const chip = document.getElementById('pf-edit-state-chip');
        if (chip) chip.innerHTML = '<i class="fas fa-shield-alt"></i> View Mode';
        const editBtn = document.getElementById('edit-profile-btn');
        const saveBtn = document.getElementById('save-profile-btn');
        const cancelBtn = document.getElementById('cancel-edit-btn');
        if (editBtn) editBtn.style.display = 'inline-flex';
        if (saveBtn) saveBtn.style.display = 'none';
        if (cancelBtn) cancelBtn.style.display = 'none';
        const avatarZone = document.getElementById('avatar-click-zone');
        if (avatarZone) avatarZone.style.cursor = 'default';
    }

    onAvatarClick() {
        const wrapper = document.getElementById('profile-wrapper-root');
        if (wrapper && wrapper.classList.contains('mode-editing')) {
            document.getElementById('profile-photo-upload').click();
        }
    }

    handleAutoSave() {
        // Auto-save disabled per request. Manual save button handles it.
        this.updateCompletionRing();
    }

    async saveData() {
        const form = document.querySelector('.profile-wrapper');
        if (!form || !this.userData) return;

        const saveBtn = document.getElementById('save-profile-btn');
        const prevBtnHtml = saveBtn ? saveBtn.innerHTML : '';
        if (saveBtn) {
            saveBtn.disabled = true;
            saveBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';
        }

        this._isSaving = true;
        this.showSavedIndicator('Saving...', 'saving');

        // Collect fresh values from form fields
        this.userData.name = (document.getElementById('name-input')?.value || this.userData.name || '').trim();
        this.userData.displayName = this.userData.name;
        this.userData.countryCode = document.getElementById('country-code')?.value ?? this.userData.countryCode;
        this.userData.phone = (document.getElementById('phone-input')?.value ?? this.userData.phone ?? '').trim();
        this.userData.gender = document.getElementById('gender-select')?.value ?? this.userData.gender;
        this.userData.college = (document.getElementById('college-input')?.value ?? this.userData.college ?? '').trim();
        this.userData.program = document.getElementById('program-select')?.value ?? this.userData.program;
        this.userData.year = document.getElementById('year-select')?.value ?? this.userData.year;
        this.userData.branch = (document.getElementById('branch-input')?.value ?? this.userData.branch ?? '').trim();
        this.userData.semester = document.getElementById('semester-select')?.value ?? this.userData.semester;
        this.userData.skills = this.userData.skills || [];

        const uid = this.userData.uid || this.getCurrentUid();
        let photo = this.userData.photo || '';

        const withTimeout = (promise, ms, label) => Promise.race([
            promise,
            new Promise((_, reject) => setTimeout(() => reject(new Error(`${label} timed out`)), ms))
        ]);

        try {
            const { dbClient } = await import('./db-client.js?v=1.0');

            // Ensure referral code is generated before save
            if (!this.userData.referral_code && this.userData.email) {
                this.userData.referral_code = this.generateReferralCode(this.userData.email);
            }

            // If user picked a new local avatar (base64 data URL), upload to R2 first (fast, non-fatal fallback)
            if (photo && photo.startsWith('data:') && uid) {
                try {
                    const uploadedUrl = await withTimeout(this.uploadToSupabase(photo, uid), 10000, 'Avatar upload');
                    if (uploadedUrl) {
                        photo = uploadedUrl;
                        this.userData.photo = uploadedUrl;
                    }
                } catch (upErr) {
                    console.warn('[Profile] R2 avatar upload warning:', upErr?.message || upErr);
                }
            }

            const isBase64 = photo.startsWith('data:');
            const profileRow = {
                uid,
                email: this.userData.email || '',
                full_name: this.userData.name || '',
                college_name: this.userData.college || '',
                college_id: this.userData.college || '',
                branch_name: this.userData.branch || '',
                branch_id: this.userData.branch || '',
                semester: this.userData.semester || '',
                referral_code: this.userData.referral_code || '',
                updated_at: new Date().toISOString()
            };
            if (photo && !isBase64) profileRow.avatar_url = photo;

            // PRIMARY SAVE: Cloudflare D1 users table (fast, 8s timeout)
            const { error: upsertError } = await withTimeout(
                dbClient.from('users').upsert(profileRow, { onConflict: 'uid' }),
                8000,
                'Profile save'
            );

            if (upsertError) {
                throw new Error(upsertError.message || 'Database rejected profile save');
            }

            // Update global UI & localStorage IMMEDIATELY (never wait on Firestore!)
            if (photo && !isBase64 && typeof this.updateSidebarAvatar === 'function') {
                this.updateSidebarAvatar(photo);
            }
            this._syncUserAcrossApp(this.userData);
            if (window._lbPhotoCache && uid && photo && !isBase64) {
                window._lbPhotoCache[uid] = photo;
            }

            this.showSavedIndicator('Saved ✓', 'success');
            this._editSnapshot = null;
            this._exitEditModeUI();

            const nameEl = document.getElementById('profile-name');
            if (nameEl) nameEl.innerText = this.userData.name || 'Scholar';
            const chipsEl = document.getElementById('pf-meta-chips');
            if (chipsEl) chipsEl.innerHTML = this._renderMetaChipsHtml(this.userData);

            const avatarImg = document.getElementById('profile-avatar-img');
            const fallback = document.getElementById('avatar-fallback');
            if (avatarImg && photo) {
                avatarImg.src = photo;
                avatarImg.style.display = 'block';
                if (fallback) fallback.style.display = 'none';
            }

            const fbUser = window.firebaseServices?.auth?.currentUser;

            // Invalidate Coding Arena caches & sync name/avatar/college to arena-api in background
            window._caUserStatsCache = null;
            window._caLastUserFetchAt = 0;
            window._caLbFetchedAt = 0;
            window.caLeaderboardData = null;
            if (fbUser && typeof fbUser.getIdToken === 'function') {
                const arenaBase = (window.CA_CLOUDFLARE_API || 'https://arena-api.skilmatrix.site').trim().replace(/\/$/, '');
                fbUser.getIdToken().then((idToken) => {
                    if (!idToken) return;
                    const arenaPayload = {
                        name: this.userData.name || '',
                        college: this.userData.college || ''
                    };
                    if (photo && !isBase64) arenaPayload.avatar = photo;
                    return fetch(`${arenaBase}/api/arena/sync-state`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${idToken}` },
                        body: JSON.stringify(arenaPayload)
                    });
                }).catch(() => {});
            }

            // SECONDARY MIRROR: Firestore sync (restricted to firestore.rules-allowed owner keys: name, avatar, photo)
            if (fbUser && typeof window.firebaseServices?.updateProfile === 'function') {
                const authUpdate = { displayName: this.userData.name };
                if (photo && !isBase64) authUpdate.photoURL = photo;
                window.firebaseServices.updateProfile(fbUser, authUpdate).catch(() => {});
            }
            if (fbUser && window.firebaseServices?.db && window.firebaseServices?.setDoc) {
                const { db, doc, setDoc } = window.firebaseServices;
                const fsOwnerData = {
                    name: this.userData.name
                };
                if (photo && !isBase64) {
                    fsOwnerData.photo = photo;
                    fsOwnerData.avatar = photo;
                }
                setDoc(doc(db, 'users', uid), fsOwnerData, { merge: true }).catch((fsErr) => {
                    console.warn('[Profile] Background Firestore users mirror skipped:', fsErr?.message || fsErr);
                });
                const fsPublicData = {
                    name: this.userData.name,
                    updatedAt: new Date().toISOString()
                };
                if (photo && !isBase64) {
                    fsPublicData.photo = photo;
                    fsPublicData.avatar = photo;
                }
                setDoc(doc(db, 'public_profiles', uid), fsPublicData, { merge: true }).catch((fsErr) => {
                    console.warn('[Profile] Background Firestore public_profiles mirror skipped:', fsErr?.message || fsErr);
                });
            }

        } catch (err) {
            console.error('🔥 Save Error:', err);
            this.showSavedIndicator('Save Failed – ' + (err.message || 'Check connection'), 'error');
        } finally {
            if (saveBtn) {
                saveBtn.disabled = false;
                saveBtn.innerHTML = prevBtnHtml || '<i class="fas fa-check"></i> Save Changes';
            }
            setTimeout(() => { this._isSaving = false; }, 600);
        }

        this.updateCompletionRing();
    }

    showSavedIndicator(text, mode = "success") {
        const el = document.getElementById('saved-indicator');
        if (el) {
            const icon = mode === 'saving'
                ? 'fa-spinner fa-spin'
                : (mode === 'success' ? 'fa-check-circle' : 'fa-exclamation-circle');
            const bg = mode === 'saving'
                ? '#6366f1'
                : (mode === 'success' ? '#34d399' : '#f87171');
            el.innerHTML = `<i class="fas ${icon}"></i> ${text}`;
            el.style.background = bg;
            el.classList.add('active');
            if (mode !== 'saving') {
                setTimeout(() => el.classList.remove('active'), mode === 'success' ? 2200 : 4000);
            }
        }
    }

    updateCompletionRing() {
        const fieldMap = {
            phone: 'phone-input',
            gender: 'gender-select',
            college: 'college-input',
            program: 'program-select',
            year: 'year-select',
            branch: 'branch-input',
            semester: 'semester-select'
        };
        const fields = Object.keys(fieldMap);
        let filled = fields.filter(f => {
            const domVal = document.getElementById(fieldMap[f])?.value;
            return Boolean(domVal || this.userData?.[f]);
        }).length;
        if ((this.userData?.skills || []).length > 0) filled++;

        const percentage = Math.round((filled / (fields.length + 1)) * 100);
        const ring = document.getElementById('completion-progress');
        const text = document.getElementById('completion-text');

        if (ring) {
            const computedStyle = window.getComputedStyle(ring);
            const r = parseFloat(computedStyle.r) || parseFloat(ring.getAttribute('r')) || 45;
            const circumference = 2 * Math.PI * r;
            const offset = circumference - (percentage / 100) * circumference;
            ring.style.strokeDasharray = `${circumference} ${circumference}`;
            ring.style.strokeDashoffset = offset;
        }
        if (text) text.innerText = `${percentage}%`;
    }

    initParallax() {
        this.parallaxInitialized = true;
    }

    initTilt() {}

    createParticles() {}

    animateParticle(p) {
        const duration = Math.random() * 20000 + 10000;
        const xDir = Math.random() > 0.5 ? 1 : -1;
        const yDir = Math.random() > 0.5 ? 1 : -1;

        p.animate([
            { transform: 'translate(0, 0)' },
            { transform: `translate(${xDir * 100}px, ${yDir * 100}px)` },
            { transform: 'translate(0, 0)' }
        ], {
            duration: duration,
            iterations: Infinity
        });
    }

    renderAuthGuard() {
        return `
            <div class="profile-auth-guard">
                <div class="guard-card glass-card">
                    <div class="guard-icon">
                        <i class="fas fa-lock-open"></i>
                    </div>
                    <h1>Unlock Your <span class="accent-text">SKiL MATRiX</span></h1>
                    <p class="guard-subtitle">Sign in to track your progress, build your skill radar, and sync your data across all devices.</p>
                    
                    <div class="feature-highlights">
                        <div class="feature-item">
                            <i class="fas fa-microchip"></i>
                            <div>
                                <h4>AI-Powered Skill Radar</h4>
                                <p>Visualize your technical growth in real-time.</p>
                            </div>
                        </div>
                        <div class="feature-item">
                            <i class="fas fa-cloud-upload-alt"></i>
                            <div>
                                <h4>Lifetime Cloud Sync</h4>
                                <p>Never lose your profile data or achievements.</p>
                            </div>
                        </div>
                        <div class="feature-item">
                            <i class="fas fa-certificate"></i>
                            <div>
                                <h4>Verified Scholar Profile</h4>
                                <p>Showcase your expertise with a premium dashboard.</p>
                            </div>
                        </div>
                    </div>

                    <button class="btn btn-primary guard-btn" onclick="window.profileManager.triggerLogin()">
                        <i class="fas fa-sign-in-alt"></i> Access My Profile
                    </button>
                    
                    <p class="guard-footer">Join thousands of scholars already leveling up.</p>
                </div>
            </div>
        `;
    }

    triggerLogin() {
        // Redirect to the auth page
        window.location.href = '/pages/auth';
    }
}

// Global instance
window.profileManager = new ProfileManager();
