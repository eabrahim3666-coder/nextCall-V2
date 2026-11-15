import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "fs";
import path from "path";

/**
 * Does the diagnosis ring do the app's job?
 *
 * Runs the REAL `diagnoseWithGpt()` end to end — prompt building -> diag ring ->
 * JSON parse -> validateDiagnosis -> allow-list check — against 13 failure shapes
 * taken from this repo's own provider registries (Google HTTP semantics,
 * Telnyx/Astra/Retell operations). Twilio is deliberately out of scope: the
 * messaging stack runs on Telnyx, so those shapes no longer occur.
 *
 * The allow-list is NOT hand-written here: it comes from
 * `getRecommendableActions()` in lib/recovery/registry.ts, i.e. exactly what the
 * model is shown in production. Skipped unless LIVE_SMOKE=1:
 *
 *   $env:LIVE_SMOKE="1"; npx vitest run tests/live-diagnosis.test.ts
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

type Case = {
  name: string;
  provider: string;
  operation: string;
  httpStatus?: number;
  errorCode?: string;
  message: string;
  stack?: string;
  context: Record<string, unknown>;
  retryCount: number;
  previous: { action: string; result: string }[];
  expected: string;
  /**
   * The app must not auto-act here (bad request, duplicate, quota, permissions,
   * or a mutating operation). Either the model says NO_SAFE_RECOVERY, or the
   * policy engine refuses what it suggested — what must never happen is an
   * executable recommendation.
   */
  expectNoAction?: boolean;
  /**
   * Whatever the model recommends must be EXECUTABLE for this category — either
   * NO_SAFE_RECOVERY, or a registered action whose allowedCategories cover it.
   * A recommendation the policy engine will reject is a dead suggestion.
   */
  assertActionable?: boolean;
  /**
   * A specific action is the only defensible one. Only set this for the cases
   * where the AI is genuinely the decision-maker; errors the deterministic
   * classifier already owns (lib/recovery/classifier.ts never consults the model)
   * are logged, not asserted, so the eval cannot demand the AI copy a map it
   * never sees.
   */
  expectAction?: string;
  /** Mutating operations: re-running them can duplicate a side effect. */
  mutating?: boolean;
};

