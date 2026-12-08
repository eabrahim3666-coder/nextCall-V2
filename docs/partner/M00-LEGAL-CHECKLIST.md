# M00 — Legal, Tax, and Compliance Checklist

> **Important:** This is a preparation checklist, not legal or tax advice. A Bangladesh CA/lawyer must review and sign off before launch.

## 1. Entity and program facts

| Item | Current value / action |
|---|---|
| Legal entity | NextCall (verify exact registered name) |
| Trade license | `TRAD/BCC/30653/2026` (verify) |
| Location | Barishal, Bangladesh |
| Product | AI voice receptionist / call handling SaaS |
| Merchant of Record | Paddle |
| Partner payout | Payoneer only, manual, V1 |
| Partner type | Independent contractor; referral partner |
| Commission | 20% of eligible net revenue; no tiers in V1 |
| Attribution | 90-day first-touch; lifetime renewal |
| Minimum payout | $50 monthly; 30-day hold |
| Customer visibility | Business name only; no personal data |

## 2. Questions for the CA

### Tax and payments

1. How is the Paddle payout treated for Bangladesh income tax and VAT?
2. Is the partner commission a deductible marketing/acquisition expense? What documentation is required?
3. Is there withholding tax (WHT) on partner commissions? At what rate?
4. Do US partners need a W-9 and 1099? Does Paddle's Merchant of Record status change this?
5. Do non-US partners need W-8BEN or W-8BEN-E? Who collects and stores it?
6. Is there a US–Bangladesh tax treaty benefit? How is it documented?
7. How should invoices/self-billing work for partner commissions?
8. What VAT/GST treatment applies to partner services, if any?
9. How should refunds, chargebacks, and negative balances be treated for tax?
10. Are there transfer-pricing or permanent-establishment issues if a partner is outside Bangladesh?

### Foreign exchange and banking

11. If Paddle pays into a Bangladesh bank account, what export-proceeds declaration and reporting apply?
12. If Paddle pays into Payoneer, how should the funds be documented and brought into Bangladesh?
13. What Bangladesh Bank / FE circular rules apply to outward partner payments via Payoneer?
14. What is the correct purpose code and supporting documentation for partner commission payments?
15. Are there limits, approvals, or reporting duties for monthly payouts to foreign partners?
16. How should FX gains/losses be recorded?

## 3. Questions for the lawyer

### Partner agreement

1. Does the draft Partner Terms properly establish independent-contractor status?
2. Are commission, hold, refund, chargeback, negative-balance, and termination clauses enforceable?
3. Is the 90-day first-touch attribution and lifetime renewal commission clearly defined?
4. Is the “one partner per customer” rule enforceable?
5. Are audit, suspension, void, and clawback rights sufficient?
6. Is the limitation-of-liability clause appropriate?
7. What governing law and dispute-resolution clause should apply?
8. Are sanctions, anti-bribery, and prohibited-marketing clauses needed?

### Privacy and marketing

9. Does the 90-day referral cookie require consent, notice, or a cookie banner?
10. What is the lawful basis and retention period for click data (IP hash, UA hash, country, path)?
11. Is showing only the business name (no personal data) sufficient for partner reporting?
12. What privacy-policy and cookie-policy updates are required?
13. Does the partner disclosure satisfy FTC/affiliate disclosure requirements?
14. Are there Bangladesh data-protection or cross-border transfer requirements?
15. Do partner marketing assets need trademark/license terms?

## 4. Documents to prepare

- [ ] Partner Program Terms v1
- [ ] Privacy Policy update (partner/click data, cookies)
- [ ] Cookie Policy update (90-day referral cookie)
- [ ] Affiliate disclosure / FTC text
- [ ] Partner marketing guidelines
- [ ] Independent contractor / no-employment clause
- [ ] Tax form collection policy (W-9/W-8BEN/W-8BEN-E)
- [ ] Invoice/self-billing template
- [ ] Payout policy and payout schedule
- [ ] Refund/chargeback/negative-balance policy
- [ ] Sanctions and prohibited-marketing policy
- [ ] Data retention and deletion policy
- [ ] Payout reconciliation and audit policy

## 5. Sign-off

| Reviewer | Area | Status | Date | Notes |
|---|---|---|---|---|
| Bangladesh CA | Tax, VAT, WHT, FX, banking | ⏳ pending | | |
| Bangladesh lawyer | Contract, privacy, marketing, enforceability | ⏳ pending | | |
| Paddle | Payout method, acceptable use, tax forms | ⏳ pending | | |
| Payoneer | Pay/Send Payments, recipient eligibility, fees | ⏳ pending | | |
| NextCall founder | Commercial policy | ✅ documented | | |

## 6. Launch blocker

Do not launch paid partner acquisition or enable payouts until:

- CA and lawyer sign-off are recorded.
- Partner Terms and privacy/cookie pages are live.
- Paddle and Payoneer gates in [M00-PAYOUT-SOP.md](./M00-PAYOUT-SOP.md) are green.
- Tax-form handling is tested: the application accepts no form selected (section 07 keeps no form mandatory until the US withholding position is settled), and the partner record stores a form type when one is chosen.
- Refund/chargeback/negative-balance handling is tested.
