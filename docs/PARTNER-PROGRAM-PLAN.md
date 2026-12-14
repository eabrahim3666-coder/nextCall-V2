# NextCall Partner Program — Consolidated V1 Plan (Superseded)

> **SUPERSEDED:** This draft is kept for history. The canonical final spec is [`docs/partner/V1-FINAL-SPEC.md`](./partner/V1-FINAL-SPEC.md).
>
> This file still contains older assumptions (60-day attribution, `total − tax`, tiers/reseller/coupons in V1). Do not implement from it. Final policy is **90-day first-touch**, **`total − tax − Paddle fee`**, and **tiers/reseller/coupons/API are V2**.
>
> **Status:** superseded. No app code changed.
> **Payout:** Paddle collects; Payoneer pays partners. PayPal is out.

## 1. এক নজরে

- One partner program: affiliate + tiers + reseller/co-branded + automation/API.
- Partner never uses Paddle; Paddle pays NextCall only.
- Payoneer primary; bank wire fallback; no PayPal.
- 20% base recurring; 25/30 tiers; reseller custom.
- 60-day first-touch; 30-day hold; $50 min; monthly.
- Same Clerk auth + partner role; no separate login.
- Separate code namespace; existing customer referral bonus untouched.

## 2. Payout chain

```text
Customer → Paddle → NextCall (Paddle payout: Payoneer or BD bank)
                         ↓
                  Payoneer send payment
                         ↓
             Partner Payoneer / US bank
```

- Paddle does not pay partners.
- Partner does not log into Paddle.
- If Paddle payout lands in Payoneer, the same balance can fund partner payments.
- If Paddle payout lands in a BD bank, moving funds to Payoneer needs bank/CA approval; test first.

## 3. Bank withdrawal: what is needed

### 3.1 Partner receives via Payoneer

- Verified Payoneer account (free).
- Bank account in partner/company name matching Payoneer.
- US: routing + account number; international: SWIFT/IBAN/local details.
- ID/address verification; tax form W-9 (US) or W-8BEN (non-US).
- Bank approval up to 3 business days; withdrawal usually 1–3 business days; fees apply.
- Best flow: invite partner to add bank details inside Payoneer; you never store them.

### 3.2 You send a direct bank wire (fallback)

- Beneficiary name/address, bank name/address, SWIFT/BIC, account/IBAN; correspondent bank sometimes.
- Invoice/contract, purpose code, AD bank forms, FE circular compliance, tax.
- Fees roughly $15–40; 2–5 days; not practical for $50 monthly payouts.

### 3.3 You receive Paddle payout in BD

- Business bank account; Paddle KYC; SWIFT; export proceeds declaration; VAT/tax; CA.
- Confirm your current Paddle payout destination before coding.

## 4. Program rules

### 4.1 Eligibility

- 18+, valid tax/payout info, approved application.
- No prohibited countries; compliance with Paddle, brand, and FTC rules.
- Related/self entities are not eligible.

### 4.2 Application

- `/partners/apply`; Clerk sign-in; type affiliate/reseller; audience, promotion plan, payout method, tax.
- Admin review; approve/reject; agreement version; code.
- No self-serve instant approval.

### 4.3 Attribution

- 60-day first-touch; signed cookie; code fallback.
- Partner code `P...`; customer referral `?ref=` stays separate.
- Existing customer, self-referral, same domain/payment/payout blocked.
- One partner per business; no double attribution.
- Customer referral bonus and partner commission are mutually exclusive; partner wins.
- Attribution persists for customer lifetime; 60 days only for new signup.
- Admin override with audit.

### 4.4 Commission

- Base 20% net subscription revenue; tiers 25/30; reseller custom.
- net = total − tax; exclude trial/top-up; refunds reverse.
- Recurring renewals; lifetime; prospective change with 30 days notice.
- 30-day hold; integer cents; USD; FX rate stored.
- Idempotent per transaction.
- Negative balance carry-forward.

### 4.5 Payout

- Payoneer primary; bank wire fallback; no PayPal.
- $50 min; monthly; one open request; 30-day hold.
- Request by 5th; paid by 20th (or next run).
- NextCall absorbs Payoneer fee in V1; wire fee disclosed.
- Status: requested → approved → processing → paid; rejected/failed.
- Statements; reference; audit.
- Automation in M4 after Payoneer approval; manual fallback always available.

### 4.6 Tiers

| Tier | Rate | Requirement | Notes |
|---|---:|---|---|
| Base | 20% | approved | default |
| Silver | 25% | $1,500/mo net for 3 months or 25 active | prospective |
| Gold | 30% | $4,000/mo for 3 months or 75 active | manual review |
| Reseller | 25–35% | contract, $2,000/mo min | custom; co-branded page |

