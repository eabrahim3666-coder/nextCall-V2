# M00 — Payout Readiness and Manual Payoneer SOP

> **Status:** SOP drafted. External payout gate is **not cleared yet**.
> **Rule:** Do not enable `PARTNER_PAYOUTS_ENABLED` until every gate item below is green.

## 1. Payout chain

```text
Customer → Paddle → NextCall (Paddle payout destination)
→ Payoneer → Partner's Payoneer account → Partner's bank
```

- Paddle does not pay partners directly.
- Partners never log in to Paddle.
- NextCall stores the partner's Payoneer email only, not bank details.
- Payoneer sends the actual partner payment in V1.

## 2. Gate checklist

| # | Gate | How to verify | Status |
|---|---|---|---|
| G1 | Paddle payout destination is set and verified | Paddle dashboard → Payouts / payment settings | ⏳ pending |
| G2 | Paddle payout lands in a usable Payoneer balance or approved BD bank account | Paddle payout details + bank/Payoneer statement | ⏳ pending |
| G3 | Payoneer account is fully verified | Payoneer dashboard | ⏳ pending |
| G4 | Payoneer **Pay / Send Payments** is enabled for this account | Payoneer dashboard → Pay | ⏳ pending |
| G5 | Payoneer can send to a Bangladesh-based partner's eligible receiving account | Payoneer support + small test | ⏳ pending |
| G6 | $1 test payment completed and reconciled | Paddle payout + Payoneer send + bank receipt | ⏳ pending |
| G7 | Fees, FX, and timing documented | Payoneer quote + statement | ⏳ pending |
| G8 | Tax, FX, and outward payment treatment recorded as owner V1 decisions | `M00-LEGAL-CHECKLIST.md` §2–§4 | ✅ recorded |
| G9 | Partner Terms v1 wording published | Owner sets `PARTNER_TERMS_STATUS` | ⏳ pending |
| G10 | Payout lock, audit, and statement tested | M12/M17 QA | ⏳ pending |

## 3. $1 test — exact procedure

1. Confirm Paddle payout destination and currency.
2. Confirm the Payoneer account can use **Pay / Send Payments**.
3. Add a test recipient (your own second Payoneer account or a consenting test partner).
4. Send **$1** with a clear reference: `NC-PARTNER-TEST-<date>`.
5. Record:
   - Payoneer transaction ID
   - amount sent
   - fee
   - FX rate (if any)
   - recipient received amount
   - settlement time
6. Download the receipt/statement.
7. Reconcile the $1 to the payout record and audit log.
8. Mark G1–G7 green only after evidence is attached.

**Do not run a real partner payout before the $1 test is green.**

## 4. Roles

| Role | Responsibility |
|---|---|
| Partner | Requests payout; maintains verified Payoneer account; provides tax form |
| Payout operator | Reviews request, allocates commissions, sends Payoneer payment, records reference |
| Payout approver | Approves/rejects; cannot be the same person as the sender for amounts above the review threshold |
| Finance/CA | Confirms tax/FX treatment and reconciles statements |

For V1, one admin may operate, but every sensitive action must still be audited. Add a second approver before volume grows.

## 5. Monthly schedule

| Day | Action |
|---|---|
| 1–5 | Partner submits payout request |
| 6–8 | Admin validates: available balance, one open request, KYC/tax status, fraud hold |
| 9–12 | Admin approves and allocates `payout_items` |
| 13–18 | Payoneer send + reference recorded |
| 19–20 | Mark paid; email statement; reconcile |
| 21+ | Late/failed requests move to next cycle |

## 6. Request validation

Before approval:

- [ ] Partner status is `approved` and not suspended.
- [ ] Partner has a verified Payoneer email; no bank details stored in NextCall.
- [ ] Request is at least **$50**.
- [ ] No other open payout request exists.
- [ ] Requested amount is less than or equal to `available` balance.
- [ ] All included commissions are past the 30-day hold.
- [ ] No `fee_pending` commission is included.
- [ ] No commission is under fraud review.
- [ ] Tax form status is acceptable; W-8BEN/W-9 on file if required.
- [ ] Request idempotency key is new.
- [ ] Negative balance or prior failed payout is accounted for.

## 7. Allocation rules

- Allocate from the oldest available commissions first.
- Create one `partner_payout_items` row per commission allocation.
- Partial allocation is allowed.
- Commission amount/rate snapshot is never edited.
- Sum of item allocations must equal the payout amount.
- Example:

```text
Commission A: $60 available
Commission B: $40 available
Partner requests: $80

Items:
  A → $60
  B → $20

Remaining:
  B → $20 available
```

- On reject/fail: set items to `released`; the released amount becomes available again.
- On paid: set items to `paid`; they cannot be reallocated.

## 8. Payoneer send procedure

1. Log in to the verified Payoneer business account.
2. Select **Pay → Pay to a recipient's Payoneer account** (or the confirmed equivalent).
3. Enter the partner's Payoneer email exactly as stored.
4. Select the funding balance/currency.
5. Enter the approved amount.
6. Add reference: `NC-<payout_id>`.
7. Review recipient, amount, fee, and FX rate.
8. Submit and save the confirmation.
9. Store only:
   - Payoneer transaction ID
   - amount
   - fee
   - FX rate
   - status
   - timestamp
   - masked destination
10. Mark payout `processing`; after settlement mark `paid` and email the partner.

Do not paste bank account numbers, card numbers, or full Payoneer credentials into notes, chat, or logs.

## 9. Failure and reversal

| Case | Action |
|---|---|
| Partner gave wrong Payoneer email | Reject/fail; release items; ask partner to fix; audit |
| Payoneer send fails | Mark `failed`; release items; retry next cycle |
| Duplicate request | Block; keep one; audit |
| Refund after paid | Reverse commission; create negative balance; offset future commissions |
| Chargeback after paid | Same as refund; flag partner if repeated |
| Fraud suspected | Hold payout; suspend future commissions; audit; request evidence |

## 10. Reconciliation

Monthly:

- Compare Paddle `transaction.completed` records to `partner_commissions`.
- Compare paid `payout_items` to Payoneer transaction IDs and bank/Payoneer statements.
- Report missing, orphan, duplicate, or amount-mismatch rows.
- Resolve before the next payout run.

## 11. The monthly payout record

Every paid month is written into the partner ledger so the number can be checked later
without opening Payoneer. Each record keeps:

| Field | Source in the data |
|---|---|
| Partner identity | `partner_id`, plus the partner's business name in the statement |
| Payoneer destination | `destination_masked` (the full address stays on the partner profile, not in the payout row) |
| Amount and currency | `amount_cents`, `currency_code` (USD in V1) |
| Dates | `requested_at`, `approved_at`, `paid_at` |
| Provider reference | `reference` — the Payoneer transaction ID when Payoneer returns one |
| Status | `status` plus the covered `payout_items` |

## 12. Evidence to keep

- Paddle payout statement
- Payoneer send confirmation
- Bank/Payoneer receipt
- Payout approval audit log
- Partner tax form status, if one was requested and received
- Monthly reconciliation report

Retention: keep the records with the business books; never store full bank credentials.

## 13. Current verdict

**Payout is not launch-ready.** The SOP is ready, but the external gates G1–G7 and G9 are pending and must be cleared with evidence. G8 (tax/FX treatment) is recorded as an owner V1 decision, not a professional sign-off.
