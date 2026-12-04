# M09 — Checkout and Commission

> **Status:** complete (code, tests, docs). Live paid Paddle QA is deferred to the M16 pre-launch checkout test because a real `transaction.completed` also provisions a billable Telnyx number.
> **Scope:** attach the partner identity to new Paddle checkouts, store one immutable subscription-to-partner link, and create at most one immutable pending commission per completed subscription transaction.

## What changed

1. `POST /api/checkout/paddle` resolves the signed-in user's active partner attribution server-side and adds trusted fields to the Paddle transaction `custom_data`:

```json
{
  "clerk_user_id": "user_...",
  "business_name": "...",
  "plan": "standard",
  "partner_id": "partner:user_...",
  "partner_code": "PABCD2345"
}
```

Client query strings and client-supplied `ref` values are never trusted for commission identity. Partner fields are added only when:

- the active attribution exists;
- the referenced partner exists and is approved;
- the partner id matches the attribution;
- the user is not the partner (self-referral is blocked).

2. `subscription.created` and `subscription.activated` create a `partner_subscription` link. They never create a commission.

3. `transaction.completed` for a recurring subscription creates a `partner_commission` snapshot. `transaction.updated` may only fill a missing Paddle fee; it cannot create a commission or rewrite a finalized one.

4. `additional_minutes` checkouts remain outside the partner program. Any non-`subscription` custom-data purpose is explicitly excluded.

## Subscription link

One physical `partner_program` collection row with:

```json
{
  "_id": "psub:sub_...",
  "entity": "partner_subscription",
  "subscription_id": "sub_...",
  "partner_id": "partner:user_...",
  "business_id": "user_...",
  "attribution_id": "pattr:user_...",
  "created_at": "2026-06-01T10:00:00.000Z"
}
```

Rules:

- Deterministic `_id = psub:{paddle_subscription_id}` means one row per subscription.
- An existing link always wins. A later custom-data value can never reassign renewals to another partner.
- The link is created only after the partner and attribution checks pass.
- Renewals resolve through `subscription_id`; they never depend on a cookie.

## Source resolution

`recordPartnerCommissionFromPaddle` resolves identity in this order:

1. existing `partner_subscriptions` link;
2. valid signed Paddle `custom_data` (`partner_id`, `partner_code`, `clerk_user_id`).

If a link exists, its partner and business win even when a transaction carries different or missing custom data. If the link points at an ineligible partner, the event alerts and stops. If no link exists, custom data is validated against the approved partner, self-referral rule, and any active attribution. Valid custom data creates the subscription link and then the first commission.

### Unresolved identity

| Reason | Commission | Alert |
|---|---|---|
| `missing_identity` | no | yes |
| `invalid_subscription_link` | no | yes |
| `partner_not_eligible` | no | yes |
| `self_referral` | no | yes |
| `attribution_mismatch` | no | yes |
| `missing_transaction` | no | yes |
| `missing_subscription` | no | no |
| `excluded_purpose` | no | no |
| `excluded_plan` | no | no |

Top-ups, one-time fees, additional minutes, trials, and one-off transactions have no partner commission. The transaction.updated handler silently ignores a commission that does not exist, so unrelated Paddle updates are safe.

## Commission snapshot

One row per Paddle transaction, written once:

```json
{
  "_id": "pcomm:txn_...",
  "entity": "partner_commission",
  "commission_id": "pcomm:txn_...",
  "partner_id": "partner:user_...",
  "business_id": "user_...",
  "transaction_id": "txn_...",
  "subscription_id": "sub_...",
  "kind": "subscription",
  "gross_cents": 29900,
  "tax_cents": 1545,
  "paddle_fee_cents": 1000,
  "eligible_cents": 27355,
  "rate_bps": 2000,
  "commission_cents": 5471,
  "currency_code": "USD",
  "fx_rate": 1,
  "commission_policy_version": "v1",
  "fee_status": "known",
  "status": "pending",
  "earned_at": "2026-06-01T10:00:00.000Z",
  "available_at": "2026-07-01T10:00:00.000Z"
}
```

Formulas:

```text
eligible_cents   = gross_cents - tax_cents - paddle_fee_cents
commission_cents = round(eligible_cents * rate_bps / 10000)
available_at     = earned_at + 30 days (only when the fee is known)
```

