import {
    auth,
    provider,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signInWithPopup,
    signInWithRedirect,
    getRedirectResult,
    signOut,
    onAuthStateChanged,
    setPersistence,
    browserLocalPersistence,
    db,
    doc,
    getDoc,
    setDoc,
    updateDoc,
    serverTimestamp,
    onSnapshot,
    sendPasswordResetEmail,
    fetchSignInMethodsForEmail,
    EmailAuthProvider,
    linkWithCredential,
    githubProvider,
    updateProfile,
    sendEmailVerification
} from './firebase-config.js?v=6.0';

const DISPOSABLE_EMAIL_DOMAINS = new Set([
    'mailinator.com', 'tempmail.com', 'temp-mail.org', '10minutemail.com', '10minutemail.net',
    'guerrillamail.com', 'guerrillamail.net', 'guerrillamail.org', 'sharklasers.com',
    'yopmail.com', 'yopmail.fr', 'trashmail.com', 'trashmail.net', 'throwawaymail.com',
    'fakeinbox.com', 'getnada.com', 'mohmal.com', 'dispostable.com', 'maildrop.cc',
    'mintemail.com', 'emailondeck.com', 'burnermail.io', 'mailnesia.com', 'spamgourmet.com',
    'mytemp.email', 'tempr.email', 'discard.email', 'tmpmail.org', 'tmpmail.net',
    'dropmail.me', 'harakirimail.com', 'inboxbear.com', 'jetable.org', 'meltmail.com',
    'spambog.com', 'tempinbox.com', 'wegwerfmail.de', 'mailcatch.com', 'tempmailo.com'
]);

export function formatProperName(raw, email = '') {
    let s = typeof raw === 'string' ? raw.trim() : '';
    if (!s && email && typeof email === 'string' && email.includes('@')) {
        s = email.split('@')[0].trim();
    }
    if (!s) return 'Scholar';
    // If it looks like a handle (no spaces, has dots/underscores/hyphens/trailing digits), clean it up
    if (!s.includes(' ')) {
        s = s.replace(/[._-]+/g, ' ').replace(/\d+$/g, '').trim();
    }
    s = s.replace(/\s+/g, ' ').trim();
    if (!s) return 'Scholar';
    return s
        .split(' ')
        .filter(Boolean)
        .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');
}
if (typeof window !== 'undefined') window.formatProperName = formatProperName;

function validateAuthEmail(email) {
    const clean = (email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean) || clean.includes('..')) {
        return { ok: false, error: 'Please enter a valid email address.' };
    }
    const domain = clean.split('@')[1];
    if (DISPOSABLE_EMAIL_DOMAINS.has(domain)) {
        return { ok: false, error: 'Temporary or disposable email addresses are not allowed. Please use a genuine email.' };
    }
    return { ok: true, email: clean };
}

function validateSignupName(name) {
    const clean = (name || '').trim();
    if (clean.length < 2 || !/[a-zA-Z]{2,}/.test(clean)) {
        return { ok: false, error: 'Please enter your real full name.' };
    }
    return { ok: true, name: formatProperName(clean) };
}

function showAuthBanner(msg, isSuccess = false, extraHtml = '') {
    const err = document.getElementById('auth-error-msg');
    if (err) {
        err.innerHTML = msg + (extraHtml ? `<div style="margin-top:8px;">${extraHtml}</div>` : '');
        err.style.display = 'block';
        if (isSuccess) {
            err.style.color = '#4ade80';
            err.style.background = 'rgba(74,222,128,0.1)';
            err.style.borderColor = 'rgba(74,222,128,0.3)';
        } else {
            err.style.color = '#f87171';
            err.style.background = 'rgba(248,113,113,0.1)';
            err.style.borderColor = 'rgba(248,113,113,0.3)';
        }
    } else {
        alert(msg);
    }
}

function resetAuthButtons() {
    document.querySelectorAll('.btn-login').forEach(b => {
        if (b.closest('#signup-form')) {
            b.innerHTML = 'CREATE ACCOUNT';
        } else {
            b.innerHTML = 'Sign In <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-left: 4px;"><path d="M5 12h14M12 5l7 7-7 7"/></svg>';
        }
        b.disabled = false;
    });
    const gBtn = document.getElementById('google-login');
    if (gBtn && gBtn.dataset.origHtml) {
        gBtn.innerHTML = gBtn.dataset.origHtml;
        gBtn.style.cssText = gBtn.dataset.origStyle || '';
    }
    const ghBtn = document.getElementById('github-login');
    if (ghBtn && ghBtn.dataset.origHtml) {
        ghBtn.innerHTML = ghBtn.dataset.origHtml;
        ghBtn.style.cssText = ghBtn.dataset.origStyle || '';
    }
}

function clearAuthCaches() {
    try {
        localStorage.removeItem('auth_user_full');
        localStorage.removeItem('auth_user');
    } catch (_) {}
}

function isGenericCaName(n, email) {
    if (!n || typeof n !== 'string') return true;
    const s = n.trim();
    const t = s.toLowerCase();
    if (!t) return true;
    if (['scholar', 'student', 'user', 'anonymous', 'anonymous user', 'you', 'you (scholar)', 'visitor', 'new user'].includes(t)) return true;
    if (email && typeof email === 'string' && t === email.split('@')[0].trim().toLowerCase()) return true;
    if (!s.includes(' ') && (/[._\d]/.test(s) || t === s)) return true;
    return false;
}

