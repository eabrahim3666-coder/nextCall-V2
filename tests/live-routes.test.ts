import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "fs";
import path from "path";

/**
 * LIVE smoke test for the real provider rings. Skipped unless LIVE_SMOKE=1, so
 * CI stays offline and deterministic:
 *
 *   $env:LIVE_SMOKE=1; npx vitest run tests/live-routes.test.ts
 *
 * It answers the two questions a dashboard cannot: does the configured ring
 * actually produce a usable answer, and which provider/model serves it?
 */

const LIVE = process.env.LIVE_SMOKE === "1";

function loadEnvLocal() {
  const file = path.join(process.cwd(), ".env.local");
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (!match) continue;
    if (process.env[match[1]] === undefined) process.env[match[1]] = match[2];
  }
}

const DIAG_PROMPT = `You are a production SRE diagnosing a software failure. You may ONLY recommend one action from the allowed list, or NO_SAFE_RECOVERY.
classification must be one of: RATE_LIMIT, AUTHENTICATION, AUTHORIZATION, TIMEOUT, NETWORK, SERVER_ERROR, VALIDATION, DUPLICATE, NOT_FOUND, UNKNOWN.
severity must be one of: LOW, MEDIUM, HIGH, CRITICAL.
Reply with STRICT JSON only: {"classification":"...","severity":"...","retryable":true|false,"rootCause":"...","recommendedAction":"...","confidence":0.0,"reason":"...","safeRecoveryAvailable":true|false}

ALLOWED ACTIONS:
- GOOGLE_REFRESH_OAUTH_TOKEN: refresh the stored Google OAuth token and retry once
- NO_SAFE_RECOVERY: do nothing automatically

FAILURE CONTEXT:
- provider: google
- operation: calendar_insert_event
- httpStatus: 401
- errorCode: invalid_credentials
- errorMessage: Request had invalid authentication credentials. Expected OAuth 2 access token, login cookie or other valid authentication credential.
- stack: Error: invalid_credentials
    at GoogleAuth.refreshToken (googleapis/build/src/auth/oauth2client.js:812:19)
    at Calendar.events.insert (googleapis/build/src/apis/calendar/v3.js:2044:31)
- retryCount: 1
- previousRecoveryAttempts: none`;

describe.skipIf(!LIVE)("live provider rings", () => {
  it("produces a schema-valid diagnosis on the diag ring", async () => {
    loadEnvLocal();
    const { resetProvidersForTests, getTierRing } = await import("@/lib/ai/config");
    resetProvidersForTests();
    const ring = getTierRing("diag");
    console.log(
      "[smoke] diag ring:",
      JSON.stringify({
        primary: ring.primary.map((p) => `${p.id}:${p.type}:${p.model}`),
        lastResort: ring.lastResort.map((p) => `${p.id}:${p.type}:${p.model}`),
      })
    );

    const { chatCompletion } = await import("@/lib/ai/client");
    const started = Date.now();
    const { completion, providerId } = await chatCompletion(
      {
        temperature: 0,
        max_tokens: 1600,
        response_format: { type: "json_object" as const },
        messages: [{ role: "system" as const, content: DIAG_PROMPT }],
      },
      { tier: "diag", timeoutMs: 90_000 }
    );
    const elapsed = Date.now() - started;

    const raw = completion.choices?.[0]?.message?.content || "";
    const servedModel = (completion as unknown as { model?: string }).model;
    console.log(
      "[smoke] diag result:",
      JSON.stringify({
        providerId,
        servedModel,
        ms: elapsed,
        usage: completion.usage,
        snippet: raw.slice(0, 160),
      })
    );

    expect(providerId).toBeTruthy();
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    expect([
      "RATE_LIMIT", "AUTHENTICATION", "AUTHORIZATION", "TIMEOUT", "NETWORK",
      "SERVER_ERROR", "VALIDATION", "DUPLICATE", "NOT_FOUND", "UNKNOWN",
    ]).toContain(parsed.classification);
    expect(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).toContain(parsed.severity);
    expect(typeof parsed.confidence).toBe("number");
  }, 180_000);

  it("answers like a front desk on the free ring", async () => {
    loadEnvLocal();
    const { resetProvidersForTests, getTierRing } = await import("@/lib/ai/config");
    resetProvidersForTests();
    const ring = getTierRing("free");
    console.log(
      "[smoke] free ring:",
      JSON.stringify({
        primary: ring.primary.map((p) => `${p.id}:${p.type}:${p.model}`),
        pool: ring.pool.map((p) => `${p.id}:${p.model}`),
        lastResort: ring.lastResort.map((p) => `${p.id}:${p.model}`),
      })
    );

    const { chatCompletion } = await import("@/lib/ai/client");
    const started = Date.now();
    const { completion, providerId } = await chatCompletion(
      {
        // Reasoning models bill their thinking as completion tokens, so a tiny cap
        // truncates the sentence before its content starts.
        max_tokens: 600,
        messages: [
          {
            role: "system" as const,
            content:
              "You are the text representative for Ace Plumbing, serving Austin. KNOWLEDGE BASE: Drain cleaning $149 flat; emergency callout within 2 hours; open Mon-Sat 8am-6pm. Reply in one short sentence, no markdown.",
          },
          { role: "user" as const, content: "How much is drain cleaning, and are you open Sunday?" },
        ],
      },
      { tier: "free", timeoutMs: 60_000 }
    );
    const elapsed = Date.now() - started;
    const raw = (completion.choices?.[0]?.message?.content || "").trim();
    console.log(
      "[smoke] free result:",
      JSON.stringify({
        providerId,
        servedModel: (completion as unknown as { model?: string }).model,
        ms: elapsed,
        reply: raw.slice(0, 240),
      })
    );

    expect(providerId).toBeTruthy();
    // The free ring is health-dependent (a flaky chain can make any single call
    // slow), so this asserts only that a real, non-empty answer came back — the
    // structured diagnosis assertion above is the strict one.
    expect(raw.length).toBeGreaterThan(10);
    expect(raw).not.toContain("**");
  }, 180_000);
});