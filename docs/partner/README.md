# NextCall Partner Program

> **Status:** M00 policy documented; M01 server foundation complete; M02 public partner site complete; M03 application flow complete; M04 admin review complete; M05 partner access and profile complete; M06 partner dashboard complete; M07 referral links and click capture complete; M08 signup attribution complete; M09 checkout and commission complete; M10 commission ledger, holds, and refunds complete; M11 earnings, ledger, CSV, and monthly statements complete; M12 payout requests and allocation complete; M13 admin console complete; M14 fraud, risk, and append-only audit complete; M15 transactional partner email and durable outbox complete; M16 marketing kit and approved-partner asset page complete; M17 QA tooling and launch runbook complete. **Not launched.** All flags are off; external legal, payout, friendly-partner, demo-number, and screenshot gates remain.
> **Branch:** `feature/partner-program-v1`
> **App surface:** public partner site at `/partners`; authenticated application at `/partners/apply`; public referral redirect at `/r/[code]`; approved partner dashboard at `/partner`; approved-partner marketing kit at `/partner/assets`; partner payout settings at `/partner/settings`; partner earnings and closed-month statements at `/partner/earnings` and `/partner/earnings/statements/[period]`; partner payout requests at `/partner/payouts`; admin review at `/admin/partners/applications`; admin partner directory and detail at `/admin/partners` and `/admin/partners/[id]`; admin commission browser at `/admin/partners/commissions`; admin payout queue and detail at `/admin/partners/payouts`; admin audit viewer at `/admin/partners/audit`; admin partner email inbox at `/admin/partners/notifications`; admin program settings at `/admin/partners/settings`; admin read-only launch console at `/admin/partners/launch`; static partner kit at `/partner-assets/`. Terms are still draft.

## Canonical documents

| Document | Purpose |
|---|---|
| [V1-FINAL-SPEC.md](./V1-FINAL-SPEC.md) | Final V1 scope, modules, data model, event map, tests |
| [M00-POLICY.md](./M00-POLICY.md) | Partner program policy v1 |
| [M00-PAYOUT-SOP.md](./M00-PAYOUT-SOP.md) | Manual Payoneer payout SOP and $1 test |
| [M00-LEGAL-CHECKLIST.md](./M00-LEGAL-CHECKLIST.md) | Owner-approved V1 legal/tax decisions, obligations, and operational checks |
| [PARTNER-TERMS-DRAFT.md](./PARTNER-TERMS-DRAFT.md) | Draft partner terms — owner-approved V1 wording, not yet published |
| [M01-FOUNDATION.md](./M01-FOUNDATION.md) | Collections, IDs, money, settings, flags, audit base |
| [M02-PUBLIC-SITE.md](./M02-PUBLIC-SITE.md) | Public `/partners` and `/partners/terms` pages, SEO, access, checks |
| [M03-APPLICATION.md](./M03-APPLICATION.md) | Clerk-authenticated application, validation, duplicates, terms acceptance |
| [M04-ADMIN-REVIEW.md](./M04-ADMIN-REVIEW.md) | Protected admin queue, approve/reject, partner creation, audit |
| [M05-PARTNER-ACCESS.md](./M05-PARTNER-ACCESS.md) | Partner gate, status states, read-only profile, Payoneer email, audit |
| [M06-PARTNER-DASHBOARD.md](./M06-PARTNER-DASHBOARD.md) | Approved-partner overview, referral/earnings metrics, next-payout placeholder |
| [M07-REFERRAL-LINKS.md](./M07-REFERRAL-LINKS.md) | Public `/r/[code]`, signed first-touch cookie, click capture, UTM safety |
| [M08-SIGNUP-ATTRIBUTION.md](./M08-SIGNUP-ATTRIBUTION.md) | Signup attribution, first-touch, 90-day window, existing/self blocks, bonus conflict |
| [M09-CHECKOUT-COMMISSION.md](./M09-CHECKOUT-COMMISSION.md) | Checkout partner identity, subscription link, immutable commission snapshot, fee correction |
| [M10-COMMISSION-LEDGER.md](./M10-COMMISSION-LEDGER.md) | 30-day hold release, refund/chargeback reversal, negative carry-forward |
| [M11-EARNINGS-STATEMENTS.md](./M11-EARNINGS-STATEMENTS.md) | Partner-safe totals, transaction ledger, CSV export, closed UTC monthly statements |
| [M12-PAYOUT-REQUESTS.md](./M12-PAYOUT-REQUESTS.md) | Payout requests, reservation lock, allocation, admin transitions, manual Payoneer reference |
| [M13-ADMIN-CONSOLE.md](./M13-ADMIN-CONSOLE.md) | Admin directory, partner detail, commission browser, CSV exports, editable settings, fail-closed money reads |
| [M14-RISK-AUDIT.md](./M14-RISK-AUDIT.md) | Partner and commission risk states, suspension, manual void, mandatory reasons, bounded append-only audit viewer |
| [M15-EMAILS.md](./M15-EMAILS.md) | Durable partner email outbox, application/payout/statement/terms/tax messages, retries, admin inbox |
| [M16-MARKETING-KIT.md](./M16-MARKETING-KIT.md) | Partner asset kit, approved copy, UTM guide, disclosure, demo and screenshot inputs |
| [M17-QA-LAUNCH.md](./M17-QA-LAUNCH.md) | Test matrix, staging, friendly partners, reconciliation, observability, rollback, go/no-go |

