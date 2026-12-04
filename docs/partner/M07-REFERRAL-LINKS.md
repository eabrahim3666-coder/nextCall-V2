# M07 — Referral Links and Click Capture

> **Status:** complete.
> **Module scope:** public `/r/[code]` referral redirect, safe first-touch
> click record, signed 90-day referral cookie, UTM forwarding, and the full
> referral link shown in the approved-partner dashboard.
> **Not in this module:** attribution writes or signup conversion (M08),
> commission creation (M09), payout operations (M12), email delivery (M15),
> or fraud enforcement (M14).

## Purpose

M07 turns a partner code into a shareable referral link and records the first
click without collecting customer identity. The click record is the event
source for M06 counts and the future M08 attribution write.

```text
GET /r/CODE?utm_source=…
  → program flag on and code valid/approved?
      no  → 302 to / ; no click; no cookie
      yes → insert partner_click
          → 302 to /?ref=CODE + allowlisted UTM
          → set signed first-touch cookie only if no valid cookie exists
```

The redirect is always to a fixed internal destination. No query parameter can
choose an external destination.

## Referral link

The partner dashboard shows the complete link, not just the code:

```text
https://getnextcall.com/r/PMQA2345X
```

The base comes from `NEXT_PUBLIC_APP_URL`; a malformed or missing base falls
back to `https://www.getnextcall.com`. Only an absolute `http:` or `https:` URL
without embedded credentials is accepted.

The route parameter uses the canonical partner-code shape
`/^P[A-HJ-NP-Z2-9]{8}$/` and is uppercased before lookup. Unknown, malformed,
suspended, or missing partner codes redirect to `/` and do not create a click.

Only these UTM parameters are forwarded:

```text
utm_source
utm_medium
utm_campaign
utm_term
utm_content
```

Values are trimmed, control characters become spaces, repeated values collapse
to the first non-empty value, and each value is capped at 200 characters. All
other query parameters, including `ref`, `next`, `email`, and redirect targets,
are dropped. The server adds its own `ref=CODE`.

## Signed first-touch cookie

| Property | Value |
|---|---|
| Name | `nc_partner_ref` |
| Payload | `v`, `click_id`, `partner_id`, `code`, `issued_at`, `expires_at` |
| Encoding | `base64url(JSON).base64url(HMAC-SHA256)` |
| Lifetime | 90 days = 7,776,000 seconds |
| Attributes | `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=7776000` |
| Secure | Always in production; local HTTP QA omits it |
| Secret | `PARTNER_COOKIE_SECRET`, then `CLERK_SECRET_KEY`; minimum 16 characters |

Rules:

- The signature is verified before the payload is parsed or trusted.
- The exact 90-day window is enforced; a cookie expiring earlier or later is
  rejected. Up to five minutes of future clock skew is tolerated.
- A request carrying a currently valid first-touch cookie preserves it. Later
  clicks are still recorded, but the existing cookie is not replaced.
- The cookie is set only after the click record is inserted. A database failure
  must not break the visitor's redirect or create an untracked attribution.
- If the tracking secret is missing, redirects still work but no cookie is set.

M08 will read and verify this cookie on signup before writing attribution. The
click document remains the source of truth; the cookie is a pointer to it.

## Click record

Writes use the shared `partner_program` collection and the `partner_click`
entity. `_id` and `click_id` are the same generated `pclick:<uuid>` value, so a
replayed request with the same click id cannot create a second record.

| Field | Stored |
|---|---|
| `click_id`, `_id` | Generated click identifier |
| `partner_id`, `code` | Approved partner and canonical code |
| `path` | Fixed destination pathname (`/`) |
| `referrer` | Origin plus pathname only; query and fragment stripped |
| `country` | Two-letter uppercase country header, when valid |
| `ip_hash` | Scoped HMAC-SHA256 hex digest of the client IP |
| `ua_hash` | Scoped HMAC-SHA256 hex digest of the user agent |
| `created_at` | Server ISO timestamp |

Raw client IP, full user agent, referrer query strings, customer email, and
customer identifiers are never stored. `x-forwarded-for` is read first, then
`x-real-ip`; malformed addresses are ignored. Country headers `XX` and `ZZ`
are ignored.

The IP and user-agent digests use different HMAC scopes, so the same input does
not produce a reusable cross-scope hash. Click writes use the existing Astra
retry wrapper.