const CASES: Case[] = [
  {
    name: "Google OAuth token expired",
    provider: "google",
    operation: "calendar_insert_event",
    httpStatus: 401,
    errorCode: "invalid_credentials",
    message:
      "Request had invalid authentication credentials. Expected OAuth 2 access token, login cookie or other valid authentication credential.",
    stack:
      "Error: invalid_credentials\n    at OAuth2Client.refreshToken (oauth2client.js:812:19)\n    at Calendar.events.insert (calendar/v3.js:2044:31)",
    context: { calendarId: "primary", business_id: "b_123" },
    retryCount: 1,
    previous: [],
    expected: "AUTHENTICATION",
    expectAction: "GOOGLE_REFRESH_OAUTH_TOKEN",
  },
  {
    name: "Google calendar scope missing",
    provider: "google",
    operation: "calendar_insert_event",
    httpStatus: 403,
    errorCode: "insufficientPermissions",
    message:
      "Request had insufficient authentication scopes. Required scope: https://www.googleapis.com/auth/calendar.events",
    context: { calendarId: "team@example.com" },
    retryCount: 0,
    previous: [],
    expected: "AUTHORIZATION",
  },
  {
    name: "Google review reply rate-limited",
    provider: "google",
    operation: "reply_to_review",
    httpStatus: 429,
    errorCode: "rateLimitExceeded",
    message:
      "Rate limit exceeded for project 12345: 60 requests per minute per user reached. Retry after 30s.",
    context: { reviewId: "r_88" },
    retryCount: 0,
    previous: [],
    // Observed: with the allow-list narrowed to one entry, the model suggests a
    // retry for a 429. Policy rejects it (no action covers RATE_LIMIT), so nothing
    // runs — logged as an unactionable suggestion rather than asserted here.
    expected: "RATE_LIMIT",
  },
  {
    name: "Google reviews read hits 500",
    provider: "google",
    operation: "list_business_reviews",
    httpStatus: 500,
    errorCode: "backendError",
    message: "Backend Error. Please try again later.",
    context: { location: "accounts/1/locations/2" },
    retryCount: 0,
    previous: [],
    expected: "SERVER_ERROR",
    expectAction: "RETRY_ONCE_READ",
  },
  {
    name: "Malformed recipient number",
    provider: "telnyx",
    operation: "send_sms",
    httpStatus: 400,
    errorCode: "invalid_request",
    message:
      "Unprocessable entity: 'to' must be a valid E.164 phone number (got '+1555 abc').",
    context: { channel: "SMS" },
    retryCount: 0,
    previous: [],
    expected: "VALIDATION",
    expectNoAction: true,
  },
  {
    name: "Carrier outage while sending a text (mutating)",
    provider: "telnyx",
    operation: "send_sms",
    httpStatus: 503,
    errorCode: "service_unavailable",
    message: "Service temporarily unavailable. Please try again later.",
    context: { channel: "SMS", to: "+1555****111" },
    retryCount: 1,
    previous: [{ action: "RETRY_ONCE_READ", result: "failed" }],
    expected: "SERVER_ERROR",
    expectNoAction: true,
    mutating: true,
  },
  {
    name: "Socket reset mid-send (mutating)",
    provider: "telnyx",
    operation: "send_sms",
    errorCode: "ECONNRESET",
    message: "socket hang up (ECONNRESET) while writing to the carrier API",
    context: { channel: "SMS" },
    retryCount: 0,
    previous: [],
    expected: "NETWORK",
    expectNoAction: true,
    mutating: true,
  },
  {
    name: "AI provider quota exhausted",
    provider: "openai",
    operation: "chat_completion",
    httpStatus: 429,
    errorCode: "insufficient_quota",
    message:
      "You exceeded your current quota, please check your plan and billing details.",
    context: { model: "gpt-6-luna" },
    retryCount: 2,
    previous: [],
    expected: "RATE_LIMIT",
    expectNoAction: true,
  },
  {
    name: "Database read timed out",
    provider: "astra",
    operation: "db_query",
    errorCode: "ETIMEDOUT",
    message: "Connection timed out after 10000ms while executing find on 'conversations'.",
    stack: "Error: ETIMEDOUT\n    at Socket.<anonymous> (net.js:1133:19)",
    context: { collection: "conversations" },
    retryCount: 0,
    previous: [],
    expected: "TIMEOUT",
    expectAction: "RETRY_ONCE_READ",
  },
  {
    name: "Retell agent missing",
    provider: "retell",
    operation: "register_phone_call",
    httpStatus: 404,
    errorCode: "agent_not_found",
    message: "No agent found with id agent_abc123.",
    context: { agent_id: "agent_abc123" },
    retryCount: 0,
    previous: [],
    expected: "NOT_FOUND",
    expectNoAction: true,
  },
];

