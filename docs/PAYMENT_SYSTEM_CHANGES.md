# Payment & Subscription System — Simple Summary of Changes

This document explains in plain language everything that was fixed and upgraded in the payment, coupon, and subscription system, plus the exact next steps to finish going live.

---

## 1. What Was Fixed

### A. Real Queued Subscription System (No Lost Days, No Loopholes)
Previously, the database only stored a single `plan_id` and `plan_expiry` per user, which caused two problems:
1. Renewing early overwrote remaining days.
2. There was no way to pause/queue `Coding Arena` when someone upgraded to `Scholar Pro`, or queue `Coding Arena` after `Scholar Pro` ends.

Now there is a dedicated **`user_subscriptions`** table in Cloudflare D1 (`skilmatrix-main-db`) that tracks active and queued plans cleanly:
- **Exact durations:** `1 month = 30 days`, `6 months = 180 days` (calculated in UTC).
- **Same-plan renewal:** Stacks directly onto your remaining days.
  - Example: `Coding Arena` (30 days left) + `Coding Arena 1mo` = **60 days** total.
- **Upgrade (`Coding Arena` → `Scholar Pro`):** `Scholar Pro` starts **immediately**, and your unused `Coding Arena` days are **paused and queued** to start automatically after `Pro` ends.
  - Zero paid days are ever lost.
- **Downgrade (`Scholar Pro` → `Coding Arena`):** `Scholar Pro` keeps running until its end date, and the newly bought `Coding Arena` plan is **queued** to start right after `Pro` ends.
  - Closes the loophole where buying cheap `Coding Arena` could extend `Scholar Pro`.
- **Automatic switching:** When `Pro` expires, `/api/user-plan` automatically promotes the queued `Coding Arena` plan to `active` and syncs `users.plan_id` / `users.plan_expiry`.
- **Existing users (like Arinjay Rao):** Automatically carried over from `users.plan_id` + `users.plan_expiry` with **zero lost days**.

### B. Works for ALL Activation Methods & Coupons
The exact same queue logic now runs across:
- **Razorpay payments** (`POST /api/verify-payment`)
- **Razorpay webhook fallback** (`POST /api/razorpay-webhook`)
- **Custom discount coupons** (1%–99% OFF via Razorpay)
- **100% OFF free coupons & promos** (direct activation in `POST /api/create-order`)
- **Referrals** (15 referrals → 30 days `Pro`)
- **Coding Arena monthly leaderboard rewards** (30 days `Pro`)
- **Coding Arena XP redemptions** (`Pro` vouchers)

### C. Security, Reliability & Bug Fixes
1. **Razorpay Webhook added (`POST /api/razorpay-webhook`):**
   - If a user closes their tab or loses internet after paying, Razorpay notifies the server directly and activates the plan automatically.
   - Attached `notes: { uid, planId, couponCode }` to every Razorpay order so the webhook knows who paid and which plan/coupon was used.
2. **Duplicate payment protection (Idempotency):**
   - Replaying the same Razorpay payment ID will never log a duplicate transaction, extend expiry twice, or double-count a coupon use.
3. **Safer coupon usage counter:**
   - Coupon `uses` increments are now queued sequentially with a fresh config reload so simultaneous checkouts do not overwrite each other's counts.
4. **Authenticated `/api/use-feature`:**
   - Now requires a valid Firebase login token (so users cannot fake another user's `uid` to drain their AI quota).
   - Updated `js/dashboard.js` to send the auth token and fixed the local port mismatch (`http://localhost:3000` → `http://localhost:3005`).
5. **Fixed Coding Arena lock bug (Arinjay Rao issue):**
   - Normalized all plan IDs to canonical `'pro'` or `'coding_arena'` (no more `'pro_1mo'` / `'pro_6mo'` / `'premium_scholar'` mismatches).
   - Updated `checkCaIsPremium()` in `js/coding-arena.js` to recognize legacy plan names and automatically re-render the **Company Problems** tab once the user's plan finishes loading.
6. **Queued plan UI in Subscription Timeline:**
   - `js/dashboard.js` now displays an **`UP NEXT · QUEUED AUTOMATICALLY`** card under the active plan showing the queued tier, start date, end date, and exact queued days.

---

## 2. Files Changed
- `database/user_subscriptions.sql` *(new migration)*
- `database/main_platform_d1.sql` *(updated schema)*
- `cloudflare/main-api-worker.js` *(whitelisted table, auto-promotion on `/api/user-plan`, referral queue)*
- `cloudflare/coding-arena-worker.js` *(canonical `'pro'` plan IDs, monthly reward & XP redemption queue)*
- `server/server.js` *(queue scheduler, exact 30/180-day math, idempotency, webhook, serialized coupon increment, authenticated `/api/use-feature`)*
- `js/coding-arena.js` *(normalized premium check + `user-plan-updated` listener)*
- `js/dashboard.js` *(auth header + port `3005` on `/api/use-feature` + `UP NEXT` queued plan UI)*

---

## 3. What Is Already Done & Live
- [x] Full unit & logic test suite passed (pricing, offers, partial/100% coupons, expired/maxed coupons, all 8 handwritten queue cases, multi-step chains, legacy migration, Coding Arena lock, HMAC signature check).
- [x] D1 migration applied to remote **`skilmatrix-main-db`** (`user_subscriptions` table verified with all 12 columns).
- [x] **`skilmatrix-main-api`** Cloudflare Worker deployed (Version `5d4fb854-c6f8-4429-9aba-619b516a7217`).
- [x] **`skilmatrix-coding-arena`** Cloudflare Worker deployed (Version `1d51e287-4bb9-47fd-be62-110f1dfdeef4`).

*(Note: `skilmatrix-arena-db` does not store user plan tables, so no migration was needed there.)*

---

## 4. Next Steps You Should Do

1. **Add `RAZORPAY_WEBHOOK_SECRET` in Render (and local `server/.env`)**
   - Pick a strong secret string (or copy the one generated by Razorpay in step 2).
   - Add it as an environment variable:
     ```text
     RAZORPAY_WEBHOOK_SECRET=your_webhook_secret_here
     ```

2. **Create the Webhook in Razorpay Dashboard**
   - Go to **Razorpay Dashboard → Settings → Webhooks → Add New Webhook**.
   - **Webhook URL:** `https://skil-matrix-server.onrender.com/api/razorpay-webhook`
   - **Secret:** same value as `RAZORPAY_WEBHOOK_SECRET`.
   - **Active Events:** enable **`payment.captured`** and **`order.paid`**.
   - Save.

3. **Commit & Push Your Changes (Redeploy Backend + Frontend)**
   - Push the updated repo so Render redeploys `server/server.js` and your hosting deploys the updated `js/coding-arena.js` and `js/dashboard.js` (rebuild `dist/` first if your host serves `dist/`).

4. **Quick Live Smoke Test (After Deploy)**
   - Open `/coding-arena` as a paid user (e.g., Arinjay Rao) and verify **Company Problems** unlocks immediately.
   - Test one **100% OFF coupon** on a test account and confirm:
     - Plan activates cleanly.
     - Coupon `uses` increments by 1.
     - If another tier is already active, the **`UP NEXT · QUEUED AUTOMATICALLY`** card appears in `/subscription`.
   - Check Razorpay webhook logs after your next real payment to confirm `200 OK` responses.
