# NextCall Partner Program — Policy v1

> **Status:** product policy approved for implementation. The V1 legal/tax wording records
> owner-approved business decisions (see [M00-LEGAL-CHECKLIST.md](./M00-LEGAL-CHECKLIST.md));
> no lawyer or accountant approval is claimed.
> **Version:** `v1`. Material changes are prospective with at least 30 days notice.

## 1. Program scope

- V1 is a **referral partner program** only.
- Territory: global, subject to Paddle acceptable-use rules and applicable sanctions.
- Partners are independent contractors, not employees, agents, resellers, or franchisees.
- No tiers, reseller/co-branded pages, coupons, partner API, auto payout, multi-currency, or white-label in V1.

## 2. Eligibility

- 18+; valid account; accurate business and payout information.
- Approved application and accepted Partner Terms.
- Not a NextCall employee, contractor, founder, or related entity.
- Not an existing customer of the business being referred.
- No prohibited marketing: spam, misleading claims, brand bidding, cookie stuffing, incentivized fake signups, or unauthorized trademark use.

## 3. Application

- Partner signs in with Clerk and submits `/partners/apply`.
- Required: business name, email, country, website/social, audience, promotion plan, Payoneer email, terms acceptance.
- Optional: tax form type. Partner Program Terms section 07 says no single form is mandatory for every partner; NextCall asks for a form only when a specific payout requires it.
- No instant approval. Admin reviews and either approves, rejects, or requests more information.
- One application per partner/business; duplicate applications are blocked.

## 4. Referral tracking and attribution

- Referral link: `/r/[code]`; code format `P...`.
- Cookie: signed, HttpOnly, Secure, SameSite=Lax; **90 days**.
- Backend attribution record is the source of truth.
- **First-touch wins.** Once a valid first-touch attribution exists, a later partner click must not overwrite it during the 90-day window.
- One customer/business can have only one partner.
- Existing customer, self-referral, same domain/payment/payout, and related parties are blocked.
- Customer referral bonus and partner commission are mutually exclusive; if both would apply, the partner commission wins.
- Attribution persists for the customer lifetime, including renewals.
- Admin override is allowed only with a reason and audit log.

## 5. Commission

- Base rate: **20%** of eligible net revenue (`2000` basis points).
- Eligible net revenue:

```text
gross_cents = Paddle totals.total
tax_cents = Paddle totals.tax
paddle_fee_cents = Paddle totals.fee
eligible_cents = gross_cents - tax_cents - paddle_fee_cents
commission_cents = round(eligible_cents * rate_bps / 10000)
```

- Commission is created **only from `transaction.completed`**.
- Use Paddle finalized totals and fee. Never use frontend price, plan price, or a locally calculated tax estimate.
- Excluded: trials, top-ups, one-time fees, taxes, Paddle fees.
- Renewals earn commission for the original attributed partner.
- `tax_cents` is the transaction tax Paddle collected from the customer and `paddle_fee_cents` is Paddle's processing fee; they are separate fields of the same finalized transaction and each is deducted once.
- If Paddle does not provide `total`, `tax`, or `fee`, the commission is stored as `fee_pending` with no eligible amount, no commission, and no `available_at`; it is never estimated from a partial record.
- Commission records are immutable snapshots: rate, gross, tax, fee, eligible amount, policy version, currency.
- Refunds and chargebacks reverse commission proportionally.
- If commission was already paid, a negative balance is carried forward against future commissions.
- No retroactive rate changes. A new policy version applies only to future eligible transactions.

## 6. Hold and availability

- Commission starts as `pending`.
- Becomes `available` after **30 days** from the eligible transaction date, provided the transaction is not refunded, reversed, or under fraud review.
- `fee_pending` blocks availability until Paddle fee is known.

## 7. Payout

- Provider: **Payoneer only** (`payoneer_manual`). No PayPal, Stripe, Wise, Mercury, Trolley, or bank wire in V1.
- Minimum payout: **$50**.
- Monthly cycle; one open payout request per partner.
- Request deadline: 5th of the month; target payment by the 20th, or next run.
- 30-day hold applies before a commission is available for request.
- Payout requests allocate against `available` commissions through immutable `partner_payout_items`.
- Partial allocation is allowed. Example: $100 available → $80 request → $20 remains available.
- Admin workflow: `requested → approved → processing → paid`; reject/fail releases allocated amounts.
- NextCall absorbs the Payoneer send fee in V1; partner-facing commission is not reduced by it.
- Bank details are collected and held by Payoneer, not NextCall. NextCall stores only the partner's Payoneer email and masked destination.
- `PARTNER_PAYOUTS_ENABLED` remains off until the M00 payout gate is cleared.

## 8. Partner visibility and privacy

Partner dashboard may show:

- business name
- reference ID (`NC-...`)
- plan
- date
- status
- customer payment
- eligible revenue
- commission

Partner must **not** see:

- customer personal name
- customer email or phone
- calls, recordings, transcripts
- exact Paddle fee or tax amount
- internal margins or COGS

## 9. Marketing rules

- Use only approved brand assets and claims.
- Always include the affiliate disclosure.
- No income guarantees, fake urgency, fake reviews, or misleading “official” claims.
- No paid search on NextCall brand terms or confusingly similar terms.
- No spam, unsolicited bulk email, or messaging that violates platform rules.
- No cookie stuffing, hidden iframes, malware, or traffic manipulation.
- Partner is responsible for its own audience, claims, and compliance.

## 10. Fraud and enforcement

Prohibited: self-referral, existing-customer referral, related-party referral, fake signups, payment-method abuse, refund abuse, coupon abuse (future), brand bidding, spam, and traffic manipulation.

Actions:

- flag and review
- request evidence
- suspend future commissions
- void specific commissions
- terminate the partner

Every manual adjustment, void, suspension, or override requires:

```text
reason + admin_id + timestamp + audit_log
```

Vested unpaid commissions are honored unless the partner agreement or applicable law says otherwise. Unvested/fraudulent commissions may be voided.

## 11. Taxes

- Partner is responsible for its own income tax and any local registrations.
- Tax form type is optional at application time. No single form is mandatory for every partner, and a payout is not held back only because a form has not been filed.
- NextCall may ask for tax information or documentation when a specific payout requires it under applicable law, and records what it received.
- NextCall withholds only where the law requires it. Currency conversion and bank charges are third-party costs.
- NextCall does not provide tax advice.

## 12. Termination

- Either party may terminate with 30 days written notice.
- Approved but unpaid vested commissions remain payable, subject to holds, refunds, and fraud review.
- Future commissions on new customers stop after termination.
- A partner who leaves (`left`) keeps earning on renewals of customers already attributed, and keeps dashboard access to the ledger, statements, payout details, and payout requests so that balance can be withdrawn.
- Partner must stop using NextCall marks and remove referral links.
- Surviving clauses: payment, tax, confidentiality, IP, indemnity, limitation of liability, dispute resolution.

## 13. Changes

- Material changes require at least 30 days notice.
- Changes are prospective; historical commission snapshots are not recalculated.
- Continued participation after the notice period means acceptance.

## 14. Decisions and obligations

The V1 decisions behind this policy, and the obligations NextCall keeps in force, are recorded in [M00-LEGAL-CHECKLIST.md](./M00-LEGAL-CHECKLIST.md). This policy is not legal advice; it is the owner's V1 position, and it takes effect when the owner enables the program.