All amounts are integer cents. `gross_cents` uses Paddle's transaction total; it is the amount before tax and Paddle fees. Paddle Billing nests the real values under `details.totals`, so the webhook reads that first and falls back to a top-level `totals` object for legacy/fixture payloads. `kind` is `subscription` for the first commission on a subscription and `renewal` when a prior commission row already exists for that subscription.

### Fee pending

Paddle sometimes omits `totals.fee` or sends a malformed amount. The snapshot then stores:

- `fee_status = "fee_pending"`;
- `paddle_fee_cents = null`;
- `eligible_cents = null`;
- `commission_cents = null`;
- no `available_at` (not yet eligible for a payout).

It does **not** estimate the fee as zero. A later `transaction.updated` with a valid fee uses a compare-and-swap update filtered on `fee_status: "fee_pending"`. It preserves the original rate, earned date, kind, and policy version, then writes the verified fee, eligible amount, commission, `fee_status: "known"`, and `available_at`.

## Idempotency and concurrency

- Paddle webhook event ids are deduplicated by the existing `webhook_events` claim.
- Commission `_id` is deterministic, so duplicate `transaction.completed` deliveries return the existing row.
- Subscription links use deterministic `_id`, so duplicate subscription events do not create duplicates.
- The only mutation after creation is the fee-pending correction. A commission with a known fee is never rewritten.
- A failed commission or fee correction deletes the webhook event record and returns `500`, allowing Paddle's retry to reprocess it.

## Partner-facing accounting

Commission rows start as `status: "pending"`. M09 does not allocate a payout or make balances withdrawable. M10 owns the ledger, reversal, and payout eligibility rules. The dashboard can show pending rows but Paddle fees are an internal reconciliation field and must not be exposed to partners.

## Files

| File | Purpose |
|---|---|
| `lib/partner/commission.ts` | Pure identity parser, totals parser, deterministic link/commission builders, fee correction, source resolution |
| `lib/partner/commission-store.ts` | Server-only subscription link, commission creation, fee correction, safe duplicate handling |
| `lib/partner/index.ts` | Exports pure commission helpers |
| `lib/partner/ids.ts` | Already provides `psub:` and `pcomm:` deterministic ids |
| `lib/partner/types.ts` | Commission/subscription documents carry their `entity` discriminator |
| `lib/partner/store.ts` | `getPartnerById` lookup |
| `app/api/checkout/paddle/route.ts` | Trusted partner identity in Paddle checkout custom data |
| `app/api/webhooks/paddle/route.ts` | Link subscription, create commission, correct fee, alert on unresolved identity |
| `tests/partner-commission.test.ts` | 13 unit tests for money, webhook totals, correction, identity, and links |

## Verification

```bash
node node_modules/vitest/vitest.mjs run
node node_modules/typescript/bin/tsc --noEmit
node node_modules/eslint/bin/eslint.js app/partners app/partner app/r app/admin/partners app/api/partner app/api/admin/partners app/api/business/onboard app/api/webhooks/paddle app/api/checkout/paddle components/partners lib/partner tests/partner-application.test.ts tests/partner-review.test.ts tests/partner-profile.test.ts tests/partner-dashboard.test.ts tests/partner-referral.test.ts tests/partner-attribution.test.ts tests/partner-commission.test.ts --max-warnings=0
node node_modules/next/dist/bin/next build
```

Results: **312 tests passed, 3 skipped; TypeScript clean; ESLint clean; production build successful.**

## Exit criteria

| Criterion | Status |
|---|---|
| Partner identity is attached server-side at checkout | ✅ |
| One immutable subscription link per Paddle subscription | ✅ |
| Existing link always wins over custom data | ✅ |
| One immutable commission per Paddle transaction | ✅ |
| Snapshot stores gross, tax, fee, eligible, rate, commission, and policy version | ✅ |
| Missing fee becomes `fee_pending`, not zero | ✅ |
| `transaction.updated` can correct only `fee_pending` rows | ✅ |
| Trials, top-ups, one-time fees, and additional minutes are excluded | ✅ |
| Duplicate or concurrent delivery cannot double-pay | ✅ |
| Unresolved partner identity alerts the admin | ✅ |
| No customer PII is copied into commission rows | ✅ |

## Deferred

- Real Paddle checkout and webhook QA with a paid test transaction (M16; it provisions a billable Telnyx number).
- Ledger, reversals, hold release, and payout allocation (M10).
- Statements and partner-facing earnings notifications (M11).
- Partner Terms v1 approval and all M00 external gates remain required before enabling payouts.
