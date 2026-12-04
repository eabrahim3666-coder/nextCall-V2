# NextCall Partner Program

> **Status:** M00 policy documented; M01 server foundation complete; M02 public partner site complete; M03 application flow complete; M04 admin review complete; M05 partner access and profile complete; M06 partner dashboard complete; M07 referral links and click capture complete; M08 signup attribution complete; M09 checkout and commission complete; M10 commission ledger, holds, and refunds complete; M11 earnings, ledger, CSV, and monthly statements complete; M12 payout requests and allocation complete; M13 admin console complete. External payout/legal gates are still pending.
> **Branch:** `feature/partner-program-v1`
> **App surface:** public partner site at `/partners`; authenticated application at `/partners/apply`; public referral redirect at `/r/[code]`; approved partner dashboard at `/partner`; partner payout settings at `/partner/settings`; partner earnings and closed-month statements at `/partner/earnings` and `/partner/earnings/statements/[period]`; partner payout requests at `/partner/payouts`; admin review at `/admin/partners/applications`; admin partner directory and detail at `/admin/partners` and `/admin/partners/[id]`; admin commission browser at `/admin/partners/commissions`; admin payout queue and detail at `/admin/partners/payouts`; admin program settings at `/admin/partners/settings`. Terms are still draft.

## Canonical documents

| Document | Purpose |
|---|---|
| [V1-FINAL-SPEC.md](./V1-FINAL-SPEC.md) | Final V1 scope, modules, data model, event map, tests |
| [M00-POLICY.md](./M00-POLICY.md) | Partner program policy v1 |
| [M00-PAYOUT-SOP.md](./M00-PAYOUT-SOP.md) | Manual Payoneer payout SOP and $1 test |
| [M00-LEGAL-CHECKLIST.md](./M00-LEGAL-CHECKLIST.md) | CA/lawyer questions and legal document checklist |
| [PARTNER-TERMS-DRAFT.md](./PARTNER-TERMS-DRAFT.md) | Draft partner terms for legal review |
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

## M00 exit criteria

| # | Criterion | Status |
|---|---|---|
| 1 | Final policy approved: 90-day first-touch, 20%, net formula, $50, 30-day hold | ✅ documented |
| 2 | Paddle payout method set to Payoneer | ⏳ external |
| 3 | Payoneer Pay / Send Payments enabled and confirmed for Bangladesh | ⏳ external |
| 4 | $1 Payoneer payout test completed with evidence | ⏳ external |
| 5 | CA/lawyer sign-off on tax, FX, terms, privacy, FTC | ⏳ external |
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
| M14–M17 | QA, notifications, launch hardening, and launch | not started |

## Quick verification

```bash
node node_modules/vitest/vitest.mjs run tests/partner-foundation.test.ts tests/partner-application.test.ts tests/partner-review.test.ts tests/partner-profile.test.ts tests/partner-dashboard.test.ts tests/partner-referral.test.ts tests/partner-attribution.test.ts tests/partner-commission.test.ts tests/partner-ledger.test.ts tests/partner-earnings.test.ts tests/partner-payouts.test.ts tests/partner-admin.test.ts
node node_modules/typescript/bin/tsc --noEmit
node node_modules/eslint/bin/eslint.js app/partners app/partner app/r app/admin/partners app/api/partner app/api/admin/partners app/api/business/onboard app/api/webhooks/paddle app/api/checkout/paddle app/api/cron/release-partner-commissions components/partners lib/partner tests/partner-application.test.ts tests/partner-review.test.ts tests/partner-profile.test.ts tests/partner-dashboard.test.ts tests/partner-referral.test.ts tests/partner-attribution.test.ts tests/partner-commission.test.ts tests/partner-ledger.test.ts tests/partner-earnings.test.ts --max-warnings=0
node node_modules/next/dist/bin/next build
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
| any | `/admin/partners` as admin | Searchable directory, global counts, masked destinations, payable summary |
| any | `/admin/partners` when a financial scan is incomplete | Payable summary and per-partner money show `—`; no optimistic zero |
| any | `/admin/partners/[id]` as admin | Profile, payout state, policy snapshot, commissions, and payout history |
| any | `/admin/partners/commissions` as admin | Internal ledger browser with status, fee, and partner filters |
| any | `/admin/partners/settings` as admin | Current defaults, fixed V1 policy, and audited editor |
| any | `POST /api/admin/partners/settings` as admin | `200` with changed fields, or `400` for invalid/unchanged input with no audit |
| any | `GET /api/admin/partners/export` or `/api/admin/partners/commissions/export` when data is partial | `503`, no CSV |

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
[M12-PAYOUT-REQUESTS.md](./M12-PAYOUT-REQUESTS.md), and
[M13-ADMIN-CONSOLE.md](./M13-ADMIN-CONSOLE.md) for the full checklists.
Email delivery is not implemented yet; it is deferred to M15.

Collection setup (safe to re-run):

```bash
npm run partners:init -- --dry-run
npm run partners:init
```

All partner document types share the one physical `partner_program` collection and
are separated by an `entity` field. See
[M01-FOUNDATION.md](./M01-FOUNDATION.md#storage-layout-and-uniqueness).

## Next module

M14 — the next launch-hardening module, beginning with end-to-end QA of the completed
partner flow. M13 now provides a searchable admin directory, partner detail with
immutable commission snapshots, an internal commission browser, reconciled CSV exports,
and an audited editor for the future rate and minimum payout. Financial reads fail closed
instead of showing partial totals. Both feature flags remain off until the external gates
clear.
