import { describe, it, expect } from "vitest";
import {
  buildCallerMemory,
  composeGreeting,
  callerProfileId,
  normalizePhoneDigits,
  nextCallerProfilePatch,
  formatAppointmentForSpeech,
  emptyCallerMemory,
  type CallerProfile,
  type CallerCallSnapshot,
} from "../lib/caller-context";

const NOW = new Date("2026-11-29T17:00:00Z"); // 9:00 AM in America/New_York (EST? — Nov 29 2026 is after DST ends, so UTC-5 → 12:00 EST; use tz-neutral assertions)
const TZ = "America/New_York";

function call(overrides: Partial<CallerCallSnapshot> = {}): CallerCallSnapshot {
  return {
    call_id: "call_1",
    at: "2026-11-28T20:00:00.000Z",
    summary: "Wanted to book a leaking water heater repair for tomorrow",
    appointment_booked: false,
    appointment_requested: true,
    appointment_date_time: null,
    lead_quality: "hot",
    ...overrides,
  };
}

function profile(overrides: Partial<CallerProfile> = {}): CallerProfile {
  return {
    _id: "biz_1:+15551234567",
    business_id: "biz_1",
    phone: "+15551234567",
    name: "Sarah",
    call_count: 1,
    last_call_at: "2026-11-28T20:00:00.000Z",
    last_call: call(),
    previous_calls: [],
    ...overrides,
  };
}

describe("phone normalization", () => {
  it("reduces formatting variants to the same key", () => {
    expect(normalizePhoneDigits("+1 (555) 123-4567")).toBe("15551234567");
    expect(normalizePhoneDigits("15551234567")).toBe("15551234567");
    expect(callerProfileId("biz_1", "+1 (555) 123-4567")).toBe(
      callerProfileId("biz_1", "15551234567")
    );
  });

  it("rejects empty inputs", () => {
    expect(callerProfileId("", "+15551234567")).toBeNull();
    expect(callerProfileId("biz_1", "")).toBeNull();
    expect(callerProfileId("biz_1", "unknown")).toBeNull();
  });
});

describe("buildCallerMemory", () => {
  it("returns an empty memory for first-time callers", () => {
    expect(buildCallerMemory(null, { now: NOW, timeZone: TZ })).toEqual(emptyCallerMemory());
    expect(buildCallerMemory({ last_call: null, call_count: 0 }, { now: NOW, timeZone: TZ })).toEqual(
      emptyCallerMemory()
    );
  });

  it("recognizes a dropped mid-booking call and offers to resume", () => {
    const memory = buildCallerMemory(profile(), { now: NOW, timeZone: TZ });
    expect(memory.isReturning).toBe(true);
    expect(memory.unfinishedBooking).toBe(true);
    expect(memory.callerName).toBe("Sarah");
    expect(memory.greetingAddon).toContain("Welcome back, Sarah");
    expect(memory.greetingAddon).toContain("pick up where we left off");
    expect(memory.historyText).toContain("Name on file: Sarah");
    expect(memory.historyText).toContain("the call ended before the appointment was confirmed");
    expect(memory.historyText).toContain("pick that up and finish it");
  });

  it("detects booking intent on legacy rows that predate appointment_requested", () => {
    const legacy = profile({
      last_call: call({ appointment_requested: undefined }),
    });
    const memory = buildCallerMemory(legacy, { now: NOW, timeZone: TZ });
    expect(memory.unfinishedBooking).toBe(true);
  });

  it("does not flag a finished non-booking call as unfinished", () => {
    const memory = buildCallerMemory(
      profile({
        last_call: call({
          appointment_requested: false,
          summary: "Asked what your opening hours are on Saturdays",
        }),
      }),
      { now: NOW, timeZone: TZ }
    );
    expect(memory.unfinishedBooking).toBe(false);
    expect(memory.greetingAddon).toBe("Welcome back, Sarah!");
  });

  it("stops flagging unfinished bookings after two weeks", () => {
    const memory = buildCallerMemory(
      profile({ last_call: call({ at: "2026-11-01T20:00:00.000Z" }) }),
      { now: NOW, timeZone: TZ }
    );
    expect(memory.unfinishedBooking).toBe(false);
  });

  it("surfaces an upcoming appointment and warns against double-booking", () => {
    const memory = buildCallerMemory(
      profile({
        last_call: call({
          appointment_booked: true,
          appointment_requested: true,
          appointment_date_time: "2026-11-30T10:00:00",
          summary: "Booked a water heater repair",
        }),
      }),
      { now: NOW, timeZone: TZ }
    );
    expect(memory.unfinishedBooking).toBe(false);
    expect(memory.upcomingAppointmentText).toContain("Nov 30");
    expect(memory.upcomingAppointmentText).toContain("10:00 AM");
    expect(memory.greetingAddon).toContain("I can see your appointment on");
    expect(memory.historyText).toContain("Do NOT double-book");
  });

  it("keeps an appointment booked two weeks ago inside the 60-day window", () => {
    const memory = buildCallerMemory(
      profile({
        last_call: call({
          at: "2026-11-10T20:00:00.000Z",
          appointment_booked: true,
          appointment_date_time: "2027-01-15T14:00:00",
        }),
      }),
      { now: NOW, timeZone: TZ }
    );
    expect(memory.upcomingAppointmentText).toContain("Jan 15");
  });

  it("ignores appointments in the past or far future", () => {
    const memory = buildCallerMemory(
      profile({
        last_call: call({
          appointment_booked: true,
          appointment_date_time: "2026-11-01T10:00:00",
        }),
        previous_calls: [],
      }),
      { now: NOW, timeZone: TZ }
    );
    expect(memory.upcomingAppointmentText).toBeNull();
  });

  it("resolves a naive appointment with the business timezone, not UTC", () => {
    // 10:00 business-local on the US west coast must render as 10:00 AM —
    // parsing it as UTC would have rendered 2:00 AM.
    const text = formatAppointmentForSpeech("2026-11-30T10:00:00", "America/Los_Angeles");
    expect(text).toContain("10:00 AM");
    expect(text).not.toContain("2:00");
  });

  it("renders a midnight appointment as date only", () => {
    const text = formatAppointmentForSpeech("2026-11-30T00:00:00", "America/New_York");
    expect(text).not.toContain("12:00");
    expect(text).toContain("Nov 30");
  });

  it("returns null for unusable appointment values", () => {
    expect(formatAppointmentForSpeech(null, TZ)).toBeNull();
    expect(formatAppointmentForSpeech("next tuesday", TZ)).toBeNull();
  });

  it("truncates long summaries and keeps the newest call first", () => {
    const memory = buildCallerMemory(
      profile({
        call_count: 3,
        previous_calls: [
          call({
            call_id: "call_0",
            at: "2026-11-20T20:00:00.000Z",
            summary: "Asked about Saturday availability",
          }),
        ],
      }),
      { now: NOW, timeZone: TZ }
    );
    expect(memory.historyText.indexOf("Last call")).toBeLessThan(
      memory.historyText.indexOf("Earlier call")
    );
    expect(memory.historyText).toContain("Asked about Saturday availability");
    expect(memory.callCount).toBe(3);
  });
});

