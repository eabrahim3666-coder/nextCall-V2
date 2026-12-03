# NextCall Partner Program

> **Status:** M00 policy documented; M01 server foundation complete; M02 public partner site complete; M03 application flow complete. External payout/legal gates are still pending.
> **Branch:** `feature/partner-program-v1`
> **App surface:** public partner site at `/partners`; authenticated application at `/partners/apply` when the program flag is on. Terms are still draft.

## Canonical documents

| Document | Purpose |
|---|---|
| [V1-FINAL-SPEC.md](./V1-FINAL-SPEC.md) | Final V1 scope, modules, data model, event map, tests |
| [M00-POLICY.md](./M00-POLICY.md) | Partner program policy v1 |
| [M00-PAYOUT-SOP.md](./M00-PAYOUT-SOP.md) | Manual Payoneer payout SOP and $1 test |
| [M00-LEGAL-CHECKLIST.md](./M00-LEGAL-CHECKLIST.md) | CA/lawyer questions and legal document checklist |
| [PARTNER-TERMS-DRAFT.md](./PARTNER-TERMS-DRAFT.md) | Draft partner terms for legal review |
| [M01-FOUNDATION.md](./M01-FOUNDATION.md) | Collections, IDs, money, settings, flags, audit base |
| [M02-PUBLIC-SITE.md](./M02-PUBLIC-SITE.md) | Public `/partners` and `/partners/terms` pages, SEO, access, checks |
| [M03-APPLICATION.md](./M03-APPLICATION.md) | Clerk-authenticated application, validation, duplicates, terms acceptance |

## M00 exit criteria

| # | Criterion | Status |
|---|---|---|
| 1 | Final policy approved: 90-day first-touch, 20%, net formula, $50, 30-day hold | ✅ documented |
| 2 | Paddle payout method set to Payoneer | ⏳ external |
| 3 | Payoneer Pay / Send Payments enabled and confirmed for Bangladesh | ⏳ external |
| 4 | $1 Payoneer payout test completed with evidence | ⏳ external |
| 5 | CA/lawyer sign-off on tax, FX, terms, privacy, FTC | ⏳ external |
| 6 | Partner Terms v1 approved | ⏳ draft |
| 7 | Payout SOP approved | ✅ documented |

**Do not enable `PARTNER_PAYOUTS_ENABLED` until rows 2–6 are cleared.**
**Do not enable `PARTNER_PROGRAM_ENABLED` until the Partner Terms v1 are final.**
The feature flags are off by default and are not changed by this module.

## Module status

| Module | Scope | Status |
|---|---|---|
| M00 | Policy, payout SOP, legal checklist, terms draft | ✅ docs complete; external gates open |
| M01 | Foundation, data model, settings, flags, audit base | ✅ complete |
| M02 | Public partner site | ✅ complete |
| M03 | Application and terms acceptance | ✅ complete |
| M04 | Admin approval and audit | next |
| M05–M17 | Partner access through QA/launch | not started |

## Quick verification

```bash
node node_modules/vitest/vitest.mjs run tests/partner-foundation.test.ts tests/partner-application.test.ts
node node_modules/typescript/bin/tsc --noEmit
node node_modules/eslint/bin/eslint.js app/partners components/partners lib/partner tests/partner-application.test.ts --max-warnings=0
node node_modules/next/dist/bin/next build
```

Route checks:

| Flag | Route | Expected |
|---|---|---|
| off | `/partners`, `/partners/terms`, `/partners/apply` | `200` without auth; apply shows opening-soon state |
| on | `/partners/apply` signed out | `307` to `/sign-in?redirect_url=%2Fpartners%2Fapply` |
| on | `/partners/apply` signed in | Application form, or status card if an application exists |

The signed-in submit smoke test needs the local Astra database awake. See
[M03-APPLICATION.md](./M03-APPLICATION.md) for the full checklist.

Collection setup (safe to re-run):

```bash
npm run partners:init -- --dry-run
npm run partners:init
```

All partner document types share the one physical `partner_program` collection and
are separated by an `entity` field. See
[M01-FOUNDATION.md](./M01-FOUNDATION.md#storage-layout-and-uniqueness).

## Next module

M04 — admin approval and audit. Add the protected admin queue, review actions,
status transitions, rejection reasons, and `partner_audit_logs` writes. M03 only
creates append-only `pending` applications; it does not approve anyone or create a
partner record.
