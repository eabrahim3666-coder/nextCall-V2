# Vercel environment variables — deployed AI config

> What changed on 2026-10-29: Gemini and Groq were removed, FreeLLMAPI (the
> self-hosted router on Render) now serves both rings, and the slot numbers were
> renumbered. **Slot 2 and 3 no longer mean what they used to.** Everything below
> must be applied together, in one deploy.

## 1. Delete these variables

Added by the old chain — leaving any of them behind does nothing, but they hide
the real config from the next reader.

| Variable | Was |
|---|---|
| `AI_PROVIDER_2_TYPE` / `_API_KEY` / `_MODEL` | Google Gemini (`gemini-3.8-flash`) |
| `AI_PROVIDER_3_TYPE` / `_API_KEY` / `_MODEL` | Groq key #1 (`qwen/qwen3.8-27b`) |
| `AI_PROVIDER_4_TYPE` / `_API_KEY` / `_MODEL` | Groq key #2 |
| `AI_PROVIDER_5_TYPE` / `_API_KEY` / `_MODEL` | Groq key #3 |
| `GEMINI_API_KEY`, `GROQ_API_KEY*` | if present |

## 2. Add or replace these — ONE VARIABLE PER LINE

The two FreeLLMAPI "AIs" are two separate provider slots. Each slot needs FOUR
variables: `TYPE`, `BASE_URL`, `API_KEY`, `MODEL`. The base URL is the one people
forget, and without it the slot is skipped.

```env
# --- Provider 1: paid OpenAI, LAST RESORT only -------------------------------
AI_PROVIDER_1_TYPE=openai
AI_PROVIDER_1_MODEL=gpt-6-luna

# --- Provider 2: FreeLLMAPI — FREE-TIER chain (key #1) ----------------------
AI_PROVIDER_2_TYPE=freellmapi
AI_PROVIDER_2_BASE_URL=https://freellmapi-pkwf.onrender.com/v1
AI_PROVIDER_2_MODEL=auto:nextcall

# --- Provider 3: FreeLLMAPI — ERROR-DIAGNOSIS chain (key #2) ----------------
AI_PROVIDER_3_TYPE=freellmapi
AI_PROVIDER_3_BASE_URL=https://freellmapi-pkwf.onrender.com/v1
AI_PROVIDER_3_MODEL=auto:nextcallerrormodels

# --- Ring wiring (six separate variables, not one line) --------------------
AI_TIER_FREE_PRIMARY=2
AI_TIER_FREE_POOL=none
AI_TIER_FREE_LAST_RESORT=1

AI_TIER_DIAG_PRIMARY=3
AI_TIER_DIAG_POOL=none
AI_TIER_DIAG_LAST_RESORT=1
```

### The three key variables (values copied from `.env.local`)

This file never stores a secret — copy each value out of your local environment.

| Vercel variable | Copy the value from | Identifies as |
|---|---|---|
| `AI_PROVIDER_1_API_KEY` | `.env.local` → `AI_PROVIDER_1_API_KEY` | your OpenAI key |
| `AI_PROVIDER_2_API_KEY` | `.env.local` → `AI_PROVIDER_2_API_KEY` | free-tier router key |
| `AI_PROVIDER_3_API_KEY` | `.env.local` → `AI_PROVIDER_3_API_KEY` | error-detection router key |

Total: 3 (OpenAI) + 4 + 4 (router) + 6 (rings) = **17 variables**.

### What NOT to do

- ❌ `AI_TIER_FREE_PRIMARY=2 / POOL=none / LAST_RESORT=1` — the `/` is prose, not
  syntax. That single variable would contain the whole string and the config
  would fall back to defaults.
- ❌ One router variable with both models (`auto:nextcall,auto:nextcallerrormodels`)
  — a slot carries exactly one model/chain id.
- ❌ Reusing the same key in both slots — you can (the router does not scope keys
  per chain), but then you lose per-chain usage tracking.

**`CRON_SECRET` must already exist on Vercel** — the new
`/api/cron/flush-pending-replies` worker authenticates with it, and so does
`.github/workflows/pending-replies.yml`. Nothing new to add there.

## 3. Why the numbering matters

The provider scan **stops at the first missing `_TYPE`**. If `AI_PROVIDER_2_TYPE`
is absent, slots 3+ are never read at all. Likewise, leaving the old
`AI_PROVIDER_2_TYPE=gemini` in place means the router is never used and every
free-tier call still goes to Gemini.

## 4. Apply it

Vercel → Project → **Settings → Environment Variables** → add each name/value
(scope: Production **and** Preview) → then **Deployments → Redeploy**. Environment
changes do not reach a running deployment; a fresh build is required.

## 5. Verify after the redeploy (2 minutes)

1. Call `/api/health` with the cron secret as a bearer token → `ai.providers`
   should read exactly:
   `provider-1 openai gpt-6-luna`, `provider-2 freellmapi auto:nextcall`,
   `provider-3 freellmapi auto:nextcallerrormodels`.
2. Call `/api/cron/flush-pending-replies` the same way → `{ ok: true, due: 0, … }`.
3. In the terminal, against the real rings:
   `$env:LIVE_SMOKE="1"; npx vitest run tests/live-routes.test.ts tests/live-diagnosis.test.ts`

Anything else (Retell, Telnyx, Astra, Clerk, Paddle, Resend, Telegram) is
untouched by this change.