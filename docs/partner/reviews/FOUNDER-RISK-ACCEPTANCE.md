# Founder residual-risk acceptance — partner program launch

**Owner:** the founder / owner of NextCall (the person who runs `getnextcall.com`).
**Status:** accepted, recorded 2026-12-08; updated 2026-12-10 after the owner approved the
V1 legal positions below.

---

## What this document is — and what it is not

It is **not** a legal review. It is not a lawyer's opinion, not a tax opinion, and not an
independent audit. It is the owner writing down, in one place, which known risks they are
accepting on their own account, so the decision is visible later instead of hidden in a
chat log.

No lawyer or accountant has reviewed the partner program. Nothing in the repository, the
Terms, or this file claims otherwise. The remaining professional-review gap is a known,
accepted risk (R-1, R-2), not an unfinished task and not a launch gate.

## Owner-approved V1 decisions (closed)

These are business decisions taken by the owner for V1. They are no longer open review
items; the full record is in [../M00-LEGAL-CHECKLIST.md](../M00-LEGAL-CHECKLIST.md) §2.

| # | Decision |
|---|---|
| D1 | Disputes: written notice → 30 days of good-faith negotiation → Bangladesh law → Barishal courts, subject to mandatory consumer rights. No arbitration agreement. |
| D2 | Indemnity parties: "NextCall, its proprietor, employees, and contractors". No directors or officers. |
| D3 | Commission: transaction tax and Paddle processing fee are separate and each deducted once; a missing value leaves the commission pending instead of estimating it. |
| D4 | Call recording: universal consent-first gate for every US customer, with no per-state configuration and no customer off switch. |
| D5 | Payouts: Payoneer only, manual, monthly, USD. No tax form is universally mandatory; tax documents are requested only when a payout requires them under applicable law. |
| D6 | Governing law: Bangladesh law and the courts of Barishal, with a mandatory-law carve-out. |

## Accepted risks

| # | Risk | Why it matters | Accepted mitigation |
|---|---|---|---|
| R-1 | No independent lawyer has read the Partner Terms / Privacy / Pricing Policy. | A clause may be unenforceable or a mandatory consumer right may be missed in some jurisdiction. | The wording is the owner's V1 decision and is written plainly; the program stays disabled until the owner enables it; refund window and cancellation wording are explicit and customer-friendly. |
| R-2 | No accountant review of commission, withholding, and Payoneer payouts. | A routine filing detail, such as which document a specific payout needs, may have to be worked out on the way. | Payouts are manual and monthly; no payout runs until the owner releases it; a commission is never released from incomplete Paddle data; tax documents are requested only when a payout actually requires them. |
| R-3 | Referral/commission marketing may breach local advertising rules. | Fines or takedowns. | Marketing kit (`docs/partner/M16-MARKETING-KIT.md`) requires disclosure; partners are contractually responsible for their own advertising. |
| R-4 | Anti-fraud controls are code-level, not operationally tested with real bad actors. | A fraudulent partner could earn commission before detection. | 30-day hold on every commission, manual payout approval, audit log on every admin action. |
| R-5 | Manual (customer-initiated) monthly renewal is new code. | A billing bug could charge or lock out a customer. | Feature ships **off** by default (`NEXT_PUBLIC_BILLING_MANUAL_MODE_ENABLED`), so no existing subscriber changes behaviour until the owner turns it on after sandbox testing. |
| R-6 | The partner program was reviewed only by the founder, not by a second person. | Blind spots in the founder's own reasoning. | This document makes the gap explicit and keeps the professional-review gap visible as R-1/R-2. |

## What the founder accepts responsibility for

1. Enabling the partner program (`PARTNER_PROGRAM_ENABLED`, `PARTNER_TERMS_STATUS`)
   is a business decision the founder makes and can reverse.
2. Any commission rate, hold period, or program change published before professional
   review is at the founder's own risk.
3. Payouts are sent by a human. Nothing pays out automatically.
4. The operational checks in
   [../M00-LEGAL-CHECKLIST.md](../M00-LEGAL-CHECKLIST.md) §5 are done before launch.

## Professional review — not obtained, not a launch gate

- **B2 — independent legal review:** not obtained. The owner decided the V1 positions
  without it. Not a blocker.
- **B3 — accountant / tax review:** not obtained. The owner decided the V1 positions
  without it. Not a blocker.
- **B7 — cookie consent banner:** not needed for V1, because the Service sets no
  advertising or cross-site analytics cookies. It comes back if such a cookie is added.

## Still open

- B1 — deploying the partner branch to production (owner action, after review).

Recorded by the owner. Date: 2026-12-10.