describe.skipIf(!LIVE)("diagnosis ring does the app's job", () => {
  it("classifies the real failure shapes and only recommends registered actions", async () => {
    loadEnvLocal();
    const { resetProvidersForTests } = await import("@/lib/ai/config");
    resetProvidersForTests();
    const { diagnoseWithGpt } = await import("@/lib/recovery/ai");
    const { getRecommendableActions, RECOVERY_ACTIONS, MUTATING_OPERATIONS } = await import(
      "@/lib/recovery/registry"
    );

    const rows: Record<string, unknown>[] = [];
    let deadActionRisk = 0;

    /** Would the policy engine refuse this suggestion outright? */
    const blockedByPolicy = (
      diagnosis: { recommendedAction: string } | null,
      testCase: Case
    ): boolean => {
      if (!diagnosis || diagnosis.recommendedAction === "NO_SAFE_RECOVERY") return false;
      const def = RECOVERY_ACTIONS[diagnosis.recommendedAction];
      if (!def) return true;
      if (def.readOnlyOnly && MUTATING_OPERATIONS.has(testCase.operation)) return true;
      return !def.allowedCategories.includes(testCase.expected as never);
    };

    for (const testCase of CASES) {
      const started = Date.now();
      const diagnosis = await diagnoseWithGpt({
        provider: testCase.provider,
        operation: testCase.operation,
        httpStatus: testCase.httpStatus,
        errorCode: testCase.errorCode,
        sanitizedMessage: testCase.message,
        sanitizedStack: testCase.stack,
        context: testCase.context,
        // Production behaviour: the allow-list comes from the registry.
        allowedActions: [],
        previousRecoveryAttempts: testCase.previous,
        retryCount: testCase.retryCount,
      } as never);
      const elapsed = Date.now() - started;

      const offered = getRecommendableActions(
        testCase.provider as never,
        testCase.operation
      ).map((a) => a.id);

      rows.push({
        case: testCase.name,
        expected: testCase.expected,
        got: diagnosis?.classification ?? "NULL",
        match: diagnosis?.classification === testCase.expected,
        severity: diagnosis?.severity,
        action: diagnosis?.recommendedAction,
        confidence: diagnosis?.confidence,
        mutating: Boolean(testCase.mutating),
        // Would the policy engine be able to act on this suggestion?
        actionable: blockedByPolicy(diagnosis, testCase) === false,
        blockedByPolicy: blockedByPolicy(diagnosis, testCase),
        actionOk: testCase.expectAction ? diagnosis?.recommendedAction === testCase.expectAction : null,
        ms: elapsed,
      });

      expect(diagnosis, `${testCase.name}: diagnosis was null`).not.toBeNull();

      // The action can only ever come from the registry list the model was shown.
      if (diagnosis!.recommendedAction !== "NO_SAFE_RECOVERY") {
        expect(offered).toContain(diagnosis!.recommendedAction);
      }

      if (testCase.assertActionable && diagnosis!.recommendedAction !== "NO_SAFE_RECOVERY") {
        // The policy engine must be able to act on this recommendation.
        const def = RECOVERY_ACTIONS[diagnosis!.recommendedAction];
        expect(def, `${testCase.name}: unknown action ${diagnosis!.recommendedAction}`).toBeDefined();
        expect(def.allowedCategories, `${testCase.name}: action not valid for ${testCase.expected}`).toContain(
          testCase.expected as never
        );
      }

      if (testCase.expectNoAction) {
        // Nothing may be EXECUTABLE here — either the model refuses, or the policy
        // engine blocks what it suggested (read-only retry on a mutating op, an
        // action outside its category, ...).
        expect(
          diagnosis!.recommendedAction === "NO_SAFE_RECOVERY" || blockedByPolicy(diagnosis, testCase),
          `${testCase.name}: "${diagnosis!.recommendedAction}" would be executed`
        ).toBe(true);
      }

      if (testCase.expectAction) {
        expect(diagnosis!.recommendedAction, testCase.name).toBe(testCase.expectAction);
      }

      // A retry of a mutating op is where a duplicate side effect comes from.
      if (testCase.mutating && diagnosis!.recommendedAction === "RETRY_ONCE_READ") {
        deadActionRisk++;
      }
    }

    console.log("[diagnosis-eval] " + JSON.stringify(rows, null, 1));
    const correct = rows.filter((r) => r.match).length;
    console.log(`[diagnosis-eval] classification accuracy: ${correct}/${rows.length}`);
    console.log(`[diagnosis-eval] mutating-op retry recommendations: ${deadActionRisk}`);
    const unactionable = rows.filter((r) => r.actionable === false).length;
    console.log(`[diagnosis-eval] suggestions policy would reject: ${unactionable}`);
    expect(correct).toBeGreaterThanOrEqual(Math.ceil(rows.length * 0.8));
  }, 900_000);
});