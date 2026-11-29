import { callerProfilesCollection } from "@/lib/astra";
import { zonedTimeToUtc } from "@/lib/timezone";

/**
 * Returning-caller memory for the voice product.
 *
 * Problem it solves: a call can die mid-conversation (the caller's balance runs
 * out, the carrier drops the line, the battery dies) before the appointment is
 * confirmed. Without memory, the next call starts from zero and the caller has
 * to repeat their name, their problem and their preferred time.
 *
 * How it works:
 *  - `recordCallerProfile()` runs at the END of every call (call-ended webhook)
 *    and upserts one document per (business, phone) in `caller_profiles`.
 *  - `loadCallerMemory()` runs at the START of the next inbound call and is
 *    injected into Retell as dynamic variables, including a personalized
 *    `greeting`.
 *
 * Latency rule: the lookup happens while the caller is hearing the first ring,
 * so it is capped by CALLER_MEMORY_TIMEOUT_MS (default 1.5s). Any failure —
 * timeout, Astra hiccup, malformed doc — returns an empty memory and the call
 * proceeds exactly as before. Caller memory must never be able to drop a call.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** Hard ceiling on how long an inbound call waits for the profile lookup. */
export const CALLER_MEMORY_TIMEOUT_MS = Math.max(
  200,
  Number(process.env.CALLER_MEMORY_TIMEOUT_MS || 1500) || 1500
);

const HISTORY_WINDOW_DAYS = 90;
const UNFINISHED_BOOKING_WINDOW_DAYS = 14;
const UPCOMING_APPOINTMENT_WINDOW_DAYS = 60;
const MAX_PREVIOUS_CALLS = 2;
const SUMMARY_MAX_CHARS = 180;
const STORED_SUMMARY_MAX_CHARS = 600;

/** One analyzed call, as stored inside a caller profile. */
export type CallerCallSnapshot = {
  call_id?: string | null;
  /** ISO timestamp of the end of the call. */
  at: string;
  summary?: string | null;
  appointment_booked?: boolean;
  /** Caller asked to book / started booking, even if it was never confirmed. */
  appointment_requested?: boolean;
  /** Naive business-local "YYYY-MM-DDTHH:mm" (what the analyst returns). */
  appointment_date_time?: string | null;
  lead_quality?: string | null;
};

export type CallerProfile = {
  _id?: string;
  business_id?: string;
  phone?: string;
  name?: string | null;
  call_count?: number;
  last_call_at?: string;
  last_call?: CallerCallSnapshot | null;
  previous_calls?: CallerCallSnapshot[];
  updated_at?: string;
};

/** What the inbound voice route injects into Retell. */
export type CallerMemory = {
  isReturning: boolean;
  callerName: string | null;
  callCount: number;
  /** Prose block for the `{{caller_history}}` dynamic variable. */
  historyText: string;
  /** True when the last call showed booking intent but never confirmed it. */
  unfinishedBooking: boolean;
  /** Human speech form ("Sat, Nov 29 at 10:00 AM") of an upcoming appointment. */
  upcomingAppointmentText: string | null;
  /** Sentence appended to the business greeting; empty when nothing is known. */
  greetingAddon: string;
  lastCallAt: string | null;
};

export function emptyCallerMemory(): CallerMemory {
  return {
    isReturning: false,
    callerName: null,
    callCount: 0,
    historyText: "",
    unfinishedBooking: false,
    upcomingAppointmentText: null,
    greetingAddon: "",
    lastCallAt: null,
  };
}

/** Digits only, capped at E.164 length — so "+1 (555) 123-4567" and "15551234567" match. */
export function normalizePhoneDigits(phone: string | null | undefined): string {
  return String(phone || "").replace(/\D/g, "").slice(-15);
}

/** Stable point-read key: one profile per business + caller number. */
export function callerProfileId(
  businessId: string | null | undefined,
  phone: string | null | undefined
): string | null {
  const biz = String(businessId || "").trim();
  const digits = normalizePhoneDigits(phone);
  if (!biz || !digits) return null;
  return `${biz}:${digits}`;
}

function cleanName(value: string | null | undefined): string | null {
  const name = String(value || "").replace(/\s+/g, " ").trim();
  if (!name) return null;
  if (/^(unknown|n\/?a|none|null|undefined|customer|caller|the caller)$/i.test(name)) return null;
  return name.slice(0, 80);
}

