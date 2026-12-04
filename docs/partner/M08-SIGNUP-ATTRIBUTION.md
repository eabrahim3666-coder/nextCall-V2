# M08 — Signup Attribution

> **Status:** complete.
> **Module scope:** verify the signed first-touch referral cookie at business
> signup, resolve it to the stored click and an eligible approved partner, and
> persist one lifetime `partner_attribution` record.
> **Not in this module:** commission creation, checkout linkage, renewals,
> refunds, statements, payouts, notifications, or fraud enforcement. Those are
> M09–M17.

## Purpose

M07 records the visitor's first partner click and gives the browser a signed
pointer to that click. M08 turns that pointer into a durable attribution when
the visitor creates a NextCall business. The attribution is written once and
then stays attached for the customer's lifetime, including renewals.

The attribution is best-effort. A partner program failure must never block a
customer's signup.

```text
POST /api/business/onboard
  → save/update the business
  → program flag on? no → stop
  → signed nc_partner_ref cookie present and valid? no → stop
  → partner_click exists and matches cookie partner/code? no → stop
  → partner is approved? no → stop
  → partner is the customer? no → stop
  → business is already a customer? yes → stop
  → attribution already exists? yes → stop
  → insert pattr:{business_id}
```

Only after the business write succeeds does onboarding attempt attribution.
Any failure is logged and the signup still succeeds.

## First-touch rules

| Rule | Implementation |
|---|---|
| First touch wins | M07 preserves an existing valid `nc_partner_ref`; a later partner click is recorded but does not replace the cookie |
| 90-day window | Cookie signature and exact `expires_at` are verified again during signup |
| Backend source of truth | The cookie is a pointer. The matching `partner_click` row and approved partner are loaded from Astra before writing |
| One customer, one partner | Deterministic `_id = pattr:{business_id}`; an existing attribution or duplicate-key result is `already_attributed` |
| Existing customer block | The business document is captured before the onboarding upsert and checked for active status, trial dates, or Paddle identities |
| Self-referral block | The approved partner's `clerk_user_id` is compared with the signing-up Clerk user id |
| Lifetime attachment | Status remains `active`; the 90-day value is a window/audit marker, not a detachment timer |
| No PII | Only business id, partner id, canonical code, model, source, status, and timestamps are stored |

### Existing-customer detection

A business is treated as an existing customer when any of these is present:

- `status === 'active'`
- a non-empty `trial_started_at` or `trial_ends_at`
- a non-empty `paddle_customer_id`, `paddle_subscription_id`, or
  `paddle_transaction_id`

`status: 'pending'` alone does not block attribution; a newly onboarded business
must still be able to claim the first touch. Cancelled or formerly paid
customers remain blocked because the paid/trial/Paddle markers remain.

### Self-referral detection

Partner and business identities are trimmed and compared exactly. The partner
cannot earn from their own customer account. A blank identity is not treated as
a match.

## Attribution document

```text
_id            pattr:{business_id}
entity         partner_attribution
attribution_id pattr:{business_id}
business_id    Clerk user id of the business
partner_id     canonical partner id
code           normalized partner code
source         referral_link
model          first_touch
status         active
attributed_at  server ISO timestamp
expires_at     attributed_at + 90 days
```

`expires_at` documents when the initial attribution window closes. It is not
used to remove the partner: V1 policy keeps the partner attached for the
customer lifetime. Renewal resolution by `subscription_id` belongs to M09.

The deterministic id makes the claim idempotent. If two onboarding requests
race, Astra's primary key allows one insert; the other is treated as
`already_attributed` rather than a signup failure.

## Paddle customer-referral bonus conflict

A partner attribution and the ordinary customer-referral bonus are mutually
exclusive, and the partner wins. In the Paddle webhook, after the buyer document
is upserted, `getActivePartnerAttribution(clerkId)` is checked before crediting a
customer referral.

- Active partner attribution exists → skip the bonus, no referrer minutes.
- Lookup fails → fail closed and skip the bonus rather than risk paying both.
- No partner attribution → preserve the existing customer-referral behavior.

