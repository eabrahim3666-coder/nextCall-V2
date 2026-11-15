import { createHash } from "crypto";
import {
  businessesCollection,
  conversationsCollection,
  pendingRepliesCollection,
} from "./astra";
import { handleSmsMessage, sendSmsReply } from "./sms-chat";

/**
 * Durable outbox for AI replies.
 *
 * WHY THIS EXISTS
 * The inbound webhook used to call the model first and reply second. If every AI
 * provider was exhausted (quota, rate limit, outage) the webhook still answered
 * the carrier with 200, the message was never replied to, and the provider's
 * retry was swallowed by the webhook-dedupe claim — the customer's message was
 * lost for good.
 *
 * So the inbound message is written to this outbox BEFORE any model call:
 *
 *   pending ──claim──> sending ──send ok──> sent
 *      ^                  │
 *      └──retry later─────┴──send failed / model down──> pending (backoff)
 *                                        │
 *                                        └──attempts exhausted──> dead
 *
 * Guarantees:
 *   - No message is ever dropped: it is durable from the first millisecond.
 *   - At most one reply is sent per inbound message (the pending -> sending
 *     claim is the only path to a send).
 *   - A crash DURING a send is never re-sent (it becomes `sent_unknown`), because
 *     a duplicate text to a customer is worse than a missed one.
 *   - When the model comes back, the reply goes out: the cron worker sweeps due
 *     jobs, and the next inbound message from the same customer flushes instantly.
 */

export type OutboxChannel = "SMS" | "WhatsApp";

export type OutboxStatus = "pending" | "sending" | "sent" | "sent_unknown" | "dead";

export type PendingReply = {
  _id: string;
  business_id: string;
  channel: OutboxChannel;
  customer_phone: string;
  business_number: string;
  body: string;
  status: OutboxStatus;
  attempts: number;
  reply_text: string | null;
  provider_id: string | null;
  last_error: string | null;
  next_attempt_at: string;
  claim_token?: string;
  created_at: string;
  updated_at: string;
  sent_at?: string;
};

/** Retries stop here; the job becomes `dead` and is visible in the record. */
export const MAX_OUTBOX_ATTEMPTS = 12;

/** A `sending` claim older than this is treated as "a send may have happened". */
export const STALE_SENDING_MS = 10 * 60 * 1000;

/** Backoff ladder (ms): 30s, 60s, 2m, 5m, 10m, then a 15m ceiling. */
export function outboxBackoffMs(attempts: number): number {
  const ladder = [30_000, 60_000, 120_000, 300_000, 600_000];
  if (attempts <= ladder.length) return ladder[Math.max(0, attempts - 1)];
  return 900_000;
}

