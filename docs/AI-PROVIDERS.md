# AI Providers

NextCall routes **all** backend AI through one shared client: `lib/ai/client.ts`
(`chatCompletion`). Providers are tried in the order they are declared, so a
provider that runs out of credit (or is briefly unavailable) automatically hands
over to the next one.

Live voice (Retell) is a **separate** stack and is deliberately not part of this
chain.

## Provider chain

| Order | Provider | Endpoint | Notes |
|-------|----------|----------|-------|
| 1 | OpenAI (primary) | `https://api.openai.com/v1` | default |
| 2 | FreeLLMAPI router (free-tier chain) | `AI_PROVIDER_2_BASE_URL` | walks its own health-aware chain |
| 3+ | any future provider | derived from `TYPE` | add numbered env slots, no code change |
| pool | Groq (rotating) | `https://api.groq.com/openai/v1/` | several keys, round-robin |
| router | FreeLLMAPI (self-hosted) | `AI_PROVIDER_<n>_BASE_URL` | one endpoint in front of many free providers; see below |

Supported `TYPE` values today: `openai`, `gemini`, `groq`, `freellmapi`.

> This deployment runs slots 1 (OpenAI, last resort), 2 (`auto:nextcall`) and
> 3 (`auto:nextcallerrormodels`). `gemini` and `groq` remain supported types but
> are no longer configured here — the router reaches those providers for us.

## Environment variables

```env
# Provider 1 — PRIMARY (OpenAI)
AI_PROVIDER_1_TYPE=openai
AI_PROVIDER_1_API_KEY=            # falls back to OPENAI_API_KEY when blank
AI_PROVIDER_1_MODEL=gpt-6-luna

# Provider 2 — FREE ROUTER (FreeLLMAPI: free-tier chain)
# Not a model id: the router resolves its own curated chain (auto:nextcall).
AI_PROVIDER_2_TYPE=freellmapi
AI_PROVIDER_2_BASE_URL=https://<your-router>.onrender.com/v1
AI_PROVIDER_2_API_KEY=PASTE_YOUR_FREELLMAPI_KEY
AI_PROVIDER_2_MODEL=auto:nextcall
# Add more providers any time: AI_PROVIDER_3_TYPE / _API_KEY / _MODEL …
```

Rules enforced by `lib/ai/config.ts`:

* The **first missing `_TYPE`** ends the list (a numbering gap stops the scan).
* The endpoint is **derived from `TYPE`** — never guessed, never hardcoded per model.
* **Placeholders are ignored** (`PASTE_MY_…`, `YOUR_…`, `PLACEHOLDER`, `none`, …),
  so the app keeps running on the providers that *are* configured.
* A slot missing its key or model is skipped with a one-time warning.
* Model IDs are **always configurable**. They must be verified in the provider's
  own docs — a model name shown in one product's UI is not necessarily a valid
  API model id.

### Backward compatibility

If **no** `AI_PROVIDER_*` slots exist, the legacy `OPENAI_API_KEY` (plus optional
`OPENAI_MODEL`, default `gpt-4o-mini`) is used as provider 1. Existing
deployments keep working untouched.

## When does it fail over?

The decision lives in `lib/ai/classify.ts`:

| Situation | Detected by | Action |
|-----------|-------------|--------|
| **Quota / billing exhausted** | `429` **with** `insufficient_quota` / `billing_hard_limit_reached`, or explicit quota/billing language | **Fail over** — no retry on an exhausted account |
| **Rate limit** | `429` *without* a quota signal | **Retry once** on the same provider, then fail over |
| **Transient server/network** | `5xx`, `APIConnectionError`, `ECONNRESET`, timeouts | **Retry once**, then fail over |
| **Bad credentials** | `401`, `invalid_api_key` | **Fail over** — never retry the same key |
| **Forbidden / not permitted** | `403` | **Fail over** |
| **Unknown model** | `404`, `model_not_found` | **Fail over** + visible in logs |
| **Malformed request / unsupported feature** | `400`, `422`, `invalid_request_error`, context-length | **FAIL FAST** — a bug is never masked by the fallback |
| **Safety refusal** | `content_filter` / `content_policy_violation`, or `finish_reason = content_filter` | **FAIL FAST** — never re-sent to another provider |
| **Anything unknown** | — | **FAIL FAST** into the recovery engine |

