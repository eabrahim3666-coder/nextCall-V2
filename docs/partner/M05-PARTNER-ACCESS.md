# M05 — Partner Access and Profile

> **Status:** complete.
> **Module scope:** partner-only access after approval, gate states, read-only profile,
> Payoneer payout email, payout-method change, and append-only audit.
> **Not in this module:** dashboard metrics (M06), referral links/clicks (M07), payouts
(M12), tax collection (M15), or email delivery (M15).

## Purpose

M05 opens the partner dashboard to approved partners. Every other applicant sees a
safe state that explains what is happening without exposing partner data. Approved
partners can review their immutable application snapshot and change only the email
connected to their Payoneer account.

A partner who left the program (`left`) keeps access to the ledger, statements, payout
settings, and payout requests, because commission keeps accruing on renewals of
customers already attributed to them (Partner Program Terms section 11). They do not
receive new referrals and their overview stays in the paused state.

```text
signed out              → Clerk sign-in with /partner return URL
no application          → start-an-application state
application pending     → manual-review state
application rejected    → not-approved state
partner approved        → overview + settings
partner suspended/other → paused state
program flag off        → paused state
```

## Routes and access

| Route | Purpose | Access |
|---|---|---|
| `/partner` | Gate and approved partner overview | Signed in; approved for dashboard data |
| `/partner/settings` | Read-only profile and payout email form | Approved or `left` partner |
| `POST /api/partner/payout-method` | Validate and save the Payoneer email | Signed in and approved; JSON |

The layout redirects signed-out visitors to
`/sign-in?redirect_url=%2Fpartner`. The settings page redirects non-approved users
back to `/partner`. The API rejects signed-out requests with `401`, non-approved
partners with `403`, and validation failures with `400`.

Business name, contact email, program type, tax form, and partner code are
read-only. A partner who needs those changed is directed to support rather than
given a silent editing path. No customer names, emails, phone numbers, calls,
recordings, or transcripts are displayed.

## Gate states

| State | What the user sees |
|---|---|
| No partner, no application | Program explanation and **Start an application** |
| Pending application | Reference, business name, submitted date, support link |
| Rejected application | Same reference details plus a neutral not-approved message |
| Suspended or other partner status | Paused state; dashboard and settings are locked |
| Left the program | Overview is paused; ledger, statements, payout settings, and payout requests stay open |
| Approved | Business profile, code, approval date, payout destination, verification state |
| Lookup failed | Retry/support state; no partial data is shown |

A rejected applicant can contact support. M05 does not promise a decision email
because email delivery is not implemented until M15.

## Payout method flow

Payoneer is hard-coded for V1 with `payout_provider: 'payoneer_manual'`.
NextCall stores only the payout email. It never asks for bank details, card
numbers, Payoneer credentials, or passwords.

On a valid change:

1. Trim and lowercase the email; reject empty, malformed, or over-254-character values.
2. Require an existing partner with `status: 'approved'`. The write is guarded by
 that status and the indexed current payout-email key, so a concurrent change or
 suspension returns `409` instead of overwriting the newer value.
3. Treat the same normalized email as a no-op: no write and no audit entry.
4. Store `payout_email`, `payout_email_key`, and the masked destination.
5. Reset `payout_method_verified_at` to `null`; the partner team must re-verify the
   destination before the next payout.
6. Write a `payout_method.change` audit entry with the actor, target partner, and
   masked before/after destinations.

The overview and settings show **Verified for payout** only when a valid
`payout_method_verified_at` timestamp exists. Otherwise they show
**Awaiting partner-team verification**. A no-op has no audit and keeps the existing
verification timestamp.

## Audit invariants

- Audit entries are append-only; there is no update or delete helper.
- Shared collection `partner_program`; audit documents carry `entity: 'partner_audit'`.
- Required fields: `audit_id`, `actor`, `action`, `target`, `reason`, `created_at`.
- The payout change target is the `partner_id`; the actor is the Clerk user id.
- Before/after values contain only the provider and masked payout email.
- The update does not report success if the audit write fails.

## Files

| File | Responsibility |
|---|---|
| `lib/partner/profile.ts` | Payout email validation and payout verification state |
| `lib/partner/account.ts` | Approved partner authorization, payout update, audit |
| `app/partner/layout.tsx` | Auth gate, dashboard shell, program-only footer |
| `app/partner/page.tsx` | Gate states and approved overview |
| `app/partner/settings/page.tsx` | Read-only profile, tax form, payout settings |
| `app/partner/settings/_components/PayoutMethodForm.tsx` | Client payout email form |
| `app/api/partner/payout-method/route.ts` | Authenticated payout update API |
| `app/partners/apply/page.tsx` | Approved applicant gets a dashboard link |
| `tests/partner-profile.test.ts` | Email normalization and verification-state tests |

## Verification performed

```bash
node node_modules/vitest/vitest.mjs run tests/partner-foundation.test.ts tests/partner-application.test.ts tests/partner-review.test.ts tests/partner-profile.test.ts
node node_modules/typescript/bin/tsc --noEmit
node node_modules/eslint/bin/eslint.js app/partner app/api/partner app/partners/apply lib/partner tests/partner-profile.test.ts --max-warnings=0
node node_modules/next/dist/bin/next build
```

Live QA on `http://localhost:3103` covered:

- approved overview, read-only profile, and payout settings for an approved partner;
- a valid Payoneer email change reset verification, updated the masked destination,
  and wrote exactly one masked `payout_method.change` audit;
- resubmitting the same email returned `changed: false` and did not add an audit;
- malformed and empty emails were rejected without writes;
- pending, rejected, suspended, no-application, and non-approved settings states;
- signed-out `/partner` redirected to Clerk with `/partner` as the return URL.

## Deferred

- Overview metrics, referral cards, and earnings: **M06**.
- Referral link and click tracking: **M07**.
- Tax-form collection and decision emails: **M15**.
- Payout requests and admin payout workflow: **M12**.
- Admin partner operations and broader audit views: **M13**.

## Exit criteria

| Criterion | Status |
|---|---|
| Approved partners reach the dashboard; everyone else is safely gated | ✅ |
| Profile is read-only and limited to approved data | ✅ |
| Only the Payoneer payout email can be changed | ✅ |
| Payout changes reset verification and write masked audit | ✅ |
| No customer personal data is displayed | ✅ |
| Unit, type, lint, and production build checks | ✅ |
| Email delivery | ⏳ deferred to M15 |