function truncate(value: string | null | undefined, max: number): string {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

function parseCallDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Appointment times arrive as naive business-local strings, so they must be
 * resolved with the business timezone — parsing them as UTC would shift US
 * appointments by 4-5 hours (the same bug class fixed for Calendar events).
 */
function parseAppointmentDate(
  value: string | null | undefined,
  timeZone: string
): Date | null {
  const trimmed = String(value || "").trim();
  if (!trimmed) return null;
  if (/([zZ]|[+-]\d{2}:?\d{2})$/.test(trimmed)) {
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return zonedTimeToUtc(trimmed, timeZone);
}

function isMidnight(date: Date, timeZone: string): boolean {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const hour = parts.find((p) => p.type === "hour")?.value;
  const minute = parts.find((p) => p.type === "minute")?.value;
  return (hour === "00" || hour === "24") && minute === "00";
}

/** "Sat, Nov 29 at 10:00 AM", or just the date when the time was never stated. */
export function formatAppointmentForSpeech(
  value: string | null | undefined,
  timeZone: string
): string | null {
  const date = parseAppointmentDate(value, timeZone);
  if (!date) return null;
  const datePart = date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone,
  });
  if (isMidnight(date, timeZone)) return datePart;
  const timePart = date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  });
  return `${datePart} at ${timePart}`;
}

function formatCallDate(date: Date, timeZone: string): string {
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone,
  });
}

const BOOKING_INTENT_RE =
  /\b(appoint\w*|book\w*|schedul\w*|reschedul\w*|slot|availability|available|come out|visit)\b/i;

/** Fallback for call rows written before `appointment_requested` existed. */
function looksLikeBookingIntent(summary: string | null | undefined): boolean {
  return BOOKING_INTENT_RE.test(String(summary || ""));
}

export type BuildCallerMemoryOptions = {
  now?: Date;
  timeZone?: string;
};

/**
 * Pure formatter: profile document -> what the voice agent sees.
 * Exported separately so the wording and edge cases are unit-testable.
 */
export function buildCallerMemory(
  profile: CallerProfile | null | undefined,
  options: BuildCallerMemoryOptions = {}
): CallerMemory {
  const now = options.now ?? new Date();
  const timeZone = options.timeZone || "America/New_York";
  const last = profile?.last_call && profile.last_call.at ? profile.last_call : null;
  const callCount = Number(profile?.call_count || 0) || (last ? 1 : 0);

  if (!last || callCount <= 0) return emptyCallerMemory();

  const name = cleanName(profile?.name);
  const recent = [last, ...(Array.isArray(profile?.previous_calls) ? profile.previous_calls : [])]
    .filter((call): call is CallerCallSnapshot => Boolean(call && call.at))
    .slice(0, MAX_PREVIOUS_CALLS + 1);

  const upcoming = recent
    .map((call) => {
      if (!call.appointment_booked || !call.appointment_date_time) return null;
      const at = parseAppointmentDate(call.appointment_date_time, timeZone);
      const text = formatAppointmentForSpeech(call.appointment_date_time, timeZone);
      if (!at || !text) return null;
      const delta = at.getTime() - now.getTime();
      if (delta <= 0 || delta > UPCOMING_APPOINTMENT_WINDOW_DAYS * DAY_MS) return null;
      return { at, text };
    })
    .filter((entry): entry is { at: Date; text: string } => Boolean(entry))
    .sort((a, b) => a.at.getTime() - b.at.getTime())[0];

  const lastAt = parseCallDate(last.at);
  const lastIsFresh =
    !!lastAt &&
    lastAt.getTime() <= now.getTime() + 5 * 60 * 1000 &&
    now.getTime() - lastAt.getTime() <= UNFINISHED_BOOKING_WINDOW_DAYS * DAY_MS;

  const bookingIntent =
    Boolean(last.appointment_requested) || looksLikeBookingIntent(last.summary);
  const unfinishedBooking =
    lastIsFresh && !last.appointment_booked && !upcoming && bookingIntent;

  const header: string[] = [];
  if (lastAt) {
    header.push(
      `Returning caller: yes — ${callCount} previous call${callCount === 1 ? "" : "s"}, most recent ${formatCallDate(lastAt, timeZone)}.`
    );
  }
  if (name) header.push(`Name on file: ${name} (use it naturally, do not ask again).`);

  const historyLines: string[] = [];
  recent.forEach((call, index) => {
    const at = parseCallDate(call.at);
    if (!at) return;
    if (now.getTime() - at.getTime() > HISTORY_WINDOW_DAYS * DAY_MS) return;

    const label = index === 0 ? "Last call" : index === 1 ? "Earlier call" : `Call ${index + 1}`;
    const summary = truncate(call.summary, SUMMARY_MAX_CHARS) || "no summary recorded";
    let line = `- ${label} (${formatCallDate(at, timeZone)}): ${summary}`;

    if (call.appointment_booked) {
      const slot = formatAppointmentForSpeech(call.appointment_date_time, timeZone);
      line += slot ? ` — appointment booked for ${slot}.` : " — an appointment was booked.";
    } else if (index === 0 && unfinishedBooking) {
      line += " — the call ended before the appointment was confirmed.";
    }
    historyLines.push(line);
  });

  if (upcoming) {
    historyLines.push(
      `- Upcoming appointment: ${upcoming.text} — already booked. Do NOT double-book; offer to confirm, move or cancel it.`
    );
  }

  const guidance = [
    "Guidance: this is not a new caller.",
    "Greet them as a returning caller and reuse what is already known instead of asking them to repeat it.",
    unfinishedBooking
      ? "They were in the middle of booking an appointment when the last call ended — pick that up and finish it."
      : upcoming
        ? "They already have an upcoming appointment — do not create a second one."
        : "Confirm the reason for this call before starting anything new.",
  ].join(" ");

  let greetingAddon = "";
  if (upcoming) {
    greetingAddon = `Welcome back${name ? `, ${name}` : ""} — I can see your appointment on ${upcoming.text}. Is this call about that, or something else?`;
  } else if (unfinishedBooking) {
    greetingAddon = `Welcome back${name ? `, ${name}` : ""} — last time we were setting up your appointment and the call ended early. Want to pick up where we left off?`;
  } else if (name) {
    greetingAddon = `Welcome back, ${name}!`;
  }

  return {
    isReturning: true,
    callerName: name,
    callCount,
    historyText: [...header, ...historyLines, guidance].filter(Boolean).join("\n"),
    unfinishedBooking,
    upcomingAppointmentText: upcoming?.text ?? null,
    greetingAddon,
    lastCallAt: last.at,
  };
}