## M00 exit criteria

| # | Criterion | Status |
|---|---|---|
| 1 | Final policy approved: 90-day first-touch, 20%, net formula, $50, 30-day hold | ✅ documented |
| 2 | Paddle payout method set to Payoneer | ⏳ external |
| 3 | Payoneer Pay / Send Payments enabled and confirmed for Bangladesh | ⏳ external |
| 4 | $1 Payoneer payout test completed with evidence | ⏳ external |
| 5 | Legal/tax positions decided by the owner for V1 (see `M00-LEGAL-CHECKLIST.md` §2) | ✅ recorded — no professional sign-off claimed |
| 6 | Partner Terms v1 approved | ⏳ draft |
| 7 | Payout SOP approved | ✅ documented |

**Do not enable `PARTNER_PAYOUTS_ENABLED` until rows 2–6 are cleared.**
**Do not enable `PARTNER_PROGRAM_ENABLED` until the Partner Terms v1 are final.**
The feature flags are off by default and are not changed by this module.

## Module status

| Module | Scope | Status |
|---|---|---|
| M00 | Policy, payout SOP, legal checklist, terms draft | ✅ docs complete; external gates open |
| M01 | Foundation, data model, settings, flags, audit base | ✅ complete |
| M02 | Public partner site | ✅ complete |
| M03 | Application and terms acceptance | ✅ complete |
| M04 | Admin approval and audit | ✅ complete |
| M05 | Partner access and profile | ✅ complete |
| M06 | Partner dashboard | ✅ complete |
| M07 | Referral links and click capture | ✅ complete |
| M08 | Signup attribution | ✅ complete |
| M09 | Checkout and commission | ✅ complete |
| M10 | Commission ledger, holds, and refunds | ✅ complete |
| M11 | Earnings, ledger, CSV, and monthly statements | ✅ complete |
| M12 | Payout requests, allocation, admin decisions, manual Payoneer reference | ✅ complete |
| M13 | Admin directory, partner and commission detail, CSV exports, settings editor | ✅ complete |
| M14 | Risk review, payout holds, suspension, manual void, mandatory reasons, append-only audit | ✅ complete |
| M15 | Transactional email outbox, application/payout/statement/terms/tax messages, admin inbox and retries | ✅ complete |
| M16 | Marketing kit, partner-only asset page, approved copy, UTM guide, disclosure | ✅ complete; demo line and screenshot pack external |
| M17 | QA tooling, admin launch console, smoke test, sandbox and launch runbook | ✅ code complete; launch execution pending |

## Quick verification