> A plain `429` is **not** treated as "out of credits". Only an explicit
> quota/billing signal counts as exhaustion.

**Bounded by design.** At most `providers × (1 + 1)` requests. The OpenAI SDK's
own retries are disabled (`maxRetries: 0`) so the attempt count is ours and
observable. When every provider fails, `chatCompletion` throws
`AiProvidersUnavailableError` — a controlled application-level error.

**Observability.** Every transition logs one redacted JSON line:

```
[ai] {"event":"ai_call_failed","providerId":"provider-1","providerType":"openai","category":"QUOTA_EXHAUSTED","reason":"quota_exhausted","failover":true,"retry":false,"attempt":1,"lastProvider":false,"message":"…","ts":"…"}
```

Credentials can never reach the logs — error text is passed through
`lib/recovery/redaction.ts`.

## Model-specific parameter handling

Not every provider (or model) accepts every parameter — and because an
unsupported parameter returns HTTP `400`, which we deliberately **fail fast** on,
a leftover OpenAI-only knob could break the chain instead of failing over. So
`lib/ai/client.ts` adapts the request body per provider before sending it.

**OpenAI reasoning-model families** (`gpt-6*`, `gpt-5*`, `gpt-4.1*`, `o1*`,
`o3*`, `o4*`) — e.g. `gpt-6-luna` — get:

| Adjustment | Why |
|---|---|
| `temperature` / `top_p` removed | reasoning models only support the default sampling temperature |
| `max_tokens` → `max_completion_tokens` | the legacy name is rejected on reasoning models |
| `reasoning_effort: "none"` injected **when `tools` are present** | OpenAI's docs: Chat Completions supports function calling on these models *only* with `reasoning_effort: "none"` |

Non-reasoning OpenAI models (e.g. `gpt-4o-mini`) are passed through unchanged.

**Non-OpenAI providers** (Gemini) have OpenAI-only keys stripped
(`reasoning_effort`, `store`, `max_completion_tokens`, `seed`, `logprobs`,
`top_logprobs`) so the fallback is never rejected with a 400 for a parameter it
doesn't understand. Gemini still receives `temperature` / `max_tokens`, which it
does support.

> **Latency/cost note:** `gpt-6-luna` is a reasoning model and defaults to
> `reasoning.effort = medium`. For latency-sensitive paths (the Meta/Instagram DM
> reply runs inside Next's `after()` against Meta's ~5s budget) you may want to
> lower the effort. Chat Completions accepts a `reasoning_effort` parameter if you
> want to set it explicitly.

## Multi-step tool calls (SMS / WhatsApp)

The SMS assistant (`lib/sms-chat.ts`) can call tools (`book_appointment`,
`confirm_appointment`, `reschedule_appointment`, `cancel_appointment`) across
several model turns. Two guarantees apply:

1. **One provider per interaction.** The provider that serves the first turn is
   **pinned** for the remaining turns, so a transient failure never switches
   providers mid-conversation and never replays a side effect.
2. **A tool executes at most once.** Tool calls are de-duplicated by
   `tool_call.id`, and bookings use a **deterministic idempotency key**
   (`sha256(business + customer + slot + summary)`), so a retried or
   concurrently delivered webhook cannot create a second appointment. The write
   reconciles first: if that exact booking already exists, it reports it as
   already booked instead of inserting again.

## Inbound SMS deduplication

`app/api/webhooks/telnyx/sms-inbound/route.ts` claims Telnyx's stable message id
through `claimWebhookEventOnce()` (in `lib/astra.ts`) **before** any work happens:

* The claim is a single insert against a unique `_id` — **atomic** and safe under
  concurrent/duplicate deliveries (unlike a find-then-insert race).
