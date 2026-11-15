import { NextResponse } from "next/server";
import { hasValidSecret } from "@/lib/security";
import {
  claimReply,
  listDue,
  processPendingReply,
  reconcileStaleSending,
} from "@/lib/message-outbox";

export const runtime = "nodejs";

/**
 * Retry worker for the durable reply outbox (see lib/message-outbox.ts).
 *
 * It answers the one question the webhook cannot: "the model was down when the
 * customer wrote — who finishes the job now?" Runs every few minutes, so a reply
 * that was deferred during an outage goes out as soon as a provider is healthy
 * again instead of waiting for the customer to write a second time.
 */
const BATCH_LIMIT = 25;
/** Stay well inside the platform's function ceiling. */
const TIME_BUDGET_MS = 45_000;

export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (
    !hasValidSecret(
      authHeader,
      process.env.CRON_SECRET ? `Bearer ${process.env.CRON_SECRET}` : undefined
    )
  ) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    // A process killed mid-send leaves a "sending" claim behind; park it instead
    // of guessing (never risk a duplicate text).
    const reconciled = await reconcileStaleSending();

    const due = await listDue(BATCH_LIMIT);
    const startedAt = Date.now();
    let sent = 0;
    let deferred = 0;
    let skipped = 0;

    for (const job of due) {
      if (Date.now() - startedAt > TIME_BUDGET_MS) break;
      // Claim right before working, so a concurrent webhook flush cannot double-send.
      const claimed = await claimReply(job._id);
      if (!claimed) continue;
      const outcome = await processPendingReply(claimed);
      if (outcome === "sent") sent++;
      else if (outcome === "deferred") deferred++;
      else skipped++;
    }

    return NextResponse.json({
      ok: true,
      due: due.length,
      sent,
      deferred,
      skipped,
      reconciled,
    });
  } catch (error) {
    console.error("flush-pending-replies cron error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}