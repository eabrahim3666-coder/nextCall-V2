# M15 — Partner email and notifications

> **Status:** implemented on `feature/partner-program-v1`; feature flags remain **off**.
> **Scope:** transactional partner email for application, payout, statement, terms, and tax events.
> **Non-goals:** marketing campaigns, newsletters, attachments, inbound email, and Resend webhook bounce processing.

## Why an outbox

An email is a side effect of a durable business event. The application row, payout
transition, or review decision must succeed even when Resend is down. M15 therefore
never sends inside the business request. It writes a notification document first and a
worker delivers it later.

Properties:

1. **Rendered at enqueue time.** Subject, HTML, and text are stored with the event, so a
   later template edit cannot rewrite a queued message.
2. **One row per event.** `_id` is `pnotif:` plus a SHA-256 prefix of the event key. A
   replay or a second admin click cannot enqueue the same event twice.
3. **Atomic claim.** A worker changes `queued|failed` to `sending` with a guarded update
   before calling Resend. Concurrent workers cannot both own the row.
4. **No blind resend.** A `sending` row older than 10 minutes becomes `sent_unknown`, not
   `failed`. The provider may already have accepted it, so only a human who checks the
   Resend dashboard may decide what happened.
5. **Bounded retries.** Five attempts with a 5m, 30m, 2h, and 12h backoff. Expired rows
   become `skipped`; they are never sent weeks later by surprise.

## Notification types and triggers

| Type | Trigger | Recipient | Event key |
|---|---|---|---|
| `application.received` | Application insert succeeds | Application contact email | `application.received:<application_id>` |
| `application.approved` | Approval status and audit succeed | Partner contact email | `application.approved:<application_id>` |
| `application.rejected` | Rejection status and audit succeed | Application contact email | `application.rejected:<application_id>` |
| `payout.requested` | Payout, items, and audit succeed | Partner contact email | `payout.requested:<payout_id>` |
| `payout.paid` | Paid transition, items, guard, and audit succeed | Partner contact email | `payout.paid:<payout_id>` |
| `payout.rejected` | Rejected transition and audit succeed | Partner contact email | `payout.rejected:<payout_id>` |
| `payout.failed` | Failed transition and audit succeed | Partner contact email | `payout.failed:<payout_id>` |
| `statement.ready` | Monthly queue finds a closed period with rows | Partner contact email | `statement.ready:<partner_id>:<YYYY-MM>` |
| `terms.updated` | Admin broadcast for a terms version | Approved partner contact email | `terms.updated:<version>:<partner_id>` |
| `tax.reminder` | Admin reminder for an unverified form | Approved partner contact email | `tax.reminder:<partner_id>:<YYYY-MM>` |

Application and payout hooks are non-fatal: a notification write or provider outage is
logged, but it never reverses a saved application, review, or payout. Admin broadcast and
reminder actions are strict about their own validation and audit; if the queue write
succeeds but the audit write fails, the API returns `saved: true` and the UI tells the
operator not to repeat the action.

## Stored document

All partner data remains in the single `partner_program` collection with
`entity: 'partner_notification'`.

```ts
{
  _id: 'pnotif:<hash>',
  entity: 'partner_notification',
  notification_id: 'pntf_...',
  type: 'payout.paid',
  event_key: 'payout.paid:<payout_id>',
  partner_id?: string,
  application_id?: string,
  recipient_email: string,
  recipient_masked: string,
  subject: string,
  html: string,
  text: string,
  status: 'queued' | 'sending' | 'sent' | 'sent_unknown' | 'failed' | 'skipped',
  attempts: number,
  next_attempt_at: string,
  expires_at: string,
  last_error?: string | null,
  provider_message_id?: string | null,
  sent_at?: string,
  claim_token?: string | null,
  created_at: string,
  updated_at: string
}
```

`expires_at` is 14 days after enqueue. Retrying a failed row starts a fresh 14-day window.

## Configuration

| Variable | Required | Purpose |
|---|---|---|
| `PARTNER_PROGRAM_ENABLED` | yes | Master gate. The sender is disabled while off. |
| `PARTNER_EMAILS_ENABLED` | yes | Delivery gate. Queueing can continue while off; sending cannot. |
| `RESEND_API_KEY` | yes | Resend server key. Never expose it to the browser. |
| `RESEND_FROM_DOMAIN` | recommended | Defaults to `getnextcall.com`; the default `updates@` sender must be verified in Resend and is already used by other NextCall email. |
| `PARTNER_EMAIL_FROM` | optional | Full `From` value, for example `NextCall Partners <partners@example.com>`. |
| `PARTNER_EMAIL_BASE_URL` | optional | Absolute public origin for email links. Defaults to `https://www.getnextcall.com`. |
| `PARTNER_SUPPORT_EMAIL` | optional | Reply-to and support address. Defaults to `support@getnextcall.com`. |
| `CRON_SECRET` | yes | Bearer secret for both cron endpoints. |

`PARTNER_EMAIL_BASE_URL` may be set to a preview URL for staging. It must use `http` or
`https`; the template builder rejects any other protocol.

