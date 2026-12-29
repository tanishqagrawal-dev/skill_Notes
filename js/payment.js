// js/payment.js

// Inject coupon modal CSS
(function injectCouponStyles() {
    if (document.getElementById('coupon-modal-styles')) return;
    const s = document.createElement('style');
    s.id = 'coupon-modal-styles';
    s.textContent = `
    #coupon-modal-overlay {
        position: fixed; inset: 0; z-index: 99999;
        background: rgba(0,0,0,0.75); backdrop-filter: blur(8px);
        display: flex; align-items: center; justify-content: center;
        animation: cpn-fadein 0.2s ease;
    }
    @keyframes cpn-fadein { from { opacity: 0; } to { opacity: 1; } }
    #coupon-modal-box {
        background: linear-gradient(135deg, rgba(20,20,40,0.98), rgba(10,10,30,0.98));
        border: 1px solid rgba(167,139,250,0.3);
        border-radius: 20px; padding: 2rem; width: 90%; max-width: 420px;
        box-shadow: 0 0 60px rgba(123,97,255,0.25);
        animation: cpn-slidein 0.25s ease;
    }
    @keyframes cpn-slidein { from { transform: translateY(20px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
    #coupon-modal-box h3 { margin: 0 0 0.5rem; font-size: 1.3rem; font-weight: 800;
        background: linear-gradient(135deg, #a78bfa, #60a5fa); -webkit-background-clip: text;
        -webkit-text-fill-color: transparent; background-clip: text; }
    #coupon-modal-box p { color: rgba(255,255,255,0.5); font-size: 0.85rem; margin: 0 0 1.25rem; }
    #coupon-modal-box .cpn-plan-badge {
        background: rgba(167,139,250,0.1); border: 1px solid rgba(167,139,250,0.25);
        border-radius: 10px; padding: 0.6rem 1rem; margin-bottom: 1.25rem;
        font-size: 0.85rem; color: #a78bfa; font-weight: 600; }
    #coupon-code-input {
        width: 100%; box-sizing: border-box; padding: 0.75rem 1rem;
        background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.15);
        border-radius: 10px; color: #fff; font-size: 0.95rem; outline: none;
        text-transform: uppercase; letter-spacing: 1px; font-family: monospace;
        transition: border-color 0.2s; margin-bottom: 0.5rem; }
    #coupon-code-input:focus { border-color: #a78bfa; }
    #coupon-code-input::placeholder { text-transform: none; letter-spacing: 0; color: rgba(255,255,255,0.3); font-family: inherit; }
    #coupon-feedback { font-size: 0.82rem; min-height: 1.2rem; margin-bottom: 1rem; }
    #coupon-feedback.success { color: #10b981; }
    #coupon-feedback.error { color: #f87171; }
    .cpn-btn-row { display: flex; gap: 0.75rem; }
    .cpn-btn { flex: 1; padding: 0.75rem; border-radius: 10px; font-size: 0.9rem; font-weight: 700;
        cursor: pointer; border: none; transition: all 0.2s; }
    .cpn-btn-skip { background: rgba(255,255,255,0.07); color: rgba(255,255,255,0.6);
        border: 1px solid rgba(255,255,255,0.12); }
    .cpn-btn-skip:hover { background: rgba(255,255,255,0.12); color: #fff; }
    .cpn-btn-pay { background: linear-gradient(135deg, #7b61ff, #a78bfa); color: #fff;
        box-shadow: 0 4px 18px rgba(123,97,255,0.35); }
    .cpn-btn-pay:hover { box-shadow: 0 6px 24px rgba(123,97,255,0.55); transform: translateY(-1px); }
    .cpn-btn:disabled { opacity: 0.5; cursor: not-allowed; transform: none !important; }
    `;
    document.head.appendChild(s);
})();

