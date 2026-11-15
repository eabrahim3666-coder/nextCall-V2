import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The outbox is the promise that a reply is DELAYED, never LOST, when the model
 * chain is exhausted. These tests pin that promise down against the in-memory
 * Astra fallback (no network, no real SMS, no real model).
 */

const handleSmsMessage = vi.fn();
const sendSmsReply = vi.fn();

vi.mock("@/lib/sms-chat", () => ({
  handleSmsMessage: (...args: unknown[]) => handleSmsMessage(...args),
  sendSmsReply: (...args: unknown[]) => sendSmsReply(...args),
}));

import { businessesCollection, conversationsCollection, pendingRepliesCollection } from "@/lib/astra";
import {
  MAX_OUTBOX_ATTEMPTS,
  STALE_SENDING_MS,
  claimReply,
  enqueuePendingReply,
  flushPendingForCustomer,
  listDue,
  outboxBackoffMs,
  processPendingReply,
  reconcileStaleSending,
  releaseForRetry,
} from "@/lib/message-outbox";

let seq = 0;
const nextId = (prefix: string) => `${prefix}_${Date.now()}_${++seq}`;

const CUSTOMER = "+15550001111";
const BUSINESS_NUMBER = "+15550002222";

async function seedBusiness(businessId: string) {
  await businessesCollection.insertOne({
    _id: businessId,
    business_id: businessId,
    business_name: "Outbox Test Co",
    plan_type: "trial",
  });
}

async function enqueue(businessId: string, eventKey: string, body = "My kitchen sink is leaking") {
  return enqueuePendingReply({
    eventKey,
    businessId,
    channel: "SMS",
    customerPhone: CUSTOMER,
    businessNumber: BUSINESS_NUMBER,
    body,
  });
}

async function readJob(id: string) {
  return (await pendingRepliesCollection.findOne({ _id: id })) as Record<string, any>;
}

beforeEach(() => {
  handleSmsMessage.mockReset();
  sendSmsReply.mockReset();
});

