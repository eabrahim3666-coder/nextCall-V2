# M14 — Fraud, Risk, and Audit

> **Status:** complete. Admin-only operations. Both partner feature flags remain off.
> **Branch:** `feature/partner-program-v1`

## What M14 adds

M14 adds a deliberate, auditable stop path for suspected fraud or abuse. Before M14,
an admin could approve an application and manage payouts, but could not freeze new
commissions, freeze releases, or invalidate one specific commission without pretending
it was a Paddle refund.

Every M14 action requires a substantive reason, records the admin actor, and writes an
append-only audit entry. The feature flags are unchanged and still default to off.

## Risk states

Partner risk is stored separately from partner status:

| State | Meaning | New commissions | Releases | Payout requests | Forward payout actions |
|---|---|---|---|---|---|
| `clear` | No risk block | ✅ | ✅ | ✅ | ✅ |
| `review` | Investigate before paying | ✅ | ❌ | ❌ | ❌ |
| `payout_hold` | Do not move money | ✅ | ❌ | ❌ | ❌ |
| status `suspended` | Partner is stopped | ❌ | ❌ | ❌ | ❌ |

Suspension is a partner status change, not a fourth risk state. Reinstatement returns
the partner to `approved`, sets `reinstated_at`, and preserves the prior suspension
timestamp and reason. The risk state is not silently cleared by reinstatement; clear it
explicitly if the review is finished.

Commission risk has two states: `clear` and `review`. Reviewing an `available` commission
moves it back to `pending`, so it immediately leaves payable money. Clearing review leaves
it pending; the release cron re-evaluates the hold and partner guards before releasing it.

## Enforcement

Every guard is server-side. UI hiding is only a convenience.

| Path | Behavior |
|---|---|
| New subscription or renewal commission | A non-approved partner is skipped with `partner_suspended`; Paddle retries stay skipped |
| Release cron | Skips commission review, manual voids, suspended partners, and any non-clear partner risk |
| Partner payout request | Rejected with `403` while suspended, under review, or on payout hold |
| Admin approve / process / paid | Rejected with `409` while any risk block applies; reject and fail remain available |
| Review or void a reserved commission | Rejected with `409` while an `allocated` payout item exists |

An unrecognized stored risk value is treated as a block by the money guards even though
admin display normalizes it to `clear`. This is a fail-closed choice for a manual database
edit or migration mistake.

The open-payout guard is intentional. Voiding a reserved commission while its payout can
still be marked paid would send money for an invalid commission. The admin must reject or
fail that payout first, which releases the allocation.

## Manual void versus Paddle refund

| Aspect | Paddle refund / chargeback | Manual admin void |
|---|---|---|
| Trigger | `adjustment.created` / `adjustment.updated` | Admin decision |
| Original gross/tax/fee snapshot | Never rewritten | Never rewritten |
| Stored status | `reversed` | `reversed` plus `voided_at`, `voided_by`, `void_reason` |
| Partner label | `Reversed` | `Voided` |
| Reversal amount | Refund-derived, cumulative | Unpaid net remaining on the commission |
| Already-paid portion | Remains settled | Remains settled and becomes negative carry under the existing balance rule |

A manual void is refused when the commission is already reversed or already voided. It
does not auto-clawback money from the partner. Paid allocations stay recorded; the existing
negative-carry calculation offsets them against future commissions.

The void update touches only the reversal bucket and void metadata. `gross_cents`,
`tax_cents`, `paddle_fee_cents`, `eligible_cents`, `rate_bps`, and `commission_cents` are
not modified. This preserves reconciliation and preserves the original evidence.

## Audit

New actions:

- `partner.risk` — review, payout hold, or clear.
- `partner.suspend` and `partner.reinstate`.
- `commission.risk` — review or clear.
- `commission.void`.

The audit writer only inserts. No M14 code updates or deletes audit rows. Corrections are
new entries, and the audit viewer is read-only.

Reasons are trimmed, collapse internal whitespace, and must be 10–1000 characters. The
reason is stored in the audit row and on the partner or commission document. If the state
write succeeds but the audit write fails, the API returns a 500 that says the change was
saved but not audited and must not be repeated blindly.

The admin audit viewer reads the newest 500 indexed rows and filters in memory. There is
deliberately no new index on the audit `target`, because the shared database index budget
is limited. The page warns when the scan limit is reached and states that it is not a legal
archive. Use database backups or a future export job for long-term retention.

