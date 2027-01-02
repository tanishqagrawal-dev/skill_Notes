/**
 * SKiL MATRiX — Referral Handler v4
 *
 * Strategy:
 *   1) On ANY page visit with ?ref=CODE:
 *      → Validate code in Supabase
 *      → Save to sessionStorage (works in incognito) AND localStorage (normal browser)
 *      → Show "You were invited" toast
 *
 *   2) On login/signup — auth.js calls:
 *      processReferralOnLogin(email, uid, refCode, isNewUser)
 *      where isNewUser = Firebase creationTime === lastSignInTime (brand new account)
 *
 *   3) Guards (all must pass to award XP):
 *      (a) isNewUser === true — existing users logging in get nothing
 *      (b) Supabase profiles age check — profile older than 3min = existing user
 *      (c) visitor email != referrer email (no self-referral)
 *      (d) referral_visits UNIQUE(referral_code, visitor_email) — no double-count
 *      (e) one referral bonus per email ever (visitor can't be referred twice)
 *
 *   4) On success:
 *      → referral_visits row saved with visitor email + uid + referrer uid
 *      → +1 referral_count ONLY (NO XP/SP added anywhere)
 *      → At 15 verified unique email invites → 1 Month Scholar Pro auto-activates (server-side)
 */
(function () {
    'use strict';

    const REFERRAL_PRO_GOAL = 15;
    const PENDING_REF_KEY   = 'skilmatrix_pending_ref';
    const CF_API_BASE       = (window.CF_MAIN_API_URL || 'https://api.skilmatrix.site').replace(/\/+$/, '');

    // ─────────────────────────────────────────────
    //  Cloudflare DB client (lazy, singleton)
    // ─────────────────────────────────────────────
    function getSB() {
        if (window._refSB) return Promise.resolve(window._refSB);
        if (window.skilDb) {
            window._refSB = window.skilDb;
            return Promise.resolve(window._refSB);
        }
        return import('./db-client.js?v=1.0')
            .then(({ dbClient }) => {
                window._refSB = dbClient;
                return window._refSB;
            });
    }

    // ─────────────────────────────────────────────
    //  Dual storage helpers
    //  sessionStorage → works in incognito (same tab)
    //  localStorage   → works in normal browser (survives navigation)
    // ─────────────────────────────────────────────
    function savePending(data) {
        const str = JSON.stringify(data);
        try { sessionStorage.setItem(PENDING_REF_KEY, str); } catch (_) {}
        try { localStorage.setItem(PENDING_REF_KEY, str);   } catch (_) {}
    }

    function loadPending() {
        let raw = null;
        try { raw = sessionStorage.getItem(PENDING_REF_KEY); } catch (_) {}
        if (!raw) { try { raw = localStorage.getItem(PENDING_REF_KEY); } catch (_) {} }
        if (!raw) return null;
        try { return JSON.parse(raw); } catch (_) { return null; }
    }

    function clearPending() {
        try { sessionStorage.removeItem(PENDING_REF_KEY); } catch (_) {}
        try { localStorage.removeItem(PENDING_REF_KEY);   } catch (_) {}
    }

    // ─────────────────────────────────────────────
    //  URL helper
    // ─────────────────────────────────────────────
    function getRefCodeFromURL() {
        const params = new URLSearchParams(window.location.search);
        return (params.get('ref') || '').toUpperCase().trim();
    }

    // Exposed so auth.js can call this to get the active ref code
    window.getPendingRefCode = function () {
        const urlCode = getRefCodeFromURL();
        if (urlCode) return urlCode;
        const pending = loadPending();
        return pending ? (pending.code || '') : '';
    };

    // ─────────────────────────────────────────────
    //  Luxury Editorial Toast Styles (Obsidian + Imperial Amethyst-Silver)
    // ─────────────────────────────────────────────
    function ensureRefToastStyles() {
        if (document.getElementById('ref-toast-style')) return;
        const s = document.createElement('style');
        s.id = 'ref-toast-style';
        s.textContent = `
        .skm-ref-toast {
            position: fixed;
            right: 22px;
            bottom: 22px;
            width: min(390px, calc(100vw - 32px));
            padding: 15px 18px;
            border-radius: 16px;
            background: rgba(12, 8, 20, 0.96);
            border: 1px solid rgba(192, 132, 252, 0.34);
            box-shadow: 0 22px 54px rgba(0, 0, 0, 0.62), inset 0 1px 0 rgba(255, 255, 255, 0.05);
            backdrop-filter: blur(16px);
            -webkit-backdrop-filter: blur(16px);
            color: #F5F1EB;
            font-family: 'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
            display: flex;
            align-items: flex-start;
            gap: 13px;
            z-index: 99999;
            opacity: 0;
            transform: translateY(18px);
            transition: opacity 0.35s cubic-bezier(0.22, 1, 0.36, 1), transform 0.35s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .skm-ref-toast.is-visible {
            opacity: 1;
            transform: translateY(0);
        }
        .skm-ref-toast-icon {
            width: 34px;
            height: 34px;
            border-radius: 10px;
            flex-shrink: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            background: rgba(167, 139, 250, 0.14);
            border: 1px solid rgba(192, 132, 252, 0.32);
            color: #d8b4fe;
        }
        .skm-ref-toast-eyebrow {
            font-family: 'JetBrains Mono', monospace;
            font-size: 0.62rem;
            font-weight: 600;
            letter-spacing: 0.12em;
            text-transform: uppercase;
            color: #d8b4fe;
            margin-bottom: 2px;
        }
        .skm-ref-toast-title {
            font-family: 'Playfair Display', Georgia, serif;
            font-size: 0.98rem;
            font-weight: 600;
            color: #F5F1EB;
            line-height: 1.25;
            margin-bottom: 3px;
        }
        .skm-ref-toast-desc {
            font-size: 0.78rem;
            line-height: 1.45;
            color: rgba(245, 241, 235, 0.7);
        }
        .skm-ref-toast-close {
            appearance: none;
            background: transparent;
            border: none;
            color: rgba(245, 241, 235, 0.5);
            font-size: 1rem;
            line-height: 1;
            cursor: pointer;
            padding: 2px 4px;
            margin-left: auto;
        }
        .skm-ref-toast-close:hover { color: #F5F1EB; }
        `;
        document.head.appendChild(s);
    }

    function showLuxuryRefToast(eyebrow, title, desc, ms = 7000) {
        ensureRefToastStyles();
        const prev = document.getElementById('skm-ref-active-toast');
        if (prev) prev.remove();
        const toast = document.createElement('div');
        toast.id = 'skm-ref-active-toast';
        toast.className = 'skm-ref-toast';
        toast.innerHTML = `
            <div class="skm-ref-toast-icon" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
                    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
                </svg>
            </div>
            <div style="min-width:0;flex:1;">
                <div class="skm-ref-toast-eyebrow">${eyebrow}</div>
                <div class="skm-ref-toast-title">${title}</div>
                <div class="skm-ref-toast-desc">${desc}</div>
            </div>
            <button type="button" class="skm-ref-toast-close" aria-label="Dismiss">&times;</button>
        `;
        toast.querySelector('.skm-ref-toast-close').onclick = () => {
            toast.classList.remove('is-visible');
            setTimeout(() => toast.remove(), 350);
        };
        document.body.appendChild(toast);
        requestAnimationFrame(() => toast.classList.add('is-visible'));
        setTimeout(() => {
            if (!toast.parentNode) return;
            toast.classList.remove('is-visible');
            setTimeout(() => toast.remove(), 350);
        }, ms);
    }

    function showWelcomeToast(referrerName) {
        const safeName = referrerName ? String(referrerName).replace(/[<>]/g, '') : '';
        showLuxuryRefToast(
            'Invitation Verified',
            safeName ? `Invited by ${safeName}` : 'You Were Invited',
            'Create a new account to count toward their 1-Month Scholar Pro reward.'
        );
    }

    function showReferralAwardedToast(count, proUnlocked) {
        if (proUnlocked) {
            showLuxuryRefToast(
                'Reward Unlocked',
                '1 Month Scholar Pro Activated',
                '15 verified unique invites reached. Enjoy full platform access.',
                9000
            );
            return;
        }
        const meta = Number(count) > 0 ? `Progress updated to ${count} / ${REFERRAL_PRO_GOAL} verified invites.` : 'Verified invite recorded successfully.';
        showLuxuryRefToast(
            'Referral Recorded',
            'Unique Invite Verified',
            `${meta} Reach 15 to unlock 1 Month Scholar Pro.`,
            7000
        );
    }

    // ─────────────────────────────────────────────
    //  STEP 1: Handle ?ref= on page visit (uses safe public lookup endpoint)
    // ─────────────────────────────────────────────
    async function handleRefVisit(refCode) {
        try {
            const existing = loadPending();
            if (existing && existing.code === refCode) {
                showWelcomeToast(existing.name);
                return;
            }

            let ownerName = '';
            let referrerEmail = '';
            let referrerId = '';
            let valid = false;

            // Preferred: safe public Worker lookup (never exposes emails/uids)
            try {
                const res = await fetch(`${CF_API_BASE}/api/referral/lookup?code=${encodeURIComponent(refCode)}`, { cache: 'no-store' });
                if (res.ok) {
                    const json = await res.json();
                    if (json && json.valid) {
                        valid = true;
                        ownerName = json.name || '';
                    }
                }
            } catch (_) {}

            // Fallback: DB lookup when logged in or before Worker deploy
            if (!valid) {
                try {
                    const sb = await getSB();
                    const { data: owner } = await sb
                        .from('profiles')
                        .select('id, name, email, referral_code')
                        .eq('referral_code', refCode)
                        .maybeSingle();
                    if (owner) {
                        valid = true;
                        ownerName = owner.name || '';
                        referrerEmail = owner.email || '';
                        referrerId = owner.id || '';
                    }
                } catch (_) {}
            }

            // Always persist valid ref code; even if lookup unavailable while offline, store code for claim verification at signup
            savePending({
                code:          refCode,
                name:          ownerName,
                referrerEmail: referrerEmail,
                referrerId:    referrerId,
                savedAt:       Date.now()
            });

            if (valid) {
                console.log(`[Referral] Verified invite code ${refCode} (${ownerName || 'member'})`);
            } else {
                console.log(`[Referral] Saved invite code ${refCode} for signup verification`);
            }
            showWelcomeToast(ownerName);

            // Clean ?ref= from URL
            const url = new URL(window.location.href);
            url.searchParams.delete('ref');
            window.history.replaceState({}, '', url.toString());

        } catch (e) {
            console.warn('[Referral] Visit error:', e);
        }
    }

    // ─────────────────────────────────────────────
    //  STEP 2: Called from auth.js after login/signup
    //
    //  visitorEmail — logged-in user's email
    //  visitorUid   — Firebase UID of the logged-in user
    //  refCode      — explicit code (passed from auth.js; falls back to storage)
    //  isNewUser    — TRUE if Firebase creationTime ≈ lastSignInTime (brand new account)
    // ─────────────────────────────────────────────
    window.processReferralOnLogin = async function (visitorEmail, visitorUid, refCode, isNewUser) {
        if (!visitorEmail) return;

        // Resolve code: explicit arg → URL param → storage
        const code = (refCode || getRefCodeFromURL() || (loadPending()?.code) || '').toUpperCase().trim();
        if (!code) return;

        // ── GUARD 1: Only brand-new users get referral credit ─────────────────
        if (!isNewUser) {
            console.log('[Referral] Skipping — not a new user (existing account login)');
            clearPending();
            return;
        }

        try {
            const sb = await getSB();

            // ── GUARD 2: Double-check via Supabase profiles age ───────────────
            // Even if Firebase says new, check if Supabase profile pre-existed
            const { data: existingProfile } = await sb
                .from('profiles')
                .select('id, created_at')
                .eq('email', visitorEmail.toLowerCase())
                .maybeSingle();

            if (existingProfile) {
                const ageMs = Date.now() - new Date(existingProfile.created_at).getTime();
                if (ageMs > 3 * 60 * 1000) { // older than 3 minutes = pre-existing user
                    console.log('[Referral] Skipping — Supabase profile pre-existed');
                    clearPending();
                    return;
                }
            }

            // ── GUARD 3: No self-referral ─────────────────────────────────────
            const pending = loadPending();
            const referrerEmail = pending?.referrerEmail || '';
            if (visitorEmail.toLowerCase() === referrerEmail.toLowerCase()) {
                console.log('[Referral] Skipping — self-referral');
                clearPending();
                return;
            }

            // ── PREFERRED: Atomic server-side claim (NO XP/SP, unique email only, grants 1-mo Pro at 15) ──
            try {
                let idToken = '';
                const fbUser = window.firebaseAuth?.currentUser
                    || window.firebaseServices?.auth?.currentUser
                    || window.auth?.currentUser
                    || null;
                try {
                    if (fbUser && typeof fbUser.getIdToken === 'function') {
                        idToken = await fbUser.getIdToken();
                    }
                } catch (_) {}
                if (idToken) {
                    const claimRes = await fetch(`${CF_API_BASE}/api/referral/claim`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${idToken}`
                        },
                        body: JSON.stringify({ referral_code: code })
                    });
                    if (claimRes.ok) {
                        const result = await claimRes.json();
                        if (result && result.success) {
                            clearPending();
                            if (typeof gtag === 'function') {
                                gtag('event', 'referral_converted', { referral_code: code });
                            }
                            showReferralAwardedToast(result.referral_count, Boolean(result.pro_unlocked));
                            return;
                        }
                        if (result && result.skipped) {
                            console.log('[Referral] Skipping (server):', result.reason);
                            clearPending();
                            return;
                        }
                    } else {
                        console.warn('[Referral] Server /api/referral/claim failed:', claimRes.status);
                    }
                } else {
                    console.warn('[Referral] Could not read Firebase ID token — falling back to DB path');
                }
            } catch (claimErr) {
                console.warn('[Referral] Server claim exception:', claimErr);
            }

            // ── FALLBACK: Direct DB insert (NO XP/SP added!) ──
            const { data: anyPriorVisit } = await sb
                .from('referral_visits')
                .select('id')
                .eq('visitor_email', visitorEmail.toLowerCase())
                .limit(1);

            if (anyPriorVisit && anyPriorVisit.length > 0) {
                console.log('[Referral] Skipping — visitor email already used a referral');
                clearPending();
                return;
            }

            const { data: owner, error: ownerErr } = await sb
                .from('profiles')
                .select('id, name, email, referral_count')
                .eq('referral_code', code)
                .single();

            if (ownerErr || !owner) {
                console.warn('[Referral] Referrer not found for code:', code);
                clearPending();
                return;
            }

            const { error: insertErr } = await sb.from('referral_visits').insert([{
                referral_code: code,
                visitor_email: visitorEmail.toLowerCase(),
                visitor_id:    visitorUid || visitorEmail.toLowerCase(),
                referrer_uid:  owner.uid || owner.id || null,
                converted:     1,
                created_at:    new Date().toISOString()
            }]);

            if (insertErr) {
                const errMsg = String(insertErr.message || '');
                if (insertErr.code === '23505' || /unique|constraint/i.test(errMsg)) {
                    console.log('[Referral] Blocked by DB unique constraint (already counted)');
                    clearPending();
                    return;
                }
                console.error('[Referral] Insert failed:', errMsg);
                return;
            }

            // Increment ONLY referral_count (NO XP / SP) — strictly check error before showing success popup!
            const ownerId  = owner.uid || owner.id;
            const newCount = (owner.referral_count || 0) + 1;
            const { error: updErr } = await sb.from('users').update({ referral_count: newCount }).eq('uid', ownerId);
            if (updErr) {
                console.error('[Referral] Failed to update referrer referral_count:', updErr);
                return;
            }

            if (typeof gtag === 'function') {
                gtag('event', 'referral_converted', { referral_code: code, referrer_id: owner.id });
            }

            console.log(`[Referral] ✅ ${visitorEmail} via ${code} → referral_count=${newCount} (NO XP/SP)`);
            clearPending();
            showReferralAwardedToast(newCount, newCount >= REFERRAL_PRO_GOAL);

        } catch (e) {
            console.warn('[Referral] Login award error:', e);
        }
    };

    // Backward compat alias
    window.processReferralOnSignup = window.processReferralOnLogin;

    // ─────────────────────────────────────────────
    //  BOOT — detect ?ref= on any page
    // ─────────────────────────────────────────────
    function boot() {
        const refCode = getRefCodeFromURL();
        if (!refCode) return;
        setTimeout(() => handleRefVisit(refCode), 500);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }

    // ─────────────────────────────────────────────
    //  Referral code generator (deterministic full-email dual hash)
    // ─────────────────────────────────────────────
    window.generateReferralCode = function (email) {
        if (!email) return '';
        const s = String(email).trim().toLowerCase();
        const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        let h1 = 2166136261 >>> 0; // FNV-1a
        let h2 = 5381 >>> 0;       // djb2
        for (let i = 0; i < s.length; i++) {
            const ch = s.charCodeAt(i);
            h1 = Math.imul(h1 ^ ch, 16777619) >>> 0;
            h2 = (Math.imul(h2, 33) ^ ch) >>> 0;
        }
        let code = '';
        let a = h1;
        let b = h2;
        for (let i = 0; i < 8; i++) {
            const mix = (a ^ Math.imul(b, 0x9e3779b1) ^ Math.imul(i + 1, 40503)) >>> 0;
            code += charset[mix % charset.length];
            a = ((a >>> 5) | (a << 27)) >>> 0;
            a = (a + 0x7f4a7c15) >>> 0;
            b = (Math.imul(b, 1664525) + 1013904223) >>> 0;
        }
        return code;
    };

})();

