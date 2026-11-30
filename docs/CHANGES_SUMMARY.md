# SKiL MATRiX Notes Hub — Full Summary of Changes (`new-feat`)

**Branch:** `new-feat`  
**Base Pre-Phase-10 Commit:** `507db8239381c37d5c1814df91beeef0296bf261` (`507db82`)  
**Date:** 2026-11-29  

---

## 1. Executive Summary

* **Kept & Completed (Phases 6–9 + Bug Fixes):**
  * Normalized per-college **Streams & Branches** hierarchy, **Admin Panel** management UI, and **Notes Hub** stream-first navigation.
  * Fixed **Super Admin** role verification (`requireSuperAdmin`) to work without a `(default)` Firestore database.
  * Added automatic seeding of default stream/branch blueprints (`B.Tech`, `M.Tech`, `MBA`) on **Copy Global Template** when `global_stream_templates` is empty.
  * Fixed **CDGI / DAVV** college name & logo mismatch and deduplicated college cards.
  * Optimized **Admin Panel** & **Dashboard top bar** for mobile (`<= 480px`), tablet (`<= 960px`), and split-screen viewports (`@container ap` + `@media (min-width: 769px) and (max-width: 1180px)`) with a slim `4px` horizontal tab scrollbar and zero changes to full desktop view.
  * Preserved **3-provider storage failover** (`supabase_primary → cloudflare_r2 → supabase_2`).
  * Reorganized repository folders (`tests/`, `docs/`, `scripts/data/`, `scripts/archive/`), cleaned `dist/`, updated `scripts/build.js`, and fixed `.gitignore`.
* **Selectively Reverted (Phase 10):**
  * Restored `/api/create-order` and `/api/verify-payment` in `server/server.js` to `507db82` so existing Razorpay + coupon checkouts work with your current Production Supabase database without requiring a Phase 10 SQL migration.
  * Archived Phase 10 SQL, docs, and tests to `archive/phase10/` instead of permanently deleting them.

---

## 2. Detailed Changes by File

### Backend (`server/`)
* **[`server/server.js`](../server/server.js)**
  * Loads both `server/.env` and root `.env`.
  * Initializes Firebase Admin using `server/service-account.json`, `FIREBASE_SERVICE_ACCOUNT_JSON`, or ADC.
  * Updated `requireSuperAdmin` to strictly verify revoked-checked Firebase ID tokens (`getAuth().verifyIdToken(idToken, true)`), falling back to verified custom claims or verified email in `SUPER_ADMIN_EMAILS` (`process.env.SUPER_ADMIN_EMAILS` or `['tanishqagrawal1103@gmail.com', 'skilmatrix3@gmail.com']`) when Firestore returns `5 NOT_FOUND`.
  * Added `/api/academic/*` routes (colleges, streams, branches, global templates, dependencies, validation, `/api/academic/tree`, and `/api/academic/copy-global-template` with `DEFAULT_GLOBAL_BLUEPRINTS` auto-seeding).
  * Normalized `davv-indore` (which carried the CDGI logo image) to **CDGI University** (`../assets/logos/cdgi.png`) and deduplicated colleges in `/api/academic/tree`.
  * **Selective Phase 10 Revert:** Restored `/api/create-order` and `/api/verify-payment` to exact `507db82` implementation; removed `reserveCouponUsage`, `bindCouponReservationOrder`, `consumeCouponReservation`, `releaseCouponReservation`, `/api/release-coupon`, `/api/webhooks/razorpay`, `req.rawBody` capture, `/api/admin/coupon-reconciliation`, and `/api/admin/reconcile-coupon-reservations`.
* **[`server/storage-config.js`](../server/storage-config.js)**
  * Multi-provider Supabase (`SUPABASE_URL`, `SUPABASE_URL_2`) + Cloudflare R2 configuration and cached health checks.