function pickBestUserName(email, ...candidates) {
    for (const c of candidates) {
        if (typeof c === 'string' && c.trim() && !isGenericCaName(c, email)) return formatProperName(c, email);
    }
    for (const c of candidates) {
        if (typeof c === 'string' && c.trim()) return formatProperName(c, email);
    }
    return formatProperName('', email);
}

console.log("🚀 Auth Script Loaded (Lazy Mode)");

// Expose status
window.authStatus = { ready: false, data: null };

function dispatchAuthReady(data) {
    window.authStatus.ready = true;
    window.authStatus.data = data;
    console.log("🚀 Dispatching auth-ready for:", data.currentUser ? data.currentUser.role : 'guest/visitor');
    window.dispatchEvent(new CustomEvent('auth-ready', { detail: data }));
}

// 1. Instant Session Restoration (Guest or Regular)
const lastUser = localStorage.getItem('auth_user_full') || localStorage.getItem('guest_session');
const path = window.location.pathname;

const isCleanAppRoute = (function() {
    const segments = path.split('/').filter(Boolean);
    if (segments.length === 0) return false;
    const reserved = ['assets', 'css', 'js', 'data', 'pages', 'api', 'login', 'auth', 'welcome.html', 'index.html', 'about', 'contact', 'privacy', 'terms', 'ping', 'share', '404', '404.html'];
    return !reserved.includes(segments[0].toLowerCase());
})();

const isUserDashboard = path.endsWith('/dashboard') || path.includes('dashboard') || path.includes('notes') || path.includes('timetable') || window.location.search.includes('tab=timetable') || isCleanAppRoute;

if (lastUser && isUserDashboard) {
    try {
        const parsed = JSON.parse(lastUser);
        console.log("⚡ Instant reload: Restoring session from cache [", parsed.role, "]");
        dispatchAuthReady({
            user: { uid: parsed.id, email: parsed.email, displayName: parsed.name },
            currentUser: parsed
        });
    } catch (e) {
        console.warn("Auth cache corrupted");
        localStorage.removeItem('auth_user_full');
    }
}

// --- LAZY INIT FUNCTION ---
let authInitialized = false;

