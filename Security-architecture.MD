# Security architecture — xaujournal

**Snapshot:** repository commit `440ef85`, 2026-09-28. `[Certain]` means verified in current source; `[Likely]` is inferred from code; `[Guessing]` requires deployed-state verification. The Graphify report was used for navigation after confirming its older `c9375776` snapshot.

```mermaid
flowchart LR
  P[Public React app] --> FA[Firebase Auth]
  P -->|rules-bound user data| FS[Firestore + Storage]
  P -->|ID token, transient broker password| API[Vercel Hono API]
  A[Separate admin React app] -->|ID token| API
  API -->|Admin SDK| FS
  API --> KV[Vercel KV]
  API --> MA[MetaApi]
  API --> PP[PayPal]
  PP -->|verified webhook| API
  CR[Vercel cron] -->|cron secret| API
  EA[MT5 / TradingView] -->|API key| API
```

## Runtime and authority

[Certain] The public React/Vite app uses Firebase Auth and direct Firestore repositories (`src/features/auth/hooks/useAuthSession.js`, `src/data/repositories/`). The per-user Firestore and Storage rules are its data authorization boundary (`firestore.rules:4-14`, `storage.rules:4-15`). Firebase Admin SDK operations in the Vercel API bypass those browser rules and must enforce their own authorization (`api/_auth.ts`, `api/_admin.ts`).

[Certain] The admin dashboard is a separate React/Vite application. Its browser admission checks exact UID/email, verified email, and `admin` claim (`admin-dashboard/src/auth/adminAdmission.ts:22-46`), while every admin API request repeats identity checks using revoked-token verification and a live Firebase user (`api/_admin.ts:345-400`). Admin requests use rate limits, no-store responses, validated mutation fields/reasons, and audit records (`api/_admin.ts:14,226-233,405-436,592-603`). Direct browser access to payments, settings, coupons, and audit logs is denied by Firestore rules (`firestore.rules:341-347`). MFA is not a server-enforced admission condition.

[Certain] Public API routes include broker connect/sync, API-key issuance and trade webhook, PayPal subscription lifecycle/webhook, contact, and cron (`api/[...route].ts:242-1222`). ID token auth lives in `api/_auth.ts`; API-key lookup and cached entitlement in `api/_tradeService.ts`; cron authentication in `api/_security.ts`; PayPal signature confirmation in `api/_paypal.ts`. Ordinary token verification does not currently request revocation checking (`api/_auth.ts:32`). The API-key entitlement lookup currently omits disabled-state checks (`api/_tradeService.ts:15-48`).

[Certain] Broker passwords are client-held in per-user `sessionStorage` and sent to the API for user-initiated sync (`src/lib/brokerCredentials.js:64-106`, `src/hooks/useBrokerAccounts.js:214-275`). The API uses MetaApi and calls `account.remove()` during cleanup (`api/_metaapi-broker.js:193-317`). Trade and non-secret broker metadata are persisted. [Likely] The credential remains exposed to scripts running in the same origin for the lifetime of the session.

[Certain] PayPal webhooks are checked through PayPal's verification endpoint before processing (`api/_paypal.ts:153-176`, `api/[...route].ts:879-900`). Cron routes pass through `assertCron` (`api/[...route].ts:1011-1017`). Both public and admin Vercel configurations set browser security headers (`vercel.json:33-96`, `admin-dashboard/vercel.json:12-55`). The public enforced CSP permits inline scripts (`vercel.json:92`).

## Deployment and data-flow controls

| Boundary | Source of authority | Required operational evidence |
|---|---|---|
| User identity | Firebase Auth token + current account state | Auth policy, revocation behavior, disabled-user test |
| User documents/uploads | Deployed Firestore/Storage rules | Rules hash/project match and emulator/live negative tests |
| Admin authority | Admin API checks + service account | MFA policy, IAM grants, audit retention, alert delivery |
| Billing | PayPal API and verified webhook | Webhook ID/environment, event replay, reconciliation |
| Broker sync | User secret + MetaApi request lifecycle | Provider account cleanup, no secret logs, rotation procedure |
| Schedules | Vercel cron + `CRON_SECRET` | Production variable presence, job outcomes, alerting |

[Guessing] The live deployments use the same commit and configuration. Verify project linkage, deployed rules, environment scopes, service-account IAM, and headers before treating this diagram as production truth. `firebase.json` declares Firestore, Storage, and Hosting; no active `functions/` directory exists in this checkout.