function showCouponModal(planId, planLabel) {
    return new Promise((resolve) => {
        // Remove existing modal if any
        const existing = document.getElementById('coupon-modal-overlay');
        if (existing) existing.remove();

        const overlay = document.createElement('div');
        overlay.id = 'coupon-modal-overlay';
        overlay.innerHTML = `
            <div id="coupon-modal-box">
                <h3>🎟️ Have a Coupon?</h3>
                <p>Enter your coupon code below for a discount, or skip to proceed.</p>
                <div class="cpn-plan-badge">📦 Plan: ${planLabel}</div>
                <input type="text" id="coupon-code-input" placeholder="Enter coupon code (optional)" maxlength="30" />
                <div id="coupon-feedback"></div>
                <div class="cpn-btn-row">
                    <button class="cpn-btn cpn-btn-skip" id="cpn-skip-btn">Skip</button>
                    <button class="cpn-btn cpn-btn-pay" id="cpn-pay-btn">Proceed to Pay</button>
                </div>
            </div>
        `;
        document.body.appendChild(overlay);

        const input = document.getElementById('coupon-code-input');
        const feedback = document.getElementById('coupon-feedback');
        const payBtn = document.getElementById('cpn-pay-btn');

        document.getElementById('cpn-skip-btn').onclick = () => {
            overlay.remove();
            resolve(null);
        };

        input.oninput = () => {
            if (feedback) {
                feedback.className = '';
                feedback.textContent = '';
            }
        };

        payBtn.onclick = async () => {
            const code = input.value.trim().toUpperCase();
            if (!code) {
                overlay.remove();
                resolve(null);
                return;
            }
            payBtn.disabled = true;
            const prevLabel = payBtn.textContent;
            payBtn.textContent = 'Checking...';
            try {
                const res = await fetch(`${_getLpApiBase()}/api/validate-coupon`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ code })
                });
                const d = await res.json().catch(() => ({}));
                if (!res.ok || !d.success) {
                    if (feedback) {
                        feedback.className = 'error';
                        feedback.textContent = d.error || 'Invalid or expired coupon code.';
                    }
                    payBtn.disabled = false;
                    payBtn.textContent = prevLabel;
                    return;
                }
                if (feedback) {
                    feedback.className = 'success';
                    feedback.textContent = `✅ ${d.discount}% OFF applied${d.label ? ' — ' + d.label : ''}!`;
                }
                setTimeout(() => {
                    overlay.remove();
                    resolve(code);
                }, 400);
            } catch (e) {
                if (feedback) {
                    feedback.className = 'error';
                    feedback.textContent = 'Could not verify coupon right now. Try again or Skip.';
                }
                payBtn.disabled = false;
                payBtn.textContent = prevLabel;
            }
        };

        input.onkeydown = (e) => {
            if (e.key === 'Enter') payBtn.click();
        };

        // Close on overlay click
        overlay.onclick = (e) => {
            if (e.target === overlay) {
                overlay.remove();
                resolve(null);
            }
        };
        input.focus();
    });
}

const PLAN_LABELS = {
    'coding_arena_1mo': 'Coding Arena Premium — 1 Month',
    'coding_arena_6mo': 'Coding Arena Premium — 6 Months',
    'pro_1mo': 'Premium Scholar — 1 Month',
    'pro_6mo': 'Premium Scholar — 6 Months',
};

