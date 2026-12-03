# M04 — Admin Application Review

> **Status:** complete.
> **Module scope:** protected queue, application detail, approve/reject, partner creation,
> partner code reservation, rejection reasons, and append-only audit.
> **Not in this module:** email delivery (M15), partner self-service (M05+), payouts
> (M12), or automated fraud checks (M14).

## Purpose

M04 turns a submitted `partner_application` into a reviewed decision. Every
application is reviewed by hand. Approval creates the partner record and a unique
referral code; rejection creates no partner record. Both decisions require a written
reason and are stored with the reviewer id and timestamp in the append-only audit log.

```text
pending application
  ├─ approve + reason → partner doc + code reservation + application.approve audit
  └─ reject  + reason → application.rejected + application.reject audit
```

## Routes and access

| Route | Purpose | Access |
|---|---|---|
| `/admin/partners/applications` | Queue with search, status filter, and counts | Admin only |
| `/admin/partners/applications/[id]` | Full application review and decision | Admin only |
| `POST /api/admin/partners/applications/[id]` | Approve/reject mutation | Admin only, JSON |

Access is enforced in all three places with `requireAdmin()`. Signed-out requests are
redirected to Clerk; direct unauthenticated API calls return `307` / `401`, never data.
The queue is linked from `/admin` with a pending-count badge.

`[id]` accepts either the deterministic application `_id` or the human reference
`APP-XXXXXXXX`. The queue links with the reference so the URL stays readable.

## Decision flow

### Approval

1. Validate the admin id and the review reason (5–1000 characters after whitespace
   normalization).
2. Load the application and require `status: 'pending'`.
3. Reuse the partner for that Clerk user when one already exists; otherwise reserve a
   random partner code and insert a new `partner` document.
4. Mark the application `approved` with an optimistic update filtered on
   `status: 'pending'`. If another reviewer already changed it, the update loses the
   race and a newly created partner is deleted and its code released. A pre-existing
   partner is never rolled back.
5. Write the `application.approve` audit entry using the admin id, application
   reference, reason, and before/after status.

### Rejection

1. Validate the admin id and reason.
2. Require a pending application.
3. Set `status: 'rejected'`, `reviewed_by`, `reviewed_at`, and `rejected_reason`.
4. Write the `application.reject` audit entry.

Both actions use a compare-and-set style update, so the first reviewer wins and the
application cannot flip between approved and rejected.

## Data written

| Entity | Approval | Rejection |
|---|---|---|
| `partner_application` | `approved`, reviewer fields, review note | `rejected`, reviewer fields, review note, rejection reason |
| `partner` (`partner:{clerk_user_id}`) | Created/reused; code, policy snapshot, payout email, masked destination | Not created |
| `partner_code_reservation` (`code:{CODE}`) | Created atomically before the partner insert | Not created |
| `partner_audit` | `application.approve` | `application.reject` |

Partner profile snapshot includes the current policy settings:

- `rate_bps`
- `attribution_model` and `attribution_window_days`
- `hold_days` and `min_payout_cents`
- `commission_policy_version` and `terms_version`
- `payout_provider: 'payoneer_manual'`
- `tax_form_status: 'missing'` (forms are collected later by M15)

The full payout email is visible only to the authenticated partner who owns the
account and to admins. Admin-facing and audit surfaces use
`payout_destination_masked` such as `a***@example.com`. No customer names, emails,
phone numbers, calls, recordings, or transcripts are read or displayed by M04.

## Audit invariants

- Audit entries are append-only; there is no update or delete helper.
- Every partner/admin document is stored in the shared `partner_program` collection
  and must carry `entity`. Audit entries carry `entity: 'partner_audit'`.
- Required audit fields: `audit_id`, `actor`, `action`, `target`, `reason`, `created_at`.
- Approval/rejection is not considered successful unless the audit write succeeds.
- The audit `target` is the application reference (`APP-XXXXXXXX`).

## Files

| File | Responsibility |
|---|---|
| `lib/partner/review.ts` | Pure reason validation, payout email masking, partner profile builder |
| `lib/partner/admin-applications.ts` | Admin queries, stats, approve/reject orchestration, code reservation, rollback, audit |
| `app/admin/partners/applications/page.tsx` | Queue UI |
| `app/admin/partners/applications/[id]/page.tsx` | Application detail and review UI |
| `app/admin/partners/applications/_components/PartnerReviewPanel.tsx` | Client decision form |
| `app/api/admin/partners/applications/[id]/route.ts` | Admin mutation API |
| `app/admin/layout.tsx` | Queue link and pending badge |
| `tests/partner-review.test.ts` | Reason, masking, and profile snapshot tests |

## Verification performed

```bash
node node_modules/vitest/vitest.mjs run tests/partner-foundation.test.ts tests/partner-application.test.ts tests/partner-review.test.ts
node node_modules/typescript/bin/tsc --noEmit
node node_modules/eslint/bin/eslint.js app/admin app/api/admin/partners lib/partner tests/partner-review.test.ts --max-warnings=0
node node_modules/next/dist/bin/next build
```

Live QA on `http://localhost:3103` covered:

- two seeded pending applications visible in the admin queue (`2` pending);
- approval created an `approved` partner with a reserved `P########` code, masked
  payout destination, rate `2000`, terms/version snapshot, and an
  `application.approve` audit entry;
- rejection stored `status: 'rejected'`, rejection reason, and an
  `application.reject` audit entry; no partner was created for the rejected user;
- unauthenticated page/API requests were redirected by Clerk and could not mutate
  data;
- QA applications, partner, reservation, audit entries, and Clerk users were removed
  after verification.

## Deferred

- Applicant decision email / notification: defer to **M15** (email and notifications).
  The application page currently tells the applicant that review is manual and does
  not promise an email.
- Partner access and profile: **M05**.
- Admin partner list and broader operations: **M13**.
- Fraud/risk review: **M14**.

## Exit criteria

| Criterion | Status |
|---|---|
| Protected queue with search/filter/counts | ✅ |
| Protected detail with full application data | ✅ |
| Approve creates partner and unique code | ✅ |
| Reject stores reason and creates no partner | ✅ |
| Both decisions write append-only audit | ✅ |
| Pending-only race protection | ✅ |
| Unit, type, lint, and production build checks | ✅ |
| Email delivery | ⏳ deferred to M15 |
| Partner Terms v1 and legal gates | ⏳ external; program flag stays off |

Email delivery is intentionally not simulated in M04. Do not claim the applicant was
notified until M15 is implemented.
