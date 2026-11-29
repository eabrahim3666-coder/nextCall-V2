# Returning-caller memory (voice)

> Scenario: a caller is mid-appointment-booking when their phone runs out of
> balance and the line drops. They call back a minute later. **Before this
> feature, the AI started from zero — no name, no service, no preferred time.**
> Now the caller is recognized and the conversation resumes where it stopped.

## What the caller experiences

| Situation | What the AI now does |
|---|---|
| First-time caller | Unchanged — the owner's configured greeting, nothing added. |
| Dropped mid-booking (last call ≤ 14 days ago, no appointment confirmed) | Greeted by name if known, told the last call ended early, and asked to pick up where they left off. The AI already knows the service and preferences from the summary. |
| Already has an upcoming appointment | Told the appointment date/time in the business's timezone and asked whether this call is about it — and never double-books. |
| Returning caller, finished business | Greeted by name ("Welcome back, Sarah!") with no further assumptions. |

## How it works

```
call ended ──▶ POST /api/webhooks/retell/call-ended
                ├─ callsCollection.insertOne (existing)
                └─ recordCallerProfile() → caller_profiles  (new)

next inbound call ──▶ POST /api/webhooks/telnyx/voice/[secret]
                ├─ loadCallerMemory() → one point-read on caller_profiles  (new, ≤1.5s, fail-open)
                └─ registerPhoneCall(dynamic variables incl. caller history + personalized greeting)
```

- **Storage**: one document per (business, caller phone) in the
  `caller_profiles` collection, keyed `_id = "<business_id>:<digits>"`. A point
  read by `_id` — never a scan of `calls` on the answer path.
- **Writes** happen in the call-ended webhook (`lib/caller-context.ts`
  → `recordCallerProfile`), after the call row is inserted. They never throw:
  a profile failure cannot lose billing, calendar or notifications.
- **Reads** happen in the Telnyx voice route (`loadCallerMemory`) before
  Retell is registered. Bounded by `CALLER_MEMORY_TIMEOUT_MS` (default
  **1500 ms**); timeout, Astra errors and malformed docs all degrade to an
  empty memory — caller memory can never delay or drop a call.
- **Timezones**: appointment times are stored naive (business-local) exactly as
  the call analyst returns them; `zonedTimeToUtc` resolves them with the
  business timezone, so "10:00 AM" is spoken as 10:00 AM, not shifted 4-5 h.

## Dynamic variables injected per call

Added to `retell_llm_dynamic_variables` (empty strings for first-time callers):

| Variable | Content |
|---|---|
| `is_returning_caller` | `"true"` / `"false"` |
| `caller_name` | Last known caller name (from call analysis), else `""` |
| `caller_history` | Prose block: returning-caller header, name on file, last two call summaries with dates, upcoming appointment, and behavioral guidance |
| `caller_unfinished_booking` | `"true"` when the last call showed booking intent but ended before confirmation (≤ 14 days) |
| `caller_upcoming_appointment` | Speech form of the next future appointment, e.g. `Sat, Nov 29 at 10:00 AM` |

`greeting` is now `composeGreeting(business.greeting_text, memory.greetingAddon)`
— the owner's greeting first (branding intact), then the recognition sentence.
`metadata` also carries `returning_caller` / `unfinished_booking` flags, and
call rows gain `appointment_requested`, `disconnection_reason` and
`returning_caller` fields for dashboards.

## One-time manual step: the Retell agent prompt

The agent prompt lives in the Retell dashboard (not in this repo). The
**greeting personalization works immediately** — `{{greeting}}` is already
spoken — but for the AI to *use* the history inside the call, add this block
to the agent prompt once (Retell dashboard → your agent → Prompt):

```
RETURNING CALLER CONTEXT (may be empty — then this is a first-time caller):
{{caller_history}}

is_returning_caller: {{is_returning_caller}}
caller_name: {{caller_name}}
caller_unfinished_booking: {{caller_unfinished_booking}}
caller_upcoming_appointment: {{caller_upcoming_appointment}}

If is_returning_caller is "true", greet them as a returning caller and use
caller_name naturally. If caller_unfinished_booking is "true", confirm the
details you already know and finish that booking instead of starting over.
If caller_upcoming_appointment is set, do NOT book a second appointment —
offer to confirm, reschedule or cancel the existing one.
```

## Detecting "the booking never finished"

`appointment_requested` is a new field from the call-ended analysis prompt
(true when the caller asked to book or started giving a date/time, even if the
call dropped before confirmation). Legacy call rows predate it, so the profile
builder falls back to a booking-intent keyword check on the stored summary.
The backfill script applies the same heuristic.

## Existing callers: one-time backfill

```bash
node scripts/backfill-caller-profiles.mjs --dry-run   # preview
node scripts/backfill-caller-profiles.mjs             # write caller_profiles
```

Idempotent; safe to re-run.

## Limits & privacy

- Recognition is by **caller phone number per business** — a caller using a
  different number (or blocking caller ID) cannot be matched.
- Only the last **2** previous calls are kept per profile, within a **90-day**
  history window; summaries are truncated (180 chars spoken / 600 stored).
- **No transcripts are injected** into the prompt — only 1-sentence summaries,
  names and appointment state.
- Profiles inherit the retention of the `calls` data they were built from;
  delete a caller by removing their `caller_profiles` document
  (`_id = "<business_id>:<digits>"`).

## Tests

`tests/caller-memory.test.ts` (23 tests) covers phone-key normalization, the
dropped-booking / upcoming-appointment / legacy-row detection matrix, naive
timezone rendering, greeting composition (including punctuation) and the
profile-merge rules (capping, call_id dedupe, name preservation).
