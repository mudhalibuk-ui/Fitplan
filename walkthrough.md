# FitPlan Somalia — Technical Audit Walkthrough & Security Summary

# Security Summary

1. **QR Pass & Order Ownership Tokens (`server.ts`, `src/App.tsx`, `src/components/AiCheckinPortal.tsx`, `public/assets/aistudio/gemini-code-1796374329003_5455ff16.html`)**
   - Pass codes upgraded from 8-character predictable strings to 12-character CSPRNG pass codes (`FP-...`) paired with separate 24-byte `base64url` `passToken` secrets stored SHA-256 hashed and AES-256-GCM wrapped in settings.
   - Public `GET /api/checkin/:code` without a valid `passToken` returns only minimal non-PII status (`requiresToken: true`, `planLabel`, `remainingDays`, `isExpired`). Private `profile`, `progress`, `history`, `customerName`, and `orderReferenceId` require a valid `x-pass-token` / `?t=` token or proof verification via `POST /api/checkin/:code/unlock`.
   - `POST /api/checkin/:code/recalibrate`, `POST /api/passes/sync-progress`, and `POST /api/passes/attach-profile` reject unauthenticated writes with `401`.
   - Payment orders issue an unpredictable `orderToken` (`x-order-token` / `?ot=`), mask customer phone numbers (`maskPhone()`), omit `pass` and `senderPhone` from unauthorized `GET /api/payments/status/:referenceId` responses, and preserve original order tokens on duplicate submissions within the 2-minute idempotency window.

2. **Rate Limiting, Brute-Force Protection & Cache Hygiene (`server.ts`, `vite.config.ts`)**
   - Added security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Content-Security-Policy: frame-ancestors 'self'`, `Permissions-Policy`) and `Cache-Control: no-store, no-cache, must-revalidate, private` on `/api/*` routes.
   - Added sliding-window IP rate limiters on plan generation, payment submit/status/verify, pass writes/sync, check-in reads/unlock/recalibrate, and admin setup/login, plus a 5-failure / 15-minute IP lockout (`429`) on `/api/admin/login`.
   - Removed the Workbox `/api/checkin/.*` runtime cache rule in `vite.config.ts` so personal pass and check-in API responses are never written to shared PWA `CacheStorage`.

3. **Clinical Age Safety, Somali Nutrition Integrity & Deterministic AI Bounds (`src/lib/fitplanClinical.ts`, `server.ts`, `public/assets/aistudio/gemini-code-1796374329003_5455ff16.html`)**
   - Replaced adult birth-year guesses with mandatory complete Date of Birth (`Maalin / Bil / Sano`) validating real calendar dates and rejecting anyone under 18 across onboarding, payment submission, pass profile attachment, and `/api/generate-plan`.
   - Protected pregnancy and breastfeeding profiles from calorie deficits, added clinical screening disclaimers, and enforced barrier-safe exercise filtering (`heart_condition`, `back_pain`, `knee_pain`, pregnancy/postpartum).
   - Replaced arbitrary percentage meal splits with ingredient-summed calculations across 14 Somali staple food groups plus cooking oil and light tomato-onion sauce, clearly tagging raw/cooked states, oil assumptions, fiber, and reference sources (`USDA FDC`, `FAO-INFOODS` / calculated recipes).
   - Corrected the SQL duplicate-check literal in `POST /api/payments/manual/submit` (`external_tx_id <> ''`), hardened multi-device progress merging (`sync-progress` and `mergeDayTrackers`), and labeled the 2-image exercise modal honestly (`Tilmaam 2-Sawir ah`).

---

## PoC Verification

- **Automated Unit & HTTP Integration Suite (`npx tsx --test tests/fitplan.test.ts`)**: `11/11` tests passed across 4 suites:
  - Adult 18+ DOB calendar & exact-birthday validation + minor rejection.
  - Pregnancy, lactation, and heart-condition clinical guardrails.
  - Ingredient-summed macro consistency across 14 Somali food groups and 7 recipes.
  - Exercise safety filtering for plural/inflected unsafe movements and deterministic AI target calorie enforcement.
  - Express security headers, `no-store` API caching, admin 5-failure `429` lockout, minor payment/AI rejection, manual order-to-pass lifecycle, duplicate pending protection, `409` duplicate `externalTxId` conflict, `401` on unauthenticated `sync-progress`/`recalibrate`, phone-last-4 unlock, non-clobbering progress merge, and recalibration fallback.
- **Inline Script Syntax Check**: Verified all 3 inline `<script>` blocks in `public/assets/aistudio/gemini-code-1796374329003_5455ff16.html` parse with zero JavaScript syntax errors.
- **Production Build & TypeScript Check (`npm run build`, `compile_applet`, `lint_applet`)**: Succeeded cleanly (`tsc --noEmit` 0 errors; `dist/sw.js` confirmed free of `/api/checkin` and `fitplan-checkin-cache`).
- **Live Server HTTP Verification (`http://127.0.0.1:3000`)**: Confirmed `200 OK` on `/api/public/payment-config`, `404` on `/api/checkin/NONEXISTENT`, and `Cache-Control: no-store, no-cache, must-revalidate, private` plus security headers on live responses.