### Frontend (`js/`, `css/` & synced `dist/`)
* **[`js/admin-panel.js`](../js/admin-panel.js)** (synced to `dist/js/admin-panel.js`)
  * Streams & Branches tab UI for per-college stream/branch CRUD, **Copy Global Template**, collapsed **Global Copy-Only Templates** `<details>` section, `.cm-filter` checkbox CSS fix, and empty-state cleanup.
  * **Responsive Mobile, Tablet & Split-Screen Optimization:**
    * Added CSS Container Queries (`container-type: inline-size; container-name: ap;` on `.ap`) + `@media` breakpoints (`<= 960px`, `<= 768px`, `<= 480px`) without altering full desktop (`> 1200px`).
    * Converted `.ap-page-toolbar` into a single horizontal touch-scrollable tab bar on `<= 860px` container / `<= 960px` viewport with a slim `4px` horizontal scrollbar.
    * Added `min-width: 0` on `.ap-item > *`, wrapped `.ap-title` and `.ap-actions`, removed inline `grid-template-columns: 1fr auto` overrides on Referrals/Pricing `.ap-item` cards, and added `.ap-sb-grid`, `.ap-two-col`, `.ap-filter-group`, and `.ap-modal-card` (`width: min(480px, 94vw)`) so cards, filters, and modals never clip.
* **[`css/dashboard.css`](../css/dashboard.css)** (synced to `dist/css/dashboard.css`)
  * Updated `@media (min-width: 769px) and (max-width: 1180px)` so `.top-bar-flex` and `.search-bar` / `.search-bar-expand` shrink cleanly (`min-width: 0; flex: 1 1 auto;`) instead of locking at `430px`, preventing the `+ UPLOAD NOTE` button from clipping on split-screen / tablet viewports (desktop `> 1180px` untouched).
* **[`js/dashboard.js`](../js/dashboard.js)**
  * Dynamic academic tree sync (`/api/academic/tree`), fallback to default `B.Tech` / `M.Tech` / `MBA` streams when a college has no custom DB rows, stream-filtered branch fallback (`getBranchesForContext`), and CDGI/DAVV normalization & deduplication.
* **[`js/notes-hub.js`](../js/notes-hub.js)**
  * Added `streams`, `getStreamsForCollege`, and `getBranchesForContext` to `LocalData`, plus `academicDataUpdated` listener on `BRANCH_STEP` so deep links (`#/notes/medicaps`) upgrade to the Stream step once data loads.
* **[`js/codetantra.js`](../js/codetantra.js)** (synced to `dist/js/codetantra.js`)
  * Preserved frontend checkout UX safeguards: Firebase ID token `Authorization` header, double-submit guard (`isCheckoutInProgress`, `setCheckoutBusy`), `AbortController` timeout, `ct_pending_verify` refresh recovery, `modal.ondismiss`, and `payment.failed` inline error feedback.
  * Removed Phase 10 `releaseReservedCoupon()` / `/api/release-coupon` calls.
* **[`js/routing.js`](../js/routing.js), [`js/upload-helper.js`](../js/upload-helper.js), [`js/note-actions.js`](../js/note-actions.js), [`js/profile.js`](../js/profile.js)**
  * Stream routing support, 3-provider storage failover (`supabase_primary → cloudflare_r2 → supabase_2`), and note/profile hardening.

### Database & Security (`database/` & `firestore.rules`)
* **[`database/phase6_academic_schema.sql`](../database/phase6_academic_schema.sql)** — Normalized academic hierarchy, composite FKs, audit logs, and `SECURITY DEFINER` RPCs.
* **[`database/supabase_schema.sql`](../database/supabase_schema.sql)** — Base schema updates.
* **[`firestore.rules`](../firestore.rules)** — Hardened Firestore rules.