- Thresholds are proposed; tune with real data.
- No retroactive; monthly review; downgrade after 2 months below threshold.
- 30% only for high volume/reseller; not the default.

### 4.7 Reseller/co-branded

- Reseller application; contract; custom rate; client list.
- Co-branded landing page (logo/copy) — not full white-label app.
- Full white-label SaaS is out of scope; separate product.
- Read-only partner API in M4.

### 4.8 Termination

- 30 days notice; vested unpaid honored; unvested void for breach/fraud.
- Suspension stops future commissions; audit.
- Partner must stop using marks.

## 5. Data model

| Collection | Key fields |
|---|---|
| `partners` | partner_id, type, status, code, coupon_code, tier, rate_bps, custom_rate, attribution_window_days, hold_days, min_payout_cents, payout_method, payout_email, tax_form, terms_version, flags, approved_at |
| `partner_applications` | applicant, type, audience, promotion_plan, payout_method, tax, status, review_notes |
| `partner_clicks` | partner_id, code, path, referrer, country, ip_hash, ua_hash, created_at |
| `partner_attributions` | business_id, partner_id, code, source, attributed_at, expires_at, status, invalid_reason |
| `partner_commissions` | partner_id, business_id, transaction_id, kind, gross_cents, tax_cents, net_cents, rate_bps, commission_cents, currency, fx_rate, status, earned_at, available_at, reversed_by, payout_id |
| `partner_payouts` | partner_id, amount_cents, status, method, destination_masked, requested_at, approved_at, paid_at, reference, idempotency_key, notes |
| `partner_payout_items` | payout_id, commission_id, amount_cents |
| `partner_tiers` | tier, name, min_mrr_cents, min_customers, rate_bps, active |
| `partner_coupons` | code, partner_id, discount, duration, active |
| `partner_statements` | partner_id, period, totals, status, url |
| `partner_settings` | singleton; rates, tiers, hold, min, flags, terms_version |
| `partner_audit_logs` | actor, action, target, before, after, ip_hash, created_at |

Deterministic IDs:

- `partner:{clerk_user_id}`
- `papp:{ulid}`
- `click:{ulid}`
- `pattr:{business_id}`
- `pcomm:{paddle_transaction_id}`
- `ppayout:{ulid}`
- `ppitem:{payout_id}:{commission_id}`
- `pcoupon:{code}`
- `pstmt:{partner_id}:{YYYY-MM}`
- singleton settings
- audit ULID

Indexes: partners.code unique, email, status; attributions.business_id unique, partner_id; commissions.transaction_id unique, partner_id, status, available_at; payouts.partner_id, status, requested_at; clicks.partner_id, created_at; coupons.code unique.

No transactions: use deterministic IDs, duplicate-insert catch, atomic claims, and a payout lock document.

## 6. Routes/files

| Area | Path |
|---|---|
| Public | `app/partners/page.tsx`, `app/partners/apply/page.tsx`, `app/partners/terms/page.tsx`, `app/partners/reseller/page.tsx`, `app/r/[code]/route.ts` |
| Partner | `app/partner/layout.tsx`, `app/partner/page.tsx`, `app/partner/referrals/page.tsx`, `app/partner/earnings/page.tsx`, `app/partner/payouts/page.tsx`, `app/partner/marketing/page.tsx`, `app/partner/tiers/page.tsx`, `app/partner/settings/page.tsx`, `app/partner/api/page.tsx` |
| Admin | `app/admin/partners/page.tsx`, `app/admin/partners/applications/page.tsx`, `app/admin/partners/[id]/page.tsx`, `app/admin/partners/tiers/page.tsx`, `app/admin/payouts/page.tsx`, `app/admin/partners/settings/page.tsx` |
| APIs | `app/api/partners/apply/route.ts`, `me/route.ts`, `stats/route.ts`, `payouts/route.ts`, `payout-method/route.ts`, `validate-code/route.ts`; `app/api/admin/partners/*`; `app/api/admin/payouts/*`; `app/api/partner/v1/stats/route.ts`; `app/api/cron/partner-maintenance/route.ts` |
| Lib | `lib/partners.ts`, `lib/partner-auth.ts`, `lib/partner-emails.ts`, `lib/partner-payouts.ts`, `lib/money.ts` |
| Integrations | `app/api/checkout/paddle/route.ts`, `app/api/webhooks/paddle/route.ts`, `proxy.ts` |
| Ops | `scripts/init-partner-collections.mjs`, `tests/partners.test.ts`, `docs/PARTNER-PROGRAM-PLAN.md` |

## 7. UX

### Partner dashboard

- Overview: link, code, clicks, signups, paid customers, earnings, next payout.
- Referrals: masked customer, plan, status, commission; no calls/recordings.
- Earnings: ledger, pending/available/reversed.
- Payouts: balance, request, history, method, tax.
- Marketing: assets, demo number, copy, disclosure, UTM.
- Tiers: progress.
- Settings: profile, payout, tax; auth via Clerk.