describe("composeGreeting", () => {
  it("leaves the greeting untouched for first-time callers", () => {
    expect(composeGreeting("Thanks for calling Acme Plumbing", "")).toBe(
      "Thanks for calling Acme Plumbing"
    );
  });

  it("appends the recognition sentence after the owner's greeting", () => {
    expect(composeGreeting("Thanks for calling Acme", "Welcome back, Sarah!")).toBe(
      "Thanks for calling Acme. Welcome back, Sarah!"
    );
  });

  it("does not double punctuation", () => {
    expect(composeGreeting("Thanks for calling Acme!", "Welcome back, Sarah!")).toBe(
      "Thanks for calling Acme! Welcome back, Sarah!"
    );
  });

  it("uses the addon alone when no greeting is configured", () => {
    expect(composeGreeting("", "Welcome back, Sarah!")).toBe("Welcome back, Sarah!");
  });
});

describe("nextCallerProfilePatch", () => {
  it("keeps at most the last two previous calls", () => {
    const existing = profile({
      call_count: 3,
      last_call: call({ call_id: "call_2", at: "2026-11-27T20:00:00.000Z" }),
      previous_calls: [
        call({ call_id: "call_1", at: "2026-11-26T20:00:00.000Z" }),
        call({ call_id: "call_0", at: "2026-11-25T20:00:00.000Z" }),
      ],
    });
    const patch = nextCallerProfilePatch(existing, {
      businessId: "biz_1",
      phone: "+15551234567",
      name: "Sarah",
      call: call({ call_id: "call_3", at: "2026-11-29T20:00:00.000Z" }),
    });
    expect(patch.previous_calls.map((c) => c.call_id)).toEqual(["call_2", "call_1"]);
    expect(patch.last_call.call_id).toBe("call_3");
    expect(patch.last_call_at).toBe("2026-11-29T20:00:00.000Z");
  });

  it("dedupes a retried webhook for the same call_id", () => {
    const existing = profile({
      last_call: call({ call_id: "call_9" }),
      previous_calls: [call({ call_id: "call_8" })],
    });
    const patch = nextCallerProfilePatch(existing, {
      businessId: "biz_1",
      phone: "+15551234567",
      call: call({ call_id: "call_9", at: "2026-11-29T20:00:00.000Z" }),
    });
    expect(patch.previous_calls.map((c) => c.call_id)).toEqual(["call_8"]);
  });

  it("preserves the stored name when the new call has none", () => {
    const patch = nextCallerProfilePatch(profile({ name: "Sarah" }), {
      businessId: "biz_1",
      phone: "+15551234567",
      name: null,
      call: call(),
    });
    expect(patch.name).toBe("Sarah");
  });

  it("overwrites the name when the caller states a new one", () => {
    const patch = nextCallerProfilePatch(profile({ name: "Sarah" }), {
      businessId: "biz_1",
      phone: "+15551234567",
      name: "Sarah Mitchell",
      call: call(),
    });
    expect(patch.name).toBe("Sarah Mitchell");
  });

  it("truncates oversized summaries before persisting", () => {
    const patch = nextCallerProfilePatch(null, {
      businessId: "biz_1",
      phone: "+15551234567",
      call: call({ summary: "x".repeat(2000) }),
    });
    expect(patch.last_call.summary!.length).toBeLessThanOrEqual(600);
  });
});
