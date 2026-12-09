# M13 — Partner Admin Console

> **Status:** complete. Admin-only. Both partner feature flags remain off.
> **Branch:** `feature/partner-program-v1`

## What M13 adds

M13 turns the partner program from a working backend into an admin-operable system.
Admins can now find a partner, inspect their immutable commissions, see payout history,
browse the full commission ledger, export reconciled CSVs, and change the two settings
that are safe to edit in V1: the future default commission rate and the minimum payout.

Partner-facing routes are unchanged. No partner can read another partner's data, internal
fees, tax, Paddle fees, customer identity, calls, recordings, or transcripts through M13.

## Routes

| Route | Access | Purpose |
|---|---|---|
| `/admin/partners` | admin | Searchable partner directory, status filters, global counts, payable summary, CSV export |
| `/admin/partners/[id]` | admin | Partner profile, payout destination state, immutable policy snapshot, money cards, commissions, payout history |
| `/admin/partners/commissions` | admin | Internal commission browser with status, fee-state, and partner filters |
| `/admin/partners/commissions/[commissionId]` | admin | Immutable commission snapshot, fee-pending stop state, allocation links, append-only reversal history |
| `/admin/partners/settings` | admin | Flag status, current defaults, fixed V1 policy, settings editor, safety notes |
| `/api/admin/partners/export` | admin | Directory CSV; `503` when financial data is incomplete |
| `/api/admin/partners/commissions/export` | admin | Commission CSV; `503` when financial data is incomplete |
| `POST /api/admin/partners/settings` | admin | Validated rate/minimum update with audit |

The admin layout exposes one **Partner ops** entry with a pending-application badge and a
pathname-aware subnav for Applications, Directory, Commissions, Payouts, and Settings.
An approved application now links directly to its partner record when one exists.

## Money rules

The directory and detail pages use the canonical `PartnerPayoutBalance`, not a second
calculation invented for the console:

| Field | Meaning |
|---|---|
| `availableCommissionCents` | Net released commission, after reversals |
| `reservedCents` | Payout items still `allocated` |
| `paidCents` | Payout items marked `paid` |
| `payableCents` | Available minus allocated minus paid, floored at zero |
| `negativeCarryCents` | Partner debt carried forward |
| `pendingCents` | Commission still inside its 30-day hold |

Fee-pending commissions store `commission_cents = null`. M13 never converts that unknown
to zero. Directory net totals sum only `fee_status === 'known'` rows; commission rows keep
the amount unknown and show a fee-pending state instead of a fake `$0.00`.

Every financial read fails closed. If a collection scan hits its page cap, returns duplicate
rows, or a payout join fails:

- the directory payable card shows `—`, not `$0.00`;
- per-partner payable, reservations, paid totals, and commission counts show `—`;
- the commission browser masks allocated, paid, and unallocated values;
- the detail pages show an incomplete-data warning and avoid payout-derived totals;
- both CSV export routes return `503` instead of writing a partial file.

## Partner directory

- Search by business name, account email, partner code, partner ID, or country.
- Filter by partner status.
- Global status counts and payable summary across all partners, independent of filters.
- Masked payout destination. The full payout email never appears in the list or CSV.
- Commission count, current rate, and payable amount per partner.
- Link to the full partner record.

## Partner detail

The detail page shows the partner profile, payout-method state (`verified`, `pending`,
`missing`, or `stale`), the immutable rate/attribution/hold snapshot, and payout history.
The directory, partner detail, and CSV exports show only the masked destination. The raw
payout email remains on the protected approved-application detail, consistent with M04/M05,
and never appears in a partner-facing view or list export.

Commission rows expose internal gross, tax, Paddle fee, eligible revenue, rate, commission,
reversals, allocation, and payment links. The page labels this table as internal.

## Commission browser

- Filters: text search, commission status, fee status, and optional partner ID.
- Search covers commission ID, partner name/code/ID, business name, transaction ID,
  subscription ID, and NextCall payout reference.
- Internal columns include tax, Paddle fee, eligible revenue, net commission, reversal,
  paid, and held amounts.
- Composite payout rows show the partner-visible payout reference, Paddle/Payoneer
  reference on protected detail, payout status, item status, and allocated amount.
- CSV includes both NextCall's payout reference and the Payoneer transaction reference
  for reconciliation. It excludes partner and customer email addresses.

## Settings editor

V1 permits exactly two mutable defaults:

| Setting | Rule |
|---|---|
| `base_rate_bps` | Percentage with up to two decimals, `0`–`100`; stored as integer basis points |
| `min_payout_cents` | Dollar amount; cannot be below the `$50.00` policy floor |

Every real change requires an admin actor and a reason of at least 10 characters. A no-op
returns `changed: []` and writes no audit row. A successful change writes a `settings.update`
audit row with before/after editable values.

If the settings write succeeds but the audit write fails, the API reports `saved: true` and
refuses to pretend the operation failed. The admin must verify current values before retrying;
the system does not retry blindly.

The editor intentionally does not expose attribution model/window, hold days, payout cadence,
provider, terms version, or commission-policy version. Those are compile-time or immutable
snapshot values in V1. Changing the rate affects future approvals only; existing partner
snapshots are never rewritten.

## Access and privacy

- Every page and API route calls `requireAdmin()`.
- Partner-facing code never imports the admin modules.
- Admin CSVs are protected, sent with `Cache-Control: private, no-store`, and guarded
  against spreadsheet formula injection.
- Payout references are stable internal IDs (`NC-…`); the Payoneer transaction ID is
  stored separately and shown only on protected admin surfaces.
- Customer PII, call content, recordings, and transcripts are never selected or exported.

## Verification

```bash
npx vitest run tests/partner-admin.test.ts
npx vitest run
npx tsc --noEmit
npx eslint app/admin/partners app/api/admin/partners lib/partner/admin-*.ts tests/partner-admin.test.ts --max-warnings=0
npm run build
```

The M13 suite covers directory masking, missing payout state, fee-pending exclusion,
payable/reserved/paid math, incomplete-scan zeros, status summaries, search normalization,
settings parsing and the $50 floor, no-op changes, commission allocation links, filters,
summaries, CSV BOM/CRLF, and formula-injection protection.

At implementation time: full suite `368 passed / 3 skipped`, TypeScript clean, focused
ESLint clean, production build clean with all M13 routes registered as dynamic.

## Deliberate limits

- The directory and commission browser scan the shared partner collection in memory.
  Reads now throw at the 20,000-row cap instead of returning partial totals. A future
  scale-up should replace this with server-side pagination and indexed aggregates.
- There is no bulk approval, bulk payout, or partner editing in M13.
- Settings changes are audited but not versioned into a separate settings-history document.
  The audit log is the history.
- Email notifications for admin actions are deferred to M15.
- Both feature flags stay off. M13 is preparation, not launch authorization.

## External gates still open

Do not enable `PARTNER_PROGRAM_ENABLED` or `PARTNER_PAYOUTS_ENABLED` until these clear:

1. Paddle payout destination is set to Payoneer.
2. Payoneer **Pay / Send Payments** is enabled and confirmed for Bangladesh.
3. A `$1` test payout is completed with evidence.
4. The owner's V1 legal/tax decisions are recorded in `M00-LEGAL-CHECKLIST.md` §2–§4.
5. Partner Terms v1 is published by the owner (`PARTNER_TERMS_STATUS` set to `approved`).

The flags are safety kill switches, not missing features. M13 can be reviewed and tested
with both flags off.