```bash
node node_modules/vitest/vitest.mjs run tests/partner-foundation.test.ts tests/partner-application.test.ts tests/partner-review.test.ts tests/partner-profile.test.ts tests/partner-dashboard.test.ts tests/partner-referral.test.ts tests/partner-attribution.test.ts tests/partner-commission.test.ts tests/partner-ledger.test.ts tests/partner-earnings.test.ts tests/partner-payouts.test.ts tests/partner-admin.test.ts tests/partner-risk.test.ts tests/partner-notifications.test.ts tests/partner-marketing.test.ts tests/partner-launch.test.ts
node node_modules/typescript/bin/tsc --noEmit
node node_modules/eslint/bin/eslint.js app/partners app/partner app/r app/admin/partners app/api/partner app/api/admin/partners app/admin/partners/notifications app/api/cron/partner-notifications app/api/cron/partner-statements app/api/business/onboard app/api/webhooks/paddle app/api/checkout/paddle app/api/cron/release-partner-commissions components/partners lib/partner tests/partner-application.test.ts tests/partner-review.test.ts tests/partner-profile.test.ts tests/partner-dashboard.test.ts tests/partner-referral.test.ts tests/partner-attribution.test.ts tests/partner-commission.test.ts tests/partner-ledger.test.ts tests/partner-earnings.test.ts tests/partner-risk.test.ts tests/partner-notifications.test.ts tests/partner-marketing.test.ts tests/partner-launch.test.ts --max-warnings=0
node node_modules/next/dist/bin/next build
```

Read-only smoke test against a deployed origin (no secrets):

```bash
SMOKE_BASE_URL=https://www.getnextcall.com node scripts/partner-smoke.mjs
```

Route checks:

