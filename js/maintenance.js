/**
 * SKiL MATRiX Centralized Maintenance Banner & Tag Manager
 * Toggle `enabled: false` to restore normal database-backed UI.
 */
(function () {
    const EXPIRES_AT = new Date('2026-12-19T00:00:00+05:30').getTime();
    const isWithinMaintenanceWindow = Date.now() < EXPIRES_AT;

    const CONFIG = {
        enabled: isWithinMaintenanceWindow,
        expiresAt: EXPIRES_AT,
        driveUrl: 'https://drive.google.com/drive/folders/10hCn9athRUfw5PaUQppJeoQvTaIKRIp4',
        tagLabel: 'Maintenance',
        badgeText: 'Under Maintenance',
        title: 'Temporary Maintenance — High Traffic Notice',
        message: 'We apologize for the inconvenience. Due to heavy traffic on our website and storage servers (1,000+ concurrent users), our Notes Hub and database-powered services are temporarily experiencing downtime and are currently under maintenance.',
        subMessage: 'Our team is actively scaling server capacity to restore full service as soon as possible. In the meantime, you can access all study notes directly via our Google Drive mirror below:',
        ctaLabel: 'Access Notes on Google Drive',
        dbTabs: [
            'notes',
            'bookmarks',
            'coding-arena',
            'codetantra',
            'focusflow',
            'admin-panel',
            'leaderboard',
            'profile',
            'my-uploads',
            'subscription'
        ]
    };

    window.SM_MAINTENANCE = CONFIG;

    window.getMaintenanceTagHtml = function (label, compact) {
        if (!CONFIG.enabled) return '';
        const text = label || CONFIG.tagLabel;
        const cls = compact ? 'sm-maint-tag sm-maint-tag-compact' : 'sm-maint-tag';
        return `<span class="${cls}" title="This feature uses our database and is currently under maintenance"><span class="sm-maint-dot" aria-hidden="true"></span>${text}</span>`;
    };

    window.getMaintenanceBannerHtml = function (options) {
        if (!CONFIG.enabled) return '';
        const opts = options || {};
        const badge = opts.badgeText || CONFIG.badgeText;
        const title = opts.title || CONFIG.title;
        const compactClass = opts.compact ? ' sm-maint-banner-compact' : '';
        const overlayVariant = opts.fixed
            ? ' sm-maint-overlay-fixed'
            : (opts.section ? ' sm-maint-overlay-section' : '');

        return `
            <div class="sm-maint-overlay${overlayVariant}" role="dialog" aria-modal="true" aria-label="Maintenance Notice">
                <section class="sm-maint-banner${compactClass}" role="status" aria-live="polite">
                    <div class="sm-maint-banner-top">
                        <span class="sm-maint-tag">
                            <span class="sm-maint-dot" aria-hidden="true"></span>
                            ${badge}
                        </span>
                    </div>
                    <h2 class="sm-maint-banner-title">${title}</h2>
                    <p class="sm-maint-banner-text">${CONFIG.message}</p>
                    <p class="sm-maint-banner-subtext">${CONFIG.subMessage}</p>
                    <div class="sm-maint-banner-actions">
                        <a href="${CONFIG.driveUrl}" target="_blank" rel="noopener noreferrer" class="sm-maint-drive-btn">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                                <polyline points="14 2 14 8 20 8"></polyline>
                                <line x1="12" y1="18" x2="12" y2="12"></line>
                                <polyline points="9 15 12 12 15 15"></polyline>
                            </svg>
                            <span>${CONFIG.ctaLabel}</span>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                                <polyline points="15 3 21 3 21 9"></polyline>
                                <line x1="10" y1="14" x2="21" y2="3"></line>
                            </svg>
                        </a>
                    </div>
                </section>
            </div>
        `;
    };

    window.injectMaintenanceBanner = function (container, options) {
        if (!CONFIG.enabled || !container) return;
        if (container.querySelector(':scope > .sm-maint-overlay')) return;
        container.insertAdjacentHTML('afterbegin', window.getMaintenanceBannerHtml(options));
    };

    function removeMaintenanceElements() {
        document.querySelectorAll('.sm-maint-tag, .sm-maint-overlay, [data-sm-maintenance-banner]').forEach((el) => el.remove());
    }

    function mountDeclaredBanners() {
        if (!CONFIG.enabled) {
            removeMaintenanceElements();
            return;
        }
        document.querySelectorAll('[data-sm-maintenance-banner]').forEach((el) => {
            if (el.querySelector('.sm-maint-overlay')) return;
            const badgeText = el.getAttribute('data-sm-badge') || undefined;
            const title = el.getAttribute('data-sm-title') || undefined;
            const compact = el.hasAttribute('data-sm-compact');
            const fixed = el.hasAttribute('data-sm-fixed');
            const section = el.hasAttribute('data-sm-section');
            el.innerHTML = window.getMaintenanceBannerHtml({ badgeText, title, compact, fixed, section });
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', mountDeclaredBanners);
    } else {
        mountDeclaredBanners();
    }
})();