### Repository Organization, Build & Git Ignore
* **`tests/`** — Moved active test suites out of `scratch/`:
  * [`tests/checkout_tests.js`](../tests/checkout_tests.js) (updated for restored pre-Phase-10 payment flow)
  * [`tests/security_review_tests.js`](../tests/security_review_tests.js)
  * [`tests/phase89_tests.js`](../tests/phase89_tests.js)
  * [`tests/backend_integration_tests.js`](../tests/backend_integration_tests.js)
  * [`tests/storage_failover_tests.js`](../tests/storage_failover_tests.js)
  * `tests/firestore_emulator_tests.js`, `tests/phase67_tests.js`
* **`archive/phase10/`** — Preserved Phase 10 artifacts without deleting them:
  * `archive/phase10/database/phase10_payment_integrity.sql`
  * `archive/phase10/database/preflight_staging_checks.sql`
  * `archive/phase10/docs/phase10_staging_migration_runbook.md`
  * `archive/phase10/docs/phase10_staging_preflight.sql`
  * `archive/phase10/tests/pg_integration_tests.sql`
  * `archive/phase10/tests/checkout_tests.js`
* **`docs/` & `scripts/`**
  * Moved `uptime_setup_guide.md`, `reverted_commit_log.txt`, and `root_preview_image.png` into `docs/`.
  * Moved legacy cleanup/temp scripts into `scripts/archive/` and data scripts into `scripts/data/`.
  * Cleaned misplaced internal files from `dist/` and updated [`scripts/build.js`](../scripts/build.js) to exclude `tests/**`, `docs/**`, `archive/**`, `database/**`, `scratch/**`, `*.log`, `*.cjs`, and `*.mjs`.
* **[`.gitignore`](../.gitignore)**
  * Rewritten in clean UTF-8 (fixed trailing corrupted `.agent/` bytes and missing newline before `local-env.js`).
  * Ignores `.env`, `.env*` (except `!.env.project`, `!.env.vault`), `local-env.js`, `service-account.json`, `**/service-account.json`, `*.log`, `log.txt`, `firestore-debug.log`, `server/r2_usage.json`, `node_modules/`, `.agent/`, `.firebase/`, `.netlify/`.

---

## 3. Verification Results (After Final Edits)

* `node --check server/server.js` → **PASS**
* `tests/checkout_tests.js` → **11 PASS, 0 FAIL**
* `tests/phase89_tests.js` → **24 PASS, 0 FAIL**
* `tests/security_review_tests.js` → **61 PASS, 0 FAIL, 0 ADVISORY**
* `tests/backend_integration_tests.js` → **17 PASS, 0 FAIL**
* `tests/storage_failover_tests.js` → **12 PASS, 0 FAIL**
* **Total:** **125 PASS, 0 FAIL**

---

## 4. Remaining Items & Next Steps

1. **Partner Testing via ngrok:**
   * Live tunnel: `https://untainted-recoup-hardness.ngrok-free.dev` → `http://localhost:3000`.
   * Restart `node server.js` if it was started before the Phase 10 revert.
   * For Google Sign-In on ngrok, add `untainted-recoup-hardness.ngrok-free.dev` under **Firebase Console → Authentication → Settings → Authorized domains** (and use `tanishqagrawal1103@gmail.com` or `skilmatrix3@gmail.com` for Admin login, or add your partner's email to the allowlist).
2. **Rotate Exposed Firebase Key:**
   * Revoke key `3759c3390d14afb262ecb6c62ef3fbb1d2bb6704` in Firebase Console and replace `server/service-account.json`.
3. **Production Build & Commit:**
   * Run `npm run build` (`node scripts/build.js`) to regenerate a clean `dist/` before deploying.
   * Review `git status` / GitHub Desktop (confirming `.env`, `server/.env`, and `server/service-account.json` are ignored) and commit `new-feat`.
4. **Open Security Item (`user_plans`):**
   * `user_plans` in Supabase reportedly has RLS disabled while retaining a `SELECT` policy with `qual = true` — review/harden separately.