* A duplicate returns an empty 200 response and stops; no duplicate reply, no
  duplicate booking.
* If the storage layer errors for an unrecognised reason the guard **fails open**
  (the message is processed) rather than silently dropping a customer message.

No migration is needed: it reuses the existing `webhook_events` collection, and
the in-memory fallback enforces the same unique-`_id` rule.

## Inbound call consent gate

`app/api/webhooks/telnyx/voice/[secret]/route.ts` no longer dials Retell. It
screens the call (business lookup, trial, minutes) and returns a `<Gather>`
that plays the recording/AI disclosure; the key press is posted back to
`app/api/webhooks/telnyx/voice/[secret]/consent/route.ts`:

| Caller does | What happens | What is stored |
| --- | --- | --- |
| presses 1 | decision is written first, then `registerPhoneCall`, then `<Dial><Sip>` to Retell | business id, caller number, dialed number, Telnyx call id, disclosure version, consent timestamp, Retell call id |
| presses 2 | `<Dial record="do-not-record"><Number>{owner_phone}</Number>`, no AI leg | decision `declined`, no consent timestamp |
| times out, or presses any other key | `<Say>` then `<Hangup />` | decision `no_input`, no consent timestamp |

Guarantees that live in code:

* No SIP leg to Retell exists until the consent record is written, so Retell
  has nothing to record or transcribe beforehand. The disclosure is spoken by
  Telnyx, outside the Retell session.
* If the consent write fails, the call is treated as unconsented: no Retell
  registration, no recording.
* Both `<Dial>` legs carry `record="do-not-record"`. Telnyx records a dialled
  leg only when the `record` attribute or a `<Record>` verb asks for it, and
  neither is on these paths.
* `/api/webhooks/retell/call-ended` stores an empty transcript and a null
  recording URL when a call carries a `telnyx_call_sid` with no accepted
  consent record, and fails closed if that lookup errors.
* The gate is universal and has no off switch: every inbound number goes
  through `app/api/webhooks/telnyx/voice/[secret]/route.ts`, and that route
  is the only place a business lookup leads to Retell. There is no
  per-business setting, dashboard toggle, or customer preference that skips
  the disclosure or reaches `registerPhoneCall` another way. The only
  `registerPhoneCall` call site in the app is the consent route, and
  `registerPhoneCall` itself rejects a call without
  `recording_consent: 'granted'`.

Provider-side settings that cannot be proven from the repository and must be
confirmed in the portals before launch:

* Telnyx: portal-level call recording is **off** for the TeXML connection and
  the SIP connection that carries the call to Retell.
* Retell: the deployed agent's `data_storage_setting` (recording and
  transcription are expected after consent, but the value should be recorded
  next to this gate).

## Health endpoint

`GET /api/health` reports whether **at least one** AI provider is configured.
It never makes a model call and never returns a key.

* Public callers: `{ status, timestamp }` only.
* Trusted callers (holding `CRON_SECRET` as a Bearer token): adds `checks` and
  `ai: { configured, providers: [{ id, type, model }] }`.

> `configured: true` means **credentials are present**. It is **not** proof of
> connectivity. A real provider round-trip is only exercised by live traffic.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| `[ai/config] No AI providers configured` | no slots and no `OPENAI_API_KEY` | set `AI_PROVIDER_1_*` or `OPENAI_API_KEY` |
| `provider "provider-2" is not active` | key still a placeholder / missing / no model | paste the real key, set `AI_PROVIDER_2_MODEL` |
| `All N configured AI provider(s) failed` | every provider exhausted or invalid | check logs for `[ai] ai_call_failed` categories |
| Fallback never triggers | primary returns `400` or a safety refusal | by design — those fail fast |
| Gemini JSON mode behaves oddly | the compat layer is beta | verify with a smoke test; try another model |
| Health `degraded` | a required env var is missing | see `checks` in the trusted response |

## Adding another provider

