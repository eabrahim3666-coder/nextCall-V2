# NextCall Partner Program — Final V1 Spec

> **Status:** final product scope for V1. App implementation starts at M01.
> **Branch:** `feature/partner-program-v1`
> **Payout provider:** Payoneer only, hard-coded for V1. No PayPal, Stripe, Wise, Mercury, Trolley, or bank-wire fallback in code.
> **White-label:** not in scope.

## 1. V1 scope

Core loop:

```text
Apply → Approve → Partner Dashboard → Referral Link → Signup
→ Paddle transaction.completed → Commission → 30-day Hold → Payoneer Payout
```

V1 includes M00–M17. V1 does **not** include tiers, reseller/co-branded, coupons, partner API/automation, auto payout, multi-currency, or white-label.

## 2. Non-negotiable rules

| Area | Final rule |
|---|---|
| Attribution model | **First-touch** |
| Attribution window | **90 days** for new signup |
| Attribution persistence | Partner remains attached for customer lifetime, including renewals |
| Cookie | Signed, HttpOnly, Secure, SameSite=Lax; 90 days; backend record is source of truth |
| Later clicks | Must not overwrite an existing valid first-touch attribution |
| Commission event | **`transaction.completed` only** |
| Commission base | Paddle finalized `totals.total − totals.tax − totals.fee` |
| Paddle fee | Excluded from partner-facing displays; admin-only |
| Frontend price | Never used for commission |
| Excluded items | Trials, top-ups, one-time fees |
| Base rate | 20% (`2000` bps) |
| Hold | 30 days after eligible revenue |
| Minimum payout | $50 |
| Payout cadence | Monthly; one open request per partner |
| Payout provider | `payoneer_manual` only |
| Partner bank data | Never stored by NextCall; partner enters payout details in Payoneer |
| Customer visibility | Business name only; no personal name, email, phone, calls, recordings, transcripts |
| Customer referral bonus | Mutually exclusive with partner commission; partner wins |
| Existing customer | Not eligible |
| Self-referral | Not eligible |
| One customer | One partner only |
| Manual adjustment/void | Reason + admin_id + timestamp + audit required |
| Currency | Store `amount_cents` and `currency_code`; V1 is USD-only |
| Idempotency | One commission per Paddle transaction; one payout item per commission allocation |

## 3. Final modules

| # | Module | Scope |
|---|---|---|
| M00 | Policy, payout gate, legal | Non-code readiness gate |
| M01 | Foundation, data, settings | Collections, indexes, IDs, money, flags, audit, subscription-link schema |
| M02 | Public partner site | `/partners`, terms, FAQ, commission example, CTA |
| M03 | Application and terms | `/partners/apply`, Clerk auth, form, terms version, duplicate/rate limit |
| M04 | Admin application review | Queue, approve/reject, code, partner doc, email, audit |
| M05 | Partner access and profile | Gate, status, profile, Payoneer email, payout method change |
| M06 | Partner dashboard | Overview, referrals, links, clicks, earnings, next payout |
| M07 | Referral link and click tracking | `/r/[code]`, 90-day cookie, click log, safe redirect, UTM |
| M08 | Signup attribution | First-touch, 90-day expiry, existing/self blocks, one partner, bonus conflict |
| M09 | Checkout and commission | `transaction.completed`, custom_data, subscription link, fee snapshot, idempotency |
| M10 | Commission ledger, refunds | `pending/available/reversed`, 30-day hold, reversal, negative carry-forward |
| M11 | Earnings and statements | Partner-safe totals, ledger, CSV, monthly statement |
| M12 | Payouts | Request, `payout_items`, Payoneer manual, $50, one open, admin workflow |
| M13 | Admin operations | Partner list/detail, commissions, payouts, settings, search/export |
| M14 | Fraud, risk, audit | Flags, review, suspend, void, mandatory reason, append-only audit |
| M15 | Email and notifications | Application, payout, statement, terms, tax reminder |
| M16 | Marketing assets | Logo, screenshots, demo number, one-pager, copy, banners, UTM guide, disclosure |
| M17 | QA, observability, launch | Test matrix, sandbox, 3 friendly partners, reconciliation, rollback |

## 4. Paddle event map

| Event | Action |
|---|---|
| `transaction.completed` | Finalize commission; initial payment or renewal |
| `transaction.updated` | Correct fee/data if `fee_pending`; never duplicate commission |
| `subscription.created` / `subscription.activated` | Store/link subscription only; no commission |
| `subscription.canceled` / `subscription.past_due` | Status update only; no commission |
| Refund/adjustment event | Reverse commission proportionally |
| `transaction.payment_failed` | No commission |

### Commission formula

```text
gross_cents     = Paddle totals.total
tax_cents       = Paddle totals.tax
paddle_fee_cents = Paddle totals.fee
eligible_cents  = gross_cents - tax_cents - paddle_fee_cents
commission_cents = round(eligible_cents * rate_bps / 10000)
```

If `totals.fee` is null: set `fee_status = fee_pending`; do not finalize payout availability until fee arrives.

### Renewal attribution

- Initial attribution creates `partner_attributions` and `partner_subscriptions`.
- Paddle `custom_data` carries `partner_id`, `partner_code`, `clerk_user_id`, `plan`.
- Renewals resolve by `subscription_id`; never by cookie.
- If both Paddle `custom_data` and `partner_subscriptions` are missing: no commission; alert.

## 5. Data model