## Dashboard integration

The referral summary now shows the full link in a wrapping block and keeps the
partner code underneath. The clipboard action copies the full link while
retaining the idle/copied/failed states. M06 click counts include the records
written here.

## Failure behavior

| Failure | Behaviour |
|---|---|
| Program flag off | `302 /`; no lookup, click, or cookie |
| Invalid or unknown code | `302 /`; no click or cookie |
| Partner lookup fails | Logged; `302 /`; no click or cookie |
| Click insert fails | Logged; `302 /`; no cookie |
| Cookie signing fails | Logged; redirect still succeeds without a cookie |
| Existing valid cookie | Click is recorded; existing cookie is preserved |

Every response sets `Cache-Control: no-store` and
`X-Robots-Tag: noindex, nofollow`.

## Files

| File | Responsibility |
|---|---|
| `lib/partner/referral.ts` | Link formatting/validation, UTM sanitizing, destination building, cookie payload/signing/verification |
| `lib/partner/tracking.ts` | Server-only secret lookup, scoped HMAC hashing, IP and country header parsing |
| `lib/partner/click-store.ts` | Append-only `partner_click` insert with sanitized metadata |
| `app/r/[code]/route.ts` | Public GET handler: lookup, record, signed cookie, safe redirect |
| `proxy.ts` | Adds `/r/(.*)` to the public Clerk allowlist |
| `app/partner/_components/PartnerDashboard.tsx` | Shows the full referral link |
| `app/partner/_components/CopyPartnerCode.tsx` | Copies an explicit value such as the full link |
| `tests/partner-referral.test.ts` | Link, UTM, cookie signature/expiry, referrer, and country tests |

`PartnerClickDoc` now declares `entity: 'partner_click'`, matching the other
partner document types and the shared collection discriminator.

## Verification performed

```bash
node node_modules/vitest/vitest.mjs run tests/partner-referral.test.ts
node node_modules/vitest/vitest.mjs run
node node_modules/typescript/bin/tsc --noEmit
node node_modules/eslint/bin/eslint.js app/r app/partner lib/partner proxy.ts tests/partner-referral.test.ts --max-warnings=0
node node_modules/next/dist/bin/next build
```

The full suite passed with 293 tests and 3 skipped; the M07 file adds 12
passing tests. Typecheck, focused lint, and the production build passed. The
build lists `/r/[code]` as a dynamic route.

Live QA used a disposable approved partner, a disposable Clerk user, and
temporary local Astra data. The partner, click rows, Clerk account, and QA
scripts were removed afterwards.

- a valid link returned `302` to
  `/?ref=PMQA2345X&utm_source=…&utm_medium=…&utm_campaign=…`;
- the cookie carried `Max-Age=7776000`, `HttpOnly`, `Secure`, `SameSite=Lax`,
  and `Path=/`;
- `next`, `email`, and a spoofed `ref` were dropped;
- repeated requests with a valid cookie returned no new `Set-Cookie` while
  still recording clicks;
- an unknown code and a malformed code both returned `302 /` without a cookie;
- with the program flag off, the same link returned `302 /` and created no
  click;
- the stored click had `entity: partner_click`, `path: /`, hashed IP/user-agent
  fields, and no raw IP or email;
- the approved dashboard displayed the full referral link and reflected the
  recorded click.

## Deferred

- Read and verify the cookie at signup, then write first-touch attribution: **M08**.
- Commission creation, renewals, and payout allocation: **M09/M12**.
- Click fraud prevention and bot filtering: **M14**.
- Partner link analytics beyond counts: **V2**.
- Custom domains, white-label links, and white domains: **V2**.

## Exit criteria

| Criterion | Status |
|---|---|
| Approved partner has a shareable `/r/CODE` link in the dashboard | ✅ |
| Public referral route works without Clerk authentication | ✅ |
| Every valid public click is stored without customer identity | ✅ |
| Cookie is signed, HttpOnly, 90-day, and first-touch preserving | ✅ |
| Redirect is fixed-origin and only allowlisted UTM is forwarded | ✅ |
| Program-off, invalid, and lookup/insert failures fail closed | ✅ |
| Unit, type, lint, and production build checks | ✅ |
| Live QA with a disposable approved partner | ✅ |
