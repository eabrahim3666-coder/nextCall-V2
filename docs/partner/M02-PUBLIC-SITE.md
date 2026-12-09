# M02 — Public Partner Site

> **Status:** complete.
> **Scope:** public marketing page, draft program terms, and the temporary
> application entry point. The real application form is M03.

## 1. Routes

| Route | Purpose | Access | Indexing |
|---|---|---|---|
| `/partners` | Public program landing page and CTA | Public | Indexable |
| `/partners/terms` | Partner Program Terms v1 draft | Public | Indexable |
| `/partners/apply` | Temporary M03 placeholder | Public | `noindex, nofollow` |

The three routes are explicitly listed in `proxy.ts`. They do not require
Clerk sign-in and do not read partner data. When M03 adds the real application,
the page itself must enforce sign-in; the public proxy entry is only the entry
point.

## 2. Page structure

### `/partners`

The landing page is a server component. It contains:

- sticky program header and shared footer
- hero: "Recommend NextCall. Earn 20%."
- trust strip: 20%, 90-day first-touch window, 30-day hold, $50 minimum
- audience cards for agencies, creators/communities, and SaaS partners
- four-step process: apply, get link, make intro, earn on payments
- commission formula and illustrative $100 → $20 example
- program rules: first touch, no existing customers, disclosure, no spam,
  renewals, refunds, and minimal payout data
- partner dashboard preview
- native `<details>` FAQ
- final CTA to `/partners/apply`

All numbers come from `lib/partner/constants.ts` where practical. The 20%
example is marked **illustrative**, not a projection or guarantee.

### `/partners/terms`

A server-rendered draft with 14 sections: eligibility, application, tracking,
commission, holds/refunds, payouts, taxes/FX, marketing/disclosure, prohibited
conduct, termination, changes, privacy, disclaimers, and governing law.

The draft banner is controlled by:

```ts
PARTNER_TERMS_STATUS = 'draft'
```

When legal approves the terms, change the constant to `'final'` and update the
version if the approved text differs. The page already supports both banner
states.

### `/partners/apply`

This is intentionally a placeholder for M03:

- says applications are opening soon;
- lists the information the form will request;
- warns applicants not to send bank, card, or Payoneer credentials;
- is `noindex, nofollow`;
- links back to the program and draft terms.

M03 replaces this page. Do not collect application data until server-side
validation, duplicate checks, and terms-version acceptance are in place.

## 3. Shared components

`components/partners/PartnerShell.tsx` provides the public header/footer:

- logo and "Partner Program" label;
- desktop links to How it works, Earnings, FAQ, Program terms, Apply now;
- mobile keeps the logo and Apply CTA;
- footer links to the program, application, and terms;
- affiliate disclosure, no-guarantee notice, and Payoneer third-party notice.

The main site footer also links to `Partner Program` and `Partner Terms`.

## 4. Content and policy guardrails

The public copy is limited to V1 referral-partner facts:

- 20% base rate; 90-day first-touch attribution; renewals paid to the
  original partner;
- 30-day hold; $50 minimum; monthly manual Payoneer payouts;
- approval required; no existing customers or self-referrals;
- one customer/business can have one partner;
- exact Paddle fee and tax amounts are not shown;
- no guaranteed income, tiers, reseller rights, co-branding, coupons,
  partner API, automatic payouts, multi-currency, or white-label.

Required disclosures appear in the hero fine print, footer, FAQ, and terms.
Payout-path language is `Customer → Paddle → NextCall → Payoneer → partner
bank`, but the public page only says Payoneer and does not expose internal
fees or margins.

## 5. SEO and metadata

- `/partners` title: `NextCall Partner Program — Earn 20% Recurring Commission`
- `/partners/terms` title: `Partner Program Terms | Next Call`
- canonical URLs use `https://www.getnextcall.com`
- Open Graph and Twitter metadata on the landing page
- `FAQPage` JSON-LD on `/partners`, built from the same visible FAQ data
- `/partners/apply` is deliberately excluded from indexing

No sitemap route exists in this app yet, so no sitemap change was made.

## 6. Verification

Run:

```bash
node node_modules/typescript/bin/tsc --noEmit
node node_modules/eslint/bin/eslint.js app/partners components/partners/PartnerShell.tsx components/footer.tsx proxy.ts --max-warnings=0
node node_modules/next/dist/bin/next build
```

The production build reports `/partners`, `/partners/terms`, and `/partners/apply`
as `○ (Static)`. A production `next start` smoke test returned 200 for all three
without an auth redirect.

Manual checks completed:

| Check | Result |
|---|---|
| `/partners`, `/partners/terms`, `/partners/apply` return 200 without auth | pass |
| `/partners` CTA points to `/partners/apply` | pass |
| Terms link is present in header, footer, and hero fine print | pass |
| Affiliate disclosure appears above the fold and in footer | pass |
| No positive guaranteed-income claim | pass |
| Desktop rendering of all three routes | pass |
| 390 px rendering and no horizontal overflow | pass |
| No page-specific console errors | pass |

## 7. Deferred to later modules

- M03: Clerk-authenticated application form, validation, duplicate checks,
  and terms acceptance.
- M04: admin review and approval.
- M05–M12: partner access, dashboard, links, attribution, commissions,
  ledger, statements, and payouts.
- M13–M17: admin operations, risk/audit, email, assets, QA/launch.

## 8. Launch gate

A public marketing page is not launch approval. Before accepting applications
or enabling payouts, the M00 external gates still apply: Payoneer payout
destination confirmed, Payoneer send capability verified, a $1 test payout
recorded, the owner's V1 decisions recorded in `M00-LEGAL-CHECKLIST.md`, and Partner
Terms v1 published by the owner.
`PARTNER_PAYOUTS_ENABLED` stays off until those gates clear.