/**
 * Compose the spoken greeting: the owner's configured greeting comes first
 * (so branding stays intact), then the recognition sentence. Without an addon
 * this is exactly the owner's greeting — zero behaviour change for new callers.
 */
export function composeGreeting(
  baseGreeting: string | null | undefined,
  addon: string | null | undefined
): string {
  const base = String(baseGreeting || "").trim();
  const extra = String(addon || "").trim();
  if (!extra) return base;
  if (!base) return extra;
  const punctuated = /[.!?]$/.test(base) ? base : `${base}.`;
  return `${punctuated} ${extra}`;
}

export type CallerProfilePatch = {
  business_id: string;
  phone: string;
  name: string | null;
  last_call: CallerCallSnapshot;
  previous_calls: CallerCallSnapshot[];
  last_call_at: string;
  updated_at: string;
};

/**
 * Pure merge step: keeps the last two calls, dedupes by call_id, preserves a
 * previously known name. Exported for tests; `recordCallerProfile` persists it.
 */
export function nextCallerProfilePatch(
  existing: CallerProfile | null | undefined,
  input: {
    businessId: string;
    phone: string;
    name?: string | null;
    call: CallerCallSnapshot;
  }
): CallerProfilePatch {
  const newCallId = input.call.call_id;
  const previous = [existing?.last_call, ...(Array.isArray(existing?.previous_calls) ? existing.previous_calls : [])]
    .filter((call): call is CallerCallSnapshot => Boolean(call && call.at))
    .filter((call) => !(newCallId && call.call_id && call.call_id === newCallId))
    .slice(0, MAX_PREVIOUS_CALLS);

  return {
    business_id: input.businessId,
    phone: input.phone,
    name: cleanName(input.name) || cleanName(existing?.name),
    last_call: {
      ...input.call,
      summary: truncate(input.call.summary, STORED_SUMMARY_MAX_CHARS),
    },
    previous_calls: previous,
    last_call_at: input.call.at,
    updated_at: new Date().toISOString(),
  };
}

/**
 * Persist the caller profile after a call. Never throws: losing the profile is
 * annoying, but it must not break the call-ended webhook (billing, calendar and
 * notifications all run after this).
 */
export async function recordCallerProfile(input: {
  businessId: string;
  phone: string;
  name?: string | null;
  call: CallerCallSnapshot;
}): Promise<boolean> {
  const id = callerProfileId(input.businessId, input.phone);
  if (!id) return false;

  try {
    const existing = await callerProfilesCollection.findOne({ _id: id });
    const patch = nextCallerProfilePatch(existing, input);
    await callerProfilesCollection.updateOne(
      { _id: id },
      { $set: patch, $inc: { call_count: 1 } },
      { upsert: true }
    );
    return true;
  } catch (error) {
    console.error("[caller-memory] failed to record caller profile:", error);
    return false;
  }
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<null>((resolve) => {
        timer = setTimeout(() => {
          console.warn(`[caller-memory] lookup exceeded ${ms}ms — answering without history`);
          resolve(null);
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Read the profile for an inbound call. Bounded by CALLER_MEMORY_TIMEOUT_MS and
 * fail-open: every error path returns an empty memory so the call still rings.
 */
export async function loadCallerMemory(args: {
  businessId?: string | null;
  phone?: string | null;
  timeZone?: string;
  now?: Date;
}): Promise<CallerMemory> {
  const id = callerProfileId(args.businessId, args.phone);
  if (!id) return emptyCallerMemory();

  try {
    const profile = await withTimeout<CallerProfile | null>(
      callerProfilesCollection.findOne({ _id: id }),
      CALLER_MEMORY_TIMEOUT_MS
    );
    if (!profile) return emptyCallerMemory();
    return buildCallerMemory(profile, { now: args.now, timeZone: args.timeZone });
  } catch (error) {
    console.error("[caller-memory] lookup failed — continuing without caller history:", error);
    return emptyCallerMemory();
  }
}