describe("reply outbox", () => {
  it("persists the inbound message before any model call", async () => {
    const businessId = nextId("biz");
    await seedBusiness(businessId);

    const { id, created } = await enqueue(businessId, "evt-persist-first");
    expect(created).toBe(true);

    const job = await readJob(id);
    expect(job.body).toBe("My kitchen sink is leaking");
    expect(job.status).toBe("pending");
    expect(job.attempts).toBe(0);
  });

  it("is idempotent for a retried provider event (never two jobs)", async () => {
    const businessId = nextId("biz");
    await seedBusiness(businessId);

    const first = await enqueue(businessId, "evt-duplicate");
    const second = await enqueue(businessId, "evt-duplicate");

    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.id).toBe(first.id);
  });

  it("keeps the message when every AI provider is exhausted, and defers it", async () => {
    const businessId = nextId("biz");
    await seedBusiness(businessId);
    handleSmsMessage.mockRejectedValueOnce(
      new Error("All 2 configured AI provider(s) failed (last: QUOTA_EXHAUSTED).")
    );

    const { id } = await enqueue(businessId, "evt-quota");
    const claimed = await claimReply(id);
    expect(claimed).not.toBeNull();

    const outcome = await processPendingReply(claimed!);
    expect(outcome).toBe("deferred");

    const job = await readJob(id);
    expect(job.status).toBe("pending"); // durable, not dropped
    expect(job.attempts).toBe(1);
    expect(String(job.last_error)).toContain("ai_failed");
    expect(new Date(job.next_attempt_at).getTime()).toBeGreaterThan(Date.now());
  });

  it("can only be claimed once, so a reply is sent at most once", async () => {
    const businessId = nextId("biz");
    await seedBusiness(businessId);
    const { id } = await enqueue(businessId, "evt-single-sender");

    const first = await claimReply(id);
    const second = await claimReply(id);

    expect(first).not.toBeNull();
    expect(second).toBeNull();
  });

  it("completes the deferred reply as soon as the model recovers", async () => {
    const businessId = nextId("biz");
    await seedBusiness(businessId);
    handleSmsMessage.mockRejectedValueOnce(new Error("503 upstream unavailable"));
    const { id } = await enqueue(businessId, "evt-recovery");

    await processPendingReply((await claimReply(id))!);

    handleSmsMessage.mockResolvedValueOnce({ reply: "We can be there at 9am.", providerId: "provider-6" });
    sendSmsReply.mockResolvedValueOnce({ ok: true });

    const outcome = await processPendingReply((await claimReply(id))!);
    expect(outcome).toBe("sent");

    const job = await readJob(id);
    expect(job.status).toBe("sent");
    expect(job.reply_text).toBe("We can be there at 9am.");
    expect(job.sent_at).toBeTruthy();
  });

  it("does not ask the model twice when only the send failed", async () => {
    const businessId = nextId("biz");
    await seedBusiness(businessId);
    handleSmsMessage.mockResolvedValueOnce({ reply: "Booked for Friday.", providerId: "provider-6" });
    sendSmsReply.mockResolvedValueOnce({ ok: false, reason: "carrier_rejected" });

    const { id } = await enqueue(businessId, "evt-send-fail");
    const first = await processPendingReply((await claimReply(id))!);
    expect(first).toBe("deferred");

    const afterFailure = await readJob(id);
    expect(afterFailure.status).toBe("pending");
    expect(afterFailure.reply_text).toBe("Booked for Friday.");
    expect(String(afterFailure.last_error)).toContain("send_failed:carrier_rejected");

    handleSmsMessage.mockClear();
    sendSmsReply.mockResolvedValueOnce({ ok: true });
    const second = await processPendingReply((await claimReply(id))!);

    expect(second).toBe("sent");
    expect(handleSmsMessage).not.toHaveBeenCalled(); // reused the stored answer
  });

  it("never goes silent: a dead job still lands in the conversation history", async () => {
    const businessId = nextId("biz");
    await seedBusiness(businessId);
    const body = "Please call me back about the boiler";
    const { id } = await enqueue(businessId, "evt-dead", body);

    await pendingRepliesCollection.updateOne(
      { _id: id },
      { $set: { attempts: MAX_OUTBOX_ATTEMPTS - 1 } }
    );
    await releaseForRetry(id, "ai_failed:still down");

    const job = await readJob(id);
    expect(job.status).toBe("dead");
    expect(job.attempts).toBe(MAX_OUTBOX_ATTEMPTS);

    const history = await conversationsCollection
      .find({ business_id: businessId, customer_phone: CUSTOMER, direction: "inbound" })
      .toArray();
    expect(history.some((row: any) => row.message === body)).toBe(true);
  });

  it("parks an interrupted send as sent_unknown and never retries it", async () => {
    const businessId = nextId("biz");
    await seedBusiness(businessId);
    const { id } = await enqueue(businessId, "evt-interrupted");

    await claimReply(id); // status -> sending, then the process "dies"
    await pendingRepliesCollection.updateOne(
      { _id: id },
      { $set: { updated_at: new Date(Date.now() - STALE_SENDING_MS - 60_000).toISOString() } }
    );

    const reconciled = await reconcileStaleSending();
    expect(reconciled).toBeGreaterThan(0);

    const job = await readJob(id);
    expect(job.status).toBe("sent_unknown");

    const due = await listDue(50);
    expect(due.some((row) => row._id === id)).toBe(false);
  });

  it("flushes a customer's queued replies in one pass", async () => {
    const businessId = nextId("biz");
    await seedBusiness(businessId);
    await enqueue(businessId, "evt-flush-1", "First question");
    await enqueue(businessId, "evt-flush-2", "Second question");

    handleSmsMessage.mockResolvedValue({ reply: "Happy to help.", providerId: "provider-6" });
    sendSmsReply.mockResolvedValue({ ok: true });

    const result = await flushPendingForCustomer(businessId, CUSTOMER, "SMS");
    expect(result.sent).toBe(2);
    expect(result.deferred).toBe(0);
  });

  it("backs off further on every failed attempt", async () => {
    expect(outboxBackoffMs(1)).toBe(30_000);
    expect(outboxBackoffMs(2)).toBe(60_000);
    expect(outboxBackoffMs(5)).toBe(600_000);
    expect(outboxBackoffMs(MAX_OUTBOX_ATTEMPTS)).toBe(900_000);
  });
});