export async function initAuth() {
    if (authInitialized) return;
    authInitialized = true;

    console.log("🔐 Starting Firebase Auth Service...");

    // Persistence
    setPersistence(auth, browserLocalPersistence).catch(e => console.warn("Persistence Error:", e));

    const isAuthPage = /(?:^|\/)(?:auth|login)(?:\.html)?$/i.test(path);

    // Handle Redirect Result
    getRedirectResult(auth).catch((error) => {
        console.error("Redirect Sign-in Error:", error);
        if (isAuthPage) showAuthBanner("Login Failed: " + error.message);
    });

    // --- REDIRECTION & ACCESS CONTROL ENGINE ---
    const triggerRedirect = (currentRole) => {
        // Prevent redirecting during signup flow
        if (window.isSigningUp) {
            console.log("Signup in progress, skipping redirection.");
            return false;
        }

        const isInPagesDir = path.includes('/pages/');

        console.log(`🛡️ Nav Check: Role=[${currentRole}] Path=[${path}]`);

        // 1. Landing/Auth Page Redirects
        if (isAuthPage || path === '/' || /(?:^|\/)index(?:\.html)?$/i.test(path)) {
            console.log("🚀 Initial Redirect Logic:", currentRole);
            window.location.href = (isInPagesDir ? '../' : '') + 'welcome.html';
            return true;
        }

        return false;
    };

    // --- REALTIME USER LISTENER ---
    let userUnsubscribe = null;

    onAuthStateChanged(auth, async (user) => {
        if (userUnsubscribe) {
            userUnsubscribe();
            userUnsubscribe = null;
        }

        if (user) {
            console.log("🔐 Auth Active:", user.email, "UID:", user.uid);
            const adminEmails = ['tanishqagrawal1103@gmail.com', 'skilmatrix3@gmail.com'];
            const authEmailLower = (user.email || '').toLowerCase();
            // Start Cloudflare co_admins check in parallel immediately (with 1.2s cap) for non-super-admins
            const coAdminPromise = (!adminEmails.includes(authEmailLower) && authEmailLower)
                ? Promise.race([
                    (async () => {
                        try {
                            let sb = window.supabase || (typeof supabase !== 'undefined' ? supabase : null);
                            if (!sb) {
                                const mod = await import('./db-client.js?v=1.0');
                                sb = mod?.dbClient || window.supabase || null;
                            }
                            if (!sb) return { checked: false, row: null };
                            const { data: caRow, error: caErr } = await sb.from('co_admins').select('*').ilike('email', authEmailLower).maybeSingle();
                            return { checked: !caErr, row: caRow || null };
                        } catch (_) {
                            return { checked: false, row: null };
                        }
                    })(),
                    new Promise(resolve => setTimeout(() => resolve({ checked: false, row: null }), 2500))
                ])
                : Promise.resolve({ checked: true, row: null });

            const processUserSnapshot = async (docSnap) => {
                let userData;

                if (docSnap && docSnap.exists()) {
                    userData = { id: user.uid, ...docSnap.data() };
                    const resolvedName = pickBestUserName(user.email, userData.name, user.displayName);
                    if (resolvedName && resolvedName !== userData.name) {
                        userData.name = resolvedName;
                        updateDoc(doc(db, "users", user.uid), { name: resolvedName }).catch(() => {});
                    }
                    const fbGooglePhoto = user.photoURL || user.providerData?.find(p => p.providerId === 'google.com')?.photoURL || '';
                    if ((!userData.photo || !String(userData.photo).trim()) && fbGooglePhoto) {
                        userData.photo = fbGooglePhoto;
                        updateDoc(doc(db, "users", user.uid), { photo: fbGooglePhoto }).catch(() => {});
                    }
                    // Custom avatars are preserved; Google photoURL is used only when no profile photo exists

                    console.log("📄 Firestore Profile Found:", userData.role);
                } else {
                    console.warn("⚠️ No Firestore Profile found for UID:", user.uid);
                    let pendingName = '';
                    try {
                        const flagRaw = sessionStorage.getItem('skilmatrix_new_signup') || localStorage.getItem('skilmatrix_new_signup');
                        if (flagRaw) {
                            const f = JSON.parse(flagRaw);
                            if (f && f.email === (user.email || '').toLowerCase() && f.name) pendingName = f.name;
                        }
                    } catch (_) {}
                    userData = {
                        id: user.uid,
                        email: user.email.toLowerCase(),
                        role: "user",
                        college: "",
                        collegeId: "",
                        collegeName: "",
                        name: pickBestUserName(user.email, pendingName, user.displayName),
                        photo: user.photoURL
                    };
                    setDoc(doc(db, "users", user.uid), {
                        ...userData,
                        createdAt: serverTimestamp()
                    });
                }
                userData.displayName = userData.name;
                // Email-based Super Admin & Cloudflare Co-Admin verification (already fetched in parallel)
                const userEmailLower = (userData.email || user.email || '').toLowerCase();
                if (adminEmails.includes(userEmailLower)) {
                    userData.role = 'admin';
                    console.log("🛡️ Super Admin access verified");
                } else {
                    const { checked: coAdminCheckCompleted, row: caRow } = await coAdminPromise;
                    if (caRow && String(caRow.email || '').trim().toLowerCase() === userEmailLower) {
                        userData.role = 'coadmin';
                        userData.assignedCollege = caRow.college_id || '';
                        userData.assignedCollegeName = caRow.college_name || '';
                        userData.assignedBranch = caRow.branch_id || '';
                        userData.assignedBranchName = caRow.branch_name || '';
                        userData.coAdminCollegeId = caRow.college_id || '';
                        userData.coAdminCollegeName = caRow.college_name || '';
                        userData.coAdminBranchId = caRow.branch_id || '';
                        userData.coAdminBranchName = caRow.branch_name || '';
                    } else {
                        const prevRole = String(userData.role || '').toLowerCase();
                        userData.role = 'user';
                        if (coAdminCheckCompleted && ['admin', 'co-admin', 'coadmin', 'superadmin', 'super-admin'].includes(prevRole)) {
                            updateDoc(doc(db, "users", user.uid), { role: 'user' }).catch(() => {});
                        }
                    }
                }

                // Email verification gate for new Email/Password accounts (created on/after 2026-12-19)
                const isPasswordOnly = user.providerData?.some(p => p.providerId === 'password')
                    && !user.providerData?.some(p => p.providerId === 'google.com' || p.providerId === 'github.com');
                const createdMs = user.metadata?.creationTime ? new Date(user.metadata.creationTime).getTime() : 0;
                const enforceEmailVerifySince = Date.parse('2026-12-19T00:00:00Z');
                if (!window.isSigningUp && isPasswordOnly && !user.emailVerified && createdMs >= enforceEmailVerifySince) {
                    const unverifiedUser = user;
                    clearAuthCaches();
                    window.currentUser = null;
                    showAuthBanner(
                        'Please verify your email address before signing in. Check your inbox (and spam folder) for the verification link.',
                        false,
                        `<button type="button" id="resend-verify-btn" style="background:rgba(251,191,36,0.18);border:1px solid rgba(251,191,36,0.45);color:#fbbf24;padding:6px 12px;border-radius:8px;cursor:pointer;font-weight:600;">Resend Verification Email</button>`
                    );
                    setTimeout(() => {
                        const resendBtn = document.getElementById('resend-verify-btn');
                        if (resendBtn) {
                            resendBtn.onclick = async () => {
                                try {
                                    await sendEmailVerification(unverifiedUser);
                                    showAuthBanner('✅ Verification email sent again! Please check your inbox.', true);
                                } catch (reErr) {
                                    showAuthBanner('Could not resend right now: ' + reErr.message);
                                }
                            };
                        }
                    }, 0);
                    await signOut(auth);
                    resetAuthButtons();
                    return;
                }

                // 🛡️ Strict Role-Based Access Control (RBAC)
                if (window.selectedLoginRole) {
                    const isTryingAdmin = window.selectedLoginRole === 'admin';
                    const isAdmin = userData.role === 'admin' || userData.role === 'co-admin';

                    if (isTryingAdmin && !isAdmin) {
                        console.warn("🚫 Access Denied: User attempted to login via Admin portal.");
                        clearAuthCaches();
                        window.currentUser = null;
                        await signOut(auth);
                        resetAuthButtons();
                        showAuthBanner("Access Denied: You do not have Admin or Co-Admin privileges.");
                        return; // Halt execution
                    }
                    if (!isTryingAdmin && isAdmin) {
                        console.warn("🚫 Access Denied: Admin attempted to login via Student portal.");
                        clearAuthCaches();
                        window.currentUser = null;
                        await signOut(auth);
                        resetAuthButtons();
                        showAuthBanner("Security: Admins must log in through the Admin portal. Please select the Admin tab above.");
                        return; // Halt execution
                    }
                }

                // Update Session & Local Storage
                // Preserve cached profile fields & custom uploaded avatar so Firestore snapshot doesn't clobber D1/local updates
                try {
                    const existingCache = JSON.parse(localStorage.getItem('auth_user_full') || 'null') || {};
                    const profileCache = JSON.parse(localStorage.getItem(`profile_cache_${userData.id}`) || 'null') || {};
                    const cachedPhoto = existingCache.photo || profileCache.photo;
                    // Preserve custom uploaded avatar (R2 or legacy Supabase) if Firestore doesn't have one
                    if (cachedPhoto && (cachedPhoto.includes('api.skilmatrix.site/api/assets/') || cachedPhoto.includes('supabase')) && !userData.photo?.includes('api.skilmatrix.site/api/assets/')) {
                        userData.photo = cachedPhoto;
                    }
                    if (!userData.photo && cachedPhoto) userData.photo = cachedPhoto;
                    if (userData.photo) userData.photoURL = userData.photo;
                    const cachedName = [profileCache.name, existingCache.name].find(n => typeof n === 'string' && n.trim() && !isGenericCaName(n, userData.email));
                    if (cachedName && isGenericCaName(userData.name, userData.email)) {
                        userData.name = cachedName;
                        userData.displayName = cachedName;
                    }
                    const fillIfEmpty = (key, ...vals) => {
                        if (!userData[key]) {
                            const found = vals.find(v => typeof v === 'string' ? v.trim() : v);
                            if (found) userData[key] = found;
                        }
                    };
                    fillIfEmpty('college', profileCache.college, existingCache.college, existingCache.collegeName);
                    fillIfEmpty('collegeName', userData.college, profileCache.college, existingCache.collegeName);
                    fillIfEmpty('branch', profileCache.branch, existingCache.branch);
                    fillIfEmpty('year', profileCache.year, existingCache.year);
                    fillIfEmpty('semester', profileCache.semester, existingCache.semester);
                    fillIfEmpty('program', profileCache.program, existingCache.program);
                    fillIfEmpty('phone', profileCache.phone, existingCache.phone);
                    fillIfEmpty('countryCode', profileCache.countryCode, existingCache.countryCode);
                    fillIfEmpty('gender', profileCache.gender, existingCache.gender);
                    if (!Array.isArray(userData.skills) && Array.isArray(profileCache.skills)) userData.skills = profileCache.skills;
                } catch(e) {}
                // Determine from Firebase Auth metadata whether this is a brand-new signup or returning user
                const _cTime = user.metadata?.creationTime ? new Date(user.metadata.creationTime).getTime() : 0;
                const _lTime = user.metadata?.lastSignInTime ? new Date(user.metadata.lastSignInTime).getTime() : 0;
                userData.isNewUser = (_cTime && _lTime) ? Math.abs(_lTime - _cTime) < 60000 : false;
                window.currentUser = userData;
                localStorage.setItem('auth_user_full', JSON.stringify(userData));
                // Sync basic profile and local XP to Cloudflare D1 automatically on login
                try {
                    let sb = window.supabase || window.skilDb || (typeof supabase !== 'undefined' ? supabase : null);
                    if (!sb) {
                        const mod = await import('./db-client.js?v=1.0');
                        sb = mod?.dbClient || null;
                    }
                    if (sb) {
                        const localSolvedStr = localStorage.getItem('ca_solved_problems_' + userData.id);
                        let localSolved = [];
                        if (localSolvedStr) { try { localSolved = JSON.parse(localSolvedStr); } catch(e) {} }
                        const localXp = Array.isArray(localSolved) ? localSolved.length * 25 : 0;
                        const localLevel = (Array.isArray(localSolved) && localSolved.length > 0) ? localSolved.length + 1 : 1;

                        Promise.all([
                            sb.from('users').select('*').eq('uid', userData.id).maybeSingle(),
                            sb.from('profiles').select('full_name, college_name, avatar_url').eq('uid', userData.id).maybeSingle()
                        ]).then(async ([{ data: sbUser }, { data: sbProfile }]) => {
                            let sbSolved = [];
                            if (sbUser && sbUser.ca_solved_problems) {
                                try {
                                    const parsed = typeof sbUser.ca_solved_problems === 'string'
                                        ? JSON.parse(sbUser.ca_solved_problems)
                                        : sbUser.ca_solved_problems;
                                    if (Array.isArray(parsed)) sbSolved = parsed;
                                } catch(e) {}
                            }
                            const mergedSolved = Array.from(new Set([...(Array.isArray(localSolved) ? localSolved : []), ...sbSolved]));
                            const mergedSolvedStr = JSON.stringify(mergedSolved);
                            try { localStorage.setItem('ca_solved_problems_' + userData.id, mergedSolvedStr); } catch(_) {}

                            const cleanD1Val = (v, bad = []) => {
                                const s = typeof v === 'string' ? v.trim() : '';
                                return (!s || bad.includes(s.toLowerCase())) ? '' : s;
                            };

                            const sbXp = sbUser ? (sbUser.coding_xp || 0) : 0;
                            const finalXp = Math.max(localXp, sbXp);
                            const finalLevel = Math.max(localLevel, sbUser ? (sbUser.current_coding_level || 1) : 1, mergedSolved.length + 1);
                            const d1Name = cleanD1Val(sbUser?.full_name, ['scholar']) || cleanD1Val(sbProfile?.full_name, ['scholar']) || cleanD1Val(sbUser?.name, ['scholar']);
                            const finalName = pickBestUserName(
                                userData.email,
                                d1Name,
                                userData.name,
                                user.displayName
                            );
                            const d1College = cleanD1Val(sbUser?.college_name, ['student', 'skil matrix scholar'])
                                || cleanD1Val(sbProfile?.college_name, ['student', 'skil matrix scholar'])
                                || cleanD1Val(sbUser?.collegename, ['student', 'skil matrix scholar']);
                            const finalCollege = d1College || cleanD1Val(userData.collegeName, ['student', 'skil matrix scholar']) || cleanD1Val(userData.college, ['student', 'skil matrix scholar']) || '';
                            const finalBranch = cleanD1Val(sbUser?.branch_name) || cleanD1Val(sbUser?.branch_id) || userData.branch || '';
                            const finalSemester = cleanD1Val(sbUser?.semester) || userData.semester || '';
                            const fbGooglePhoto = user.photoURL || user.providerData?.find(p => p.providerId === 'google.com')?.photoURL || '';
                            const photoCands = [sbUser?.avatar_url, sbProfile?.avatar_url, sbUser?.avatar, sbProfile?.avatar, userData.photo, fbGooglePhoto]
                                .map(v => (typeof v === 'string' ? v.trim() : ''))
                                .filter(v => v && v !== 'null' && v !== 'undefined' && !v.startsWith('blob:'));
                            const customUploadPhoto = photoCands.find(v => v.includes('api.skilmatrix.site/api/assets/') || v.includes('supabase') || v.startsWith('data:'));
                            const finalAvatar = customUploadPhoto || photoCands[0] || '';

                            if (finalName !== userData.name) {
                                userData.name = finalName;
                                userData.displayName = finalName;
                                try { await updateDoc(doc(db, "users", userData.id), { name: finalName }); } catch(_) {}
                                try { if (!user.displayName || isGenericCaName(user.displayName, userData.email)) await updateProfile(user, { displayName: finalName }); } catch(_) {}
                            }
                            if (finalAvatar && finalAvatar !== userData.photo) {
                                userData.photo = finalAvatar;
                                userData.photoURL = finalAvatar;
                            }

                            if (window.currentUser && window.currentUser.id === userData.id) {
                                window.currentUser.name = finalName;
                                window.currentUser.displayName = finalName;
                                if (finalAvatar) {
                                    window.currentUser.photo = finalAvatar;
                                    window.currentUser.photoURL = finalAvatar;
                                }
                                if (finalCollege) {
                                    window.currentUser.college = finalCollege;
                                    window.currentUser.collegeName = finalCollege;
                                }
                                if (finalBranch) window.currentUser.branch = finalBranch;
                                if (finalSemester) window.currentUser.semester = finalSemester;
                                if (sbUser?.xp !== undefined) window.currentUser.xp = Math.max(Number(sbUser.xp || 0), Number(window.currentUser.xp || 0));
                                if (sbUser?.uploads !== undefined) window.currentUser.uploads = Math.max(Number(sbUser.uploads || 0), Number(window.currentUser.uploads || 0));
                                window.currentUser.coding_xp = finalXp;
                                window.currentUser.current_coding_level = finalLevel;
                                if (sbUser && typeof sbUser.coding_streak === 'number') {
                                    window.currentUser.coding_streak = sbUser.coding_streak;
                                }
                                try { localStorage.setItem('auth_user_full', JSON.stringify(window.currentUser)); } catch(_) {}
                                if (typeof window.updateUserProfileUI === 'function') window.updateUserProfileUI();
                                if (typeof window.hydrateDashboardUI === 'function') window.hydrateDashboardUI();
                                if (typeof window.refreshNavbarAuth === 'function') window.refreshNavbarAuth();
                                try { window.dispatchEvent(new CustomEvent('user-profile-updated', { detail: window.currentUser })); } catch(_) {}
                            }

                            const userUpsertPayload = {
                                uid: userData.id,
                                email: userData.email,
                                full_name: finalName,
                                role: userData.role || 'user',
                                coding_xp: finalXp,
                                current_coding_level: finalLevel,
                                ca_solved_problems: mergedSolvedStr
                            };
                            if (finalCollege) {
                                userUpsertPayload.college_name = finalCollege;
                                userUpsertPayload.college_id = finalCollege;
                            }
                            if (finalAvatar) userUpsertPayload.avatar_url = finalAvatar;
                            if (userData.email && typeof window.generateReferralCode === 'function') {
                                userUpsertPayload.referral_code = window.generateReferralCode(userData.email);
                            }

                            sb.from('users').upsert(userUpsertPayload, { onConflict: 'uid' }).then().catch(e => console.warn("Supabase auto-sync failed:", e));
                        }).catch(() => {});
                    }
                } catch(e) {}

                // ✅ Process any pending referral on successful login/signup
                if (window.processReferralOnLogin) {
                    // Check if this login follows a brand-new signup (stored flag)
                    let isNewUser = false;
                    let storedRef = '';
                    try {
                        let flagRaw = sessionStorage.getItem('skilmatrix_new_signup') || localStorage.getItem('skilmatrix_new_signup');
                        if (flagRaw) {
                            const flag = JSON.parse(flagRaw);
                            // Flag valid for 10 minutes and email must match
                            if (flag.email === userData.email.toLowerCase() && (Date.now() - flag.ts) < 600000) {
                                isNewUser = true;
                                storedRef = flag.refCode || '';
                                // Clear the flag so it can't be reused
                                try { sessionStorage.removeItem('skilmatrix_new_signup'); } catch(_) {}
                                try { localStorage.removeItem('skilmatrix_new_signup'); }   catch(_) {}
                            }
                        }
                    } catch (_) {}
                    // Fallback: Firebase metadata check (creationTime ≈ lastSignInTime)
                    if (!isNewUser) {
                        const creationTime = user.metadata?.creationTime  ? new Date(user.metadata.creationTime).getTime()  : 0;
                        const lastSignIn   = user.metadata?.lastSignInTime ? new Date(user.metadata.lastSignInTime).getTime() : 0;
                        isNewUser = Math.abs(creationTime - lastSignIn) < 15000;
                    }
                    const pendingRefCode = storedRef || (window.getPendingRefCode ? window.getPendingRefCode() : '');
                    window.processReferralOnLogin(userData.email, user.uid, pendingRefCode, isNewUser);
                }

                // Refresh sidebar avatar, name & role badge immediately
                const instantAvatar = document.getElementById('instant-avatar');
                if (instantAvatar && userData.photo && !userData.photo.startsWith('blob:')) {
                    instantAvatar.innerHTML = `<img src="${userData.photo}" referrerpolicy="no-referrer" style="width:100%; height:100%; border-radius:50%; object-fit:cover;" onerror="this.style.display='none'; this.parentElement.innerText='${(userData.name || 'U').charAt(0)}'">`;
                }
                const instantRoleEl = document.getElementById('instant-role');
                if (instantRoleEl) instantRoleEl.innerText = (userData.role || 'USER').toUpperCase();
                const instantNameEl = document.getElementById('instant-name');
                if (instantNameEl && userData.name) instantNameEl.innerText = userData.name;
                if (typeof window.hydrateUserProfile === 'function') window.hydrateUserProfile();

                // Dispatch event for other scripts
                dispatchAuthReady({ user, currentUser: userData });

                // Execute Redirection logic
                triggerRedirect(userData.role);

                // Flush pending interactions that happened during boot
                if (window._pendingInteractions && window._pendingInteractions.length > 0) {
                    console.log("⚡ Executing " + window._pendingInteractions.length + " pending queued interactions natively...");
                    const queue = [...window._pendingInteractions];
                    window._pendingInteractions = [];
                    queue.forEach(action => action());
                }
            };

            if (isAuthPage) {
                try {
                    const snap = await Promise.race([
                        getDoc(doc(db, "users", user.uid)),
                        new Promise(resolve => setTimeout(() => resolve(null), 900))
                    ]);
                    await processUserSnapshot(snap);
                } catch (err) {
                    console.error("Auth Profile Fetch Error:", err);
                    await processUserSnapshot(null);
                }
            } else {
                userUnsubscribe = onSnapshot(doc(db, "users", user.uid), processUserSnapshot, (err) => {
                    console.error("User Snapshot Error:", err);
                });
            }

        } else {
            console.log("🔓 No Session. Guest check...");
            const guestData = localStorage.getItem('guest_session');
            if (guestData) {
                try {
                    const guest = JSON.parse(guestData);
                    dispatchAuthReady({ user: { uid: guest.id }, currentUser: guest });
                    return;
                } catch (e) { localStorage.removeItem('guest_session'); }
            }

            // SECURITY GATE: Auto-generate guest session for Dashboard & Notes Hub
            if (isUserDashboard) {
                const isBot = /bot|googlebot|crawler|spider|robot|crawling/i.test(navigator.userAgent);
                if (!isBot) {
                    console.log("🎟️ Guest accessing Dashboard/Notes Hub. Auto-generating guest session...");
                    const guestSession = {
                        id: 'guest_' + Date.now(),
                        name: 'Guest User',
                        role: 'guest',
                        isGuest: true
                    };
                    localStorage.setItem('guest_session', JSON.stringify(guestSession));
                    window.currentUser = guestSession;
                    dispatchAuthReady({ user: { uid: guestSession.id }, currentUser: guestSession });
                    return;
                } else {
                    console.log("🤖 Bot detected. Bypassing redirect for SEO indexing.");
                }
            }

            dispatchAuthReady({ user: null, currentUser: null });
        }
    });

    // --- FORM HANDLERS ---
    if (isAuthPage) {
        initAuthForms();
    }
}

