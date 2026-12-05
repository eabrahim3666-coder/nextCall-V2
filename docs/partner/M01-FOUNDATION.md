# M01 — Foundation, Data Model, Settings, Flags, Audit

> **Status:** complete on `feature/partner-program-v1`.
> **Scope:** server-side foundation only. No partner-facing routes or UI yet.
> **Flags:** `PARTNER_PROGRAM_ENABLED` and `PARTNER_PAYOUTS_ENABLED` stay off.

## Delivered

| Area | Implementation |
|---|---|
| Collection names | `lib/partner/constants.ts` |
| Document types | `lib/partner/types.ts` |
| Integer-cents math | `lib/partner/money.ts` |
| IDs, partner codes, references | `lib/partner/ids.ts` |
| Policy defaults and date rules | `lib/partner/policy.ts` |
| Env kill switches | `lib/partner/flags.ts` |
| Astra settings + code reservations | `lib/partner/store.ts` |
| Append-only audit write | `lib/partner/audit.ts` |
| Collection setup | `scripts/init-partner-collections.mjs` |
| Tests | `tests/partner-foundation.test.ts` |

The client-safe barrel is `lib/partner/index.ts`. Server-only modules (`flags.ts`,
`store.ts`, `audit.ts`) intentionally are **not** re-exported from it.

## Storage layout and uniqueness

Astra's collection API always allocates eight internal indexes per indexed
collection, and a database is capped at 100 indexes. Twelve separate indexed
collections would need 108 indexes before any engineer-defined index. V1
therefore stores every partner document in one physical collection,
`partner_program`, and distinguishes logical types with an `entity` field.

Astra collections only enforce uniqueness on `_id`. V1 therefore uses
deterministic `_id`s where duplicates would be dangerous. No correctness rule
depends on a secondary index.

| Logical type | `entity` | `_id` | Rule |
|---|---|---|---|
| `partners` | `partner` | `partner:{clerk_user_id}` | one partner per Clerk user |
| `partner_applications` | `partner_application` | `papp:{uuid}` | append-only application history |
| `partner_clicks` | `partner_click` | `pclick:{uuid}` | append-only, no personal customer data |
| `partner_attributions` | `partner_attribution` | `pattr:{business_id}` | one first-touch attribution per business |
| `partner_subscriptions` | `partner_subscription` | `psub:{subscription_id}` | one link per Paddle subscription |
| `partner_commissions` | `partner_commission` | `pcomm:{transaction_id}` | one commission per finalized transaction |
| `partner_payouts` | `partner_payout` | `ppayout:{uuid}` | one payout request per record |
| `partner_payout_items` | `partner_payout_item` | `ppitem:{payout_id}:{commission_id}` | a commission cannot be allocated twice |
| `partner_statements` | `partner_statement` | `pstmt:{partner_id}:{YYYY-MM}` | one statement per partner/month |
| `partner_settings` | `partner_settings` | `settings` | singleton policy document |
| `partner_audit_logs` | `partner_audit` | `paudit:{uuid}` | append-only; no update/delete helper |
| `partner_code_reservations` | `partner_code_reservation` | `code:{CODE}` | atomic partner-code uniqueness |

Every query and every write on the shared collection must include the matching
`entity` value. The `PARTNER_COLLECTIONS` map intentionally points all logical
keys at `partner_program`; `PARTNER_ENTITIES` holds the discriminator values.

`scripts/init-partner-collections.mjs` creates `partner_program` with
`defaultId: { type: 'uuid' }` and one shared index allow-list. The physical
collection costs nine indexes, and growing the allow-list does not add more.
Astra accepts application-supplied deterministic string `_id`s even with a
uuid default. The script is idempotent and supports `--dry-run` and a read-only
`--verify`. An existing collection is never altered; `--verify` fails if any allow-list
field is missing:

```bash
npm run partners:init -- --dry-run
npm run partners:init
npm run partners:init -- --verify
```

## Money invariants

- All amounts are integer cents; never floats.
- `eligible = max(0, gross - tax - Paddle fee)`.
- `commission = round(eligible * rate_bps / 10000)`.
- A missing Paddle fee is `fee_pending`, **not** zero and not an estimated payout.
- Refund reversals are proportional to refunded gross and capped at the original commission.
- `rate_bps` is snapshotted on the commission; later settings changes do not rewrite history.

## Policy and flags

Defaults: 20% (`2000` bps), 90-day first-touch attribution, 30-day hold,
`$50` minimum, monthly manual Payoneer payouts, USD.

| Env var | Default | Effect |
|---|---|---|
| `PARTNER_PROGRAM_ENABLED` | off | public application/referral surfaces |
| `PARTNER_PAYOUTS_ENABLED` | off | payout request and admin payout actions |

`getPartnerSettings()` returns the virtual defaults when the singleton is
missing. Settings are persisted only when an admin saves them; code must still
merge defaults for older or partial documents.

## Audit

`recordPartnerAudit()` requires `actor`, `action`, `target`, and a non-empty
`reason`. It writes one immutable `partner_audit_logs` document with optional
before/after snapshots and an optional hashed IP. There is deliberately no
update/delete export; corrections are new entries.

## Verification

```bash
node node_modules/vitest/vitest.mjs run tests/partner-foundation.test.ts
node node_modules/typescript/bin/tsc --noEmit
```

M01 tests cover decimal parsing, fee-aware commission math, proportional
reversals, deterministic IDs, code/reference generation, the 90-day window,
the 30-day hold, the $50 threshold, and policy defaults.

## Not in M01

- Application form, approval UI, partner dashboard, tracking links.
- Paddle webhook handling and commission creation.
- Payout execution or automatic transfers.
- Legal approval of Partner Terms.

External M00 gates still block launch and payouts. M01 does not change that.
