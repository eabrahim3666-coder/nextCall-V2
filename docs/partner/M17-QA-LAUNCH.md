# M17 — QA, observability, and launch

> **Status:** QA tooling and the launch runbook are complete. The program has **not** been launched. All partner flags remain off, and no friendly-partner, payout-rail, or legal evidence has been fabricated.
> **Branch:** `feature/partner-program-v1`
> **Launch console:** `/admin/partners/launch` (admin only, read-only)

## What is in M17

| Piece | Location | Purpose |
|---|---|---|
| Read-only launch console | `app/admin/partners/launch/page.tsx` | Flags, automated checks, live counters, manual gates, launch and rollback order |
| Launch policy | `lib/partner/launch-policy.ts` | Pure readiness checks; never returns secret values |
| Launch counters | `lib/partner/launch-store.ts` | Eight bounded counts; fails closed when the database is unavailable |
| Smoke test | `scripts/partner-smoke.mjs` | Read-only checks for public routes, auth, assets, and cron rejection |
| Tests | `tests/partner-launch.test.ts` | Nine tests for ready, blocked, attention, and redaction branches |
| This runbook | `docs/partner/M17-QA-LAUNCH.md` | Test matrix, sandbox, friendly partners, reconciliation, rollback, go/no-go |

The launch console is not a control panel. It cannot enable a flag, send mail, retry a
notification, or move money. Flags are environment values and require a deploy or runtime
configuration change.

## Current readiness

| Area | State |
|---|---|
| Code through M16 | Complete and committed |
| Automated unit tests | 169 partner tests passing; 409 project tests passing, 3 skipped |
| Production build | Passing locally |
| Local smoke test | 11 passed, 0 failed against a production build |
| Partner flags | Off (`PARTNER_PROGRAM_ENABLED`, `PARTNER_PAYOUTS_ENABLED`, `PARTNER_EMAILS_ENABLED`) |
| Terms | Draft; launch console blocks production |
| Astra schema | Existing empty collection; the four notification allow-list fields are missing |
| Resend | Key present; existing `updates@getnextcall.com` sender |
| Demo number | Not published |
| Product screenshots | Not in the repository |
| Three friendly partners | Not run |
| Payout rail / $1 test | Not evidenced |
| Scheduler | Not configured, by instruction |

Everything in the last five rows is an external input. Do not turn a checkbox green from a
code comment.

## Test matrix

Run automated checks first:

```bash
node node_modules/vitest/vitest.mjs run
node node_modules/typescript/bin/tsc --noEmit
node node_modules/eslint/bin/eslint.js app/partners app/partner app/r app/admin/partners app/api/partner app/api/admin/partners app/api/cron/partner-notifications app/api/cron/partner-statements app/api/business/onboard app/api/webhooks/paddle app/api/checkout/paddle app/api/cron/release-partner-commissions components/partners lib/partner tests/partner-launch.test.ts --max-warnings=0
node node_modules/next/dist/bin/next build
```

Then run the smoke test against the deployed origin:

```bash
SMOKE_BASE_URL=https://www.getnextcall.com npm run partners:smoke
```

On PowerShell:

```powershell
$env:SMOKE_BASE_URL = 'https://www.getnextcall.com'
node scripts/partner-smoke.mjs
```

The smoke script needs no secrets. It checks:

| Check | Expected |
|---|---|
| `/api/health` | `200` healthy, or `503` degraded with a warning |
| `/partners` | `200` with program copy |
| `/partners/terms` | `200` with terms copy |
| `/r/NOTAREALCODE` | Redirect to `/`; no crash |
| `/partner` signed out | Redirect to Clerk sign-in |
| `/partner/assets` signed out | Redirect to Clerk sign-in |
| `/admin/partners` signed out | Redirect, never `200` admin content |
| Banner PNG | `200`, `image/png`, non-trivial size |
| Banner SVG | `200`, SVG content type, valid `<svg>` body |
| Both partner cron routes anonymously | `401`; no job runs |

### Manual end-to-end matrix

Use a staging database and Clerk test accounts. Record IDs and outcomes, never customer
names, emails, phone numbers, or tax data in the repo.

