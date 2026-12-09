# M00 — Legal, Tax, and Compliance Record (V1)

> **Status:** owner-approved V1 business decisions, recorded 2026-12-09.
> This file is not legal or tax advice, and no lawyer or accountant has reviewed or
> approved the partner program. It records what the owner decided for V1 and the
> obligations NextCall already carries as a Bangladesh sole proprietorship.
> V1 does not wait on a professional sign-off, and no open review task is a launch
> condition.

## 1. Entity and program facts

| Item | Value |
|---|---|
| Legal entity | NextCall — sole proprietorship of Md. Emon Akon, Bangladesh |
| Trade licence | `TRAD/BCC/30653/2026` — issued 2026-09-27, valid to 2027-06-30 |
| Address | Holding No 0042, Bhuyian Mansion, Fakirbari Road, Barishal Sadar, Barishal - 8200, Bangladesh |
| Contact | support@getnextcall.com |
| Product | AI voice receptionist / call handling SaaS for businesses |
| Customer market | United States |
| Merchant of Record | Paddle (collects tax, issues the customer receipt) |
| Partner payout | Payoneer only — manual, monthly, USD |
| Partner type | Independent contractor, referral partner |
| Commission | 20% of eligible net revenue; no tiers in V1 |
| Attribution | 90-day first-touch; lifetime renewal |
| Minimum payout | $50, monthly, 30-day hold |
| Customer visibility | Business name only; no partner-side personal data |

## 2. Owner-approved V1 decisions

| # | Decision | Implemented in |
|---|---|---|
| D1 | **Disputes:** written notice → 30 days of good-faith negotiation → Bangladesh law → courts in Barishal, subject to mandatory consumer rights. There is no arbitration agreement. | Terms §17–18, Partner Terms §11 |
| D2 | **Indemnity:** the indemnified parties are "NextCall, its proprietor, employees, and contractors". No directors or officers. | Terms §15, Partner Terms §08 |
| D3 | **Commission:** `applicable_taxes` is the transaction tax Paddle collected from the customer and records on the finalized transaction; `processing_fees` is Paddle's own processing fee. Both are separate amounts from the same finalized transaction and each is deducted once. A missing or unparseable value leaves the commission pending — it is never estimated. | `lib/partner/commission.ts`, `tests/partner-commission.test.ts`, Partner Terms §06 |
| D4 | **Call recording consent:** universal consent-first gate for every US customer. Disclosure before Retell, Press 1 accepts, Press 2 transfers unrecorded where a number is configured, timeout/invalid means no consent, no recording or transcript is stored before consent. No per-state configuration and no customer switch to turn the gate off. | `app/api/webhooks/telnyx/voice/[secret]/` routes, `lib/call-consent*`, `docs/AI-PROVIDERS.md` |
| D5 | **Payouts:** Payoneer is the only V1 method, manual and monthly in USD. Each payout record keeps partner identity, the masked Payoneer destination, amount and currency, request/paid dates, reference where the provider gives one, and status. No tax form is mandatory for every partner; NextCall may ask for tax information when a payout requires it under applicable law. | `lib/partner/payout-store.ts`, `lib/partner/admin-payouts.ts`, Partner Terms §07/§09 |
| D6 | **Governing law:** Bangladesh law and the courts of Barishal, with a mandatory-law carve-out for a partner's own country. | Terms §18, Partner Terms §11 |

## 3. Position on the questions that used to block launch

| Question | V1 position |
|---|---|
| Do US partners need a W-9, and does NextCall file 1099? | No universal form and no filing duty is assumed in V1. NextCall asks for tax information only when a specific payout requires it under applicable law, and records what it received. |
| Do non-US partners need W-8BEN / W-8BEN-E? | Same rule. The application lets a partner pick a form type or leave it blank; no form is mandatory to apply or to be paid. |
| Which country's courts decide a dispute? | Barishal courts, subject to a mandatory consumer right that cannot be waived. This is the owner's V1 decision. |
| Is there an arbitration clause? | No. It was removed, and the Terms say so in plain words. |
| Is a cookie banner needed before launch? | The Service sets only session, partner-referral, Paddle-checkout, and short-lived OAuth-state cookies — no advertising or cross-site analytics cookies. A banner is added with the first such cookie, not before. |
| Who verifies call recording settings? | The owner, in the Telnyx and Retell portals, plus one real inbound call on a US number. This is an operational check (section 5), not a legal review. |

## 4. Genuinely mandatory, owned by NextCall

These are real obligations that do not depend on anyone's review:

- Keep the trade licence in force (expires 2027-06-30) and keep the business address current.
- File and pay Bangladesh income tax on NextCall's income, and keep Paddle settlement statements with the payout records that support them.
- Keep the records the bank requires for outward remittances to partners, and answer a bank query about a specific payout when it comes.
- Keep customer receipts and tax handling with Paddle as Merchant of Record; NextCall does not add its own sales tax to a price.
- Honour a supported data request from a partner or customer received at support@getnextcall.com.

## 5. Operational checks before the owner launches

- [ ] Telnyx: the voice connection has call recording disabled.
- [ ] Retell: the agent's data-storage setting matches `docs/AI-PROVIDERS.md`.
- [ ] One real inbound call on the production US number answers with the disclosure.
- [ ] Press 1 records and reaches the agent; Press 2 transfers without recording; timeout and an invalid key end the call with no recording.
- [ ] Clerk-protected dashboard pages load for a signed-in test account.
- [ ] `PARTNER_PROGRAM_ENABLED`, `PARTNER_PAYOUTS_ENABLED`, `PARTNER_EMAILS_ENABLED` stay `false` until the owner enables them.
- [ ] `PARTNER_TERMS_STATUS` stays unset (draft) until the owner publishes the final terms.

## 6. Review status

| Area | V1 status |
|---|---|
| Commercial policy | Approved by the owner — section 2 |
| Lawyer review | Not obtained and not required for V1 launch; no approval is claimed anywhere |
| Accountant / tax review | Not obtained and not required for V1 launch; routine tax handling is in section 4 |
| Paddle account terms | Handled operationally in [M00-PAYOUT-SOP.md](./M00-PAYOUT-SOP.md) |
| Payoneer account | Handled operationally in [M00-PAYOUT-SOP.md](./M00-PAYOUT-SOP.md) |

If a concrete requirement appears later — a withholding demand, a state filing, a bank query — handle it then, record the answer here, and adjust the Terms in a version bump.
