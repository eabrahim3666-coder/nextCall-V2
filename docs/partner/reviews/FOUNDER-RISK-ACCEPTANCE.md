# Founder residual-risk acceptance — partner program launch

**Owner:** the founder / owner of NextCall (the person who runs `getnextcall.com`).
**Status:** accepted, recorded 2026-12-08.

---

## What this document is — and what it is not

It is **not** a legal review. It is not a lawyer's opinion, not a tax opinion,
and not an independent audit. It is the owner writing down, in one place, which
known risks they are accepting on their own account, so the decision is visible
later instead of hidden in a chat log.

The audit's blockers **B2** (independent legal read) and **B3** (CA/tax read) are
**not** closed by this document. They stay open until a real professional signs
off. Launching without them is the owner's accepted risk, listed below as R-1
and R-2.

## Accepted risks

| # | Risk | Why it matters | Accepted mitigation |
|---|---|---|---|
| R-1 | No independent lawyer has read the Partner Terms / Privacy / Pricing Policy. | A clause may be unenforceable or a mandatory consumer right may be missed in some jurisdiction. | Terms stay `draft`, program stays disabled until the owner explicitly enables it; refund window and cancellation wording are explicit and customer-friendly. |
| R-2 | No CA/tax review of commission, withholding and Payoneer payouts. | Wrong VAT/W-8 treatment or a missed filing obligation. | Payouts are manual and monthly; no payout runs until the owner releases it; minimum payout $50. |
| R-3 | Referral/commission marketing may breach local advertising rules. | Fines or takedowns. | Marketing kit (`docs/partner/M16-MARKETING-KIT.md`) requires disclosure; partners are contractually responsible for their own advertising. |
| R-4 | Anti-fraud controls are code-level, not operationally tested with real bad actors. | A fraudulent partner could earn commission before detection. | 30-day hold on every commission, manual payout approval, audit log on every admin action. |
| R-5 | Manual (customer-initiated) monthly renewal is new code. | A billing bug could charge or lock out a customer. | Feature ships **off** by default (`NEXT_PUBLIC_BILLING_MANUAL_MODE_ENABLED`), so no existing subscriber changes behaviour until the owner turns it on after sandbox testing. |
| R-6 | The partner program was reviewed only by the founder, not by a second person. | Blind spots in the founder's own reasoning. | This document makes the gap explicit; the roadmap keeps B2/B3 open. |

## What the founder accepts responsibility for

1. Enabling the partner program (`PARTNER_PROGRAM_ENABLED`, `PARTNER_TERMS_STATUS`)
   is a business decision the founder makes and can reverse.
2. Any commission rate, hold period, or program change published before B2/B3
   are closed is at the founder's own risk.
3. Payouts are sent by a human. Nothing pays out automatically.

## Still open (not covered here)

- B1 — deploying the partner branch to production.
- B2 — independent legal review.
- B3 — CA / tax review.
- B7 — cookie consent banner.

Signature line (fill in when printed): ______________________  Date: __________