| # | Surface | Scenario | Pass condition |
|---|---|---|---|
| 1 | Public | All flags off; open `/partners`, `/partners/terms`, `/partners/apply` | Public pages render or show the closed state; no application write |
| 2 | Access | `/partners/apply` signed out | Clerk redirect with return URL; no form data leak |
| 3 | Application | Submit valid application, then duplicate and invalid input | One pending application; duplicate/invalid rejected with a useful message |
| 4 | Admin review | Approve one, reject one, approve with a bad code, retry a valid approval | Partner + code reservation created once; audit row each time; no partial partner on failure |
| 5 | Partner access | Pending, rejected, suspended, approved accounts open `/partner` | Correct status shell; approved sees only their own data |
| 6 | Referral | Valid code with UTMs; invalid code; flag off; unknown query keys | `302 /?ref=CODE` plus allow-listed UTMs; click row + signed first-touch cookie only on valid, enabled code |
| 7 | Attribution | Signup with valid, expired, missing, self, and existing-customer contexts | One attribution only for a valid first touch inside 90 days; blocks work; no commission at signup |
| 8 | Checkout | Paddle `subscription.created` then `transaction.completed` | One partner subscription link; one deterministic 20% commission; eligible net excludes tax and Paddle fee |
| 9 | Fee correction | `transaction.updated` after a missing fee | Corrects only the `fee_pending` snapshot; replay is a no-op |
| 10 | Refund | Partial refund, full refund, chargeback, replay | One reversal row per adjustment; proportional or full; no duplicate; negative carry-forward visible |
| 11 | Ledger | Advance clock or use an approved test record past 30 days | `pending` becomes `available` once; release is idempotent; risk review blocks release |
| 12 | Earnings | Partner earnings, CSV, closed month statement | Totals match ledger; CSV has partner-safe fields only; a month is immutable once closed |
| 13 | Payouts | Below `$50`, at `$50`, two concurrent requests, reject, fail, paid with reference | Below minimum refused; one open request per partner; reservation locks exact commissions; reject/fail releases; paid requires reference |
| 14 | Admin money | Admin directory, commission detail, payout detail, exports | Amounts match components; partial financial scans show `—`, never an optimistic zero; export refuses partial data |
| 15 | Risk | Suspend partner, review/void commission, void reserved commission, reinstate | State transitions audited with a reason; reserved void refused; payout approval blocked while risk is not clear |
| 16 | Email | Queue while flag off; enable; send; force failure; stale send | Nothing sends while off; one row per event key; failed is admin-retryable; `sent_unknown` is not bulk-retried; no PII in templates |
| 17 | Statements | Queue previous UTC month twice | First run creates statement messages once; replay is idempotent |
| 18 | Marketing | `/partner/assets` as approved/pending/signed-out; copy caption; UTM link | Approved sees real code, six assets, disclosure, demo state; others blocked; unknown UTMs dropped |
| 19 | Launch console | `/admin/partners/launch` as admin, non-admin, signed out | Admin sees counts/checks; non-admin redirects; database failure shows blocked, not zero |
| 20 | Security | IDOR on partner IDs, admin routes, cron routes, webhook signatures | Ownership enforced; admin gate enforced; cron rejects missing/wrong secret; webhook rejects bad signature |

## Sandbox setup

### Isolation

Use a **separate Astra database or keyspace** for staging. The program uses one physical
collection (`partner_program`) for every entity, so pointing staging at production would mix
test and real money records.

| Input | Staging rule |
|---|---|
| Astra | Separate database/keyspace; same init script; never delete a production collection to reset |
| Clerk | Test users with `+staging` aliases or a dedicated test tenant |
| Paddle | Test/sandbox account if the current Paddle setup supports it; otherwise a low-value real transaction with written finance approval |
| Resend | Send only to approved test inboxes; use a clear subject prefix |
| Payoneer | Do not connect a real destination until the payout gate; use masked test data for UI checks |
| Demo line | A monitored test line, or leave `PARTNER_DEMO_NUMBER` unset |

### Start order

