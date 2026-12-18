# Security checklist — xaujournal

[Certain] Remediation report updated 2026-09-30 against baseline `440ef85`. Checked repairs below are implemented and verified locally, not deployed or verified in production. Graphify was checked first; its `c9375776` snapshot was used for navigation, with current source used as evidence. Existing Graphify changes were preserved.

## Repair gates

| Status | Gate | Evidence and limits |
|---|---|---|
| [x] | Shared API token verification checks revocation and disabled/deleted users. | [Certain] `api/_auth.ts` uses Firebase revocation checking; negative auth regressions pass. |
| [x] | API-key sync rechecks authoritative key, Auth user, profile and entitlement on every request. | [Certain] `api/_tradeService.ts` rejects suspended/deleting users, revoked keys, expired entitlement and required-but-unverified email; positive caches cannot authorize requests. Regression tests cover changes after earlier success. |
| [x] | New client-created profiles must carry `requiresEmailVerification: true`; clients cannot clear it. | [Certain] `firestore.rules` enforces creation and update boundaries; emulator tests pass. `src/Login.jsx` initializes through the API before writing profile details. Existing legacy profiles remain compatible; historical marker-free profiles were not migrated. |
| [x] | Screenshot upload entitlement observes expiry and grace. | [Certain] `storage.rules` accepts supported ISO UTC/native timestamps, future grace and lifetime Pro; rejects expired, malformed, free, disabled and deleting profiles. Emulator tests retain owner, image-type and size constraints and owner deletion after expiry. |
| [ ] | Admin MFA enforced server-side. | [Certain] Explicitly deferred by the user: “Leave MFA pending; fix the other issues.” No new MFA sign-in requirement introduced. |
| [ ] | Admin permission model and production role assignment meet least privilege. | [Certain] Current single-admin admission remains; production role/IAM review is pending. |
| [x] | Existing admin API actor/live-account checks, rate limiting and sensitive-action auditing retained. | [Certain] `api/_admin.ts`; API regression suite passes and admin build passes. This does not verify production audit delivery/retention. |
| [x] | Browser writes to admin-only collections remain denied by source rules. | [Certain] `firestore.rules`; deployed policy remains a separate release gate. |
| [x] | Current broker credentials stay out of persistent account payloads and localStorage. | [Certain] `src/lib/brokerCredentials.js` strips passwords defensively. Existing temporary provider-account cleanup remains in place. |
| [x] | Broker session secrets clear on sign-out, account switch, cross-tab sign-out and cleanup failure; late operations cannot restore them. | [Certain] Credential epochs, Auth listeners and storage events implemented in credential/session/broker hooks; regression tests pass. Generic storage errors avoid leaking parsed secret content. |
| [ ] | Real multi-tab/browser session termination, provider cleanup and production logs verified. | [Certain] Local lifecycle regressions pass; live provider cleanup and deployed log inspection were not performed. |
| [x] | Existing PayPal signature verification retained. | [Certain] Provider verification remains before webhook mutation; API tests pass. |
| [x] | Duplicate, reordered and concurrent PayPal reconciliation cannot replay local entitlement grants. | [Certain] `api/_paypalSubscriptions.ts` uses reconciliation versions, terminal payment records and subscription/sale ordering; regression fixtures cover refunds/reversals, duplicate sale events, replacement subscriptions and stale concurrent responses. |
| [ ] | PayPal production delivery/retry and canonical reconciliation verified. | [Certain] Fixture evidence does not establish live provider behavior. |
| [x] | Application API bodies are capped at 1 MiB before complete application ingestion. | [Certain] `api/_bodyLimit.ts` counts streamed bytes, rejects oversized declarations and cancels overflow, including understated/missing Content-Length. Platform-side buffering is outside this middleware. |
| [x] | Existing cron shared authentication guards retained. | [Certain] API regressions pass; scheduled production outcomes remain pending. |
| [x] | Enforced public script CSP no longer allows unsafe inline scripts. | [Certain] `vercel.json` updated; built public pages `/`, `/login`, `/pricing` rendered in Chrome with no observed page errors/CSP violations. Inline styles remain supported. |
| [ ] | Authenticated third-party widgets and real OAuth flows verified under deployed CSP. | [Certain] No real authenticated browser/provider flow was exercised. |
| [x] | Root and admin dependency audits report zero known vulnerabilities. | [Certain] Full audits, including development dependencies, report zero at verification time; advisory databases can change. |
| [ ] | Git-history secret scan clean and historical exposure reconciled. | [Certain] Gitleaks found 58 matches, mostly generated-cache/test/rule matches, including two historical JWT occurrences in `api/_metaapi-broker.js`. The JWT expiry is 2026-08-21T21:49:24Z; provider revocation/rotation is unverified. Current broker source has no corresponding JWT literal. No history rewrite or credential rotation performed. |
| [ ] | Production Auth settings, deployed rules, IAM, Vercel variables/headers, webhook configuration, cron, retention and alerts match release. | [Certain] No deployment or production configuration mutation/verification was performed. |