window.handlePayment = async function(planId) {
    if (!window.auth || !window.auth.currentUser) {
        alert("Please login to upgrade your plan.");
        window.location.href = window.location.pathname.includes('/pages/') ? '../index.html' : 'index.html';
        return;
    }

    const uid = window.auth.currentUser.uid;
    const email = window.auth.currentUser.email || "";

    // Show coupon modal first
    const couponCode = await showCouponModal(planId, PLAN_LABELS[planId] || planId);

    const loadingBtn = document.activeElement;
    const originalText = loadingBtn?.innerText;
    const _restoreBtn = () => {
        if (loadingBtn && loadingBtn.tagName === 'BUTTON') {
            loadingBtn.innerText = originalText;
            loadingBtn.disabled = false;
        }
    };

    try {
        // Show loading state
        if (loadingBtn && loadingBtn.tagName === 'BUTTON') {
            loadingBtn.innerText = "Processing...";
            loadingBtn.disabled = true;
        }

        // 1. Create Order
        const apiUrl = _getLpApiBase();
        const orderHeaders = { 'Content-Type': 'application/json' };
        try {
            if (window.auth?.currentUser && typeof window.auth.currentUser.getIdToken === 'function') {
                const tok = await window.auth.currentUser.getIdToken();
                if (tok) orderHeaders['Authorization'] = `Bearer ${tok}`;
            }
        } catch (e) {}

        const response = await fetch(`${apiUrl}/api/create-order`, {
            method: 'POST',
            headers: orderHeaders,
            body: JSON.stringify({ planId, uid, couponCode })
        });

        const data = await response.json();

        if (!data.success) {
            if (loadingBtn && loadingBtn.tagName === 'BUTTON') {
                loadingBtn.innerText = originalText;
                loadingBtn.disabled = false;
            }
            throw new Error(data.error || "Failed to create order");
        }

        const _completePlanActivationUI = (activatedPlan, activatedExpiry) => {
            try {
                const cached = JSON.parse(localStorage.getItem('auth_user_full') || '{}') || {};
                if (cached && typeof cached === 'object') {
                    cached.plan = activatedPlan;
                    if (activatedExpiry) cached.planExpiry = activatedExpiry;
                    localStorage.setItem('auth_user_full', JSON.stringify(cached));
                }
                if (uid) localStorage.setItem('is_premium_' + uid, activatedPlan === 'pro' ? 'true' : 'false');
            } catch (_) {}
            if (typeof window._syncGlobalUserPlanState === 'function') {
                window._syncGlobalUserPlanState(activatedPlan, activatedExpiry || null);
            }
        };

        if (data.zeroAmount) {
            _completePlanActivationUI(data.plan || (planId.startsWith('coding_arena') ? 'coding_arena' : 'pro'), data.expiry || null);
            alert(`✅ Activated! Welcome to ${PLAN_LABELS[planId] || data.plan} plan.`);
            window.location.reload();
            return;
        }

        const discountNote = couponCode ? ` (Coupon: ${couponCode})` : '';

        // GA4: Track Checkout Start
        if (typeof gtag === 'function') {
            gtag('event', 'begin_checkout', {
                currency: 'INR',
                value: (data.order.amount || 0) / 100,
                coupon: couponCode || undefined,
                items: [{
                    item_id: planId,
                    item_name: PLAN_LABELS[planId] || planId
                }]
            });
        }

        // 2. Open Razorpay Checkout
        const options = {
            key: data.keyId,
            amount: data.order.amount,
            currency: "INR",
            name: "SKiL MATRiX Notes",
            description: `${PLAN_LABELS[planId] || planId}${discountNote}`,
            order_id: data.order.id,
            handler: async function (response) {
                try {
                    // 3. Verify Payment
                    const verifyHeaders = { 'Content-Type': 'application/json' };
                    try {
                        if (window.auth?.currentUser && typeof window.auth.currentUser.getIdToken === 'function') {
                            const tok = await window.auth.currentUser.getIdToken();
                            if (tok) verifyHeaders['Authorization'] = `Bearer ${tok}`;
                        }
                    } catch (e) {}
                    const verifyRes = await fetch(`${apiUrl}/api/verify-payment`, {
                        method: 'POST',
                        headers: verifyHeaders,
                        body: JSON.stringify({
                            razorpay_order_id: response.razorpay_order_id,
                            razorpay_payment_id: response.razorpay_payment_id,
                            razorpay_signature: response.razorpay_signature,
                            planId,
                            uid,
                            couponCode
                        })
                    });

                    const verifyData = await verifyRes.json();
                    
                    if (verifyData.success) {
                        _completePlanActivationUI(verifyData.plan || (planId.startsWith('coding_arena') ? 'coding_arena' : 'pro'), verifyData.expiry || null);
                        // GA4: Track Successful Purchase
                        if (typeof gtag === 'function') {
                            gtag('event', 'purchase', {
                                transaction_id: response.razorpay_payment_id,
                                value: (data.order.amount || 0) / 100,
                                currency: 'INR',
                                coupon: couponCode || undefined,
                                items: [{
                                    item_id: planId,
                                    item_name: PLAN_LABELS[planId] || planId
                                }]
                            });
                        }
                        alert(`✅ Payment successful! Welcome to ${PLAN_LABELS[planId] || verifyData.plan} plan.`);
                        window.location.reload();
                    } else {
                        alert("Payment verification failed. If money was deducted, please contact support.");
                    }
                } catch (error) {
                    console.error("Verification Error:", error);
                    alert("Something went wrong during verification.");
                }
            },
            prefill: { email: email },
            theme: { color: "#7b61ff" },
            modal: {
                ondismiss: function() {
                    if (loadingBtn && loadingBtn.tagName === 'BUTTON') {
                        loadingBtn.innerText = originalText;
                        loadingBtn.disabled = false;
                    }
                }
            }
        };

        const rzp = new Razorpay(options);
        rzp.on('payment.failed', function (response){
            console.error(response.error);
            if (typeof gtag === 'function') {
                gtag('event', 'payment_failed', {
                    item_id: planId,
                    error_description: response.error?.description || 'Payment Failed'
                });
            }
            alert("Payment failed: " + response.error.description);
            if (loadingBtn && loadingBtn.tagName === 'BUTTON') {
                loadingBtn.innerText = originalText;
                loadingBtn.disabled = false;
            }
        });
        
        rzp.open();

    } catch (error) {
        console.error("Checkout Error:", error);
        _restoreBtn();
        alert(error.message || "Could not initialize checkout.");
    }
};


