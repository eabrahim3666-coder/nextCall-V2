# M10 — Commission Ledger, Holds, and Refunds

> **Status:** complete in code; production hold-release scheduling and Paddle
> adjustment smoke tests need the live setup.

## Why this module exists

M09 creates one immutable commission snapshot per Paddle transaction, but that
snapshot is not immediately withdrawable. M10 adds the lifecycle around it:

- pending → available after the 30-day hold;
- partial refund → proportional reversal of the commission;
- full refund or chargeback → commission marked reversed;
- refund after payment → negative carry-forward, without editing history.

Statements, CSV export, payout requests, and payout allocation remain M11/M12.

## Money and ledger rules

```text
gross_cents      = Paddle transaction gross
tax_cents        = Paddle transaction tax
paddle_fee_cents = Paddle transaction fee
eligible_cents   = max(0, gross_cents - tax_cents - paddle_fee_cents)
commission_cents = round(eligible_cents * rate_bps / 10000)
reversal_cents   = round(commission_cents * refunded_gross / gross)
```

Reversal is capped at `commission_cents`. The original gross, tax, fee,
eligible amount, rate, policy version, currency, earned date, and commission
amount are **never edited** after creation.

## Hold release

`lib/partner/ledger.ts` exposes `isCommissionReleasable` and
`buildPartnerCommissionReleaseUpdate`. A commission can be released only when:

- `status === "pending"`;
- `fee_status === "known"`;
- `commission_cents > 0`;
- the cumulative reversal is still below the commission;
- `available_at <= now`.

`available_at` is set by M09 to `earned_at + 30 days`. A `fee_pending` row is
never released, even after 30 days, until Paddle provides a final fee.

`lib/partner/ledger-store.ts` implements the server-side batch release:

```text
GET /api/cron/release-partner-commissions
Authorization: Bearer <CRON_SECRET>
```

The route updates at most 500 rows per run and compares-and-swaps on
`status: "pending"` + `fee_status: "known"`, so overlapping cron runs cannot
count or update the same commission twice. The route is a no-op when
`PARTNER_PROGRAM_ENABLED` is off. The intended schedule is daily; the deployment
scheduler must call the route.

Refund updates use the already-indexed `updated_at` field as a
compare-and-swap token, so no new index is required. A replay fails the swap,
refreshes the ledger, and retries without double-counting.

Partial reversals still release the unrefunded remainder once the hold expires.

## Refunds and chargebacks

Paddle sends `adjustment.created` and `adjustment.updated`. The webhook handles
both and applies only:

- an approved adjustment;
- `action` equal to `refund` or `chargeback`;
- a non-zero grand total from `details.totals.total` or `totals.total`.

Credits, prorations, pending/rejected adjustments, and adjustments for
non-partner transactions are ignored. `adjustment.created` may arrive while the
adjustment is still `pending_approval`; the later approved update does the work.

Each approved adjustment creates one append-only row in
`partner_commission_reversal`:

```text
_id: preversal:{paddle_adjustment_id}
entity: partner_commission_reversal
reversal_id, adjustment_id, commission_id, partner_id, business_id,
transaction_id, action, refunded_gross_cents, cumulative_refunded_gross_cents,
amount_cents, currency_code, status = applied, created_at
```

The deterministic `_id` makes webhook redelivery a no-op. Multiple partial
refunds for the same transaction accumulate on the commission as
`reversed_gross_cents` and `reversed_commission_cents`. The commission becomes
`reversed` only when the full commission has been reversed. A partial reversal
keeps `pending` or `available` and reduces the net balance.

For a `fee_pending` commission, a full gross refund marks it `reversed`
immediately. A partial refund stores the refunded gross; when the missing fee
later arrives through `transaction.updated`, the fee correction subtracts the
proportional reversal before the row can become payable.

## Negative carry-forward

A paid commission cannot be un-paid by editing the payout. The ledger derives
the negative balance from immutable records:

```text
net_commission = commission_cents - reversed_commission_cents
negative_carry = max(0, paid_payout_item_cents - net_commission)
payable        = max(0, available_cents - negative_carry)
```

`summarizePartnerCommissionLedger` implements this with commissions, reversal
rows, and payout items. Example: a $54.71 commission is paid, then fully
refunded. The commission becomes `reversed`, paid stays $54.71, and the ledger
reports $54.71 negative carry. The next $120.00 available commission produces
$65.29 payable. No historical amount is rewritten.

M12 must allocate new payouts from `payableCents`, not from the raw sum of
`available` rows, so future commissions automatically offset the carry.

## Partner-visible balances

The M06 dashboard summary now nets partial reversals. A $54.71 available
commission with a $5.47 reversal shows $49.24 available and $5.47 reversed.
It does not show Paddle fees, tax, customer details, or negative carry before
the payout module exposes a partner-facing explanation.

## Files

| File | Role |
|---|---|
| `lib/partner/ledger.ts` | Pure release, reversal, ledger balance, and negative-carry rules |
| `lib/partner/ledger-store.ts` | Astra release batch, adjustment idempotency, CAS updates |
| `lib/partner/types.ts` | Reversal row and cumulative reversal fields |
| `lib/partner/constants.ts` | `partner_commission_reversal` entity |
| `lib/partner/ids.ts` | Deterministic `preversal:{adjustment_id}` id |
| `lib/partner/commission.ts` | Initializes reversal counter; fee correction preserves partial reversals |
| `lib/partner/dashboard.ts` | Net pending/available/reversed display |
| `app/api/webhooks/paddle/route.ts` | Approved refund/chargeback adjustment handling |
| `app/api/cron/release-partner-commissions/route.ts` | Authenticated hold-release job |
| `tests/partner-ledger.test.ts` | Hold, reversal, idempotency, fee-correction, carry tests |

## Checks

- `tests/partner-ledger.test.ts`: 13 tests; full suite 325 passed / 3 skipped.
- `tsc --noEmit` clean.
- Focused ESLint clean.
- Production build succeeds.
- Live Paddle refund smoke test is deferred with the M16 paid-flow QA because a
  real completed transaction provisions a billable Telnyx number.

## Not in M10

- statement/PDF/CSV generation;
- payout requests, allocation, rejects, or Payoneer execution;
- partner email notifications;
- fraud holds and admin manual adjustments;
- changing either feature flag.
