# M03 — Application and Terms Acceptance

> **Status:** complete. Validation tests, typecheck, lint, and production build pass. A signed-in live submit against the shared `partner_program` collection was verified and the test data removed.
> **Route:** `/partners/apply`
> **Gate:** `PARTNER_PROGRAM_ENABLED`

## Purpose

Replace the temporary M02 application placeholder with the real partner application.
The form collects the information needed for manual review, stores one append-only
application per approved applicant, and records which version of the Partner Program
Terms was accepted.

There is no instant approval and no automatic partner creation in this module.
Approval, partner records, and referral codes belong to M04 and M05.

## Access rules

| State | Result |
|---|---|
| `PARTNER_PROGRAM_ENABLED` is off | Public “Applications are opening soon” page. No sign-in required. |
| Program on, signed out | Redirect to `/sign-in?redirect_url=%2Fpartners%2Fapply`. |
| Program on, signed in, no application | Application form. |
| Program on, signed in, pending application | “Application received” status page with reference and submitted details. |
| Program on, signed in, approved application | Approval status page. |
| Program on, signed in, rejected application | Rejection status page with support path. |
| Program on, database lookup fails | Service-unavailable state. The form is not shown. |

The page is `noindex,nofollow` in every state.

There is deliberately **no separate draft-terms bypass**. The program flag must stay
off until the Partner Terms v1 are legally approved. The terms page continues to show
its draft banner; the application only records acceptance of the current configured
version (`PARTNER_TERMS_VERSION = 'v1'`).

## Fields

All fields are required except the second social profile.

| Field | Validation | Stored as |
|---|---|---|
| Business name | 2–120 characters after whitespace collapse | `business_name`, `business_name_key` |
| Contact email | Valid email, max 254 characters, lowercased | `email`, `email_key` |
| Country | 2–80 characters | `country` |
| Website or primary social profile | Required; http/https only; no credentials; hostname must contain a dot; max 300 characters | `website` |
| Another social profile | Optional; same URL rules as above | `social` when present |
| Audience | 10–1,000 characters | `audience` |
| Promotion plan | 30–4,000 characters | `promotion_plan` |
| Payoneer email | Valid email, max 254 characters, lowercased | `payout_email`, `payout_email_key` |
| Tax form type | `W-9`, `W-8BEN`, or `W-8BEN-E` | `tax_form_type` |
| Terms | Checkbox required; submitted `terms_version` must equal the current version | `terms_version`, `terms_accepted_at` |

The form never asks for bank details, card numbers, Payoneer passwords, or any other
credential. The Payoneer email is only a payout destination reference for manual
transfers.

## Validation and security

- Shared validation runs on the client for usability and again on the server for trust.
- The server action re-checks the feature flag and the Clerk session before writing.
- Validation errors return a generic message plus field-level errors and the submitted
  values; the form remounts once so those values reappear.
- The action rate-limits submissions to **5 per Clerk user per hour**. The current
  limiter is in-process; a multi-instance deployment needs a shared limiter.
- Database read failures fail closed. They are never treated as “no application”.
- No application information is exposed on the public partner pages.

## Duplicate protection

A user may not create a second application while one is already on file, in any
status. The same normalized contact email may not be used by another application.
The duplicate messages do not reveal the existing application's status.

Concurrency controls:

- `_id` is deterministic per Clerk user and attempt:
  `papp:{clerkUserId}:{attempt}`. The first insert wins, so two concurrent
  submissions from the same account cannot create two open applications.
- `application_id` remains a random public identifier; the support reference is
  derived from it and never exposes the Clerk user id.
- The contact-email check is an application-level check. Astra collections have no
  unique index, so two different accounts submitting the exact same email in the
  same instant could still both pass. Volume is low in V1; a dedicated email
  reservation document is the follow-up if concurrent applications become common.

A rejected application is still on file. Re-application is handled by the partner
team in M04; the public form does not allow an immediate retry.

## Terms acceptance

The form includes a hidden `terms_version` field. The server compares it against
`PARTNER_TERMS_VERSION` and rejects a stale version even if the checkbox is checked.
On success the application stores:

- `terms_version`: the version accepted
- `terms_accepted_at`: the server timestamp of acceptance

The terms page stays labelled draft until the owner publishes the final terms.
Enabling the program flag before that point would accept applications against
unpublished terms and is not allowed.

## Stored document

Collection: `partner_program` (`entity: 'partner_application'`)

```ts
type PartnerApplicationDoc = {
  _id: string;                 // papp:{clerkUserId}:{attempt}
  application_id: string;      // papp:{uuid}
  clerk_user_id: string;
  type: 'affiliate';
  business_name: string;
  business_name_key: string;
  email: string;
  email_key: string;
  country: string;
  website: string;
  social?: string;
  audience: string;
  promotion_plan: string;
  payout_email: string;
  payout_email_key: string;
  tax_form_type: 'W-9' | 'W-8BEN' | 'W-8BEN-E';
  terms_version: string;
  terms_accepted_at: string;
  status: 'pending' | 'approved' | 'rejected';
  review_notes?: string;
  reviewed_by?: string;
  reviewed_at?: string;
  created_at: string;
  updated_at: string;
};
```

New applications start as `pending`. M04 owns status transitions and audit entries.

## User experience

- Signed-in applicants see their Clerk primary email prefilled as the contact email.
- The form is split into business, promotion, payout/tax, and terms sections.
- Errors focus the applicant on the affected field; the browser still performs its
  own required/format checks.
- The status page shows a stable support reference in the form `APP-XXXXXXXX`, the
  business name, contact email, submission date, and accepted terms version.
- Pending and approved pages avoid promising a review timeline.
- Rejected applicants get a support path rather than a dead end.

## Tests and verification

Automated:

```bash
node node_modules/vitest/vitest.mjs run tests/partner-application.test.ts tests/partner-foundation.test.ts
node node_modules/typescript/bin/tsc --noEmit
node node_modules/eslint/bin/eslint.js app/partners components/partners lib/partner tests/partner-application.test.ts --max-warnings=0
```

M03 tests cover normalization, required fields, length limits, URL protocol and
credential rejection, stale terms versions, tax form values, deterministic document
IDs, and support references.

Route smoke checks:

- Flag off: `/partners/apply` → `200` and the opening-soon copy.
- Flag on, signed out: `/partners/apply` → `307` to `/sign-in?redirect_url=%2Fpartners%2Fapply`.
- Flag on, signed in: form renders; submit writes one application and redirects to the
  status page; a second submit does not create another application.

Live signed-in check against the local Astra database:

- The form submitted and redirected to the pending status page with reference
 `APP-E74D0172`.
- The stored document had `entity: 'partner_application'`, `status: 'pending'`,
 `terms_version: 'v1'`, and a server `terms_accepted_at` timestamp.
- Re-inserting the same deterministic `_id` was rejected as a duplicate.
- The QA application and temporary Clerk test user were deleted after the check.

## Deferred to later modules

- Admin review, approve/reject reasons, and audit log writes: M04.
- Partner record, referral code, and dashboard access: M05.
- Decision emails and reminders: M15.
- Shared/distributed rate limiting: pre-launch hardening.
- Application editing or self-service re-apply: not in V1.
- Legal approval of the Partner Terms: external M00 gate.

## Launch gate

Do not enable `PARTNER_PROGRAM_ENABLED` in production until:

1. `partner_program` exists and `npm run partners:init` has been run.
2. The Partner Terms v1 are legally approved and the terms page is no longer draft.
3. The M00 payout and legal gates are cleared.
4. A signed-in application submit has been verified against the production database
   with a test account, then the test application has been removed.