## Changes and verification report

[Certain] Authentication now uses revocation-aware token verification and fresh API-key authorization. The additional Firebase Auth/Firestore reads trade latency and service calls for prompt suspension/revocation enforcement. Dependency failures deny API-key authorization.

[Certain] Signup initializes the server-owned profile before browser profile writes, allowing frontend rollout before the tighter Firestore creation rule. Storage authorization now evaluates expiry/grace instead of the plan label alone. Legacy marker-free users are intentionally not blanket-locked out.

[Certain] Broker credential cleanup now covers automatic Auth transitions, other-tab sign-out, cleanup errors and late asynchronous connect/sync completions. PayPal reconciliation prevents stale in-flight writes and replayed grants while retaining retry behavior when canonical provider state has not caught up.

[Certain] Request middleware adds a tested 1 MiB stream limit. Script CSP removes `unsafe-inline`. Root dependency updates and scoped transitive overrides resolve the reported runtime/tooling advisories; Hono resolves to 4.13.10, Vercel CLI to 54.21.1 and Vitest to 4.1.11. A final audit refresh additionally required compatible brace-expansion updates and a scoped Moment 2.31.0 override for the MetaApi SDK family. SDK import and broker timestamp parsing/formatting smoke checks pass. Admin dependency files were unchanged.

[Certain] CI now runs API and broker/session security regressions plus Firebase Firestore/Storage emulator tests using Java 21 and Firebase CLI 15.28.2. The existing Git-history secret scan remains enabled and its unresolved findings have not been suppressed.

| Verification | Result |
|---|---|
| Full root Vitest suite | 70 files, 754 tests passed after the final signup and dependency changes. |
| Final signup regression tests | 2 tests passed for email/Google initialization before profile writes; included in the full suite. |
| Firestore and Storage emulators | 13 tests passed. |
| Root TypeScript check | Passed. |
| Root lint | Passed with one existing unused eslint-disable warning in `src/__tests__/marketData.test.js:80`. |
| Root and admin production builds | Passed; admin bundle-size warning remains. Final root rebuild also passed after all dependency changes. |
| Root/admin full dependency audits | Zero known vulnerabilities at verification time. |
| Vercel tooling compatibility smoke | CLI version and builder imports passed; no deployment exercised. |
| Chrome production-bundle smoke | Public pages rendered without observed page errors or CSP violations. Authenticated dashboard/provider behavior remains unverified. |
| Independent source patch review | No concrete bypass or regression identified in reviewed security changes. Final signup ordering separately covered by regression tests. |
| History secret scan | Not clean: 58 matches require triage/exposure reconciliation. |

## Release sequence and outstanding work

1. Deploy the API/frontend changes, then the Firestore and Storage rules. Verify signup with the new frontend; stale cached clients may need refresh after rule tightening.
2. Exercise real email/Google signup, revoked/suspended access, paid/free/expired uploads, admin admission, broker sign-out/cleanup and authenticated widgets in the target environment.
3. Verify PayPal retry/reconciliation using the target provider environment and monitor rejects after the body-limit rollout.
4. Reconcile historical JWT exposure and remaining scanner matches; confirm provider revocation/rotation and minimum IAM. Do not treat token expiry as proof that exposure response is complete.
5. Keep MFA pending until a supported challenge/recovery design is chosen. Verify deployed headers/rules, cron and audit/alert delivery before marking production gates complete.

[Certain] This report records local source repairs and their evidence. Unchecked release gates remain open; it is not a claim that production is fully secured.


