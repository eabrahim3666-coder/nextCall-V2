# M12 — Payout Requests and Allocation

> **Status:** complete in code. `PARTNER_PROGRAM_ENABLED` and
> `PARTNER_PAYOUTS_ENABLED` remain off. Manual Payoneer payout and the
> external legal/payout gates are still open.

M12 turns the M10 ledger and M11 earnings view into an explicit request and
review flow. Commissions are never marked paid just because a partner filled a
form. An open request reserves commission items first, and only an admin
decision moves the request through approval, processing, and payment.

## What was built

- Partner `/partner/payouts` page with real payable balance, open-request
  state, verification/minimum notices, and payout history.
- `PayoutRequestForm` client form posting to `POST /api/partner/payouts`.
- Admin `/admin/partners/payouts` queue and
  `/admin/partners/payouts/[payoutId]` detail.
- Admin payout-method verification panel on the approved application page and
  `POST /api/admin/partners/[partnerId]/payout-method`.
- `POST /api/admin/partners/payouts/[payoutId]` for approve, processing,
  paid, reject, and fail actions.
- `lib/partner/payouts.ts`: pure balance, validation, allocation, transition,
  display, and timeline rules.
- `lib/partner/payout-store.ts`: partner request persistence and audit.
- `lib/partner/admin-payouts.ts`: admin queue/detail, verification, and
  transition persistence with compensation.
- Dashboard and earnings summary now expose `payoutBalance` and the Payouts
  entry points.

No new physical collection or index is required for M12. The existing
`partner_program` collection already has the indexed fields used here, notably
`payout_id`, `commission_id`, and `partner_id`.

## Balance semantics

```text
pending                 fee known, 30-day hold not finished
available commission    fee known, hold finished
reserved                allocated to requested/approved/processing
negative carry          paid reversal to absorb before anything is payable
payable                 available residual - reserved - paid - negative carry
```

- Only `fee_status = 'known'` and `status = 'available'` commissions can be
  requested.
- Already allocated or paid payout items are subtracted from their commission
  so the same money cannot be requested twice.
- An orphaned item, or a paid item that exceeds its commission, becomes
  negative carry instead of payable balance.
- Mixed-currency commissions fail closed until support resolves the account.
- A partial failure to load payout items sets `payoutItemsAvailable = false`,
  `partial = true`, and pauses request creation.

## Request rules

- Partner must be `approved`.
- `payout_email` must be present and the payout method must have a valid
  `payout_method_verified_at` timestamp.
- The request must meet `min_payout_cents` (fallback `$50`).
- The amount must be a positive whole-cent value and no greater than
  `payableCents`.
- At most one of `requested`, `approved`, or `processing` may exist for a
  partner.
- A partner with negative carry cannot request until future commission
  offsets it.
- The request snapshots `destination_masked`; changing the settings email does
  not rewrite an existing request.
- `payout_id` is `ppayout:<uuid>` and `reference` for the partner is
  `NC-<8 hex>`; the internal record also stores an idempotency key.

The request route re-reads a fresh partner, commissions, payouts, and items.
It then inserts a deterministic `partner_payout_guard` (`ppayoutguard:<id>`).
The duplicate `_id` insert is the concurrency lock. Payout and item documents
are written only after that lock exists. If a write fails, inserted items,
the payout, and the guard are removed; the partner receives a controlled error.

## Allocation rules

- Oldest available commissions first (`available_at`, then `earned_at`, then
  commission ID).
- One item per commission per payout.
- Partial allocation is supported; a `$60` allocation from an `$80`
  commission leaves `$20` requestable.
- Every item stores the commission currency and amount. A mixed set fails.
- `payout_id` and `commission_id` are carried on each item; the item has no
  partner ID and ownership is derived through the payout.
- `payoutItemIdFor(payoutId, commissionId)` makes allocation inserts
  deterministic and safe to retry.

## Admin workflow

Allowed transitions:

```text
requested  -> approved | rejected
approved   -> processing | rejected
processing -> paid | failed
paid/rejected/failed -> terminal
```

- A written reason of at least 5 characters is required for every decision.
- Every forward action re-reads the current partner and requires an approved
  account with a payout email and a valid `payout_method_verified_at`.
- Marking `processing` or `paid` requires a valid payout method. `paid`
  requires the Payoneer transaction ID (at least 3 characters); processing
  may record it optionally.
- A changed current destination is shown as a warning; the admin must verify it
  out of band before sending money.
- `paid` marks each allocated item `paid`.
- `rejected` and `failed` release each allocated item as `released`.
- Terminal actions delete the partner guard, so a later payout can be
  requested. If that release fails, the item and payout updates roll back and
  the admin can retry; the guard is never left on a terminal payout by a
  successful action.
- A status update is a compare-and-set on the payout status. If a request
  changed in the meantime, the admin gets `409`.
- Item updates use per-item conditional updates because the in-memory Astra
  fallback has no `updateMany`. A partial item failure rolls back the updated
  items, the payout status, and the guard; the action can be retried.
- Every successful action writes an append-only audit row. If audit writing
  fails, the action fails closed and the UI tells the admin not to repeat it.
- Admin actions are not gated by the payouts flag so reject/fail can always
  release a stuck reservation.

## Admin queue

- Shows request reference, partner business/code, masked destination,
  requested date, status, and amount.
- Status filters: requested, approved, processing, paid, rejected, failed.
- Detail shows the immutable payout snapshot, item rows, timeline, partner
  status, and the current destination.
- A warning appears when the current masked destination differs from the
  snapshot, or when the payout method is no longer verified.

## Security and privacy

- Partner pages never show `tax_cents`, `paddle_fee_cents`, customer
  personal data, calls, recordings, or transcripts.
- Partner history shows the partner reference (`NC-...`), not the Payoneer
  transaction ID.
- Admin pages show the full payout email only on the already-protected
  application detail; the admin API returns only masked metadata.
- The request API returns only the safe payout fields and item count.
- Program-off and payouts-off states make the partner request a controlled
  `403`; the pages show a paused or unavailable shell instead of leaking
  partial data.

## Verification

```bash
node node_modules/vitest/vitest.mjs run tests/partner-payouts.test.ts
node node_modules/typescript/bin/tsc --noEmit
node node_modules/eslint/bin/eslint.js app/partner app/admin/partners app/api/partner app/api/admin/partners lib/partner --max-warnings=0
node node_modules/next/dist/bin/next build
```

The suite covers deterministic IDs, payable math, open-request selection,
every request gate, oldest-first partial allocation, live allocation
integrity, every legal and illegal transition, mandatory reason/reference,
and partner-safe display rows.

## Manual smoke (after external gates)

1. Set `PARTNER_PROGRAM_ENABLED=true` and `PARTNER_PAYOUTS_ENABLED=true`.
2. Use an approved partner with verified Payoneer email and at least `$50`
   payable.
3. Request a payout; confirm the open card appears and the form disappears.
4. Reload and confirm only one request exists.
5. As admin, approve, move to processing, record a test Payoneer transaction
   ID, and mark paid.
6. Confirm items become `paid` and a new request is possible.
7. Create a second request and reject it; confirm items are `released`, the
   payable balance returns, and the audit row is present.
8. Confirm tax, Paddle fee, and customer personal data never appear in partner
   responses.

See [M00-PAYOUT-SOP.md](./M00-PAYOUT-SOP.md) for the manual payment runbook
and [V1-FINAL-SPEC.md](./V1-FINAL-SPEC.md) for the module boundary.