| Flag | Route | Expected |
|---|---|---|
| off | `/partners`, `/partners/terms`, `/partners/apply` | `200` without auth; apply shows opening-soon state |
| on | `/partners/apply` signed out | `307` to `/sign-in?redirect_url=%2Fpartners%2Fapply` |
| on | `/partners/apply` signed in | Application form, or status card if an application exists |
| on | `/r/CODE` valid approved code | `302 /?ref=CODE` plus allowlisted UTM; click row and first-touch cookie |
| any | `/r/CODE` invalid or unknown code | `302 /`; no click and no cookie |
| off | `/r/CODE` valid code | `302 /`; no click and no cookie |
| on | `POST /api/business/onboard` with a valid first-touch cookie | `200`; one active `partner_attribution`; no commission |
| on | `POST /api/business/onboard` with missing/expired/invalid cookie | `200`; no attribution |
| on | `POST /api/business/onboard` for a self or existing customer | `200`; no attribution |
| any | `/partner` signed out | `307` to Clerk sign-in with `/partner` return URL |
| off | `/partner` signed in | Paused state, no partner data |
| on | `/partner` as pending/rejected applicant | Status state with reference and support link |
| on | `/partner` as approved partner | Dashboard with clicks, referrals, earnings, recent activity, and next payout |
| on | `/partner/settings` as non-approved user | Redirect to `/partner` |
| any | `/admin/partners/applications` signed out | `307` to Clerk sign-in, no queue data |
| any | `/admin/partners/applications` as admin | Queue with search, status filter, and counts |
| any | `POST /api/partner/payout-method` signed out | `307`/`401`, no write |
| on | `POST /api/partner/payout-method` as approved partner | `200` and masked audit, or `400` for invalid email |
| any | `POST /api/admin/partners/applications/[id]` signed out | Redirect/`401`, no mutation |
| any | Paddle `subscription.created` / `subscription.activated` | One `partner_subscription` link; no commission |
| any | Paddle `transaction.completed` for a subscription | One deterministic commission; `fee_pending` when the Paddle fee is absent |
| any | Paddle `transaction.updated` with a missing fee | Corrects only the `fee_pending` snapshot; never duplicates |
| any | Paddle `adjustment.created` / `adjustment.updated` approved refund | One `partner_commission_reversal`; proportional or full reversal; replay is a no-op |
| any | `GET /api/cron/release-partner-commissions` with valid `CRON_SECRET` | Releases only known-fee commissions past `available_at`; no-op when the program flag is off; unauthorized returns `401` |
| any | `/partner/earnings` signed out | `307` to Clerk sign-in with `/partner/earnings` return URL |
| off | `/partner/earnings` signed in | Paused state, no earnings |
| on | `/partner/earnings` as pending/rejected applicant | Redirect to `/partner` |
| on | `/partner/earnings` as approved partner | Pending, available, reversed, paid, customer-payment totals plus ledger and closed statements |
| on | `/partner/earnings/statements/YYYY-MM` as approved partner | Closed-month statement; `404` for the current or an unknown month |
| on | `GET /api/partner/earnings/export` as approved partner | `200` CSV with no tax, Paddle fee, or customer PII |
| on | `GET /api/partner/earnings/export?period=YYYY-MM` | Closed-month CSV; `400` for a malformed period and `404` for an open/unknown month |
| any | `GET /api/partner/earnings/export` signed out | `307`/`401`, no CSV |
| off | `/partner/payouts` signed in | Paused state, no payout data |
| on | `/partner/payouts` as approved partner | Payable/reserved balance, request form or open card, and history |
| any | `POST /api/partner/payouts` signed out | `401`, no write |
| off | `POST /api/partner/payouts` signed in | `403`, no write |
| on | `POST /api/partner/payouts` with an unverified method, open request, mixed currency, or amount over payable | `400`/`403`/`409`, no payout |
| on | `POST /api/partner/payouts` with a valid amount | `201`, one `requested` payout plus guard and oldest-first items |
| any | `/admin/partners/payouts` signed out | `307` to Clerk sign-in, no queue data |
| any | `/admin/partners/payouts` as admin | Queue, counts, filters, and safe payout fields |
| any | `POST /api/admin/partners/payouts/[id]` signed out | Remote/`401`, no transition |
| any | `POST /api/admin/partners/payouts/[id]` as admin | Legal transition with mandatory reason/reference, item update, guard release on terminal, and audit |
| any | `POST /api/admin/partners/[id]/payout-method` as admin | Verification timestamp and masked audit only |
| any | `/admin/partners/audit` signed out | `307` to Clerk sign-in, no audit rows |
| any | `/admin/partners/audit` as admin | Newest 500 audit rows, action filter, in-memory search, limit warning |
| any | `/admin/partners/notifications` signed out | `307` to Clerk sign-in, no email rows |
| any | `/admin/partners/notifications` as admin | Counts, newest 200 messages, status filter, masked recipients, failed-only retry controls |
| any | `GET /api/cron/partner-notifications` without the cron secret | `401`; no send and no status change |
| off | `GET /api/cron/partner-notifications` with the cron secret | `200` with a disabled reason; no send |
| any | Application insert succeeds | One `application.received` row; flags off means no provider send |
| any | Approve or reject an application | One decision row after the audit; deterministic event key prevents duplicates |
| any | Request a payout or complete a terminal payout transition | One matching payout row; non-terminal statuses send nothing |
| any | `GET /api/cron/partner-statements` with the cron secret | Queues the previous UTC month once per approved partner with statement rows |
| any | `POST /api/admin/partners/notifications/[id]/retry` for a non-failed row | `409`, no status change and no audit |
| any | Terms broadcast with a reason under 10 characters | `400`, no rows and no audit |
| any | Tax reminder for a verified tax form | `409`, no row and no audit |
| any | `POST /api/admin/partners/[id]/risk` signed out | `401`, no risk change and no audit |
| any | Partner risk action with a reason under 10 characters | `400`, no state change and no audit |
| any | Suspend an approved partner | Status `suspended`; initial and renewal commissions skip; audit row written |
| any | Review an available commission | Status `pending`, release blocked, audit row written |
| any | Void a commission reserved in an open payout | `409`, no change; reject or fail the payout first |
| any | Void an unpaid commission | `reversed` with `Voided` label; original gross/tax/fee snapshot unchanged |
| any | Admin payout approve while partner risk is not clear | `409`; reject and fail remain available |
| any | `/admin/partners` as admin | Searchable directory, global counts, masked destinations, payable summary |
| any | `/admin/partners` when a financial scan is incomplete | Payable summary and per-partner money show `—`; no optimistic zero |
| any | `/admin/partners/[id]` as admin | Profile, payout state, policy snapshot, commissions, and payout history |
| any | `/admin/partners/commissions` as admin | Internal ledger browser with status, fee, and partner filters |
| any | `/admin/partners/settings` as admin | Current defaults, fixed V1 policy, and audited editor |
| any | `POST /api/admin/partners/settings` as admin | `200` with changed fields, or `400` for invalid/unchanged input with no audit |
| any | `GET /api/admin/partners/export` or `/api/admin/partners/commissions/export` when data is partial | `503`, no CSV |
| on | `/partner/assets` signed out | `307` to Clerk sign-in with `/partner/assets` return URL |
| off | `/partner/assets` signed in | Paused state; no referral link or downloads |
| on | `/partner/assets` as non-approved user | Redirect to `/partner` |
| on | `/partner/assets` as approved partner | Referral link, six asset cards, approved captions, UTM guide, disclosure, and demo state |
| any | `/partner-assets/...` | Public static PNG/SVG, no auth, no private data |
| any | `/admin/partners/launch` as admin | Read-only flags, automated checks, live counters, manual gates, launch and rollback order |
| any | `/admin/partners/launch` as non-admin | Redirect to `/dashboard`; no counters or secrets |