function _getLpApiBase() {
    if (window.SKM_API_BASE) return String(window.SKM_API_BASE).replace(/\/+$/, '');
    const h = window.location.hostname;
    if (h === 'localhost' || h === '127.0.0.1') {
        return (window.location.port === '5500' || window.location.port === '5501')
            ? 'http://localhost:3005'
            : window.location.origin;
    }
    return 'https://skil-matrix-server.onrender.com';
}

// --- Live Landing Page Pricing, Timeline Offers & Active Membership Sync ---
(function initLandingPricingSystem() {
    const _lpState = {
        dur: '1mo',
        plans: {
            coding_arena_1mo: { amount: 1900 },
            coding_arena_6mo: { amount: 8900 },
            pro_1mo: { amount: 4900 },
            pro_6mo: { amount: 14900 }
        },
        offer: null,
        activePlan: 'free',
        activeExpiry: null,
        countdownTimer: null,
        startTimer: null
    };

    function _escHtml(str) {
        return String(str || '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    }

    function _getActiveOffer(planKey) {
        const o = _lpState.offer;
        if (!o || !o.enabled || !(Number(o.discountPercent) > 0)) return null;
        const now = Date.now();
        if (o.startAt && new Date(o.startAt).getTime() > now) return null;
        if (o.endAt && new Date(o.endAt).getTime() <= now) return null;
        if (planKey) {
            const target = o.targetPlan || 'all';
            if (target !== 'all' && target !== planKey) return null;
        }
        return o;
    }

    function _getLpSale(planKey, dur) {
        const key = `${planKey}_${dur}`;
        const rawAmt = _lpState.plans[key] && _lpState.plans[key].amount !== undefined
            ? Number(_lpState.plans[key].amount)
            : (planKey === 'pro' ? (dur === '6mo' ? 14900 : 4900) : (dur === '6mo' ? 8900 : 1900));
        const base = Math.round(rawAmt / 100);
        const offer = _getActiveOffer(planKey);
        if (!offer) return { base, sale: base, hasOffer: false, offerPct: 0 };
        const pct = Number(offer.discountPercent);
        const sale = Math.max(1, Math.round(base * (1 - pct / 100)));
        return { base, sale, hasOffer: sale < base, offerPct: pct };
    }

    function _syncLpTimelineBanner() {
        const bar = document.getElementById('lp-timeline-banner');
        const titleEl = document.getElementById('lp-timeline-title');
        const timerEl = document.getElementById('lp-timeline-timer');
        if (!bar) return;

        if (_lpState.countdownTimer) {
            clearInterval(_lpState.countdownTimer);
            _lpState.countdownTimer = null;
        }
        if (_lpState.startTimer) {
            clearTimeout(_lpState.startTimer);
            _lpState.startTimer = null;
        }

        const rawOffer = _lpState.offer;
        if (rawOffer && rawOffer.enabled && Number(rawOffer.discountPercent) > 0 && rawOffer.startAt) {
            const startDiff = new Date(rawOffer.startAt).getTime() - Date.now();
            if (!isNaN(startDiff) && startDiff > 0) {
                _lpState.startTimer = setTimeout(_renderLpPricing, Math.min(startDiff + 100, 2147483647));
            }
        }

        const offer = _getActiveOffer();
        if (!offer) {
            bar.style.display = 'none';
            return;
        }

        bar.style.display = 'inline-flex';
        const targetTag = offer.targetPlan === 'pro' ? 'Scholar' : (offer.targetPlan === 'coding_arena' ? 'Coding Arena' : 'All Plans');
        if (titleEl) {
            titleEl.innerHTML = `<span class="lp-tl-pill">✦ ${Number(offer.discountPercent)}% OFF</span><span>${_escHtml(offer.title || 'Flash Offer')} &middot; ${targetTag}</span>`;
        }

        const tick = () => {
            const tEl = document.getElementById('lp-timeline-timer');
            if (!tEl) return;
            if (!offer.endAt) {
                tEl.textContent = 'LIMITED TIME';
                return;
            }
            const endMs = new Date(offer.endAt).getTime();
            if (isNaN(endMs)) {
                tEl.textContent = 'LIMITED TIME';
                return;
            }
            const diff = endMs - Date.now();
            if (diff <= 0) {
                clearInterval(_lpState.countdownTimer);
                _lpState.countdownTimer = null;
                _renderLpPricing();
                return;
            }
            const d = Math.floor(diff / 86400000);
            const h = Math.floor((diff % 86400000) / 3600000);
            const m = Math.floor((diff % 3600000) / 60000);
            const s = Math.floor((diff % 60000) / 1000);
            const pad = n => String(n).padStart(2, '0');
            tEl.textContent = d > 0 ? `Ends ${d}d ${pad(h)}h ${pad(m)}m ${pad(s)}s` : `Ends ${pad(h)}h ${pad(m)}m ${pad(s)}s`;
        };
        tick();
        if (offer.endAt) {
            _lpState.countdownTimer = setInterval(tick, 1000);
        }
    }

    function _formatExpiryStr(exp) {
        if (!exp) return '';
        const d = exp instanceof Date ? exp : new Date(exp);
        if (isNaN(d.getTime())) return '';
        const diffDays = Math.max(0, Math.ceil((d.getTime() - Date.now()) / 86400000));
        if (diffDays > 3650 || d.getFullYear() >= 2090) return 'Active · Lifetime Access';
        return `Expires on ${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} (${diffDays}d Left)`;
    }

    function _renderLpPricing() {
        const isPricingDomPresent = document.getElementById('price-coding-arena') || document.getElementById('price-pro');
        if (!isPricingDomPresent) return;

        document.getElementById('lp-dur-1mo')?.classList.toggle('active', _lpState.dur === '1mo');
        document.getElementById('lp-dur-6mo')?.classList.toggle('active', _lpState.dur === '6mo');

        _syncLpTimelineBanner();

        const owned = (_lpState.activePlan && _lpState.activePlan !== 'free') ? _lpState.activePlan : null;
        const expiryStr = owned ? _formatExpiryStr(_lpState.activeExpiry) : '';

        ['coding_arena', 'pro'].forEach((planKey) => {
            const pr = _getLpSale(planKey, _lpState.dur);
            const pr1mo = _getLpSale(planKey, '1mo').sale;
            const pr6mo = _getLpSale(planKey, '6mo').sale;
            const totalNormal6 = pr1mo * 6;
            const savePct6 = totalNormal6 > 0 ? Math.max(0, Math.round(((totalNormal6 - pr6mo) / totalNormal6) * 100)) : 0;

            const domSlug = planKey === 'pro' ? 'pro' : 'coding-arena';
            const priceEl = document.getElementById(`price-${domSlug}`);
            const badgeEl = document.getElementById(`lp-badge-${domSlug}`);
            const wrapperEl = document.getElementById(planKey === 'pro' ? 'mobile-plan-scholar' : 'mobile-plan-coding-arena');
            const cardEl = wrapperEl?.querySelector('.premium-pricing-card');
            const ctaEl = document.getElementById(`lp-cta-${domSlug}`);

            const isThisOwned = (planKey === 'pro' && owned === 'pro') || (planKey === 'coding_arena' && owned === 'coding_arena');
            const isIncludedByPro = (planKey === 'coding_arena' && owned === 'pro');
            const isUpgradeTarget = (planKey === 'pro' && owned === 'coding_arena');

            if (priceEl) {
                const strikeHtml = pr.hasOffer ? `<span class="lp-price-strike">₹${pr.base}</span>` : '';
                const periodTxt = _lpState.dur === '6mo' ? '/ 6 months' : '/ 1 month';
                let subTxt = _lpState.dur === '6mo'
                    ? `Save ${savePct6}% &bull; ₹${Math.round(pr.sale / 6)}/mo`
                    : (pr.hasOffer ? `Live Offer (-${pr.offerPct}% OFF)` : `Save ${savePct6}% on 6 Months`);

                if (isThisOwned) {
                    subTxt = 'Current Active Plan';
                } else if (isIncludedByPro) {
                    subTxt = 'Unlocked via Premium Scholar';
                }

                const expHtml = isThisOwned && expiryStr
                    ? `<div class="lp-expiry-note">✓ ${_escHtml(expiryStr)}</div>`
                    : '';

                priceEl.innerHTML = `
                    <div class="lp-price-row">${strikeHtml}₹${pr.sale} <span class="lp-price-period">${periodTxt}</span></div>
                    <div class="lp-price-sub">${subTxt}</div>
                    ${expHtml}
                `;
            }

            const offerEl = document.getElementById(`lp-offer-${planKey === 'pro' ? 'pro' : 'coding-arena'}`);
            if (badgeEl) {
                badgeEl.classList.remove('lp-badge-offer', 'lp-badge-active');
                if (isThisOwned) {
                    badgeEl.textContent = 'ACTIVE PASS';
                    badgeEl.classList.add('lp-badge-active');
                } else if (isIncludedByPro) {
                    badgeEl.textContent = 'INCLUDED';
                } else {
                    badgeEl.textContent = planKey === 'pro' ? 'COMPLETE' : 'ARENA';
                }
            }
            if (offerEl) {
                if (pr.hasOffer) {
                    offerEl.textContent = `-${pr.offerPct}% OFF`;
                    offerEl.classList.add('lp-badge-offer');
                } else {
                    offerEl.textContent = planKey === 'pro' ? 'Popular' : 'Coding';
                    offerEl.classList.remove('lp-badge-offer');
                }
            }

            if (cardEl) {
                cardEl.classList.toggle('lp-card-active', isThisOwned);
            }

            if (ctaEl) {
                ctaEl.classList.remove('lp-cta-active', 'lp-cta-included');
                if (isThisOwned) {
                    ctaEl.classList.add('lp-cta-active');
                    ctaEl.innerHTML = '<span>Manage Subscription &rarr;</span>';
                    ctaEl.onclick = (e) => {
                        if (e) e.stopPropagation();
                        window.location.href = '/pages/dashboard.html?tab=subscription';
                    };
                } else if (isIncludedByPro) {
                    ctaEl.classList.add('lp-cta-included');
                    ctaEl.innerHTML = '<span>Open Arena &rarr;</span>';
                    ctaEl.onclick = (e) => {
                        if (e) e.stopPropagation();
                        window.location.href = '/coding-arena';
                    };
                } else if (isUpgradeTarget) {
                    ctaEl.innerHTML = `<span>Upgrade for ₹${pr.sale} &rarr;</span>`;
                    ctaEl.onclick = (e) => {
                        if (e) e.stopPropagation();
                        window.location.href = '/pages/dashboard.html?tab=subscription';
                    };
                } else {
                    ctaEl.innerHTML = planKey === 'pro'
                        ? `<span>Unlock Premium Scholar &rarr;</span>`
                        : `<span>Unlock Coding Arena &rarr;</span>`;
                    ctaEl.onclick = (e) => {
                        if (e) e.stopPropagation();
                        window.location.href = '/pages/dashboard.html?tab=subscription';
                    };
                }
            }

            if (wrapperEl) {
                wrapperEl.onclick = () => {
                    window.location.href = isIncludedByPro ? '/coding-arena' : '/pages/dashboard.html?tab=subscription';
                };
            }
        });
    }

    window._lpSetDur = function (dur) {
        _lpState.dur = dur === '6mo' ? '6mo' : '1mo';
        _renderLpPricing();
    };

    function _applyPricingPayload(plans) {
        if (!plans || typeof plans !== 'object') return;
        ['coding_arena_1mo', 'coding_arena_6mo', 'pro_1mo', 'pro_6mo'].forEach(k => {
            if (plans[k] && plans[k].amount !== undefined) {
                _lpState.plans[k] = { ..._lpState.plans[k], amount: Number(plans[k].amount) };
            }
        });
        _lpState.offer = plans._timelineOffer || null;
        _renderLpPricing();
    }

    async function _loadLandingPricingConfig() {
        try {
            let plans = null;
            try {
                const cfBase = (window.CF_MAIN_API_URL || 'https://api.skilmatrix.site').replace(/\/+$/, '');
                const res = await fetch(`${cfBase}/api/pricing-config?_t=${Date.now()}`, { cache: 'no-store' });
                if (res.ok) {
                    const d = await res.json();
                    if (d && d.success && (d.plans || d.config?.plans)) plans = d.plans || d.config.plans;
                }
            } catch (e) {}

            if (!plans) {
                try {
                    const { supabase } = await import('./supabase-config.js?v=1.0');
                    const { data } = await supabase.from('pricing_config').select('plans').eq('id', 1).single();
                    if (data && data.plans) plans = data.plans;
                } catch (e) {}
            }

            if (plans) _applyPricingPayload(plans);
        } catch (e) {}
    }

    async function _checkUserPlanForLanding(uid, emailHint) {
        if (!uid) return;
        try {
            let planId = 'free';
            let expiry = null;

            const adminEmails = ['tanishqagrawal1103@gmail.com', 'skilmatrix3@gmail.com'];
            let email = (emailHint || '').toLowerCase();
            if (!email) {
                try {
                    const u = JSON.parse(localStorage.getItem('auth_user_full') || '{}');
                    email = (u.email || '').toLowerCase();
                } catch (e) {}
            }

            try {
                const planHeaders = {};
                if (window.auth?.currentUser && typeof window.auth.currentUser.getIdToken === 'function') {
                    const tok = await window.auth.currentUser.getIdToken().catch(() => '');
                    if (tok) planHeaders['Authorization'] = `Bearer ${tok}`;
                }
                const r = await fetch(`${_getLpApiBase()}/api/user-plan?uid=${encodeURIComponent(uid)}&_t=${Date.now()}`, {
                    cache: 'no-store',
                    headers: planHeaders
                });
                if (r.ok) {
                    const d = await r.json();
                    if (d && d.plan) {
                        planId = d.plan;
                        expiry = d.expiry ? new Date(d.expiry) : null;
                    }
                }
            } catch (e) {}

            if (planId === 'free') {
                try {
                    const { supabase } = await import('./supabase-config.js?v=1.0');
                    const { data } = await supabase.from('user_plans').select('plan_id, plan_expiry').eq('firebase_uid', uid).single();
                    if (data && data.plan_id) {
                        planId = data.plan_id;
                        expiry = data.plan_expiry ? new Date(data.plan_expiry) : null;
                    }
                } catch (e) {}
            }

            if (expiry && expiry < new Date()) {
                planId = 'free';
                expiry = null;
            }
            if (adminEmails.includes(email)) {
                planId = 'pro';
                expiry = new Date('2099-12-31T23:59:59Z');
            }

            _lpState.activePlan = planId || 'free';
            _lpState.activeExpiry = expiry;
            _renderLpPricing();
        } catch (e) {}
    }

    function _bootLandingPricing() {
        if (!document.getElementById('price-coding-arena') && !document.getElementById('price-pro')) return;

        _renderLpPricing();
        _loadLandingPricingConfig();

        window.addEventListener('pricing-config-updated', (ev) => {
            if (ev && ev.detail && ev.detail.plans) _applyPricingPayload(ev.detail.plans);
            else _loadLandingPricingConfig();
        });
        window.addEventListener('storage', (ev) => {
            if (ev && ev.key === 'skm_pricing_sync_ts') _loadLandingPricingConfig();
        });
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) _loadLandingPricingConfig();
        });

        // Periodic sync every 60s when tab is visible (replaces legacy no-op Realtime channel)
        setInterval(() => {
            if (!document.hidden) _loadLandingPricingConfig();
        }, 60000);

        const tryAuth = () => {
            const fbUser = window.firebaseServices && window.firebaseServices.auth && window.firebaseServices.auth.currentUser;
            if (fbUser && fbUser.uid) {
                _checkUserPlanForLanding(fbUser.uid, fbUser.email);
                return true;
            }
            try {
                const u = JSON.parse(localStorage.getItem('auth_user_full') || 'null');
                if (u && !u.isGuest && (u.uid || u.id)) {
                    _checkUserPlanForLanding(u.uid || u.id, u.email);
                    return true;
                }
            } catch (e) {}
            return false;
        };

        if (!tryAuth()) {
            window.addEventListener('auth-ready', (e) => {
                const u = e?.detail?.user || e?.detail?.currentUser || e?.detail;
                if (u && !u.isGuest && (u.uid || u.id)) {
                    _checkUserPlanForLanding(u.uid || u.id, u.email);
                }
            });

            // Also attach Firebase onAuthStateChanged once firebase-config module mounts
            let authPollCount = 0;
            const authPoll = setInterval(() => {
                authPollCount++;
                const fbAuth = window.firebaseServices && window.firebaseServices.auth;
                if (fbAuth && typeof fbAuth.onAuthStateChanged === 'function') {
                    clearInterval(authPoll);
                    fbAuth.onAuthStateChanged((fbUser) => {
                        if (fbUser && fbUser.uid) {
                            _checkUserPlanForLanding(fbUser.uid, fbUser.email);
                        } else {
                            _lpState.activePlan = 'free';
                            _lpState.activeExpiry = null;
                            _renderLpPricing();
                        }
                    });
                } else if (authPollCount >= 20) {
                    clearInterval(authPoll);
                }
            }, 300);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', _bootLandingPricing);
    } else {
        _bootLandingPricing();
    }
})();
