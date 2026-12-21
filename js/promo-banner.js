/**
 * SKiL MATRiX — Global Time-Limited Promo Banner & Festival Effects Engine
 * Hang-free architecture:
 * - Pre-rendered glow sprites (0 gradient allocations per frame)
 * - 30fps throttled loop + IntersectionObserver + visibility pause
 * - Proper cleanup on re-render (no stacked rAF / confetti instances)
 * - 0ms localStorage SWR + 30s memory cache for fast tab switches
 */
(function () {
    const CF_API = (window.CF_MAIN_API_URL || 'https://api.skilmatrix.site').replace(/\/+$/, '');
    const PROMO_CACHE_KEY = 'skm_promo_cache_v1';

    const THEME_PRESETS = {
        default: {
            bg: 'radial-gradient(circle at 88% 18%, rgba(56,189,248,0.28) 0%, transparent 48%), radial-gradient(circle at 12% 85%, rgba(99,102,241,0.22) 0%, transparent 46%), linear-gradient(135deg, #070b18 0%, #0f172a 52%, #172554 100%)',
            accent: '#38bdf8',
            text: '#f8fafc',
            border: 'rgba(56,189,248,0.38)',
            glow: '0 8px 26px rgba(56,189,248,0.14)',
            defaultEffect: 'sparkles',
            defaultMedia: ''
        },
        diwali: {
            bg: 'radial-gradient(circle at 82% 20%, rgba(251,191,36,0.28) 0%, transparent 45%), linear-gradient(135deg, #240700 0%, #5c1600 50%, #1a0900 100%)',
            accent: '#fbbf24',
            text: '#fef3c7',
            border: 'rgba(251,191,36,0.48)',
            glow: '0 8px 28px rgba(251,191,36,0.2)',
            defaultEffect: 'fireworks',
            defaultMedia: '/assets/promo/diwali-banner.jpg'
        },
        dussehra: {
            bg: 'radial-gradient(circle at 82% 25%, rgba(251,146,60,0.26) 0%, transparent 45%), linear-gradient(135deg, #330610 0%, #6b1d0c 55%, #1c0707 100%)',
            accent: '#fb923c',
            text: '#fff7ed',
            border: 'rgba(251,146,60,0.45)',
            glow: '0 8px 26px rgba(251,146,60,0.18)',
            defaultEffect: 'petals',
            defaultMedia: '/assets/promo/dussehra-banner.jpg'
        },
        holi: {
            bg: 'radial-gradient(circle at 80% 25%, rgba(244,114,182,0.3) 0%, transparent 45%), linear-gradient(135deg, #270b54 0%, #6b146e 50%, #0d1633 100%)',
            accent: '#f472b6',
            text: '#fdf4ff',
            border: 'rgba(244,114,182,0.46)',
            glow: '0 8px 28px rgba(244,114,182,0.2)',
            defaultEffect: 'holi',
            defaultMedia: '/assets/promo/holi-banner.jpg'
        },
        christmas: {
            bg: 'radial-gradient(circle at 85% 20%, rgba(96,165,250,0.28) 0%, transparent 48%), linear-gradient(135deg, #071e26 0%, #0f3b2e 55%, #1b0b12 100%)',
            accent: '#60a5fa',
            text: '#f0f9ff',
            border: 'rgba(96,165,250,0.44)',
            glow: '0 8px 26px rgba(96,165,250,0.18)',
            defaultEffect: 'snow',
            defaultMedia: '/assets/promo/winter-banner.jpg'
        },
        monsoon: {
            bg: 'radial-gradient(circle at 85% 22%, rgba(34,211,238,0.28) 0%, transparent 46%), radial-gradient(circle at 18% 82%, rgba(59,130,246,0.24) 0%, transparent 48%), linear-gradient(135deg, #031018 0%, #0a2536 55%, #071726 100%)',
            accent: '#22d3ee',
            text: '#ecfeff',
            border: 'rgba(34,211,238,0.44)',
            glow: '0 8px 26px rgba(34,211,238,0.18)',
            defaultEffect: 'rain',
            defaultMedia: ''
        },
        exam_boost: {
            bg: 'radial-gradient(circle at 86% 20%, rgba(251,191,36,0.26) 0%, transparent 44%), radial-gradient(circle at 16% 85%, rgba(139,92,246,0.34) 0%, transparent 50%), linear-gradient(135deg, #090b1a 0%, #151438 52%, #1f1244 100%)',
            accent: '#fbbf24',
            text: '#fefce8',
            border: 'rgba(167,139,250,0.48)',
            glow: '0 8px 28px rgba(139,92,246,0.24)',
            defaultEffect: 'confetti',
            defaultMedia: ''
        }
    };

    function escapeHtml(s) {
        return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function isUserLoggedIn() {
        try {
            const fbUser = window.firebaseServices?.auth?.currentUser || window.auth?.currentUser;
            if (fbUser && !fbUser.isAnonymous && fbUser.uid) return true;
            const cu = window.currentUser || JSON.parse(localStorage.getItem('auth_user_full') || 'null');
            if (cu && !cu.isGuest && (cu.uid || cu.id) && !String(cu.uid || cu.id).startsWith('guest_')) return true;
        } catch (_) {}
        return false;
    }

    function isUserPaidPro() {
        try {
            const up = window.userPlan || window.__skmUserPlan || null;
            if (up && !up.promoUnlocked && (up.isPro === true || String(up.plan || '').toLowerCase() === 'pro')) return true;
            const cu = window.currentUser || JSON.parse(localStorage.getItem('auth_user_full') || 'null');
            if (cu && !cu.promoUnlocked && (cu.isPro === true || String(cu.plan || '').toLowerCase() === 'pro')) return true;
        } catch (_) {}
        return false;
    }

    function isValidPromo(p) {
        if (!p || !p.enabled) return false;
        const now = Date.now();
        if (p.startsAt && new Date(p.startsAt).getTime() > now) return false;
        if (p.expiresAt && new Date(p.expiresAt).getTime() <= now) return false;
        return true;
    }

    const _promoChannel = (typeof BroadcastChannel !== 'undefined') ? new BroadcastChannel('skm_promo_sync') : null;

    function readLocalPromo() {
        try {
            const raw = localStorage.getItem(PROMO_CACHE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            return isValidPromo(parsed) ? parsed : null;
        } catch (_) {
            return null;
        }
    }

    function writeLocalPromo(promo) {
        try {
            const valid = isValidPromo(promo);
            if (valid) {
                localStorage.setItem(PROMO_CACHE_KEY, JSON.stringify(promo));
            } else {
                localStorage.removeItem(PROMO_CACHE_KEY);
            }
            if (_promoChannel) _promoChannel.postMessage({ type: 'sync', promo: valid ? promo : null });
        } catch (_) {}
    }

    function formatRemaining(expiresAt) {
        const diff = new Date(expiresAt).getTime() - Date.now();
        if (!Number.isFinite(diff) || diff <= 0) return null;
        const totalSec = Math.floor(diff / 1000);
        const days = Math.floor(totalSec / 86400);
        const hrs = Math.floor((totalSec % 86400) / 3600);
        const mins = Math.floor((totalSec % 3600) / 60);
        const secs = totalSec % 60;
        if (days > 0) return `${days}d ${hrs}h ${mins}m left`;
        return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s left`;
    }

    function injectScopedStyles() {
        if (document.getElementById('skm-promo-styles')) return;
        const style = document.createElement('style');
        style.id = 'skm-promo-styles';
        style.textContent = `
            #skm-global-promo-host,
            #skm-dash-promo-host {
                width: 100%;
                flex-shrink: 0 !important;
                display: block;
            }
            .skm-promo-banner {
                position: relative;
                overflow: hidden;
                width: 100%;
                min-height: 76px;
                flex-shrink: 0 !important;
                border-radius: 14px;
                padding: 14px 20px;
                margin: 0 0 16px 0;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 14px;
                flex-wrap: wrap;
                box-sizing: border-box;
                font-family: 'Inter', system-ui, -apple-system, sans-serif;
            }
            .skm-promo-banner.skm-promo-top-strip {
                border-radius: 0;
                margin: 0;
                padding: 11px 22px;
                border-left: none !important;
                border-right: none !important;
                border-top: none !important;
            }
            .skm-promo-bg-media {
                position: absolute;
                inset: 0;
                width: 100%;
                height: 100%;
                border-radius: inherit;
                object-fit: cover;
                object-position: center;
                pointer-events: none;
                z-index: 0;
            }
            .skm-promo-scrim {
                position: absolute;
                inset: 0;
                background: linear-gradient(95deg, rgba(5,7,15,0.72) 0%, rgba(5,7,15,0.42) 50%, rgba(5,7,15,0.62) 100%);
                pointer-events: none;
                z-index: 1;
            }
            .skm-promo-canvas {
                position: absolute;
                inset: 0;
                width: 100%;
                height: 100%;
                pointer-events: none;
                z-index: 2;
            }
            .skm-promo-content {
                position: relative;
                z-index: 3;
                display: flex;
                align-items: center;
                gap: 12px;
                flex-wrap: wrap;
                flex: 1;
                min-width: 220px;
            }
            .skm-promo-badge {
                display: inline-flex;
                align-items: center;
                gap: 5px;
                padding: 4px 11px;
                border-radius: 999px;
                font-size: 0.7rem;
                font-weight: 800;
                letter-spacing: 0.06em;
                text-transform: uppercase;
                white-space: nowrap;
            }
            .skm-promo-text-wrap {
                display: flex;
                flex-direction: column;
                gap: 2px;
                min-width: 0;
            }
            .skm-promo-title {
                font-size: 0.96rem;
                font-weight: 700;
                line-height: 1.3;
                letter-spacing: -0.01em;
                text-shadow: 0 1px 6px rgba(0,0,0,0.55);
            }
            .skm-promo-sub {
                font-size: 0.78rem;
                opacity: 0.9;
                line-height: 1.35;
                text-shadow: 0 1px 4px rgba(0,0,0,0.5);
            }
            .skm-promo-actions {
                position: relative;
                z-index: 3;
                display: flex;
                align-items: center;
                gap: 10px;
                flex-wrap: wrap;
            }
            .skm-promo-timer {
                font-size: 0.76rem;
                font-weight: 700;
                padding: 5px 11px;
                border-radius: 8px;
                background: rgba(0, 0, 0, 0.45);
                backdrop-filter: blur(8px);
                -webkit-backdrop-filter: blur(8px);
                border: 1px solid rgba(255, 255, 255, 0.2);
                font-variant-numeric: tabular-nums;
                white-space: nowrap;
                transition: border-color 0.25s ease, background 0.25s ease;
            }
            .skm-promo-timer.skm-promo-timer-urgent {
                background: rgba(185, 28, 28, 0.42);
                border-color: rgba(248, 113, 113, 0.75);
                color: #fecaca;
                animation: skm-urgent-pulse 1.8s ease-in-out infinite;
            }
            .skm-promo-accent-rail {
                position: absolute;
                left: 0;
                top: 0;
                bottom: 0;
                width: 4px;
                z-index: 4;
                pointer-events: none;
            }
            .skm-promo-live-dot {
                width: 7px;
                height: 7px;
                border-radius: 50%;
                display: inline-block;
                flex-shrink: 0;
                animation: skm-live-pulse 1.6s ease-in-out infinite;
            }
            .skm-promo-shimmer {
                position: absolute;
                inset: 0;
                z-index: 2;
                pointer-events: none;
                overflow: hidden;
                border-radius: inherit;
            }
            .skm-promo-shimmer::after {
                content: '';
                position: absolute;
                top: -20%;
                left: -35%;
                width: 28%;
                height: 140%;
                background: linear-gradient(90deg, transparent, rgba(255,255,255,0.12), transparent);
                transform: skewX(-22deg);
                animation: skm-shimmer-sweep 7.5s ease-in-out infinite;
            }
            @keyframes skm-live-pulse {
                0%, 100% { opacity: 1; transform: scale(1); }
                50% { opacity: 0.45; transform: scale(0.78); }
            }
            @keyframes skm-urgent-pulse {
                0%, 100% { box-shadow: 0 0 0 0 rgba(248, 113, 113, 0.35); }
                50% { box-shadow: 0 0 12px 2px rgba(248, 113, 113, 0.45); }
            }
            @keyframes skm-shimmer-sweep {
                0%, 72% { transform: translateX(0) skewX(-22deg); opacity: 0; }
                78% { opacity: 1; }
                96% { transform: translateX(520%) skewX(-22deg); opacity: 0; }
                100% { transform: translateX(520%) skewX(-22deg); opacity: 0; }
            }
            .skm-promo-floating-wrap {
                position: fixed;
                right: 18px;
                bottom: 18px;
                z-index: 9990;
                width: min(400px, calc(100vw - 28px));
                pointer-events: auto;
            }
            .skm-promo-banner.skm-promo-floating {
                margin: 0;
                flex-direction: column;
                align-items: flex-start;
                padding: 15px 18px;
                box-shadow: 0 18px 46px rgba(0, 0, 0, 0.55) !important;
            }
            .skm-promo-banner.skm-promo-floating .skm-promo-actions {
                width: 100%;
                justify-content: space-between;
            }
            .skm-promo-pop-overlay {
                position: fixed;
                inset: 0;
                z-index: 10010;
                background: rgba(2, 6, 23, 0.72);
                backdrop-filter: blur(6px);
                -webkit-backdrop-filter: blur(6px);
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 18px;
            }
            .skm-promo-pop-overlay.skm-promo-pop-preview {
                position: relative;
                inset: auto;
                z-index: 1;
                border-radius: 14px;
                padding: 22px 16px;
            }
            .skm-promo-banner.skm-promo-pop-card {
                width: min(480px, 100%);
                margin: 0;
                flex-direction: column;
                align-items: flex-start;
                padding: 24px 22px;
                gap: 16px;
                box-shadow: 0 24px 64px rgba(0, 0, 0, 0.65) !important;
            }
            .skm-promo-banner.skm-promo-pop-card .skm-promo-title { font-size: 1.15rem; }
            .skm-promo-banner.skm-promo-pop-card .skm-promo-sub { font-size: 0.85rem; }
            .skm-promo-banner.skm-promo-pop-card .skm-promo-actions { width: 100%; justify-content: space-between; }
            .skm-promo-cta {
                display: inline-flex;
                align-items: center;
                gap: 6px;
                padding: 7px 15px;
                border-radius: 9px;
                font-size: 0.8rem;
                font-weight: 700;
                text-decoration: none;
                cursor: pointer;
                border: none;
                white-space: nowrap;
                transition: opacity 0.15s ease;
            }
            .skm-promo-cta:hover { opacity: 0.9; }
            .skm-promo-close {
                background: rgba(255, 255, 255, 0.14);
                border: 1px solid rgba(255, 255, 255, 0.2);
                color: inherit;
                width: 26px;
                height: 26px;
                border-radius: 50%;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                font-size: 0.82rem;
                opacity: 0.85;
            }
            .skm-promo-close:hover { opacity: 1; }
            .skm-promo-banner.skm-promo-mobile { padding: 13px 14px; gap: 10px; border-radius: 14px; }
            .skm-promo-banner.skm-promo-mobile .skm-promo-content { width: 100%; min-width: 0; flex-direction: column; align-items: flex-start; gap: 6px; padding-right: 30px; }
            .skm-promo-banner.skm-promo-mobile .skm-promo-close { position: absolute; top: 10px; right: 10px; z-index: 5; width: 24px; height: 24px; }
            .skm-promo-banner.skm-promo-mobile .skm-promo-title { font-size: 0.88rem; line-height: 1.28; }
            .skm-promo-banner.skm-promo-mobile .skm-promo-sub { font-size: 0.74rem; line-height: 1.32; }
            .skm-promo-banner.skm-promo-mobile .skm-promo-actions { width: 100%; justify-content: space-between; align-items: center; gap: 8px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.1); }
            .skm-promo-banner.skm-promo-mobile .skm-promo-cta { padding: 6px 12px; font-size: 0.76rem; }
            .skm-promo-banner.skm-promo-mobile .skm-promo-timer { padding: 4px 9px; font-size: 0.72rem; }
            @media (max-width: 768px) {
                body.subscription-fullscreen #skm-dash-promo-host,
                body.subscription-fullscreen #skm-floating-promo-host {
                    display: none !important;
                }
            }
            @media (max-width: 640px) {
                .skm-promo-banner { padding: 13px 14px; gap: 10px; border-radius: 14px; }
                .skm-promo-content { width: 100%; min-width: 0; flex-direction: column; align-items: flex-start; gap: 6px; padding-right: 30px; }
                .skm-promo-close { position: absolute; top: 10px; right: 10px; z-index: 5; width: 24px; height: 24px; }
                .skm-promo-title { font-size: 0.88rem; line-height: 1.28; }
                .skm-promo-sub { font-size: 0.74rem; line-height: 1.32; }
                .skm-promo-actions { width: 100%; justify-content: space-between; align-items: center; gap: 8px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.1); }
                .skm-promo-cta { padding: 6px 12px; font-size: 0.76rem; }
                .skm-promo-timer { padding: 4px 9px; font-size: 0.72rem; }
            }
        `;
        document.head.appendChild(style);
    }

    // Pre-rendered offscreen glow sprites (0 gradient allocations during animation)
    const _spriteCache = new Map();
    function getGlowSprite(color) {
        if (_spriteCache.has(color)) return _spriteCache.get(color);
        const c = document.createElement('canvas');
        c.width = 32;
        c.height = 32;
        const gctx = c.getContext('2d');
        const grad = gctx.createRadialGradient(16, 16, 0, 16, 16, 16);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.25, color);
        grad.addColorStop(0.6, color + '66');
        grad.addColorStop(1, 'transparent');
        gctx.fillStyle = grad;
        gctx.fillRect(0, 0, 32, 32);
        _spriteCache.set(color, c);
        return c;
    }

    function drawSnowflakeCrystal(ctx, x, y, r, rot, alpha) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = Math.max(0.8, r * 0.22);
        ctx.lineCap = 'round';
        for (let i = 0; i < 6; i++) {
            ctx.rotate(Math.PI / 3);
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(0, -r);
            ctx.moveTo(0, -r * 0.55);
            ctx.lineTo(-r * 0.28, -r * 0.78);
            ctx.moveTo(0, -r * 0.55);
            ctx.lineTo(r * 0.28, -r * 0.78);
            ctx.stroke();
        }
        ctx.restore();
    }

    let _confettiLibPromise = null;
    function loadCanvasConfetti() {
        if (window.confetti) return Promise.resolve(window.confetti);
        if (_confettiLibPromise) return _confettiLibPromise;
        _confettiLibPromise = new Promise((resolve) => {
            const s = document.createElement('script');
            s.src = 'https://cdn.jsdelivr.net/npm/canvas-confetti@1.9.3/dist/confetti.browser.min.js';
            s.async = true;
            s.onload = () => resolve(window.confetti || null);
            s.onerror = () => resolve(null);
            document.head.appendChild(s);
        });
        return _confettiLibPromise;
    }

    function startEffectLoop(canvas, effectType, accentColor) {
        if (!canvas || !effectType || effectType === 'none') return () => {};

        let stopped = false;
        let isVisible = true;
        const io = new IntersectionObserver((entries) => {
            isVisible = !!entries[0]?.isIntersecting;
        }, { threshold: 0.05 });
        io.observe(canvas);

        // Real 3D physics library (canvas-confetti) for Fireworks, Party Popper & Confetti
        if (['fireworks', 'confetti', 'party_popper'].includes(effectType)) {
            let intervalId = null;
            let burstTimer = null;
            let libInstance = null;
            let ro = null;

            const syncConfettiCanvasSize = () => {
                const rect = canvas.parentElement?.getBoundingClientRect();
                if (rect && rect.width > 0 && rect.height > 0) {
                    const nw = Math.round(rect.width);
                    const nh = Math.round(rect.height);
                    if (canvas.width !== nw || canvas.height !== nh) {
                        canvas.width = nw;
                        canvas.height = nh;
                    }
                }
            };

            if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
                ro = new ResizeObserver(syncConfettiCanvasSize);
                ro.observe(canvas.parentElement);
            }

            loadCanvasConfetti().then((confettiLib) => {
                if (stopped || !document.body.contains(canvas)) return;
                if (confettiLib && typeof confettiLib.create === 'function') {
                    syncConfettiCanvasSize();
                    libInstance = confettiLib.create(canvas, { resize: true, useWorker: false });
                    const colors = ['#fbbf24', '#ff6b35', '#f43f5e', '#38bdf8', '#c084fc', '#4ade80'];

                    const fireStep = () => {
                        if (stopped || document.hidden || !isVisible || !document.body.contains(canvas)) return;
                        if (effectType === 'fireworks') {
                            libInstance({
                                particleCount: 22,
                                startVelocity: 12,
                                spread: 360,
                                ticks: 50,
                                gravity: 0.38,
                                decay: 0.91,
                                scalar: 0.72,
                                shapes: ['star', 'circle'],
                                colors,
                                disableForReducedMotion: true,
                                origin: { x: 0.16 + Math.random() * 0.68, y: 0.28 + Math.random() * 0.44 }
                            });
                            burstTimer = setTimeout(() => {
                                if (stopped || document.hidden || !isVisible || !document.body.contains(canvas)) return;
                                libInstance({
                                    particleCount: 16,
                                    startVelocity: 10,
                                    spread: 360,
                                    ticks: 46,
                                    gravity: 0.36,
                                    decay: 0.91,
                                    scalar: 0.65,
                                    shapes: ['star', 'circle'],
                                    colors,
                                    disableForReducedMotion: true,
                                    origin: { x: 0.15 + Math.random() * 0.7, y: 0.25 + Math.random() * 0.5 }
                                });
                            }, 350);
                        } else if (effectType === 'party_popper') {
                            libInstance({
                                particleCount: 16,
                                angle: 42,
                                spread: 45,
                                startVelocity: 18,
                                gravity: 0.55,
                                decay: 0.92,
                                scalar: 0.75,
                                colors,
                                disableForReducedMotion: true,
                                origin: { x: 0.03, y: 0.88 }
                            });
                            libInstance({
                                particleCount: 16,
                                angle: 138,
                                spread: 45,
                                startVelocity: 18,
                                gravity: 0.55,
                                decay: 0.92,
                                scalar: 0.75,
                                colors,
                                disableForReducedMotion: true,
                                origin: { x: 0.97, y: 0.88 }
                            });
                        } else {
                            libInstance({
                                particleCount: 14,
                                spread: 90,
                                startVelocity: 12,
                                gravity: 0.45,
                                scalar: 0.72,
                                colors,
                                disableForReducedMotion: true,
                                origin: { x: 0.15 + Math.random() * 0.7, y: 0.1 }
                            });
                        }
                    };

                    fireStep();
                    intervalId = setInterval(fireStep, effectType === 'party_popper' ? 1800 : 1400);
                }
            });

            return () => {
                stopped = true;
                io.disconnect();
                if (ro) ro.disconnect();
                if (intervalId) clearInterval(intervalId);
                if (burstTimer) clearTimeout(burstTimer);
                if (libInstance && typeof libInstance.reset === 'function') {
                    try { libInstance.reset(); } catch (_) {}
                }
            };
        }

        // Lightweight 30fps sprite-based canvas loop for Snow, Rain, Holi, Diyas, Petals, Sparkles (no mouse/touch handlers)
        const ctx = canvas.getContext('2d');
        if (!ctx) { io.disconnect(); return () => {}; }

        let w = 600, h = 90;
        const resize = () => {
            const rect = canvas.parentElement?.getBoundingClientRect();
            w = Math.max(260, Math.round(rect?.width || 600));
            h = Math.max(64, Math.round(rect?.height || 90));
            if (canvas.width !== w || canvas.height !== h) {
                canvas.width = w;
                canvas.height = h;
            }
        };
        resize();
        let ro2 = null;
        if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
            ro2 = new ResizeObserver(resize);
            ro2.observe(canvas.parentElement);
        }

        const particles = [];
        if (effectType === 'snow') {
            for (let i = 0; i < 32; i++) {
                const isCrystal = i % 3 === 0;
                particles.push({
                    x: Math.random() * w, y: Math.random() * h,
                    r: isCrystal ? (3.2 + Math.random() * 2.4) : (1.2 + Math.random() * 2.0),
                    vy: isCrystal ? (0.8 + Math.random() * 0.9) : (0.5 + Math.random() * 1.0),
                    drift: Math.random() * Math.PI * 2,
                    rot: Math.random() * Math.PI,
                    vRot: (Math.random() - 0.5) * 0.04,
                    alpha: isCrystal ? (0.6 + Math.random() * 0.35) : (0.35 + Math.random() * 0.5),
                    isCrystal,
                    sprite: getGlowSprite('#bae6fd')
                });
            }
        } else if (effectType === 'rain') {
            for (let i = 0; i < 36; i++) {
                particles.push({
                    x: Math.random() * w, y: Math.random() * h,
                    len: 10 + Math.random() * 10,
                    vy: 4.5 + Math.random() * 3.0,
                    vx: -1.1,
                    alpha: 0.35 + Math.random() * 0.4
                });
            }
        } else if (effectType === 'sparkles') {
            const spColors = [accentColor || '#fbbf24', '#ffffff', '#38bdf8', '#f472b6'];
            for (let i = 0; i < 24; i++) {
                particles.push({
                    x: Math.random() * w, y: Math.random() * h,
                    r: 4 + Math.random() * 5,
                    phase: Math.random() * Math.PI * 2,
                    speed: 0.06 + Math.random() * 0.07,
                    sprite: getGlowSprite(spColors[i % spColors.length])
                });
            }
        } else if (effectType === 'diyas') {
            const diyaColors = ['#fbbf24', '#f59e0b', '#fb923c'];
            for (let i = 0; i < 22; i++) {
                particles.push({
                    x: Math.random() * w, y: Math.random() * h,
                    r: 5 + Math.random() * 6,
                    vy: -(0.5 + Math.random() * 0.8),
                    vx: (Math.random() - 0.5) * 0.4,
                    phase: Math.random() * Math.PI * 2,
                    sprite: getGlowSprite(diyaColors[i % diyaColors.length])
                });
            }
        } else if (effectType === 'holi') {
            const holiColors = ['#ff2a85', '#00e5ff', '#ffe600', '#a855f7', '#00ff88', '#ff6b35'];
            for (let i = 0; i < 26; i++) {
                const isSplash = i % 2 === 0;
                particles.push({
                    x: Math.random() * w, y: Math.random() * h,
                    r: isSplash ? (14 + Math.random() * 16) : (4 + Math.random() * 5),
                    vx: (Math.random() - 0.5) * (isSplash ? 0.8 : 1.4),
                    vy: (Math.random() - 0.5) * (isSplash ? 0.5 : 0.9),
                    alpha: isSplash ? (0.45 + Math.random() * 0.25) : (0.7 + Math.random() * 0.25),
                    sprite: getGlowSprite(holiColors[i % holiColors.length])
                });
            }
        } else if (effectType === 'petals') {
            const petalColors = ['#fb923c', '#facc15', '#fb7185', '#fde047'];
            for (let i = 0; i < 22; i++) {
                particles.push({
                    x: Math.random() * w, y: Math.random() * h,
                    rx: 3.4 + Math.random() * 2.8, ry: 1.7 + Math.random() * 1.8,
                    vy: 0.65 + Math.random() * 0.9,
                    vx: 0.55 + Math.random() * 0.7,
                    rot: Math.random() * Math.PI,
                    vRot: (Math.random() - 0.5) * 0.06,
                    color: petalColors[i % petalColors.length]
                });
            }
        }

        let tick = 0;
        const intervalMs = 33;
        const timerId = setInterval(() => {
            if (stopped || !document.body.contains(canvas)) {
                clearInterval(timerId);
                io.disconnect();
                return;
            }
            if (document.hidden || !isVisible) return;

            ctx.clearRect(0, 0, w, h);
            tick++;
            ctx.globalCompositeOperation = ['diyas', 'holi', 'sparkles'].includes(effectType) ? 'lighter' : 'source-over';

            if (effectType === 'snow') {
                const wind = Math.sin(tick * 0.03) * 0.45;
                for (const p of particles) {
                    p.drift += 0.04;
                    p.rot += p.vRot;
                    p.y += p.vy;
                    p.x += Math.sin(p.drift) * 0.55 + wind;
                    if (p.y > h + 6) { p.y = -6; p.x = Math.random() * w; }
                    if (p.x > w + 6) p.x = -6;
                    if (p.x < -6) p.x = w + 6;
                    if (p.isCrystal) {
                        drawSnowflakeCrystal(ctx, p.x, p.y, p.r, p.rot, p.alpha);
                    } else {
                        ctx.globalAlpha = p.alpha;
                        ctx.drawImage(p.sprite, p.x - p.r * 2, p.y - p.r * 2, p.r * 4, p.r * 4);
                    }
                }
            } else if (effectType === 'rain') {
                ctx.strokeStyle = 'rgba(165, 243, 252, 0.75)';
                ctx.lineWidth = 1.25;
                for (const p of particles) {
                    p.x += p.vx;
                    p.y += p.vy;
                    ctx.globalAlpha = p.alpha;
                    ctx.beginPath();
                    ctx.moveTo(p.x, p.y);
                    ctx.lineTo(p.x + p.vx * 1.8, p.y + p.len);
                    ctx.stroke();
                    if (p.y > h + 10) { p.y = -12; p.x = Math.random() * (w + 30); }
                    if (p.x < -10) p.x = w + 10;
                }
            } else if (effectType === 'diyas') {
                for (const p of particles) {
                    p.phase += 0.1;
                    p.y += p.vy;
                    p.x += p.vx;
                    if (p.y < -10) { p.y = h + 10; p.x = Math.random() * w; }
                    ctx.globalAlpha = 0.4 + 0.55 * Math.abs(Math.sin(p.phase));
                    ctx.drawImage(p.sprite, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
                }
            } else if (effectType === 'holi') {
                for (const p of particles) {
                    p.x += p.vx;
                    p.y += p.vy;
                    if (p.x < -p.r) p.x = w + p.r;
                    if (p.x > w + p.r) p.x = -p.r;
                    if (p.y < -p.r) p.y = h + p.r;
                    if (p.y > h + p.r) p.y = -p.r;
                    ctx.globalAlpha = p.alpha;
                    ctx.drawImage(p.sprite, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
                }
            } else if (effectType === 'petals') {
                for (const p of particles) {
                    p.y += p.vy;
                    p.x += p.vx;
                    p.rot += p.vRot;
                    if (p.y > h + 6) { p.y = -6; p.x = Math.random() * w; }
                    if (p.x > w + 6) p.x = -6;
                    ctx.save();
                    ctx.translate(p.x, p.y);
                    ctx.rotate(p.rot);
                    ctx.globalAlpha = 0.85;
                    ctx.fillStyle = p.color;
                    ctx.beginPath();
                    ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.restore();
                }
            } else if (effectType === 'sparkles') {
                for (const p of particles) {
                    p.phase += p.speed;
                    ctx.globalAlpha = 0.25 + 0.75 * Math.abs(Math.sin(p.phase));
                    ctx.drawImage(p.sprite, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
                }
            }

            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = 1;
        }, intervalMs);

        return () => {
            stopped = true;
            clearInterval(timerId);
            io.disconnect();
            if (ro2) ro2.disconnect();
        };
    }

    async function fetchActivePromo(forceFresh = false) {
        const now = Date.now();
        if (!forceFresh && window.__skmPromoLastFetchAt && (now - window.__skmPromoLastFetchAt < 30000)) {
            return window.__skmGlobalPromo || null;
        }
        if (window.__skmPromoFetchPromise) return window.__skmPromoFetchPromise;
        window.__skmPromoFetchPromise = (async () => {
            try {
                const res = await fetch(`${CF_API}/api/pricing-config?_t=${Date.now()}`, { cache: 'no-store' });
                window.__skmPromoLastFetchAt = Date.now();
                if (!res.ok) return readLocalPromo();
                const data = await res.json();
                const hasPromoField = data && Object.prototype.hasOwnProperty.call(data, 'globalPromo');
                const promo = (hasPromoField ? data.globalPromo : data?.plans?.__global_promo__) || null;
                if (!hasPromoField && !promo) {
                    const local = readLocalPromo();
                    window.__skmGlobalPromo = local;
                    return local;
                }
                if (!isValidPromo(promo)) {
                    window.__skmGlobalPromo = null;
                    writeLocalPromo(null);
                    return null;
                }
                window.__skmGlobalPromo = promo;
                writeLocalPromo(promo);
                return promo;
            } catch (_) {
                return window.__skmGlobalPromo || readLocalPromo();
            }
        })();
        const out = await window.__skmPromoFetchPromise;
        window.__skmPromoFetchPromise = null;
        return out;
    }

    function renderPromoBanner(container, promo, opts = {}) {
        if (!container || !promo) return null;
        if (typeof container._skmPromoCleanup === 'function') {
            try { container._skmPromoCleanup(); } catch (_) {}
            container._skmPromoCleanup = null;
        }
        injectScopedStyles();

        const presetKey = promo.themePreset || 'default';
        const preset = THEME_PRESETS[presetKey] || THEME_PRESETS.default;
        const bgStyle = (presetKey === 'custom' && promo.bgColor) ? promo.bgColor : preset.bg;
        const accentColor = (presetKey === 'custom' && promo.accentColor) ? promo.accentColor : preset.accent;
        const textColor = (presetKey === 'custom' && promo.textColor) ? promo.textColor : preset.text;
        const borderColor = presetKey === 'custom' ? 'rgba(255,255,255,0.25)' : preset.border;
        const glowShadow = (presetKey === 'custom') ? `0 6px 22px ${accentColor}24` : preset.glow;

        const isLogged = isUserLoggedIn();
        const isPaidPro = isUserPaidPro();
        if (!opts.preview && promo.hideForPro && isPaidPro) return null;

        const isFreeMode = promo.mode === 'free_plan';
        const defaultBadge = isFreeMode ? '⚡ LIMITED TIME FREE ACCESS' : `🔥 ${promo.discountPercent || 0}% OFF FLASH SALE`;
        const defaultTitle = isPaidPro && !opts.preview
            ? `Flash Offer Live — Share with Friends!`
            : (isFreeMode
                ? `Free ${(promo.targetPlan === 'codetantra' ? 'CodeTantra Hub' : 'Scholar PRO')} Access Active!`
                : `Flat ${promo.discountPercent || 0}% OFF on ${(promo.targetPlan === 'all' ? 'All Plans' : (promo.targetPlan === 'codetantra' ? 'CodeTantra' : 'Scholar PRO'))}!`);
        const defaultSub = isPaidPro && !opts.preview
            ? `You already have Scholar PRO! Invite classmates to claim this limited-time offer.`
            : (isFreeMode
                ? (isLogged ? 'Unlocked automatically on your logged-in account.' : 'Sign in to claim free access — guests are excluded.')
                : 'Discount applies automatically at checkout — no coupon needed.');

        const badge = escapeHtml(promo.badgeText || defaultBadge);
        const title = escapeHtml((isPaidPro && !opts.preview) ? defaultTitle : (promo.titleText || defaultTitle));
        const sub = escapeHtml((isPaidPro && !opts.preview) ? defaultSub : (promo.subtitleText || defaultSub));

        let ctaHtml = '';
        if (opts.preview) {
            const previewDefaultCta = isFreeMode ? '✓ Unlocked for You' : 'Claim Offer →';
            const previewCtaLabel = promo.ctaText ? (isFreeMode ? `✓ ${promo.ctaText}` : promo.ctaText) : previewDefaultCta;
            ctaHtml = `<span class="skm-promo-cta" style="background:${accentColor};color:#09090b;cursor:default;">${escapeHtml(previewCtaLabel)}</span>`;
        } else if (isPaidPro) {
            ctaHtml = `<button type="button" class="skm-promo-cta" data-promo-share style="background:${accentColor};color:#09090b;">Share Offer 🔗</button>`;
        } else if (isFreeMode) {
            if (isLogged) {
                ctaHtml = `<span class="skm-promo-cta" style="background:${accentColor};color:#09090b;cursor:default;">✓ ${escapeHtml(promo.ctaText || 'Unlocked for You')}</span>`;
            } else {
                ctaHtml = `<a href="/pages/auth" class="skm-promo-cta" style="background:${accentColor};color:#09090b;">Sign In to Claim →</a>`;
            }
        } else {
            const subHref = window.location.pathname.includes('dashboard') ? '#' : '/subscription';
            const onClickAttr = window.location.pathname.includes('dashboard')
                ? `onclick="if(window.renderTabContent){event.preventDefault();window.renderTabContent('subscription');}"`
                : '';
            ctaHtml = `<a href="${subHref}" ${onClickAttr} class="skm-promo-cta" style="background:${accentColor};color:#09090b;">${escapeHtml(promo.ctaText || 'Claim Offer →')}</a>`;
        }

        const effectiveMediaUrl = promo.mediaUrl || preset.defaultMedia || '';
        const effectiveMediaType = promo.mediaUrl ? (promo.mediaType || 'image') : 'image';
        let mediaHtml = '';
        if (effectiveMediaUrl) {
            const safeUrl = escapeHtml(effectiveMediaUrl);
            if (effectiveMediaType === 'video') {
                mediaHtml = `<video class="skm-promo-bg-media" src="${safeUrl}" autoplay muted loop playsinline onerror="this.style.display='none'"></video><div class="skm-promo-scrim"></div>`;
            } else {
                mediaHtml = `<img class="skm-promo-bg-media" src="${safeUrl}" alt="" onerror="this.style.display='none'" /><div class="skm-promo-scrim"></div>`;
            }
        }

        const effectiveEffect = promo.bgEffect || preset.defaultEffect || 'none';
        const previewExpiresAt = promo.expiresAt || (promo.durationHours ? new Date(Date.now() + Number(promo.durationHours) * 3600 * 1000).toISOString() : null);
        const remText = previewExpiresAt ? formatRemaining(previewExpiresAt) : 'Limited Time';
        if (!opts.preview && remText === null) return null;
        const remMs = previewExpiresAt ? (new Date(previewExpiresAt).getTime() - Date.now()) : Infinity;
        const isUrgent = Number.isFinite(remMs) && remMs > 0 && remMs < 3600 * 1000;

        const isFloating = !!opts.floating;
        const isPopCard = !!opts.popCard;

        const banner = document.createElement('div');
        banner.className = `skm-promo-banner${opts.topStrip && !isFloating && !isPopCard ? ' skm-promo-top-strip' : ''}${opts.mobilePreview ? ' skm-promo-mobile' : ''}${isFloating ? ' skm-promo-floating' : ''}${isPopCard ? ' skm-promo-pop-card' : ''}`;
        banner.style.background = bgStyle;
        banner.style.color = textColor;
        banner.style.border = `1px solid ${borderColor}`;
        banner.style.boxShadow = glowShadow;
        banner.innerHTML = `
            <span class="skm-promo-accent-rail" style="background:${accentColor};box-shadow:0 0 12px ${accentColor};"></span>
            ${mediaHtml}
            <div class="skm-promo-shimmer"></div>
            ${effectiveEffect && effectiveEffect !== 'none' ? '<canvas class="skm-promo-canvas"></canvas>' : ''}
            <div class="skm-promo-content">
                <span class="skm-promo-badge" style="background:${accentColor}26;color:${accentColor};border:1px solid ${accentColor}66;"><span class="skm-promo-live-dot" style="background:${accentColor};"></span>${badge}</span>
                <div class="skm-promo-text-wrap">
                    <div class="skm-promo-title">${title}</div>
                    <div class="skm-promo-sub">${sub}</div>
                </div>
            </div>
            <div class="skm-promo-actions">
                <span class="skm-promo-timer${isUrgent ? ' skm-promo-timer-urgent' : ''}" data-promo-timer>${isUrgent ? '⏳ ' : ''}${remText || '24h 00m left'}</span>
                ${ctaHtml}
                ${opts.dismissible ? '<button type="button" class="skm-promo-close" aria-label="Dismiss">&times;</button>' : ''}
            </div>
        `;

        container.innerHTML = '';
        if (isPopCard) {
            const overlay = document.createElement('div');
            overlay.className = `skm-promo-pop-overlay${opts.preview ? ' skm-promo-pop-preview' : ''}`;
            overlay.appendChild(banner);
            container.appendChild(overlay);
        } else {
            container.appendChild(banner);
        }

        const shareBtn = banner.querySelector('[data-promo-share]');
        if (shareBtn) {
            shareBtn.addEventListener('click', () => {
                const url = `${window.location.origin}/subscription`;
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(url).catch(() => {});
                }
                if (window.showToast) window.showToast('🔗 Offer link copied! Share with your friends.', 'success');
                else shareBtn.textContent = '✓ Link Copied!';
            });
        }

        let stopFx = null;
        const canvas = banner.querySelector('.skm-promo-canvas');
        if (canvas) {
            stopFx = startEffectLoop(canvas, effectiveEffect, accentColor);
        }

        let timerId = null;
        if (promo.expiresAt && !opts.preview) {
            const timerEl = banner.querySelector('[data-promo-timer]');
            timerId = setInterval(() => {
                if (!document.body.contains(banner)) {
                    clearInterval(timerId);
                    if (stopFx) stopFx();
                    return;
                }
                const txt = formatRemaining(promo.expiresAt);
                if (!txt) {
                    clearInterval(timerId);
                    if (stopFx) stopFx();
                    writeLocalPromo(null);
                    const rootNode = isPopCard ? banner.closest('.skm-promo-pop-overlay') : banner;
                    if (rootNode) rootNode.remove();
                    return;
                }
                if (timerEl) {
                    const leftMs = new Date(promo.expiresAt).getTime() - Date.now();
                    const urgent = leftMs > 0 && leftMs < 3600 * 1000;
                    timerEl.classList.toggle('skm-promo-timer-urgent', urgent);
                    timerEl.textContent = (urgent ? '⏳ ' : '') + txt;
                }
            }, 1000);
        }

        const cleanup = () => {
            if (timerId) clearInterval(timerId);
            if (stopFx) stopFx();
        };
        container._skmPromoCleanup = cleanup;

        const closeBtn = banner.querySelector('.skm-promo-close');
        if (closeBtn) {
            closeBtn.addEventListener('click', () => {
                if (opts.preview) {
                    if (window.showToast) window.showToast('Preview: Close button hides the banner for this session on live pages.', 'info');
                    return;
                }
                try {
                    const sig = String(promo.updatedAt || promo.expiresAt || '1');
                    if (isPopCard) {
                        localStorage.setItem(`skm_promo_pop_seen_${sig}`, '1');
                    } else {
                        sessionStorage.setItem('skm_promo_dismissed', sig);
                    }
                } catch (_) {}
                cleanup();
                const rootNode = isPopCard ? banner.closest('.skm-promo-pop-overlay') : banner;
                if (rootNode) rootNode.remove();
            });
        }

        return cleanup;
    }

    function isDismissed(promo) {
        try {
            const dis = sessionStorage.getItem('skm_promo_dismissed');
            return dis && dis === String(promo.updatedAt || promo.expiresAt || '1');
        } catch (_) {
            return false;
        }
    }

    function applyLiveDisplayStyle(targetEl, promo, opts) {
        const styleMode = promo.displayStyle || 'banner';
        if (styleMode === 'floating') {
            if (typeof targetEl._skmPromoCleanup === 'function') {
                try { targetEl._skmPromoCleanup(); } catch (_) {}
                targetEl._skmPromoCleanup = null;
            }
            targetEl.innerHTML = '';
            let fHost = document.getElementById('skm-floating-promo-host');
            if (!fHost) {
                fHost = document.createElement('div');
                fHost.id = 'skm-floating-promo-host';
                fHost.className = 'skm-promo-floating-wrap';
                document.body.appendChild(fHost);
            }
            renderPromoBanner(fHost, promo, { ...opts, topStrip: false, floating: true });
            return;
        }

        if (styleMode === 'pop_alert') {
            renderPromoBanner(targetEl, promo, opts);
            const sig = String(promo.updatedAt || promo.expiresAt || '1');
            let seen = false;
            try { seen = !!localStorage.getItem(`skm_promo_pop_seen_${sig}`); } catch (_) {}
            if (!seen && !opts.preview) {
                let pHost = document.getElementById('skm-pop-promo-host');
                if (!pHost) {
                    pHost = document.createElement('div');
                    pHost.id = 'skm-pop-promo-host';
                    document.body.appendChild(pHost);
                }
                try { localStorage.setItem(`skm_promo_pop_seen_${sig}`, '1'); } catch (_) {}
                renderPromoBanner(pHost, promo, { ...opts, topStrip: false, popCard: true, dismissible: true });
            }
            return;
        }

        renderPromoBanner(targetEl, promo, opts);
    }

    async function mountTargetedBanner(targetEl, opts = {}) {
        if (!targetEl) return;
        targetEl._skmLastOpts = opts;

        const cached = readLocalPromo();
        let renderedSig = '';
        if (cached && (opts.ignoreDismiss || !isDismissed(cached))) {
            renderedSig = JSON.stringify(cached);
            targetEl.dataset.skmPromoSig = renderedSig;
            applyLiveDisplayStyle(targetEl, cached, opts);
        }

        const shouldFresh = opts.forceFresh === true || (opts.forceFresh !== false && (Date.now() - (window.__skmPromoLastFetchAt || 0) > 2000));
        const livePromo = await fetchActivePromo(shouldFresh);
        if (!livePromo) {
            if (typeof targetEl._skmPromoCleanup === 'function') {
                try { targetEl._skmPromoCleanup(); } catch (_) {}
                targetEl._skmPromoCleanup = null;
            }
            targetEl.dataset.skmPromoSig = '';
            targetEl.innerHTML = '';
            const fHost = document.getElementById('skm-floating-promo-host');
            if (fHost) { if (fHost._skmPromoCleanup) fHost._skmPromoCleanup(); fHost.remove(); }
            return;
        }
        if (!opts.ignoreDismiss && isDismissed(livePromo)) {
            if (typeof targetEl._skmPromoCleanup === 'function') {
                try { targetEl._skmPromoCleanup(); } catch (_) {}
                targetEl._skmPromoCleanup = null;
            }
            targetEl.dataset.skmPromoSig = '';
            targetEl.innerHTML = '';
            return;
        }
        const liveSig = JSON.stringify(livePromo);
        if (liveSig !== renderedSig) {
            targetEl.dataset.skmPromoSig = liveSig;
            applyLiveDisplayStyle(targetEl, livePromo, opts);
        }
    }

    const handleCrossTabSync = (promo) => {
        const hosts = [
            document.getElementById('skm-global-promo-host'),
            document.getElementById('skm-pricing-promo-host'),
            document.getElementById('skm-dash-promo-host')
        ].filter(Boolean);
        const nextSig = (promo && isValidPromo(promo)) ? JSON.stringify(promo) : '';
        hosts.forEach((h) => {
            if (!nextSig) {
                if (h.dataset.skmPromoSig !== '') {
                    if (h._skmPromoCleanup) try { h._skmPromoCleanup(); } catch (_) {}
                    h.dataset.skmPromoSig = '';
                    h.innerHTML = '';
                }
                const fHost = document.getElementById('skm-floating-promo-host');
                if (fHost) { if (fHost._skmPromoCleanup) fHost._skmPromoCleanup(); fHost.remove(); }
            } else if (!isDismissed(promo)) {
                if (h.dataset.skmPromoSig !== nextSig) {
                    h.dataset.skmPromoSig = nextSig;
                    applyLiveDisplayStyle(h, promo, h._skmLastOpts || { dismissible: true });
                }
            }
        });
    };

    if (_promoChannel) {
        _promoChannel.onmessage = (ev) => {
            if (ev?.data?.type === 'sync') {
                window.__skmGlobalPromo = ev.data.promo || null;
                window.__skmPromoLastFetchAt = Date.now();
                handleCrossTabSync(ev.data.promo);
            }
        };
    }
    window.addEventListener('storage', (e) => {
        if (e.key === PROMO_CACHE_KEY) {
            const p = readLocalPromo();
            window.__skmGlobalPromo = p;
            window.__skmPromoLastFetchAt = Date.now();
            handleCrossTabSync(p);
        }
    });

    function isApprovedPublicPage() {
        // Never auto-mount on Dashboard SPA (even when served at /subscription); dashboard.js handles tab mounting
        if (document.getElementById('tab-content') && document.querySelector('.sidebar')) return false;
        const p = window.location.pathname.toLowerCase();
        if (p.includes('/view')) return false;
        if (p === '/' || p === '/index.html') return false;
        if (p.includes('/notes')) return true;
        const excluded = ['/attendance', '/cgpa', '/focusflow', '/qr-generator', '/study-planner', '/timetable', '/ai-tools', '/contact', '/privacy', '/terms', '/about', '/auth', '/login', '/leaderboard', '/reviews', '/dashboard', '/subscription'];
        if (excluded.some(e => p.includes(e))) return false;
        if (typeof window.RoutingSystem !== 'undefined' && typeof window.RoutingSystem.parseURLFilters === 'function') {
            const r = window.RoutingSystem.parseURLFilters();
            if (r && r.college) return true;
        }
        return false;
    }

    function syncLocalPromo(promo) {
        const valid = isValidPromo(promo) ? promo : null;
        window.__skmGlobalPromo = valid;
        window.__skmPromoLastFetchAt = Date.now();
        writeLocalPromo(valid);
        handleCrossTabSync(valid);
    }

    const syncOnReturn = () => {
        if (document.hidden) return;
        const lastAt = window.__skmPromoLastFetchAt || 0;
        if (Date.now() - lastAt < 1500) return;
        fetchActivePromo(true).then((p) => handleCrossTabSync(p)).catch(() => {});
    };

    document.addEventListener('visibilitychange', syncOnReturn);
    window.addEventListener('focus', syncOnReturn);

    window.SKMPromoBanner = {
        THEME_PRESETS,
        fetchActivePromo,
        renderPromoBanner,
        mountTargetedBanner,
        syncLocalPromo
    };

    const autoMount = () => {
        if (!isApprovedPublicPage()) return;

        let host = document.getElementById('skm-global-promo-host');
        let mountOpts = { topStrip: true, dismissible: true };

        if (!host) {
            host = document.createElement('div');
            host.id = 'skm-global-promo-host';

            const notesWrap = document.querySelector('.notes-page-container');
            if (notesWrap) {
                host.style.cssText = 'width:100%;margin:0 0 18px 0;';
                notesWrap.insertBefore(host, notesWrap.firstChild);
                mountOpts = { topStrip: false, dismissible: true };
            } else {
                const nav = document.querySelector('nav, header, .navbar');
                if (nav && nav.parentNode) nav.parentNode.insertBefore(host, nav.nextSibling);
                else document.body.insertBefore(host, document.body.firstChild);
            }
        }
        mountTargetedBanner(host, mountOpts);
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', autoMount);
    } else {
        autoMount();
    }
})();