1. Copy `.env.local.example` or the deployment environment into a staging environment.
2. Set `PARTNER_PROGRAM_ENABLED=false`, `PARTNER_PAYOUTS_ENABLED=false`, `PARTNER_EMAILS_ENABLED=false`.
3. Run `npm run partners:init -- --verify`. It is read-only and fails if the collection is absent or missing allow-list fields. For a new database, run `npm run partners:init` first, then verify. The existing live collection must include `notification_id`, `event_key`, `next_attempt_at`, and `sent_at`; an existing collection is never altered by the script.
4. Start the app and run the smoke script.
5. Enable the program flag only in staging.
6. Create test applications and approve one.
7. Enable email only after Resend is configured and a test recipient is agreed.
8. Keep payouts off until the payout rail is proven.

### Cleanup

Do not bulk-delete audit, commission, payout, or notification rows. Use the admin flows to
reject, void, fail, or reverse test records. If the staging database must be discarded,
discard the whole isolated database after exporting the evidence. Never run a destructive
script against production to “clean up” a test.

## Three friendly partners

These are real early partners, not fake revenue. Get written consent to be named internally
and to receive launch communications. Run them one at a time.

For each partner:

1. Send the application link; confirm the terms version they accepted.
2. Approve manually; verify the code and immutable policy snapshot.
3. Ask them to share their real link once, with no invented testimonial.
4. Have a genuine business click, sign up, and complete a real low-risk purchase.
5. Verify exactly one attribution, one subscription link, and one commission.
6. Check the 30-day hold date and the partner-safe earnings view.
7. Confirm the notification row and the absence of PII.
8. Record the application ID, partner ID, click ID, business ID, commission ID, and
   notification ID in the launch log. Do not record names or payment details.

**Do not** bypass the 30-day hold, create a fake paid commission, or refund a genuine
purchase just to make a test pass. A payout-path test needs a separate approved `$1`
Payoneer test and, if necessary, an eligible existing balance. If the hold prevents a
full payout before launch, record the payout as pending and validate the rail separately.

Exit criteria: all three complete application → approval → attribution → checkout →
commission; at least one reversal is exercised in staging; no manual database repair.

## Reconciliation

The launch console is the first stop. It shows actionable counts, not a full ledger.

### Before enabling payouts

- Admin directory payable totals equal the sum of available commissions minus reserved
  amounts and negative carry-forward for the same currency.
- Every payout amount equals the sum of its allocated items.
- A commission is reserved by at most one open payout.
- A paid payout has a Payoneer reference and paid timestamp.
- A rejected or failed payout released its items and guard.
- No commission is both `reversed` and reserved.
- Every reversal points to one commission and one adjustment; replay is a no-op.
- Closed statements reconcile to the ledger for the same UTC month.

### Notification reconciliation

- `failed`: inspect the admin inbox; retry only that row.
- `sent_unknown`: never bulk retry. Check the Resend dashboard, decide whether a manual
  resend is safe, and record the decision.
- `queued` older than one hour with a configured sender: check the scheduler and the
  sender logs.
- `sending` older than the lease window: treat as unknown until investigated.

### Evidence

Record the date, operator, environment, counts, sample IDs, and any variance. Do not paste
full Payoneer addresses, tax IDs, bank details, or customer PII into the launch log.

## Observability

| Signal | Where | Action |
|---|---|---|
| Failed notifications | `/admin/partners/notifications`; launch console | Review and retry only `failed` |
| Unknown sends | Launch console | Inspect provider; no bulk retry |
| Commission risk review | Launch console; commission detail | Resolve before payable sign-off |
| Open payouts | Launch console; payout queue | Review aging and references |
| Application backlog | Launch console; applications | Keep review time bounded |
| Health | `/api/health` | `503` means a required environment variable is missing |
| Cron success | Hosting scheduler logs | Expect notifications frequently; statements monthly; release daily |
| Webhook failures | Hosting logs; Paddle dashboard | Investigate 5xx and signature failures |
| Admin actions | `/admin/partners/audit` | Use for incident reconstruction |

Recommended alerts (not configured by this module):

- failed notification count > 0 for 15 minutes;
- any new `sent_unknown`;
- no notification-cron success for 26 hours;
- no commission-release success for 26 hours;
- open payout older than 5 business days;
- Paddle webhook 5xx rate above baseline;
- Astra read/write error spike.