/** Deterministic id so a retried webhook can never enqueue the same message twice. */
export function outboxId(channel: OutboxChannel, key: string): string {
  const digest = createHash("sha256").update(`${channel}:${key}`).digest("hex").slice(0, 32);
  return `reply_${digest}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function log(event: Record<string, unknown>): void {
  try {
    console.log(`[outbox] ${JSON.stringify({ ...event, ts: nowIso() })}`);
  } catch {
    console.log("[outbox] (unserializable log event)");
  }
}

export type EnqueueInput = {
  eventKey: string;
  businessId: string;
  channel: OutboxChannel;
  customerPhone: string;
  businessNumber: string;
  body: string;
};

/**
 * Persist the inbound message BEFORE the model is called. Returns `created:
 * false` when this exact event was already enqueued (webhook retry).
 */
export async function enqueuePendingReply(
  input: EnqueueInput
): Promise<{ id: string; created: boolean }> {
  const id = outboxId(input.channel, input.eventKey);
  const doc: PendingReply = {
    _id: id,
    business_id: input.businessId,
    channel: input.channel,
    customer_phone: input.customerPhone,
    business_number: input.businessNumber,
    body: input.body,
    status: "pending",
    attempts: 0,
    reply_text: null,
    provider_id: null,
    last_error: null,
    next_attempt_at: nowIso(),
    created_at: nowIso(),
    updated_at: nowIso(),
  };

  try {
    await pendingRepliesCollection.insertOne(doc);
    return { id, created: true };
  } catch (err) {
    const message = String((err as Error)?.message || "").toLowerCase();
    const duplicate =
      message.includes("already exists") ||
      message.includes("duplicate") ||
      message.includes("unique") ||
      message.includes("conflict");
    if (duplicate) return { id, created: false };
    // Fail closed on an unknown storage error: the caller must NOT treat this as
    // "already stored", or the message would be lost.
    log({ event: "outbox_enqueue_failed", businessId: input.businessId, error: message.slice(0, 200) });
    throw err;
  }
}

/**
 * Atomically take ownership of a pending job. Exactly one caller can win, so a
 * reply is sent at most once.
 */
export async function claimReply(id: string): Promise<PendingReply | null> {
  const claimToken = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  await pendingRepliesCollection.updateOne(
    { _id: id, status: "pending" },
    { $set: { status: "sending", claim_token: claimToken, updated_at: nowIso() } }
  );
  const doc = (await pendingRepliesCollection.findOne({ _id: id })) as PendingReply | null;
  if (!doc || doc.claim_token !== claimToken) return null;
  return doc;
}

/** Remember the model's answer so a later retry only has to send it. */
export async function saveReplyText(id: string, reply: string, providerId?: string): Promise<void> {
  await pendingRepliesCollection.updateOne(
    { _id: id },
    { $set: { reply_text: reply, provider_id: providerId || null, updated_at: nowIso() } }
  );
}

export async function markSent(id: string, reply: string): Promise<void> {
  await pendingRepliesCollection.updateOne(
    { _id: id },
    {
      $set: {
        status: "sent",
        reply_text: reply,
        sent_at: nowIso(),
        updated_at: nowIso(),
        last_error: null,
      },
    }
  );
}

/**
 * Hand a claimed job back for a later attempt (still pending), or retire it as
 * `dead` once the retry ladder is exhausted. The inbound message is written to
 * the conversation history when the job dies, so nothing is invisible to the
 * owner even in the worst case.
 */
export async function releaseForRetry(id: string, error: string): Promise<void> {
  const doc = (await pendingRepliesCollection.findOne({ _id: id })) as PendingReply | null;
  if (!doc) return;
  const attempts = Number(doc.attempts || 0) + 1;

  if (attempts >= MAX_OUTBOX_ATTEMPTS) {
    await pendingRepliesCollection.updateOne(
      { _id: id },
      { $set: { status: "dead", attempts, last_error: error.slice(0, 300), updated_at: nowIso() } }
    );
    try {
      await conversationsCollection.insertOne({
        business_id: doc.business_id,
        customer_phone: doc.customer_phone,
        channel: doc.channel,
        message: doc.body,
        direction: "inbound",
        created_at: nowIso(),
      });
    } catch {
      /* history is best-effort; the outbox record itself is the source of truth */
    }
    log({
      event: "outbox_reply_dead",
      businessId: doc.business_id,
      channel: doc.channel,
      attempts,
      error: error.slice(0, 200),
    });
    return;
  }

  await pendingRepliesCollection.updateOne(
    { _id: id },
    {
      $set: {
        status: "pending",
        attempts,
        last_error: error.slice(0, 300),
        next_attempt_at: new Date(Date.now() + outboxBackoffMs(attempts)).toISOString(),
        updated_at: nowIso(),
      },
    }
  );
}

/** Jobs whose backoff has elapsed, oldest first. */
export async function listDue(limit = 20): Promise<PendingReply[]> {
  const due = await pendingRepliesCollection
    .find({ status: "pending", next_attempt_at: { $lte: nowIso() } })
    .sort({ next_attempt_at: 1 })
    .limit(limit)
    .toArray();
  return due as PendingReply[];
}

/** Pending jobs for one customer, ignoring backoff (used by the instant flush). */
export async function listPendingForCustomer(
  businessId: string,
  customerPhone: string,
  channel: OutboxChannel,
  limit = 3
): Promise<PendingReply[]> {
  const rows = await pendingRepliesCollection
    .find({ business_id: businessId, customer_phone: customerPhone, channel, status: "pending" })
    .sort({ created_at: 1 })
    .limit(limit)
    .toArray();
  return rows as PendingReply[];
}

/**
 * A process that died mid-send leaves a `sending` claim behind. We do NOT resend
 * (a duplicate text is worse than a missing one) — the job is parked as
 * `sent_unknown` and logged so a human can decide.
 */
export async function reconcileStaleSending(): Promise<number> {
  const cutoff = new Date(Date.now() - STALE_SENDING_MS).toISOString();
  const stale = (await pendingRepliesCollection
    .find({ status: "sending", updated_at: { $lt: cutoff } })
    .limit(50)
    .toArray()) as PendingReply[];

  for (const doc of stale) {
    await pendingRepliesCollection.updateOne(
      { _id: doc._id, status: "sending" },
      { $set: { status: "sent_unknown", updated_at: nowIso(), last_error: "send_interrupted" } }
    );
    log({ event: "outbox_send_interrupted", businessId: doc.business_id, jobId: doc._id });
  }
  return stale.length;
}

export type ProcessOutcome = "sent" | "deferred" | "skipped";

/**
 * Complete one claimed job: ask the model only if no answer is stored yet, then
 * send the reply exactly once.
 */
export async function processPendingReply(doc: PendingReply): Promise<ProcessOutcome> {
  const business = await businessesCollection.findOne({ business_id: doc.business_id });
  if (!business) {
    await releaseForRetry(doc._id, "business_missing");
    return "skipped";
  }

  let replyText = doc.reply_text;
  let providerId = doc.provider_id || undefined;

  if (!replyText) {
    try {
      const result = await handleSmsMessage({
        from: doc.customer_phone,
        to: doc.business_number,
        body: doc.body,
        channel: doc.channel,
        business,
      });
      replyText = result.reply;
      providerId = result.providerId;
      await saveReplyText(doc._id, replyText, providerId);
    } catch (err) {
      const message = String((err as Error)?.message || "ai_unavailable");
      await releaseForRetry(doc._id, `ai_failed:${message}`);
      log({
        event: "outbox_model_failed",
        businessId: doc.business_id,
        jobId: doc._id,
        error: message.slice(0, 200),
      });
      return "deferred";
    }
  }

  const sent = await sendSmsReply({
    from: doc.business_number,
    to: doc.customer_phone,
    reply: replyText,
    channel: doc.channel,
    business,
  });

  if (!sent.ok) {
    await releaseForRetry(doc._id, `send_failed:${sent.reason || "unknown"}`);
    log({
      event: "outbox_send_failed",
      businessId: doc.business_id,
      jobId: doc._id,
      reason: sent.reason || "unknown",
    });
    return "deferred";
  }

  await markSent(doc._id, replyText);
  return "sent";
}

/** Try every pending reply for one customer right now (instant flush). */
export async function flushPendingForCustomer(
  businessId: string,
  customerPhone: string,
  channel: OutboxChannel
): Promise<{ sent: number; deferred: number }> {
  let sent = 0;
  let deferred = 0;
  const pending = await listPendingForCustomer(businessId, customerPhone, channel);
  for (const job of pending) {
    const claimed = await claimReply(job._id);
    if (!claimed) continue;
    const outcome = await processPendingReply(claimed);
    if (outcome === "sent") sent++;
    else if (outcome === "deferred") deferred++;
  }
  return { sent, deferred };
}
