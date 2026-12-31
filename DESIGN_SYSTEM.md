# SKiL MATRiX — Standard Design System Reference

This note keeps our agreed typography, sizing, and color discipline consistent across pages.

## 1. Typography (Standard Site Theme)
- **Display / Editorial Headings:** `'Playfair Display', Georgia, serif`
  - Weight: `600` (headings), `italic 600` for accent word spans
  - Tracking: `-0.015em` (page hero), `-0.01em` (section/card titles)
- **Body & UI Text:** `'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif`
  - Weights: `400` (body), `500` (muted descriptions), `600`–`700` (buttons, prices, UI labels)
- **Eyebrows, Badges, IDs, Timestamps & Meta:** `'JetBrains Mono', monospace`
  - Weight: `500`–`600`
  - Uppercase with `letter-spacing: 0.08em`–`0.22em`

## 2. Standard Type Scale
- **Hero / Main Heading (`h1`/`h2`):** `clamp(1.85rem, 2.9vw, 2.4rem)`, line-height `1.12`
- **Section Heading (`h3`):** `1.22rem`–`1.38rem`
- **Card / Plan Title:** `1.15rem`–`1.32rem` (or `0.84rem` compact tile labels)
- **Body / Subtitle:** `0.82rem`–`0.88rem`, line-height `1.45`–`1.5`
- **Eyebrow / Pill Badge:** `0.62rem`–`0.68rem`, uppercase, mono
- **Tabular Prices:** `1.95rem` (`font-variant-numeric: tabular-nums`)

## 3. Color Rules — Do NOT Override Existing Page Palettes
- **Subscription / Membership (`#sub-root` in `js/dashboard.js`):**
  - Keep existing dynamic plan palettes intact:
    - **Coding Arena Premium (`coding_arena`):** Obsidian `#060504` / Card `#120f0a` / Champagne-Gold `#ebd5a7` (`#d6b87c`)
    - **Premium Scholar (`pro`):** Midnight `#040509` / Card `#0c101b` / Ice-Blue Platinum `#bfdbfe` (`#93c5fd`)
    - **Refer & Earn (`referral`):** Deep Obsidian-Plum `#06040b` / Card `#100b1a` / Imperial Amethyst-Silver `#d8b4fe` (`#a78bfa`)
  - Every plan tile in `.sub-plan-tiles` always shows a subtle hint of its **own** theme color (`--tile-*`) even when another option is selected, and glows into its full palette when `.active`.
- **Editorial / About & Cookie Consent:**
  - Obsidian `#0B0C10` / `#0C0C0F` · Pure Ivory `#F5F1EB` · Champagne-Bronze `#D8B982`