1. Add `AI_PROVIDER_3_TYPE`, `AI_PROVIDER_3_API_KEY`, `AI_PROVIDER_3_MODEL`.
2. If `TYPE` isn't `openai`/`gemini`, add its base URL to `PROVIDER_BASE_URLS`
   in `lib/ai/config.ts` and its name to `AiProviderType`.

No other code changes are required.

## Tests

`tests/ai-providers.test.ts` mocks the OpenAI SDK — no network calls, no real
SMS, no real appointments. It covers provider ordering, the legacy env bridge,
every failure category, bounded retries, fallback on quota exhaustion, fail-fast
on bad requests, provider pinning, tool-loop de-duplication, booking
idempotency and webhook dedupe.

```bash
npm test
```

## Self-hosted router (FreeLLMAPI)

`TYPE=freellmapi` adds an OpenAI-compatible router that pools many free
providers behind one `/v1` endpoint and walks **its own** health-aware fallback
chain internally. Two consequences:

* **`BASE_URL` is mandatory** for this type — a self-hosted router has no
  canonical host, so the endpoint is never guessed. A slot without it is
  skipped with a one-time warning.
* **Point the slot at a chain, not a model.** The router exposes curated chains
  as model ids (`auto:nextcall`, `auto:nextcallerrormodels`), so the order lives
  in the router's dashboard and can change without a deploy.

```env
AI_PROVIDER_2_TYPE=freellmapi
AI_PROVIDER_2_BASE_URL=https://<your-router>.onrender.com/v1
AI_PROVIDER_2_API_KEY=[redacted]
AI_PROVIDER_2_MODEL=auto:nextcall
```

**Slots must stay contiguous.** The first missing `_TYPE` ends the scan, so a
router slot is only reachable while every number below it is present. The layout
this deployment ships:

```env
AI_PROVIDER_1_TYPE=openai        # gpt-6-luna — paid, last resort only
AI_PROVIDER_2_...=freellmapi     # auto:nextcall            — free-tier traffic
AI_PROVIDER_3_...=freellmapi     # auto:nextcallerrormodels — error diagnosis
```

### The `diag` ring

Error diagnosis is infrastructure work, so it has its own ring (`AI_TIER_DIAG_*`)
instead of competing with user traffic:

```env
AI_TIER_DIAG_PRIMARY=3        # router diagnosis chain (auto:nextcallerrormodels)
AI_TIER_DIAG_POOL=none
AI_TIER_DIAG_LAST_RESORT=1    # paid OpenAI only if everything else failed
```

`diagnoseWithGpt()` calls it with `tier: "diag"`, `temperature: 0`,
`response_format: json_object`, a **60s** timeout and **1600** max tokens. The
larger budget is deliberate: reasoning routes bill their thinking as completion
tokens (a trivial ping spent 337 of them), so a 400-token cap truncates the JSON
the diagnosis exists to produce.

## Durable reply outbox (`lib/message-outbox.ts`)

Inbound SMS/WhatsApp messages are written to the `pending_replies` collection
**before** any model call. If every provider is exhausted the reply is deferred,
never dropped:

```
pending --claim--> sending --send ok--> sent
   ^                  |
   +--backoff retry---+
                      +--attempts exhausted--> dead (message still in history)
```

* `POST /api/webhooks/telnyx/sms-inbound` enqueues, then attempts inline, and
  flushes that customer's older pending replies first so order is preserved.
* `GET /api/cron/flush-pending-replies` (every 5 min, `.github/workflows/pending-replies.yml`)
  finishes due jobs — so work completes as soon as a provider is healthy again.
* One reply per inbound message: the `pending -> sending` claim is the only path
  to a send. A process that dies mid-send is parked as `sent_unknown` and never
  re-sent (a duplicate text is worse than a missing one).

## Live smoke test

Dashboard scores are not evidence. These hit the real rings and report which
provider/model actually served the call:

```bash
$env:LIVE_SMOKE="1"; npx vitest run tests/live-routes.test.ts
```

They assert a schema-valid diagnosis on the `diag` ring and a non-empty reply on
the `free` ring, and log latency plus the served model for every hop.