## Routes and UI

| Route | Access | Purpose |
|---|---|---|
| `/admin/partners/audit` | admin | Bounded recent audit viewer, action filter, text search, before/after details |
| `POST /api/admin/partners/[id]/risk` | admin | Partner review, payout hold, clear, suspend, reinstate |
| `POST /api/admin/partners/commissions/[commissionId]/risk` | admin | Commission review, clear, manual void |

The partner detail page has a risk panel above the financial cards. The commission detail
page has a review/void panel with explicit warnings for open allocations and paid amounts.
The payout detail page warns that forward actions are blocked and that reject/fail releases
allocations. The partner payout page shows a neutral pause notice without the internal
reason or admin identity.

Directory and commission lists add short review, hold, void, and reinstatement notes
without changing existing financial columns.

## CSV exports

Admin partner CSV adds `risk_status`, `payout_blocked`, and `reinstated_at`. Admin commission
CSV adds `risk_status`, `partner_status`, `partner_risk_status`, `voided_at`, `voided_by`, and
`void_reason`. These are internal exports; the void reason is appropriate for reconciliation.
Partner-facing earnings CSV remains partner-safe and does not expose internal risk notes.

## Operating checklist

1. Suspected fraud on a partner: open the partner, start `review` or `payout_hold`, and write
   a factual reason. Review blocks releases and payouts; `payout_hold` blocks payouts and
   releases while preserving commission history.
2. If new commissions must stop, use **Suspend partner**. This stops initial and renewal
   commissions. It does not delete history.
3. If a single commission is fraudulent, use commission **Review** first. If it is reserved
   in an open payout, reject or fail that payout, then void the commission.
4. Void only the specific commission. Do not mark a payout paid and then void as a substitute
   for a refund; the two records have different meanings.
5. After evidence is resolved, clear commission review and partner risk explicitly. Clearing
   does not pay immediately; the release cron and payout thresholds still apply.
6. Reinstate a suspended partner only after the evidence review and any required legal or
   policy decision. Reinstatement keeps the suspension history.
7. If the UI reports “saved but audit failed,” do not repeat the action. Verify the current
   state and escalate to engineering.

## Deliberate limits

- No automated fraud scoring. M14 provides controls and evidence, not an accusation engine.
- No per-partner feature flag; the existing flags are program-level kill switches.
- No unvoid action. A mistaken void is corrected by a new audited adjustment, not by editing
  history.
- No automatic clawback. Paid money is recovered through negative carry under the existing
  balance rules.
- No email or notification. M15 owns delivery.
- The audit viewer is recent history, not a complete legal archive.
- A payout hold does not erase the 30-day clock; it only prevents release. Once cleared, the
  cron can release a commission whose hold has already elapsed.
- The release cron pages past blocked rows with a 5,000-row scan budget and returns
  `truncated: true` when that budget is exhausted. A very large held backlog may need a
  follow-up run, but held rows no longer consume the fixed release count.

## Verification

```bash
node node_modules/vitest/vitest.mjs run tests/partner-risk.test.ts
node node_modules/vitest/vitest.mjs run
node node_modules/typescript/bin/tsc --noEmit
node node_modules/eslint/bin/eslint.js app/admin/partners app/api/admin/partners lib/partner tests/partner-risk.test.ts --max-warnings=0
node node_modules/next/dist/bin/next build
```

Manual checks with flags off:

| Check | Expected |
|---|---|
| `/admin/partners/audit` signed out | Clerk redirect, no audit rows |
| `POST /api/admin/partners/[id]/risk` signed out | `401`, no write |
| Partner risk with a short reason | `400`, no state change, no audit |
| Suspend an approved partner | Status `suspended`, new commissions skipped, audit row written |
| Reinstate | Status `approved`, suspension history preserved, audit row written |
| Review an available commission | Status `pending`, not released, audit row written |
| Void a commission reserved in an open payout | `409`, no change |
| Void an unpaid commission | `reversed`, `Voided` label, original snapshot unchanged |
| Void a partially paid commission | Only unpaid net reversed; paid portion becomes negative carry |
| Admin payout approve under a risk hold | `409`; reject/fail still work |
| Audit viewer beyond 500 rows | Warning that older entries may exist |

Both `PARTNER_PROGRAM_ENABLED` and `PARTNER_PAYOUTS_ENABLED` must stay off until the
external legal and payout-test gates in [M00-POLICY.md](./M00-POLICY.md) clear.