The launch console is read-only and uses bounded counts. It is not a substitute for a
metrics provider or a pager.

## Rollback

### Immediate

1. Turn off `PARTNER_PAYOUTS_ENABLED`.
2. Turn off `PARTNER_EMAILS_ENABLED`.
3. Turn off `PARTNER_PROGRAM_ENABLED`.
4. Pause the notification, statement, and commission-release schedules.
5. Stop manual payout actions until the incident is understood.

### Code

Redeploy the last reviewed commit. Keep the database and audit rows. Do not delete
notifications, commissions, payouts, or reversal rows to “reset” the program; those rows
are the evidence needed to reconcile money.

### Communications

Tell affected partners what happened, what is paused, and when the next update will come.
Do not promise a payout date that finance has not approved.

### After

Re-run the smoke test, inspect failed/unknown notifications, reconcile open payouts, and
record the incident interval and root cause. Re-enable one flag at a time, starting with
the program flag, and only after a second reviewer signs off.

## Launch day order

| Step | Action | Owner | Evidence |
|---|---|---|---|
| 1 | Freeze the candidate commit; deploy with flags off | Engineering | Commit SHA, deployment ID |
| 2 | Astra schema check; recreate while empty or add the four fields | Engineering | `--verify` pass, field count |
| 3 | Legal terms approval and tax/disclosure review | Founder/legal | Signed approval |
| 4 | Payout rail and `$1` Payoneer test | Finance | Test reference, amount, date |
| 5 | Smoke test against production | Engineering | 11/11 pass output |
| 6 | Enable program; run 3 friendly partners | Founder/ops | IDs in launch log |
| 7 | Enable email; send internal + one partner test | Ops | Notification IDs, received confirmation |
| 8 | Enable payouts after the rail evidence | Founder/finance | Written go/no-go |
| 9 | 24-hour watch | Ops | Counts and incident log |

**Scheduler:** configure only after go/no-go. The app does not create schedules, and this
module does not add a `vercel.json` cron. Suggested endpoints and cadence are documented in
[M15-EMAILS.md](./M15-EMAILS.md); the commission release route is
`/api/cron/release-partner-commissions`.

## Go/no-go

All must be true before production traffic:

- [ ] 169 partner tests (409 project tests, 3 skipped), typecheck, partner lint, and production build pass on the candidate commit.
- [ ] Smoke test passes against the production origin.
- [ ] `npm run partners:init -- --verify` passes; collection reachable; no missing fields.
- [ ] `CRON_SECRET`, Resend key, sender, and support reply-to verified.
- [ ] Partner Terms v1 approved; `PARTNER_TERMS_STATUS` changed to `approved` only with
  written legal sign-off, and the terms version bumped if the text changed.
- [ ] Paddle → Payoneer destination and Bangladesh payout eligibility confirmed.
- [ ] `$1` test payout evidence recorded.
- [ ] Three friendly partners completed, with no manual data repair.
- [ ] Demo line and real screenshots ready, or explicitly announced as unavailable.
- [ ] Support owner, incident contact, and rollback rehearsal confirmed.
- [ ] Scheduler owner and alert destination confirmed.
- [ ] Second reviewer signs the launch log.

If any box is unchecked, keep all flags off. The launch console will show the automated
blockers, but it cannot prove legal, payout, or partner evidence.

## Known boundaries

- The local smoke test checks only HTTP contracts, not database writes or money math.
- The launch console counts documents; it does not recompute ledger arithmetic.
- Email delivery depends on Resend and the scheduler; queueing works while the email flag is off.
- The marketing kit has no product screenshots and no demo number until they are supplied.
- Terms remain draft in code until legal approval.
- No cron job or external monitor is configured by this module.

## Related

- [M00-POLICY.md](./M00-POLICY.md)
- [M00-PAYOUT-SOP.md](./M00-PAYOUT-SOP.md)
- [M00-LEGAL-CHECKLIST.md](./M00-LEGAL-CHECKLIST.md)
- [M15-EMAILS.md](./M15-EMAILS.md)
- [M16-MARKETING-KIT.md](./M16-MARKETING-KIT.md)
