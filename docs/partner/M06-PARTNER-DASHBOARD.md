# M06 — Partner Dashboard

> **Status:** complete.
> **Module scope:** approved-partner overview, referral summary, link/click counts,
> earnings, recent commission activity, and the next-payout placeholder.
> **Not in this module:** referral link/click capture (M07), attribution writes (M08),
> commission writes (M09), payout requests or admin payout operations (M12),
> statements (M11), fraud controls (M14), or email delivery (M15).

## Purpose

M06 gives an approved partner an honest view of the activity NextCall already
records. It does not invent metrics, expose customer identities, or surface
internal fee or tax figures. The page stays behind the M05 approved gate.

```text
program flag off        → paused state
signed out              → Clerk sign-in with /partner return URL
not approved            → M05 gate states (application/no application)
approved partner        → this dashboard
lookup failure          → safe retry/support state; no partial dashboard
partial data failure    → unavailable figures shown as “—” with an amber notice
```

## What the partner sees

| Section | Content | Source |
|---|---|---|
| KPI cards | Link clicks (total and last 30 days) | `partner_click` counts |
| KPI cards | Referred businesses (total and active) | `partner_attribution` counts |
| KPI cards | Pending and available earnings | `partner_commission` status totals |
| Referral summary | Partner code, copy action, clicks, referred, signup rate | partner document + counts |
| Next payout | Flag-off placeholder, open payout, or available balance | `partner_payout` + commission totals |
| Commission overview | Pending, available, paid out, and reversed totals | commissions and payouts |
| Recent activity | Latest five commissions with business name, kind, date, amount, status | `partner_commission` + `businesses` |

Signup rate is `referred businesses ÷ link clicks`, rounded to one decimal. It is
shown as “—” when there are no clicks, because a rate with an unknown or zero
denominator would be misleading.

The business name in recent activity is resolved from the business document.
Missing, blank, or invalid names fall back to **Referred business**, and names
are trimmed and capped at 120 characters.

## Money and status rules

- Pending, available, reversed, and paid-out totals are summed from the stored
  commission and payout documents in integer cents.
  Negative or non-integer commission amounts are treated as zero.
- A commission with no fee yet (`fee_status: 'fee_pending'`, no commission
  amount) is shown as **Fee pending**. It is never estimated or added to a
  total. This keeps the dashboard honest until the Paddle fee is known.
- Paid-out totals use payouts with `status: 'paid'`. The most recent paid date
  comes from `paid_at`, falling back to `requested_at`.
- The open payout is the newest payout in `requested`, `approved`, or
  `processing`; the most recently requested one wins if legacy data contains
  more than one.
- When `PARTNER_PAYOUTS_ENABLED` is off, the payout card says requests are not
  open and still shows the available balance. A payout request action is
  intentionally absent until M12.
- When payouts are enabled and there is no open payout, the card shows
  **Available now**; a balance below `min_payout_cents` is called out as below
  the minimum.

## Privacy

Only business-level data is shown. The dashboard never selects or renders
customer names, emails, phone numbers, calls, recordings, or transcripts. The
partner's own business name, contact email, code, and payout verification state
come from the M05 partner document.

Gross customer payment, tax, and the Paddle processing fee are **not** shown
to partners. The commission overview explicitly says tax and processing fees
are not displayed. Fee-pending activity reveals only that the fee is pending,
not an internal amount.

## Failure behavior

Each dashboard source is read independently and with retry:

| Failure | Behaviour |
|---|---|
| Click count fails | Click cards show “—”; other sections still render |
| Attribution count fails | Referred-business cards show “—”; others still render |
| Commission read fails | Earnings and recent activity show unavailable states |
| Payout read fails | Next-payout and paid-to-date show “—”; others still render |
| Business-name lookup fails | The row falls back to “Referred business” |
| Partner lookup fails | M05 retry/support state; no dashboard data is shown |

A failed section sets the amber **Some dashboard figures could not load**
notice. It does not crash the page and does not show fabricated zeros.

Reads page through up to 10,000 rows per collection (500 per page, 20 pages),
deduplicate by document `_id`, and stop early on a short page. This is the V1
manual-payout ceiling; M12/M13 will replace the scan with a ledger-first read.

## Files

| File | Responsibility |
|---|---|
| `lib/partner/dashboard.ts` | Pure totals, open-payout selection, recent-activity ordering, conversion rate |
| `lib/partner/dashboard-store.ts` | Server-only Astra reads, independent failure handling, business-name enrichment |
| `app/partner/page.tsx` | Passes the approved partner into the dashboard |
| `app/partner/_components/PartnerDashboard.tsx` | Dashboard layout, cards, referral summary, payout card, activity list |
| `app/partner/_components/CopyPartnerCode.tsx` | Client copy-to-clipboard action with idle/copied/failed states |
| `tests/partner-dashboard.test.ts` | Totals, fee-pending exclusion, payout selection, activity order, conversion |

`lib/partner/index.ts` remains client-safe and does not export the server-only
dashboard store.

## Verification performed

```bash
node node_modules/vitest/vitest.mjs run
node node_modules/typescript/bin/tsc --noEmit
node node_modules/eslint/bin/eslint.js app/partner/page.tsx app/partner/_components/PartnerDashboard.tsx app/partner/_components/CopyPartnerCode.tsx lib/partner/dashboard.ts lib/partner/dashboard-store.ts tests/partner-dashboard.test.ts --max-warnings=0
node node_modules/next/dist/bin/next build
```

All 41 partner tests passed. Typecheck, focused lint, and the production build
passed.

Live QA used a disposable approved partner and temporary data in the local
Astra database; the fixture and Clerk user were removed afterwards.

- overview showed 3 clicks (2 in the last 30 days), 2 referred businesses
  (1 active), a 66.7% signup rate, and the partner code;
- earnings matched the seeded ledger: $19.80 pending, $39.60 available,
  $9.90 reversed, and a fee-pending row with no invented amount;
- paid-to-date and last-paid matched the seeded payout;
- with payouts off, the card showed the requests-not-open placeholder;
- with payouts on, the card showed the newest open payout and its status;
- the screenshot was checked at the narrow preview width and the page kept
  the partner-only nav and footer;
- no customer name, email, phone number, call, recording, or transcript was
  present in the rendered page;
- a real query bug was found during QA (`skip` requires a sort clause in Astra)
  and fixed by sorting by the indexed `created_at` field.

## Deferred

- Referral link creation, click capture, and `/r/[code]` handling: **M07**.
- Attribution writes and signup conversion events: **M08**.
- Commission creation from Paddle transactions: **M09**.
- Payout request flow, allocation, and admin payout operations: **M12**.
- Statements and downloadable earnings history: **M11**.
- Fraud/abuse detection and admin-only fee/tax reporting: **M14/M13**.
- Email/push notifications for new commissions and payouts: **M15**.

## Exit criteria

| Criterion | Status |
|---|---|
| Approved partner sees overview, link clicks, referred businesses, and earnings | ✅ |
| Referral summary carries the partner code and honest signup rate | ✅ |
| Next payout is a placeholder until M12; flag-off state is clear | ✅ |
| Recent activity is business-level only and limited to five rows | ✅ |
| No customer personal data, tax, or Paddle fee displayed | ✅ |
| Failed sources degrade independently without fake metrics | ✅ |
| Unit, type, lint, and production build checks | ✅ |
| Live QA with an approved partner | ✅ |