M08 does **not** create a partner commission. Using `transaction.completed` to
create the immutable commission is M09.

## Failure behavior

| Outcome | Signup | Attribution |
|---|---|---|
| Program flag off | succeeds | skipped: `program_disabled` |
| No cookie | succeeds | skipped: `missing_cookie` |
| Bad signature, wrong window, or missing secret | succeeds | skipped: `invalid_cookie` |
| Click record missing | succeeds | skipped: `click_missing` |
| Cookie partner/code does not match click | succeeds | skipped: `click_mismatch` |
| Partner missing, not approved, or id mismatch | succeeds | skipped: `partner_not_eligible` |
| Partner is the signing-up customer | succeeds | skipped: `self_referral` |
| Business was already a customer | succeeds | skipped: `existing_customer` |
| Attribution already exists | succeeds | skipped: `already_attributed` |
| Astra write fails unexpectedly | succeeds; error logged | no attribution |

## Files

| File | Responsibility |
|---|---|
| `lib/partner/attribution.ts` | Pure eligibility rules, deterministic attribution builder, 90-day expiry |
| `lib/partner/attribution-store.ts` | Cookie verification, click/partner checks, idempotent claim, lookup helpers |
| `lib/partner/click-store.ts` | Read one click by id for attribution verification |
| `app/api/business/onboard/route.ts` | Capture the pre-write business, save it, then attempt attribution |
| `app/api/webhooks/paddle/route.ts` | Partner attribution wins the customer-referral bonus conflict |
| `lib/partner/types.ts` | `PartnerAttributionDoc` with `entity: 'partner_attribution'` |
| `lib/partner/ids.ts` | `attributionIdFor` and canonical code validation |
| `lib/partner/index.ts` | Exports the pure attribution helpers |
| `tests/partner-attribution.test.ts` | Eligibility, builder, deterministic id, expiry, and invalid-input tests |

## Verification performed

```bash
node node_modules/vitest/vitest.mjs run
node node_modules/typescript/bin/tsc --noEmit
node node_modules/eslint/bin/eslint.js app/partners app/partner app/r app/admin/partners app/api/partner app/api/admin/partners app/api/business/onboard app/api/webhooks/paddle components/partners lib/partner tests/partner-application.test.ts tests/partner-review.test.ts tests/partner-profile.test.ts tests/partner-dashboard.test.ts tests/partner-referral.test.ts tests/partner-attribution.test.ts --max-warnings=0
node node_modules/next/dist/bin/next build
```

The full suite passed with 299 tests and 3 skipped. Typecheck, focused lint, and
the production build passed.

Live QA used a disposable approved partner, disposable Clerk users, and temporary
local Astra data. The partner, click rows, attribution rows, businesses, Clerk
accounts, and QA scripts were removed afterwards.

- a clean new customer clicked a valid partner link and completed onboarding →
  one active `pattr:{business_id}` was written for the first partner and no
  commission was created;
- the same customer later clicked a second approved partner's link and onboarded
  again → the attribution still pointed to the first partner;
- the partner signed in with their own account and clicked their own link → no
  attribution was written (self-referral block);
- a business already marked `active` with a Paddle customer/subscription identity
  clicked a partner link → no attribution was written (existing-customer block).

## Deferred

- `transaction.completed` commission creation, custom data, and subscription
  linkage: **M09**.
- Commission ledger, 30-day hold, refunds/reversals: **M10**.
- Statements and partner payout displays: **M11–M12**.
- Admin operations, fraud review, notifications: **M13–M15**.

## Exit criteria

| Criterion | Status |
|---|---|
| Valid first-touch cookie creates exactly one attribution | ✅ |
| 90-day signed window is re-verified at signup | ✅ |
| Existing-customer and self-referral cases are blocked | ✅ |
| One customer can have only one partner | ✅ |
| Partner attribution wins the customer-referral bonus conflict | ✅ |
| Attribution failure never blocks signup | ✅ |
| No commission is created in M08 | ✅ |
| Unit, type, lint, production build, and live QA checks | ✅ |