### Admin

- Applications queue with filters.
- Partner detail tabs: overview, referrals, commissions, payouts, tiers, fraud, audit.
- Payout queue: approve, processing, paid, reject, CSV export.
- Settings: rates, tiers, hold, min, flags.
- Reconciliation: Paddle transactions vs commissions; missing/orphan.
- Fraud flags and audit.

## 8. Legal/tax/fraud

- Partner Program Terms; privacy/cookie update; FTC disclosure; brand/trademark.
- Tax: W-9/W-8BEN; invoice/self-billing; BD FX/tax and Bangladesh Bank rules with CA.
- Paddle acceptable-use rules apply to partners.
- Fraud: self-referral, existing customer, same domain/payment/payout, refund rate, coupon abuse, device/IP, fake signups, brand bidding, spam.
- Review/suspend/void; append-only audit.

## 9. Milestones/effort

| Milestone | Scope | Days |
|---|---|---:|
| M0 | Decisions, Paddle/Payoneer test, legal draft, final spec | 3–5 |
| M1 | Foundation, application, admin approval, partner shell | 5–7 |
| M2 | Attribution, checkout, webhook, commissions, refunds | 6–8 |
| M3 | Payouts, statements, emails, fraud, admin ops | 5–7 |
| M4 | Tiers, reseller/co-branded, coupons, automation/API, marketing, QA | 6–9 |

**Total:** ~25–36 dev days (6–8 weeks) + legal/payout setup.

## 10. Economics

Assumptions: Paddle ~5% + $0.50; COGS assumes the full included minutes are used (600 min ≈ $39.24, 1,000 min ≈ $65.40 at $0.0654/min); fees approximate.

| Plan | Price | COGS | Paddle | 20% | Left | 25% | Left | 30% | Left |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Standard | $275 | $39.24 | $14.25 | $55.00 | $166.51 (61%) | $68.75 | $152.76 (56%) | $82.50 | $139.01 (51%) |
| Premium | $375 | $65.40 | $19.25 | $75.00 | $215.35 (57%) | $93.75 | $196.60 (52%) | $112.50 | $177.85 (47%) |

- 20% base is safe; 25% tier healthy; 30% only high-volume/reseller.
- 30–35% across all partners is too thin after support/marketing.

## 11. Launch checklist

- $1 Payoneer payout tested; Paddle payout destination confirmed.
- Legal pages live; W-9/W-8BEN; terms acceptance.
- Indexes; feature flags; fraud checks; reconciliation.
- 3 friendly partners; first $50 payout; monitor 30 days.
- Support macros; status page; incident process.

## 12. Decisions

1. Paddle payout destination: Payoneer or BD bank? If BD bank, CA for funding Payoneer.
2. Payoneer Pay enabled? $1 test done?
3. Tier thresholds/rates approve? (20/25/30; reseller 25–35)
4. Reseller/co-branded at launch or M4 flag?
5. Full white-label out of scope—agree?
6. 20% lifetime + prospective change—agree?
7. $50/month/30-day hold—agree?
8. Masked customer names—agree?
9. Owner sign-off on the V1 legal/tax positions (`docs/partner/M00-LEGAL-CHECKLIST.md` §2).

## 13. Sources

- [Paddle payout](https://www.paddle.com/help/manage/get-paid/when-and-how-do-i-get-paid)
- [Paddle supported countries](https://www.paddle.com/help/start/intro-to-paddle/which-countries-are-supported-by-paddle)
- [Payoneer send payments](https://www.payoneer.com/send-payments/)
- [Payoneer bank accounts FAQ](https://payoneer.custhelp.com/app/answers/detail-eb/a_id/24615)
- [Payoneer withdraw funds](https://www.payoneer.com/withdraw-funds/)
- [Payoneer payments](https://payoneer.custhelp.com/app/answers/detail/a_id/20637/~/using-payoneer-to-make-payments)
- [PayPal send-only help](https://www.paypal.com/pm/cshelp/article/why-does-my-paypal-account-have-only-send-capabilities-help1027)
- [PayPal Payouts supported features](https://developer.paypal.com/payouts/supported-features)
- [Stripe payouts](https://docs.stripe.com/payouts)
- [Wise USD details](https://wise.com/help/articles/2810318/can-i-get-usd-account-details)
- [Mercury prohibited countries](https://support.mercury.com/hc/en-us/articles/28771710754580-Prohibited-countries)
- [Trolley FAQ](https://trolley.com/faqs/)
- [Bangladesh Bank FE Circular 37](https://www.bb.org.bd/mediaroom/circulars/fepd/sep302025fepd37e.pdf)