The signed-in submit, approve/reject, payout-email, and dashboard smoke tests need the
local Astra database awake. See [M03-APPLICATION.md](./M03-APPLICATION.md),
[M04-ADMIN-REVIEW.md](./M04-ADMIN-REVIEW.md),
[M05-PARTNER-ACCESS.md](./M05-PARTNER-ACCESS.md),
[M06-PARTNER-DASHBOARD.md](./M06-PARTNER-DASHBOARD.md),
[M07-REFERRAL-LINKS.md](./M07-REFERRAL-LINKS.md),
[M08-SIGNUP-ATTRIBUTION.md](./M08-SIGNUP-ATTRIBUTION.md),
[M09-CHECKOUT-COMMISSION.md](./M09-CHECKOUT-COMMISSION.md),
[M10-COMMISSION-LEDGER.md](./M10-COMMISSION-LEDGER.md),
[M11-EARNINGS-STATEMENTS.md](./M11-EARNINGS-STATEMENTS.md),
[M12-PAYOUT-REQUESTS.md](./M12-PAYOUT-REQUESTS.md),
[M13-ADMIN-CONSOLE.md](./M13-ADMIN-CONSOLE.md),
[M14-RISK-AUDIT.md](./M14-RISK-AUDIT.md), [M15-EMAILS.md](./M15-EMAILS.md),
[M16-MARKETING-KIT.md](./M16-MARKETING-KIT.md), and
[M17-QA-LAUNCH.md](./M17-QA-LAUNCH.md) for the full checklists.
Partner email is implemented but disabled until `PARTNER_EMAILS_ENABLED` is turned on. Delivery also requires a configured Resend key and the program flag.

Collection setup (safe to re-run):

```bash
npm run partners:init -- --dry-run
npm run partners:init
npm run partners:init -- --verify
```

An existing collection is never altered. `--verify` is read-only and fails if an allow-list
field is missing; add the field in Astra or recreate the collection while it is empty.

All partner document types share the one physical `partner_program` collection and
are separated by an `entity` field. See
[M01-FOUNDATION.md](./M01-FOUNDATION.md#storage-layout-and-uniqueness).

## Email delivery

M15 adds a durable outbox, not a direct send. Application, payout, statement, terms, and
tax events write a notification document first; `/api/cron/partner-notifications` delivers
it later. `/api/cron/partner-statements` queues the previous UTC month on the 1st. Operators
can inspect and retry failures at `/admin/partners/notifications`. See
[M15-EMAILS.md](./M15-EMAILS.md) for environment variables, the Astra allow-list migration,
cron examples, and the incident runbook.

`PARTNER_PROGRAM_ENABLED`, `PARTNER_PAYOUTS_ENABLED`, and `PARTNER_EMAILS_ENABLED` remain
off until the external gates clear.

## Launch readiness

M17 adds an admin-only, read-only console at `/admin/partners/launch`. It reports the three
kill switches, automated configuration and terms checks, eight actionable live counts, manual
external gates, launch order, and rollback order. It cannot change a flag or move money.

`scripts/partner-smoke.mjs` verifies public routes, invalid-referral fallback, auth redirects,
the static partner assets, and unauthenticated rejection at both partner cron routes. It needs
no credentials and performs no writes.

## Next step

All M00–M17 code is complete on `feature/partner-program-v1`. There is no remaining module.
The next work is external launch execution: the operational checks in `M00-LEGAL-CHECKLIST.md` §5, the Astra allow-list
migration, three friendly partners, the `$1` payout test, a monitored demo line and real
screenshots, then enabling the flags in the documented order. Do not merge or enable flags
until that review is recorded. See [M17-QA-LAUNCH.md](./M17-QA-LAUNCH.md).
