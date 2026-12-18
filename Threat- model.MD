# Threat model — xaujournal

**Scope and method:** static review of current public app, admin dashboard, API, rules, broker, payments, cron, and deployment files at `440ef85` (2026-09-28). Graphify `c9375776` was used only to navigate; all claims below point to current source. `[Certain]` is directly code-backed, `[Likely]` is a strong inference, and `[Guessing]` needs live verification.

## Assets and adversaries

Assets are trader identity and sessions, trade/journal data and screenshots, broker login/password, API keys, subscription/payment state, admin authority, audit records, service credentials, and availability. Adversaries include an unauthenticated internet caller, a malicious or compromised regular account, a stolen user/admin token, same-origin script or browser extension, a fraudulent webhook sender, a malicious insider, and a compromised dependency or service account.

## Trust boundaries

1. Public/admin browser → Firebase Auth: identity and session issuance (`src/features/auth/hooks/useAuthSession.js`, `admin-dashboard/src/auth/AuthContext.tsx`).
2. Browser → Firestore/Storage: per-user data is directly accessed under rules; the browser is untrusted (`src/data/repositories/`, `firestore.rules`, `storage.rules`).
3. Browser/API key/cron → Vercel API: ID tokens, key hashes, or cron secret must be verified independently (`api/_auth.ts`, `api/_tradeService.ts`, `api/_security.ts`).
4. Admin browser → admin API → Admin SDK: server identity checks and audited privileged writes (`admin-dashboard/src/data/api/client.ts`, `api/_admin.ts`).
5. API → MetaApi/PayPal/Resend/KV/Firebase: external responses, webhook events, and cache entries are lower-trust inputs (`api/_metaapi-broker.js`, `api/_paypal.ts`, `api/_resend.js`).

## Prioritized abuse cases

| Priority | Attack path | Impact and current control | Required treatment |
|---|---|---|---|
| High | [Certain] A suspended paid user continues to send API-key trades while `resolveKey` uses cached paid entitlement without disabled-state check (`api/_tradeService.ts:15-48`). | Unauthorized trade writes for at least the cache window, potentially longer if key mapping survives. | Shared account-status predicate, suspension/deletion invalidation, regression test. |
| High | [Certain] A stolen ordinary ID token is accepted by the default `verifyIdToken(token)` path until expiry, even after revocation (`api/_auth.ts:32,79-80`). | Continued private API access. Admin has stronger revocation/live-user checks (`api/_admin.ts:345-400`). | Revocation-aware verification for sensitive routes and disabled-state checks. |
| High | [Certain] An owner can directly create `users/{uid}` without `requiresEmailVerification` (`firestore.rules:57-58`), and a missing marker passes the privileged email gate (`api/_auth.ts:59-70`). | An unverified new account with paid entitlement can reach broker/API-key features through the legacy exemption. | Reserve profile creation for the server or make the new-account verification state unforgeable; test the complete path. |
| Medium | [Certain] An expired Pro user can satisfy Storage's plan-string check if the profile still says `pro` or `grace` (`storage.rules:4-15`). | Screenshot upload despite lapsed entitlement. | Evaluate expiry/grace timestamps in rules or move uploads behind a server decision. |
| High | [Certain] A stolen single-admin account with a recent session receives all admin permissions; MFA is not required in API admission (`api/_admin.ts:345-400`). | Broad user, billing, and configuration changes. | Enforce MFA and action-scoped roles; alert on unusual reads/mutations. |
| High | [Likely] Same-origin script or a malicious extension can read session broker secrets (`src/lib/brokerCredentials.js:14-16,64-80`). | Broker account compromise. | Reduce script injection paths, tighten public CSP, minimize password lifetime, favor per-sync prompt for high-value accounts. |
| Medium | [Certain] Payment webhook caller supplies event data before provider verification (`api/[...route].ts:879-900`); verification is present. | If verification or ordering regresses, paid status can be forged or stale. | Keep provider verification, idempotency, ownership, and event-order tests. |
| Medium | [Certain] Direct Firestore client access means permissive rules would bypass UI restrictions (`firestore.rules:4-14`). | Cross-user data or privilege modification. | Rules emulator tests, reviewed deploy, post-deploy rules check. |
| Medium | [Likely] Failure to remove a temporary MetaApi account after an exceptional path may retain broker credentials at provider (`api/_metaapi-broker.js:193-317`). | Longer-lived provider-side exposure and cost. | Test all `finally` paths and monitor orphan account count. |
| Medium | [Likely] A large untrusted PayPal webhook body is read as text before an application size check (`api/[...route].ts:879-885`). | Request memory and verification budget may be exhausted. | Set an ingress/body limit and test oversized requests. |

## Assumptions and residual risk

[Guessing] Production uses the rules, headers, secrets, MFA settings, and webhook IDs represented by this repository; these were not inspected live. [Certain] The admin dashboard is a separate Vite deployment and uses the API for privileged data (`docs/ARCHITECTURE.md`, `admin-dashboard/src/data/api/client.ts`). The public site's CSP allows inline scripts (`vercel.json:92`), which weakens containment if an injection appears. No static review can establish cloud IAM, actual alert delivery, or absence of unknown vulnerabilities.
