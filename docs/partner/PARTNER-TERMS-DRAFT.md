# NextCall Partner Program Terms — Draft v1

> **DRAFT — NOT LEGAL ADVICE. NOT EFFECTIVE UNTIL BANGLADESH LAWYER REVIEW.**
> Replace every `[PLACEHOLDER]` before publishing.

## 1. Parties

These Partner Program Terms (“Terms”) are between **NextCall** (“NextCall”, “we”, “us”), a business registered in Bangladesh under Trade License `[TRADE LICENSE]`, and the approved partner (“Partner”, “you”).

## 2. Acceptance

By submitting an application or using the partner dashboard, you accept these Terms and the NextCall Privacy Policy. If you do not agree, do not apply or participate.

## 3. Independent contractor

You are an independent contractor. Nothing in these Terms creates employment, agency, partnership, joint venture, franchise, or reseller status. You have no authority to bind NextCall or make promises on its behalf.

## 4. Eligibility

You must:

- be at least 18 years old;
- provide accurate business, contact, tax, and payout information;
- be approved by NextCall;
- comply with these Terms, applicable law, Paddle’s acceptable-use rules, and Payoneer’s terms;
- not be a NextCall employee, contractor, founder, related entity, or existing customer of the business you refer.

NextCall may reject or revoke approval at its discretion, subject to applicable law.

## 5. Application and approval

- Applications are reviewed manually.
- NextCall may request more information.
- Approval creates a unique partner code (`P...`) and dashboard access.
- NextCall may refuse, suspend, or terminate participation for fraud, policy violations, or legal/compliance risk.

## 6. Referral link and attribution

- Your referral link is `/r/[code]`.
- A signed referral cookie may be stored for **90 days**.
- **First-touch wins.** If a valid first-touch attribution already exists, a later partner click will not overwrite it.
- One customer/business may be attributed to only one partner.
- Existing customers, self-referrals, related parties, and referrals that violate these Terms are not eligible.
- Attribution persists for the customer lifetime, including renewals.
- NextCall may override attribution only with a documented reason and audit log.

## 7. Commission

- Base commission: **20%** of Eligible Net Revenue.
- “Eligible Net Revenue” means Paddle’s finalized transaction total, minus applicable taxes and Paddle fees, minus excluded items.
- Excluded items include trials, top-ups, one-time fees, and any item NextCall designates in writing.
- Commission is earned only from a Paddle `transaction.completed` event.
- Renewals earn commission for the original attributed partner.
- Commission records are snapshots of the rate, revenue, fee, tax, currency, and policy version at the time of the transaction.
- NextCall does not use frontend prices or plan prices for commission calculations.

## 8. Holds, refunds, and chargebacks

- Commission is `pending` for **30 days** before it becomes `available`.
- Refunds and chargebacks reverse commission proportionally.
- If commission was already paid, the reversal creates a negative balance that offsets future commissions.
- Commission may be held or voided during fraud or compliance review.
- No retroactive rate changes; historical commission snapshots are not recalculated.

## 9. Payout

- Minimum payout: **$50**.
- Payouts are monthly; one open request at a time.
- Request by the 5th; target payment by the 20th, or the next run.
- Payout provider: **Payoneer only** in V1. No PayPal, Stripe, Wise, Mercury, Trolley, or bank wire.
- You must maintain a verified Payoneer account and provide your Payoneer email.
- NextCall does not store your bank account details; Payoneer does.
- NextCall allocates available commissions to your payout through immutable payout items.
- NextCall may reject or delay a payout for verification, fraud review, tax, or legal reasons.
- NextCall absorbs the Payoneer send fee in V1; your commission is not reduced by that fee.
- You are responsible for Payoneer’s fees, FX conversion, and your own bank’s charges.

## 10. Taxes

- You are responsible for your own income tax, VAT/GST, and local registrations.
- NextCall may collect a W-9 (US) or W-8BEN/W-8BEN-E (non-US) before payout.
- NextCall may withhold tax if required by law.
- NextCall does not provide tax advice.

## 11. Marketing rules

You must:

- use only approved brand assets and claims;
- include a clear affiliate disclosure;
- comply with FTC and local advertising rules;
- avoid spam, unsolicited bulk messages, fake reviews, income guarantees, and misleading “official” claims;
- avoid paid search on NextCall brand terms or confusingly similar terms;
- avoid cookie stuffing, hidden iframes, malware, traffic manipulation, or incentivized fake signups;
- stop using NextCall marks after termination.

NextCall may revoke asset access and require corrections.

## 12. Customer data

- NextCall may show you the business name, reference ID, plan, date, status, customer payment, eligible revenue, and commission.
- NextCall will not show you the customer’s personal name, email, phone, calls, recordings, transcripts, or other personal data.
- You must not attempt to identify, contact, or profile customers.
- You must comply with applicable privacy and data-protection laws.

## 13. Fraud and enforcement

Prohibited conduct includes self-referral, existing-customer referral, related-party referral, fake signups, payment-method abuse, refund abuse, brand bidding, spam, and traffic manipulation.

NextCall may:

- flag and review activity;
- request evidence;
- suspend future commissions;
- void specific commissions;
- terminate your participation.

Every manual adjustment, void, suspension, or override will have a documented reason, admin ID, timestamp, and audit log.

## 14. Termination

- Either party may terminate with 30 days written notice.
- Vested unpaid commissions remain payable, subject to holds, refunds, chargebacks, fraud review, and applicable law.
- Future commissions stop after termination.
- You must stop using NextCall marks and remove referral links.
- Surviving clauses: payment, tax, confidentiality, IP, indemnity, limitation of liability, and dispute resolution.

## 15. Intellectual property

- NextCall owns its name, logo, software, content, and marks.
- NextCall grants you a limited, revocable, non-exclusive, non-transferable license to use approved marketing assets during the Term.
- You may not modify, sublicense, or register marks confusingly similar to NextCall.

## 16. Confidentiality

You must protect non-public information you receive, including commission rates, customer data, product roadmap, and business metrics. This obligation survives termination.

## 17. Disclaimers

NextCall does not guarantee income, traffic, conversions, or any specific result. The program and dashboard are provided “as is” to the extent permitted by law.

## 18. Limitation of liability

To the extent permitted by law, NextCall is not liable for indirect, incidental, special, consequential, or punitive damages, or lost profits. NextCall’s total liability is limited to the commissions payable to you in the 3 months before the claim.

## 19. Indemnity

You indemnify NextCall against claims, losses, and costs arising from your marketing, audience, content, tax obligations, or breach of these Terms.

## 20. Changes

NextCall may change these Terms prospectively with at least 30 days notice. Continued participation after the notice period means acceptance. Historical commission snapshots are not recalculated.

## 21. Governing law and disputes

These Terms are governed by the laws of `[JURISDICTION]`. Disputes will be resolved in `[COURT/ARBITRATION]`, subject to applicable law.

## 22. Contact

`[PARTNER EMAIL]`

---

**Annex A — Commission formula**

```text
gross_cents = Paddle totals.total
tax_cents = Paddle totals.tax
paddle_fee_cents = Paddle totals.fee
eligible_cents = gross_cents - tax_cents - paddle_fee_cents
commission_cents = round(eligible_cents * 2000 / 10000)
```

**Annex B — Payout example**

```text
$100 available
$80 payout request
$80 allocated to payout items
$20 remains available
```
