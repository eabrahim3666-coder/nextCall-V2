# Netlify environment variables — checklist after the Vercel → Netlify move

> Vercel environment variables do **not** transfer between hosts, and
> `.env.local` is local-only (gitignored, never deployed). After moving hosts
> every variable must be re-entered in **Netlify → Site configuration →
> Environment variables**, followed by a fresh deploy — env changes never reach
> a running deployment. This file never stores secrets: copy each value from
> your local `.env.local`.

## 1. Why login and `/admin` were broken on Netlify

- **Login**: `proxy.ts` protected every route and Clerk's default sign-in URL
  is `/sign-in` — but the repo never had a `/sign-in` page, so on a fresh
  domain (no old session cookie) the Login button led nowhere. Fixed in code:
  new `app/sign-in/page.tsx`, `/sign-in` added to the public routes, and the
  landing-page button now opens Clerk's sign-in modal.
- **Admin access**: `/admin` is granted ONLY by (a) Clerk
  `privateMetadata.role === "admin"` (set per user in the Clerk Dashboard) or
  (b) the `ADMIN_EMAILS` environment allowlist. `.env.local` has (b), but
  Netlify never saw it — so the boss bypass silently disappeared on Netlify.

## 2. Required variables (copy each name + value from `.env.local`)

Core runtime — without these, pages/webhooks fail:

| Variable | Notes |
|---|---|
| `ASTRA_DB_ID`, `ASTRA_DB_REGION`, `ASTRA_DB_KEYSPACE`, `ASTRA_DB_APPLICATION_TOKEN` | database |
| `CLERK_SECRET_KEY` | server-side auth; without it `/admin` and onboarding break |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | also hardcoded as fallback in `app/layout.tsx` |
| `NEXT_PUBLIC_APP_URL` | must equal the domain users actually visit now |
| `PUSHER_APP_ID`, `PUSHER_KEY`, `PUSHER_SECRET`, `PUSHER_CLUSTER`, `NEXT_PUBLIC_PUSHER_KEY`, `NEXT_PUBLIC_PUSHER_CLUSTER` | realtime chat + activity feed |
| `CRON_SECRET` | used by `.github/workflows/pending-replies.yml` and `/api/cron/*` |
| `RESEND_API_KEY`, `SUPPORT_EMAIL` | email |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `TELEGRAM_WEBHOOK_SECRET`, `N8N_BOSS_ALERT_URL` | admin alerts / chat |

Telephony / voice:
`TELNYX_API_KEY`, `TELNYX_PUBLIC_KEY`, `TELNYX_ACCOUNT_SID`,
`TELNYX_CONNECTION_ID`, `TELNYX_MESSAGING_PROFILE_ID`, `TELNYX_PHONE_NUMBER`,
`TELNYX_TEXML_WEBHOOK_SECRET`, `TELNYX_WEBHOOK_BASE_URL`,
`RETELL_API_KEY`, `RETELL_AGENT_ID`, `RETELL_WEBHOOK_SECRET`

Payments:
`PADDLE_API_KEY`, `PADDLE_WEBHOOK_SECRET`, `NEXT_PUBLIC_PADDLE_ENV`,
`NEXT_PUBLIC_PADDLE_CLIENT_TOKEN`, `NEXT_PUBLIC_PADDLE_STANDARD_PRICE_ID`,
`NEXT_PUBLIC_PADDLE_PREMIUM_PRICE_ID`, `NEXT_PUBLIC_PADDLE_TRIAL_PRICE_ID`,
`NEXT_PUBLIC_PADDLE_STANDARD_MINUTES_PRICE_ID`,
`NEXT_PUBLIC_PADDLE_PREMIUM_MINUTES_PRICE_ID`

Google / widgets:
`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `NEXT_PUBLIC_GOOGLE_REVIEW_LINK`,
`NEXT_PUBLIC_TAWK_PROPERTY_ID`, `NEXT_PUBLIC_TAWK_WIDGET_ID`

**Admin gate** — this is the fix for your own access:

```env
ADMIN_EMAILS=eabrahim3666@gmail.com,innocentboyeabrahim@gmail.com
```

Comma-separated; spaces are trimmed and matching is case-insensitive against
the Clerk account's **primary** email address.

**AI provider chain** — 17 variables, exact names and values per
`docs/VERCEL-ENV.md`:
`AI_PROVIDER_1_TYPE/_API_KEY/_MODEL`,
`AI_PROVIDER_2_TYPE/_BASE_URL/_API_KEY/_MODEL`,
`AI_PROVIDER_3_TYPE/_BASE_URL/_API_KEY/_MODEL`,
`AI_TIER_FREE_PRIMARY/_POOL/_LAST_RESORT`,
`AI_TIER_DIAG_PRIMARY/_POOL/_LAST_RESORT`

## 3. Domain wiring

- If `getnextcall.com` now points at Netlify: keep `NEXT_PUBLIC_APP_URL` and
  `TELNYX_WEBHOOK_BASE_URL` as they are; Telnyx webhooks keep hitting the same
  URLs.
- If the site is still served from the `*.netlify.app` URL: update BOTH
  variables to that URL **and** repoint the Telnyx voice (TeXML app) and
  messaging-profile webhooks — otherwise calls/SMS still go to the paused
  Vercel deployment.
- Clerk test (dev) instances work on any domain; when you later upgrade to a
  production Clerk instance, add the live domain in the Clerk Dashboard.

## 4. Crons

`vercel.json` crons do not exist on Netlify — but your crons are already
external (GitHub Actions `pending-replies.yml` and n8n hitting `/api/cron/*`
with `CRON_SECRET`), so they keep working unchanged.