All logical document types below live in the single physical Astra collection
`partner_program` and carry an `entity` discriminator. Every query must filter
on `entity`; the shared collection exists because Astra's 100-index cap makes
separate indexed collections impossible. See `M01-FOUNDATION.md`.

### `partners`

```text
partner_id, clerk_user_id, type, status, code, payout_provider,
payout_email, tax_form_type, tax_form_status, terms_version,
rate_bps, attribution_window_days, hold_days, min_payout_cents,
commission_policy_version, approved_at, suspended_at, flags
```

### `partner_applications`

```text
application_id, clerk_user_id, type, business_name, email, country,
website, social, audience, promotion_plan, payout_email, tax_form_type,
terms_version, status, review_notes, reviewed_by, reviewed_at
```

### `partner_clicks`

```text
click_id, partner_id, code, path, referrer, country, ip_hash, ua_hash, created_at
```

### `partner_attributions`

```text
attribution_id, business_id, partner_id, code, source,
model = first_touch, attributed_at, expires_at, status, invalid_reason
```

### `partner_subscriptions`

```text
subscription_id, partner_id, business_id, attribution_id, created_at
```

### `partner_commissions`

```text
commission_id, partner_id, business_id, transaction_id, subscription_id,
kind, gross_cents, tax_cents, paddle_fee_cents, eligible_cents,
rate_bps, commission_cents, currency_code, fx_rate,
commission_policy_version, fee_status, status, earned_at, available_at,
reversed_commission_cents, reversed_gross_cents, reversed_by, reversed_at, updated_at
```

Status: `pending`, `available`, `reversed`. Allocation/paid amounts are derived from `partner_payout_items`; the commission amount/rate snapshot is immutable.

### `partner_commission_reversals`

```text
reversal_id, commission_id, partner_id, business_id, transaction_id,
adjustment_id, action, refunded_gross_cents, cumulative_refunded_gross_cents,
amount_cents, currency_code, status = applied, created_at
```

One append-only row per Paddle adjustment id. The cumulative reversal is also
mirrored on the commission as `reversed_commission_cents`; partial refunds keep
the commission `pending` or `available` and reduce its net balance.

### `partner_payouts`

```text
payout_id, partner_id, amount_cents, currency_code, provider = payoneer_manual,
status, destination_masked, requested_at, approved_at, paid_at,
reference, idempotency_key, notes
```

Status: `requested`, `approved`, `processing`, `paid`, `rejected`, `failed`.

### `partner_payout_items`

```text
payout_item_id, payout_id, commission_id, amount_cents, currency_code,
status (allocated | paid | released), created_at
```

### `partner_statements`

```text
statement_id, partner_id, period, gross_cents, tax_cents, paddle_fee_cents,
eligible_cents, commission_cents, paid_cents, currency_code, status, url
```

### `partner_settings`

```text
singleton, base_rate_bps = 2000, attribution_model = first_touch,
attribution_window_days = 90, hold_days = 30, min_payout_cents = 5000,
payout_cadence = monthly, payout_provider = payoneer_manual,
commission_policy_version = v1, terms_version, flags
```

### `partner_audit_logs`

```text
audit_id, actor, action, target, before, after, reason, ip_hash, created_at
```

### Deterministic IDs

```text
partner:{clerk_user_id}
papp:{ulid}
click:{ulid}
pattr:{business_id}
psub:{subscription_id}
pcomm:{paddle_transaction_id}
ppayout:{ulid}
ppitem:{payout_id}:{commission_id}
pstmt:{partner_id}:{YYYY-MM}
```

## 6. Payout rules

- Minimum $50; monthly; one open request.
- 30-day hold before commission becomes available.
- Request allocates from oldest available commissions first; partial allocation allowed.
- Example: $100 available → request $80 → one `payout_item` $80 → $20 remains available.
- Reject/fail releases allocated items; partner can request again after the next cycle.
- Paid items remain `paid`; commission amount is never edited.
- Refund after payout creates a negative balance; future commissions offset it.
- Payoneer fee is absorbed by NextCall in V1; partner-facing commission is not reduced by it.
- `PARTNER_PAYOUTS_ENABLED` stays off until M00 gate is clear.

## 7. Partner-facing visibility

Partner sees:

- business name
- reference ID (`NC-...`)
- plan
- date
- status
- customer payment
- eligible revenue
- commission

Partner does **not** see Paddle fee, tax amount, personal customer details, calls, recordings, or transcripts.

## 8. Test matrix

1. Partner A → signup, then Partner B click → A wins.
2. Same customer clicks the same link repeatedly → one attribution.
3. Same webhook delivered 2–3 times → one commission.
4. Partial refund → proportional commission reversal.
5. Renewal → original partner gets commission.
6. `totals.fee` null → `fee_pending`; no payout until fee is known.
7. Existing customer → no attribution.
8. Self-referral → blocked.
9. $100 available → $80 payout → $20 remaining; reject releases $80.
10. Currency fields stored on every money record.
11. Frontend/plan price changes do not affect commission; Paddle totals are used.
12. Admin override → reason + audit.
13. Out-of-order/stale webhook → no duplicate commission.
14. Customer referral bonus and partner commission never both apply.

## 9. V2 backlog

- Tiers 20/25/30
- Reseller/co-branded
- Coupons
- Partner API/automation
- Auto payout
- Multi-currency
- White-label (not planned)

## 10. Paddle references

- [Transaction completed](https://developer.paddle.com/webhooks/transactions/transaction-completed/)
- [Custom data](https://developer.paddle.com/build/transactions/custom-data/)
- [Get transaction](https://developer.paddle.com/api-reference/transactions/get-transaction/)