**Resend setup:** verify the sending domain and keep the existing `updates@` sender (or set
`PARTNER_EMAIL_FROM` to another verified sender); keep the API key server-side. The app sends
a plain-text alternative with every HTML message and sets `replyTo` to the support address.

## Cron routes

Both routes require `Authorization: Bearer <CRON_SECRET>` and return `401` otherwise.

### `GET /api/cron/partner-notifications`

Claims and sends up to 25 due messages by default. Optional `?limit=1..100` for a manual
batch. It returns counts: `scanned`, `sent`, `failed`, `skipped`, `unknown`, plus a disabled
reason when a flag is off. Run every 5–10 minutes.

### `GET /api/cron/partner-statements`

Queues the **previous UTC month** for every approved partner that has at least one
statement row. It does not send. Run once on the 1st at 06:00 UTC, then let the sender
deliver. Re-running is safe: the deterministic event key returns duplicates instead of new
messages. Partners with partial earnings data are skipped for that run; retry the batch
after the data source is healthy.

Example scheduler entries (use the host’s scheduler, not a browser):

```text
*/10 * * * *  GET https://www.getnextcall.com/api/cron/partner-notifications
0 6 1 * *     GET https://www.getnextcall.com/api/cron/partner-statements
```

`vercel.json` is intentionally left without schedules because the deployment plan’s cron
limits are external to this module. Add the two jobs in the chosen scheduler with the
`CRON_SECRET` header.

## Admin surfaces

| Surface | Purpose |
|---|---|
| `/admin/partners/notifications` | Counts, newest 200 messages, status filter, masked recipients, failure reasons, failed-only retry |
| `POST /api/admin/partners/notifications/[notificationId]/retry` | Requeue one `failed` row with a reason and audit |
| `POST /api/admin/partners/notifications/terms` | Broadcast one terms version to approved partners with reason and typed `SEND` confirmation |
| `POST /api/admin/partners/[id]/tax-reminder` | Queue one generic tax reminder per partner per UTC month |
| Partner detail page | Tax reminder panel for approved partners whose form is not verified |

Admin actions write audit actions `notification.retry`, `notification.terms_broadcast`, and
`notification.tax_reminder`. `sent_unknown` rows are deliberately not retryable from the UI.

## Privacy and content rules

- Payout emails show only the stored masked destination, never the full Payoneer email.
- No email contains tax identifiers, bank details, card data, customer PII, Paddle fees, or
  internal risk notes.
- Dynamic values are HTML-escaped at render time.
- Links are built from a validated absolute origin and known paths only: dashboard,
  referral, earnings statement, partner terms, and partner settings.
- Terms and tax emails are transactional. There is no marketing unsubscribe because these
  messages are required for the partner relationship.
- Admin reasons are stored in the audit log, not included in the partner email.

## Database migration

A fresh collection created by `npm run partners:init` includes the M15 allowlist fields:
`notification_id`, `event_key`, `next_attempt_at`, and `sent_at`.

An existing collection is not modified by re-running the script. Before enabling email in
an environment that already has `partner_program`, add those four fields to the collection’s
indexing allow-list through the Astra console (or recreate the collection in a new
environment). No new physical collection is needed. The outbox filters on `status`,
`next_attempt_at`, and `updated_at`, and looks up retries by `notification_id`.

## Runbook

1. Keep `PARTNER_EMAILS_ENABLED` off while `PARTNER_PROGRAM_ENABLED` is off.
2. Configure and verify Resend, set `RESEND_API_KEY`, `RESEND_FROM_DOMAIN`, and
   `PARTNER_EMAIL_BASE_URL`.
3. Apply the database allow-list change and deploy the cron routes.
4. Send a controlled application to a test inbox with email still off. Confirm one
   `queued` row and no provider send.
5. Turn `PARTNER_PROGRAM_ENABLED` on and then `PARTNER_EMAILS_ENABLED` on. Trigger one
   sender run and confirm `sent` plus a Resend message id.
6. Re-run the sender: it must send nothing new.
7. Test a failed row by temporarily using an invalid provider key in staging. Confirm
   backoff, then retry from the admin page with a reason.
8. Stop the worker during a send in staging and confirm the row becomes `sent_unknown` and
   is not offered a retry button.
9. Verify a monthly statement batch with a closed test period before scheduling it.

On a provider outage: leave rows queued; do not disable the program or delete rows. On a
`sent_unknown` row: check Resend by recipient and subject before any manual resend. On a
`failed` row: read `last_error`, fix the cause, then retry once with an audit reason.

## Tests

`tests/partner-notifications.test.ts` covers all ten templates, HTML escaping, referral and
statement links, payout masking, plain-text content, deterministic event ids, event-key
bounds, status labels, and terms-version validation.

```bash
node node_modules/vitest/vitest.mjs run tests/partner-notifications.test.ts
node node_modules/typescript/bin/tsc --noEmit
```

Manual checks still need a real Astra database and a Resend test key; see the runbook.

## Known limits

- No Resend webhook for bounces, complaints, or delivery confirmation. `sent` means the
  provider accepted the message, not that it reached the inbox.
- No attachments.
- Statement emails link to the computed statement page; statements are not persisted as
  separate documents.
- Terms broadcasts are manual per version; there is no automatic send when a draft changes.
