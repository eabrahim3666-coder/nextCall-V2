# NextCall Partner Program

> **Status:** M00 policy documented; M01 server foundation complete; M02 public partner site complete. External payout/legal gates are still pending.
> **Branch:** `feature/partner-program-v1`
> **App surface:** public partner site live at `/partners`; application form is M03.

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
The feature flags are off by default and are not changed by M01.

## Module status

| Module | Scope | Status |
|---|---|---|
| M00 | Policy, payout SOP, legal checklist, terms draft | ✅ docs complete; external gates open |
| M01 | Foundation, data model, settings, flags, audit base | ✅ complete |
| M02 | Public partner site | ✅ complete |
| M03 | Application and terms acceptance | next |
| M04–M17 | Admin approval through QA/launch | not started |

## M01 quick verification

```bash
node node_modules/vitest/vitest.mjs run tests/partner-foundation.test.ts
node node_modules/typescript/bin/tsc --noEmit
```

Collection setup (safe to re-run):

```bash
npm run partners:init -- --dry-run
npm run partners:init
```

## Next module

M03 — application and terms acceptance. Replace the temporary `/partners/apply`
placeholder with the Clerk-authenticated partner application, server-side
validation, duplicate protection, and terms-version acceptance. M02 remains
static and does not depend on M01 settings being present in the database.