function initAuthForms() {
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
        loginForm.onsubmit = async (e) => {
            e.preventDefault();
            const rawEmail = document.getElementById('login-email').value.trim();
            const pass = document.getElementById('login-password').value;
            const emailCheck = validateAuthEmail(rawEmail);
            if (!emailCheck.ok) {
                showAuthBanner(emailCheck.error);
                return;
            }
            const email = emailCheck.email;
            const submitBtn = loginForm.querySelector('.btn-login');
            const originalBtnHtml = submitBtn ? submitBtn.innerHTML : '';
            if (submitBtn) {
                submitBtn.innerHTML = 'Signing in...';
                submitBtn.disabled = true;
            }
            try {
                await signInWithEmailAndPassword(auth, email, pass);
                if (typeof gtag === 'function') gtag('event', 'login', { method: 'Email' });
            } catch (err) {
                if (submitBtn) {
                    submitBtn.innerHTML = originalBtnHtml;
                    submitBtn.disabled = false;
                }

                // Handle the case where user signed up with Google but tries email/password
                if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found') {
                    try {
                        // Check if this email has Google sign-in linked
                        let methods = [];
                        try {
                            methods = await fetchSignInMethodsForEmail(auth, email);
                        } catch (e) {
                            console.warn("fetchSignInMethodsForEmail blocked by Firebase rules:", e);
                        }
                        if (methods && methods.includes('google.com') && !methods.includes('password')) {
                            // Silently sign in with Google, then link email/password
                            const result = await signInWithPopup(auth, provider);
                            const credential = EmailAuthProvider.credential(email, pass);
                            await linkWithCredential(result.user, credential);
                            // Now they can use both methods — no error shown
                            if (typeof gtag === 'function') gtag('event', 'login', { method: 'Email' });
                            return;
                        }
                    } catch (linkErr) {
                        // If linking fails (wrong pass after Google), show a clear message
                        if (linkErr.code === 'auth/weak-password') {
                            showAuthBanner('Password must be at least 6 characters.');
                        } else {
                            showAuthBanner('Incorrect password. Try again, or use the Google button to sign in.');
                        }
                        return;
                    }
                    showAuthBanner('Incorrect email or password. Please try again.');
                } else {
                    showAuthBanner('Login Failed: ' + err.message);
                }
            }
        };
    }

    const signupForm = document.getElementById('signup-form');
    if (signupForm) {
        signupForm.onsubmit = async (e) => {
            e.preventDefault();
            const rawName = document.getElementById('signup-name')?.value?.trim();
            const rawEmail = document.getElementById('signup-email').value.trim();
            const pass = document.getElementById('signup-password').value;

            const nameCheck = validateSignupName(rawName);
            if (!nameCheck.ok) {
                showAuthBanner(nameCheck.error);
                return;
            }
            const emailCheck = validateAuthEmail(rawEmail);
            if (!emailCheck.ok) {
                showAuthBanner(emailCheck.error);
                return;
            }
            if (!pass || pass.length < 6) {
                showAuthBanner('Password must be at least 6 characters long.');
                return;
            }

            const email = emailCheck.email;
            const fullName = nameCheck.name;
            const submitBtn = signupForm.querySelector('.btn-login');
            const originalBtnHtml = submitBtn ? submitBtn.innerHTML : '';
            if (submitBtn) {
                submitBtn.innerHTML = 'Creating Account...';
                submitBtn.disabled = true;
            }
            try {
                window.isSigningUp = true; // Set flag
                const userCredential = await createUserWithEmailAndPassword(auth, email, pass);

                const d1Sync = (async () => {
                    try {
                        let sb = window.supabase || window.skilDb || (typeof supabase !== 'undefined' ? supabase : null);
                        if (!sb) {
                            const mod = await import('./db-client.js?v=1.0');
                            sb = mod?.dbClient || null;
                        }
                        if (sb) {
                            await sb.from('users').upsert({
                                id: userCredential.user.uid,
                                email: email.toLowerCase(),
                                name: fullName,
                                collegename: '',
                                avatar: ''
                            }, { onConflict: 'id' });
                        }
                    } catch (_) {}
                })();

                // Run profile update, verification email, Firestore write, and D1 sync in parallel (capped at 2s)
                await Promise.race([
                    Promise.allSettled([
                        updateProfile(userCredential.user, { displayName: fullName }).catch(() => {}),
                        sendEmailVerification(userCredential.user).catch((verifyErr) => {
                            console.warn("Verification email send warning:", verifyErr);
                        }),
                        setDoc(doc(db, "users", userCredential.user.uid), {
                            id: userCredential.user.uid,
                            email: email.toLowerCase(),
                            role: "user",
                            college: "",
                            collegeId: "",
                            collegeName: "",
                            name: fullName,
                            photo: "",
                            createdAt: serverTimestamp()
                        }, { merge: true }).catch(() => {}),
                        d1Sync
                    ]),
                    new Promise((resolve) => setTimeout(resolve, 2000))
                ]);

                // Save 'just signed up' flag so referral fires on the next login
                const pendingRef = window.getPendingRefCode ? window.getPendingRefCode() : '';
                const newUserMeta = JSON.stringify({ email: email.toLowerCase(), name: fullName, refCode: pendingRef, ts: Date.now() });
                try { sessionStorage.setItem('skilmatrix_new_signup', newUserMeta); } catch (_) {}
                try { localStorage.setItem('skilmatrix_new_signup', newUserMeta); } catch (_) {}

                // Sign out so user logs in fresh after verifying email
                await signOut(auth).catch(() => {});
                window.isSigningUp = false;
                if (window.statServices?.trackSignUp) window.statServices.trackSignUp('email');
                if (typeof gtag === 'function') gtag('event', 'sign_up', { method: 'Email' });

                // Immediately switch to login card and pre-fill email (no artificial 1.5s delay)
                const loginEmailInput = document.getElementById('login-email');
                if (loginEmailInput) loginEmailInput.value = email;

                const loginCard = document.getElementById('login-card');
                const signupCard = document.getElementById('signup-card');
                if (loginCard && signupCard) {
                    signupCard.classList.add('hidden');
                    loginCard.classList.remove('hidden');
                }
                showAuthBanner('✅ Account created! We sent a verification link to your email — verify it, then log in.', true);
                if (submitBtn) {
                    submitBtn.innerHTML = originalBtnHtml;
                    submitBtn.disabled = false;
                }

            } catch (err) {
                window.isSigningUp = false; // Reset flag on error
                if (submitBtn) {
                    submitBtn.innerHTML = originalBtnHtml;
                    submitBtn.disabled = false;
                }
                if (err.code === 'auth/email-already-in-use') {
                    showAuthBanner('An account already exists with this email. Please log in.');
                    const loginCard = document.getElementById('login-card');
                    const signupCard = document.getElementById('signup-card');
                    const loginEmailInput = document.getElementById('login-email');
                    if (loginCard && signupCard) {
                        signupCard.classList.add('hidden');
                        loginCard.classList.remove('hidden');
                    }
                    if (loginEmailInput) loginEmailInput.value = email;
                } else if (err.code === 'auth/weak-password') {
                    showAuthBanner('Password must be at least 6 characters.');
                } else {
                    showAuthBanner('Signup Failed: ' + err.message);
                }
            }
        };
    }

    const googleBtn = document.getElementById('google-login');
    if (googleBtn) {
        window.handleLogin = async () => {
            try {
                const result = await signInWithPopup(auth, provider);
                // Handling is done in onSnapshot listener
            } catch (error) {
                console.error("Google Auth Error:", error);
                throw error;
            }
        };

        window.triggerPasswordReset = async (email) => {
            try {
                await sendPasswordResetEmail(auth, email);
                if (typeof gtag === 'function') {
                    gtag('event', 'reset_password');
                }
                alert(`Password reset link sent to ${email}. Please check your inbox.`);
            } catch (error) {
                console.error("Password Reset Error:", error);
                if (error.code === 'auth/user-not-found') {
                    alert("No account found with this email address.");
                } else {
                    alert("Failed to send reset email. Please make sure the email is valid.");
                }
            }
        };

        googleBtn.dataset.origHtml = googleBtn.innerHTML;
        googleBtn.dataset.origStyle = googleBtn.style.cssText;
        googleBtn.onclick = async () => {
            const originalHtml = googleBtn.dataset.origHtml;
            const originalStyle = googleBtn.dataset.origStyle;
            try {
                console.log("🖱️ Google Button Clicked");
                googleBtn.innerHTML = `
                    <div style="display: flex; align-items: center; justify-content: center; gap: 10px;">
                        <i class="fas fa-circle-notch fa-spin" style="color: #fbbf24; font-size: 1.2rem;"></i>
                        <span style="background: linear-gradient(135deg, #fbbf24, #f59e0b); -webkit-background-clip: text; -webkit-text-fill-color: transparent; font-weight: 800; letter-spacing: 0.5px;">Signing in...</span>
                    </div>
                `;
                googleBtn.style.border = "1px solid rgba(251,191,36,0.5)";
                googleBtn.style.boxShadow = "0 0 20px rgba(251,191,36,0.2)";

                await signInWithPopup(auth, provider);
                if (typeof gtag === 'function') {
                    gtag('event', 'login', { method: 'Google' });
                }
                // Role check (Super Admin / Co-Admin / Student), D1 sync, and redirect are handled cleanly by onAuthStateChanged
            } catch (err) {
                console.error("❌ Google Login Error:", err);
                googleBtn.innerHTML = originalHtml;
                googleBtn.style.cssText = originalStyle;
                if (err.code !== 'auth/popup-closed-by-user') {
                    showAuthBanner("Google Login Failed: " + err.message);
                }
            }
        };
    }

    const githubBtn = document.getElementById('github-login');
    if (githubBtn) {
        githubBtn.dataset.origHtml = githubBtn.innerHTML;
        githubBtn.dataset.origStyle = githubBtn.style.cssText;
        githubBtn.onclick = async () => {
            const originalHtml = githubBtn.innerHTML;
            const originalStyle = githubBtn.style.cssText;
            try {
                console.log("🖱️ GitHub Button Clicked");
                githubBtn.innerHTML = `
                    <div style="display: flex; align-items: center; justify-content: center; gap: 10px;">
                        <i class="fas fa-circle-notch fa-spin" style="color: #fbbf24; font-size: 1.2rem;"></i>
                        <span style="background: linear-gradient(135deg, #fbbf24, #f59e0b); -webkit-background-clip: text; -webkit-text-fill-color: transparent; font-weight: 800; letter-spacing: 0.5px;">Signing in...</span>
                    </div>
                `;
                githubBtn.style.border = "1px solid rgba(251,191,36,0.5)";
                githubBtn.style.boxShadow = "0 0 20px rgba(251,191,36,0.2)";
                
                await signInWithPopup(auth, githubProvider);
                if (typeof gtag === 'function') {
                    gtag('event', 'login', { method: 'GitHub' });
                }
                // The page will redirect via onAuthStateChanged, leaving the premium animation running!
            } catch (err) {
                console.error("❌ GitHub Login Error:", err);
                githubBtn.innerHTML = originalHtml;
                githubBtn.style.cssText = originalStyle;
                if (err.code !== 'auth/popup-closed-by-user') {
                    if (err.code === 'auth/account-exists-with-different-credential') {
                        alert("An account already exists with the same email address but different sign-in credentials. Sign in using a provider associated with this email address (like Google or Email/Password).");
                    } else {
                        alert("GitHub Login Failed: " + err.message);
                    }
                }
            }
        };
    }
}

// Global Exports

window.handleLogout = async function () {
    console.log("🔓 Initializing Secure Logout...");

    // 1. Clear session cache to prevent "Ghost Session" bug on reload
    localStorage.removeItem('auth_user_full');
    localStorage.removeItem('auth_user');
    localStorage.removeItem('guest_session');

    // 2. Actually sign out from Firebase
    try {
        await signOut(auth);
        if (typeof gtag === 'function') {
            gtag('event', 'logout');
        }
    } catch (e) {
        console.warn("Signout error:", e);
    }

    // 3. Clear status
    window.authStatus = { ready: true, data: { user: null, currentUser: null } };

    // 4. Redirect to landing page (root index.html)
    const pagesIndex = path.indexOf('/pages/');
    if (pagesIndex !== -1) {
        window.location.href = path.substring(0, pagesIndex) + '/index.html';
    } else {
        // If not in pages dir, we're likely in root or some other top-level dir
        window.location.href = 'index.html';
    }
};
