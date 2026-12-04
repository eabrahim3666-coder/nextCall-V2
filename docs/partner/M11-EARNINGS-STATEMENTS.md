# M11 — Earnings and Statements

> **Status:** complete in code; statement PDFs and delivery emails are deferred to
> M15, and payout requests/allocation remain M12.

## Why this module exists

M10 made every commission correct after the 30-day hold and after refunds or
chargebacks. M11 turns that immutable ledger into a partner-facing earnings
surface:

- partner-safe balances for pending, available, and paid money;
- a transaction ledger with business-level detail only;
- closed UTC monthly statements;
- a downloadable CSV of the partner's own ledger.

Paddle tax, Paddle fees, customer personal details, calls, recordings, and
transcripts are never rendered, downloaded, or inferred by this module.

## Partner-safe totals

`lib/partner/earnings.ts` derives every figure from commission snapshots and
paid payout records:

```text
pending           = sum(net commission where status = pending)
available         = sum(net commission where status = available)
reversed          = sum(cumulative reversed commission)
net commission    = sum(commission_cents - reversed_commission_cents)
customer payments = sum(commission gross_cents)
paid              = sum(paid partner payouts amount_cents)
```

`fee_pending` rows remain visible as pending. They contribute customer payment
history but never a commission estimate. A missing fee is not treated as zero.

Partner-facing rows intentionally do **not** expose `tax_cents` or
`paddle_fee_cents`. They are picked out of the document only where needed for
internal checks and are never copied into the page model or CSV.

## Ledger

`lib/partner/earnings-store.ts` reads the approved partner's commissions, payouts,
and paid payout items in bounded pages. Business names are fetched separately and
joined by `business_id`; a failed name lookup falls back to `Referred business` and
marks the page partial instead of leaking an ID or blanking the ledger.

The ledger shows:

| Visible | Hidden |
|---|---|
| business name | customer name, email, phone |
| commission kind (subscription/renewal) | Paddle transaction internals |
| status and fee-pending marker | Paddle fee amount |
| customer payment | tax amount |
| eligible revenue | calls, recordings, transcripts |
| net commission and cumulative reversal | partner payout destination |
| earned date and hold date | internal IDs |

Rows are sorted newest first. The page shows the latest 100; CSV keeps the full
fetched history. This avoids rendering an unbounded table while leaving export
complete.

## Monthly statements

A statement belongs to the UTC month in which the commission was earned:

```text
period = YYYY-MM from earned_at in UTC
pstmt:{partner_id}:{YYYY-MM}
```

Only **closed** months produce statements. The current month stays live in the
ledger until it closes. Each statement totals:

```text
gross_cents      = sum(customer payments)
eligible_cents   = sum(known eligible revenue)
commission_cents = sum(net commission after reversals)
reversed_cents   = sum(cumulative reversal amounts)
paid_cents       = sum(paid payout items for commissions in the month)
```

Allocated but unpaid payout items do not count as paid. A statement with any
`fee_pending` row stays marked fee-pending and keeps its eligible total unknown
for display. Statements are derived from immutable records so a later refund
cannot silently rewrite a past month's snapshot; the reversal is disclosed on the
statement and in the current ledger. The deterministic `pstmt` ID remains
reserved for M12/M15 statement persistence, PDFs, and email delivery.

## CSV export

`GET /api/partner/earnings/export` exports the authenticated partner's ledger.
`?period=YYYY-MM` exports one closed statement. The route:

- requires an approved partner and a signed-in session;
- returns `400` for an invalid period and `404` for a month that has not closed;
- sends `text/csv`, a deterministic filename, `Cache-Control: private, no-store`,
  and `X-Content-Type-Options: nosniff`;
- includes only date, business name, type, status, customer payment, eligible
  revenue, commission, currency, and statement period;
- escapes quotes and prefixes spreadsheet-formula cells so a business name such as
  `=HYPERLINK(...)` cannot execute in Excel or Sheets.

## Files

| File | Role |
|---|---|
| `lib/partner/earnings.ts` | Pure summary, ledger, UTC statement, and CSV rules |
| `lib/partner/earnings-store.ts` | Bounded Astra reads and partner-safe page model |
| `app/partner/earnings/page.tsx` | Authenticated earnings page |
| `app/partner/earnings/_components/PartnerEarnings.tsx` | Balances, ledger, and statement cards |
| `app/partner/earnings/statements/[period]/page.tsx` | Closed-month statement detail |
| `app/partner/earnings/_components/PartnerStatement.tsx` | Statement totals and lines |
| `app/api/partner/earnings/export/route.ts` | Authenticated CSV export |
| `tests/partner-earnings.test.ts` | 9 tests for periods, totals, reversals, statements, CSV safety |

No new collection or index was added. The statement reads reuse the indexed
`partner_id`, `status`, `payout_id`, and `earned_at` fields.

## Checks

- `tests/partner-earnings.test.ts`: 9 tests; full suite 334 passed / 3 skipped.
- `tsc --noEmit` clean.
- Focused ESLint clean.
- Production build succeeds.

## Not in M11

- payout requests, allocation, rejects, Payoneer execution (`M12`);
- statement PDF generation or statement email delivery (`M15`);
- admin partner/payout operations (`M13`);
- fraud, suspension, or manual adjustment workflows (`M14`);
- changing either feature flag.
