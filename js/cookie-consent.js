/* ============================================================================
   SKiL MATRiX — Genuine Cookie Consent System (Google Consent Mode v2)
   - Default denies non-essential analytics/ad storage until user opts in.
   - Persists versioned preference in localStorage for 180 days.
   - Non-intrusive bottom-left floating bar + Manage Preferences modal.
   - Exposes window.SKMCookieConsent.open() for footer "Cookie Preferences".
   ============================================================================ */
(function () {
  'use strict';

  var STORAGE_KEY = 'skm_cookie_consent_v1';
  var SCHEMA_VERSION = 1;
  var TTL_MS = 180 * 24 * 60 * 60 * 1000; // 180 days

  window.dataLayer = window.dataLayer || [];
  function gtagFallback() {
    window.dataLayer.push(arguments);
  }
  var gtagFn = typeof window.gtag === 'function' ? window.gtag : gtagFallback;

  function applyGoogleConsent(mode, prefs) {
    var analyticsState = prefs && prefs.analytics ? 'granted' : 'denied';
    var adsState = prefs && prefs.ads ? 'granted' : 'denied';
    try {
      gtagFn('consent', mode, {
        functionality_storage: 'granted',
        security_storage: 'granted',
        analytics_storage: analyticsState,
        ad_storage: adsState,
        ad_user_data: adsState,
        ad_personalization: adsState,
        wait_for_update: mode === 'default' ? 500 : undefined
      });
    } catch (_) {}
  }

  function readSaved() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || parsed.v !== SCHEMA_VERSION || !parsed.ts) return null;
      if (Date.now() - parsed.ts > TTL_MS) return null;
      return {
        essential: true,
        analytics: Boolean(parsed.analytics),
        ads: Boolean(parsed.ads),
        ts: parsed.ts
      };
    } catch (_) {
      return null;
    }
  }

  function savePrefs(prefs) {
    var payload = {
      v: SCHEMA_VERSION,
      essential: true,
      analytics: Boolean(prefs.analytics),
      ads: Boolean(prefs.ads),
      ts: Date.now()
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (_) {}
    applyGoogleConsent('update', payload);
    try {
      window.dispatchEvent(new CustomEvent('skm:cookie-consent-updated', { detail: payload }));
    } catch (_) {}
    return payload;
  }

  // Resolve privacy page link cleanly from root vs /pages/*
  function getPrivacyHref() {
    return /\/pages\//i.test(window.location.pathname) ? 'privacy.html' : 'pages/privacy.html';
  }

  // 1) Immediately initialize Consent Mode v2 default state (denied until accepted)
  var initial = readSaved();
  applyGoogleConsent('default', initial || { essential: true, analytics: false, ads: false });
  if (initial) applyGoogleConsent('update', initial);

  var barEl = null;
  var overlayEl = null;
  var analyticsInput = null;
  var adsInput = null;

  function buildUI() {
    if (barEl && overlayEl) return;

    // Floating slim bottom-left bar
    barEl = document.createElement('aside');
    barEl.className = 'skm-cookie-bar';
    barEl.setAttribute('role', 'dialog');
    barEl.setAttribute('aria-label', 'Cookie Preferences');
    barEl.innerHTML =
      '<div class="skm-cookie-head">' +
        '<div class="skm-cookie-head-left">' +
          '<span class="skm-cookie-dot" aria-hidden="true"></span>' +
          '<span class="skm-cookie-title">We respect your privacy</span>' +
        '</div>' +
        '<button type="button" class="skm-cookie-dismiss" data-ck-act="dismiss" aria-label="Dismiss">&times;</button>' +
      '</div>' +
      '<p class="skm-cookie-text">' +
        'We use essential storage for login and theme, and optional cookies for analytics and ads. ' +
        '<a href="' + getPrivacyHref() + '">Privacy Policy</a>' +
      '</p>' +
      '<div class="skm-cookie-actions">' +
        '<button type="button" class="skm-ck-btn skm-ck-btn-primary" data-ck-act="accept">Accept All</button>' +
        '<button type="button" class="skm-ck-btn" data-ck-act="reject">Essential Only</button>' +
        '<button type="button" class="skm-ck-btn skm-ck-btn-ghost" data-ck-act="manage">Manage</button>' +
      '</div>';

    // Manage Preferences Modal
    overlayEl = document.createElement('div');
    overlayEl.className = 'skm-cookie-overlay';
    overlayEl.setAttribute('role', 'dialog');
    overlayEl.setAttribute('aria-modal', 'true');
    overlayEl.setAttribute('aria-label', 'Manage Cookie Settings');
    overlayEl.innerHTML =
      '<div class="skm-cookie-modal">' +
        '<div class="skm-ck-mhead">' +
          '<h3 class="skm-ck-mtitle">Cookie Preferences</h3>' +
          '<button type="button" class="skm-ck-close" data-ck-act="close" aria-label="Close">&times;</button>' +
        '</div>' +
        '<p class="skm-ck-mdesc">Choose which optional cookies SKiL MATRiX may use. You can update these anytime from the footer.</p>' +
        '<div class="skm-ck-list">' +
          '<div class="skm-ck-item">' +
            '<div><strong>Essential</strong><span>Required for login sessions, security, and saving your theme.</span></div>' +
            '<span class="skm-ck-always">Always On</span>' +
          '</div>' +
          '<div class="skm-ck-item">' +
            '<div><strong>Analytics</strong><span>Helps us understand page usage to improve study tools.</span></div>' +
            '<label class="skm-ck-switch"><input type="checkbox" id="skm-ck-analytics"><span class="skm-ck-slider"></span></label>' +
          '</div>' +
          '<div class="skm-ck-item">' +
            '<div><strong>Advertising</strong><span>Supports free access via relevant display ads.</span></div>' +
            '<label class="skm-ck-switch"><input type="checkbox" id="skm-ck-ads"><span class="skm-ck-slider"></span></label>' +
          '</div>' +
        '</div>' +
        '<div class="skm-ck-mfoot">' +
          '<button type="button" class="skm-ck-btn" data-ck-act="reject">Essential Only</button>' +
          '<button type="button" class="skm-ck-btn skm-ck-btn-primary" data-ck-act="save">Save Preferences</button>' +
        '</div>' +
      '</div>';

    document.body.appendChild(barEl);
    document.body.appendChild(overlayEl);

    analyticsInput = overlayEl.querySelector('#skm-ck-analytics');
    adsInput = overlayEl.querySelector('#skm-ck-ads');

    barEl.addEventListener('click', onAction);
    overlayEl.addEventListener('click', function (e) {
      if (e.target === overlayEl) closeModal();
      else onAction(e);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && overlayEl && overlayEl.classList.contains('is-open')) {
        closeModal();
      }
    });
  }

  function hideBar() {
    if (barEl) barEl.classList.remove('is-visible');
  }

  function showBar() {
    buildUI();
    requestAnimationFrame(function () {
      barEl.classList.add('is-visible');
    });
  }

  function openModal() {
    buildUI();
    var current = readSaved() || { analytics: true, ads: true };
    analyticsInput.checked = Boolean(current.analytics);
    adsInput.checked = Boolean(current.ads);
    hideBar();
    overlayEl.classList.add('is-open');
  }

  function closeModal() {
    if (overlayEl) overlayEl.classList.remove('is-open');
  }

  function onAction(e) {
    var btn = e.target && e.target.closest('[data-ck-act]');
    if (!btn) return;
    var act = btn.getAttribute('data-ck-act');
    if (act === 'accept') {
      savePrefs({ analytics: true, ads: true });
      hideBar();
      closeModal();
    } else if (act === 'reject') {
      savePrefs({ analytics: false, ads: false });
      hideBar();
      closeModal();
    } else if (act === 'manage') {
      openModal();
    } else if (act === 'save') {
      savePrefs({
        analytics: Boolean(analyticsInput && analyticsInput.checked),
        ads: Boolean(adsInput && adsInput.checked)
      });
      hideBar();
      closeModal();
    } else if (act === 'close') {
      closeModal();
    } else if (act === 'dismiss') {
      // Compliant dismiss: hides banner without granting non-essential consent
      hideBar();
    }
  }

  // Bind any footer "Cookie Preferences" links/buttons
  document.addEventListener('click', function (e) {
    var trig = e.target && e.target.closest('[data-cookie-preferences]');
    if (trig) {
      e.preventDefault();
      openModal();
    }
  });

  // Public API
  window.SKMCookieConsent = {
    open: openModal,
    get: readSaved,
    reset: function () {
      try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
      applyGoogleConsent('update', { analytics: false, ads: false });
      showBar();
    }
  };

  // Gently show banner after 1.4s only if user has NOT chosen yet
  if (!initial) {
    var boot = function () {
      setTimeout(function () {
        if (!readSaved()) showBar();
      }, 1400);
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', boot);
    } else {
      boot();
    }
  }
})();
