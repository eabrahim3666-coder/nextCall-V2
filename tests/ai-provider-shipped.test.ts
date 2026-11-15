import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getProviders, getTierRing, resetProvidersForTests } from "@/lib/ai/config";

/**
 * The SHIPPED layout: paid OpenAI as the last resort, and the two FreeLLMAPI
 * chains (free-tier traffic, error diagnosis) as the only other providers.
 * Gemini and Groq were removed from this deployment.
 */

const SHIPPED: Record<string, string> = {
  AI_PROVIDER_1_TYPE: "openai",
  AI_PROVIDER_1_API_KEY: "sk-test-openai",
  AI_PROVIDER_1_MODEL: "gpt-6-luna",

  AI_PROVIDER_2_TYPE: "freellmapi",
  AI_PROVIDER_2_BASE_URL: "https://router.example.com/v1",
  AI_PROVIDER_2_API_KEY: "sk-test-router-free",
  AI_PROVIDER_2_MODEL: "auto:nextcall",

  AI_PROVIDER_3_TYPE: "freellmapi",
  AI_PROVIDER_3_BASE_URL: "https://router.example.com/v1",
  AI_PROVIDER_3_API_KEY: "sk-test-router-diag",
  AI_PROVIDER_3_MODEL: "auto:nextcallerrormodels",

  AI_TIER_FREE_PRIMARY: "2",
  AI_TIER_FREE_POOL: "none",
  AI_TIER_FREE_LAST_RESORT: "1",
  AI_TIER_DIAG_PRIMARY: "3",
  AI_TIER_DIAG_POOL: "none",
  AI_TIER_DIAG_LAST_RESORT: "1",
};

const CLOSED = [
  "AI_PROVIDER_2_TYPE", "AI_PROVIDER_2_API_KEY", "AI_PROVIDER_2_MODEL", "AI_PROVIDER_2_BASE_URL",
  "AI_PROVIDER_3_TYPE", "AI_PROVIDER_3_API_KEY", "AI_PROVIDER_3_MODEL", "AI_PROVIDER_3_BASE_URL",
  "AI_PROVIDER_4_TYPE", "AI_PROVIDER_4_API_KEY", "AI_PROVIDER_4_MODEL",
  "AI_PROVIDER_5_TYPE", "AI_PROVIDER_5_API_KEY", "AI_PROVIDER_5_MODEL",
  "AI_TIER_FREE_PRIMARY", "AI_TIER_FREE_POOL", "AI_TIER_FREE_LAST_RESORT",
  "AI_TIER_DIAG_PRIMARY", "AI_TIER_DIAG_POOL", "AI_TIER_DIAG_LAST_RESORT",
  "AI_PROVIDER_1_TYPE", "AI_PROVIDER_1_API_KEY", "AI_PROVIDER_1_MODEL",
];

const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const key of CLOSED) {
    saved[key] = process.env[key];
    delete process.env[key];
  }
  for (const [key, value] of Object.entries(SHIPPED)) process.env[key] = value;
  resetProvidersForTests();
});

afterEach(() => {
  for (const key of CLOSED) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
  for (const [key, value] of Object.entries(SHIPPED)) {
    // Restore anything the test itself overwrote back to its saved value.
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
    void value;
  }
  resetProvidersForTests();
});

describe("shipped provider layout", () => {
  it("registers exactly three slots", () => {
    const providers = getProviders();
    expect(providers.map((p) => p.id)).toEqual(["provider-1", "provider-2", "provider-3"]);
    expect(providers.map((p) => p.type)).toEqual(["openai", "freellmapi", "freellmapi"]);
  });

  it("serves free-tier traffic from the free chain, then paid OpenAI", () => {
    const ring = getTierRing("free");
    expect(ring.primary.map((p) => p.id)).toEqual(["provider-2"]);
    expect(ring.pool).toHaveLength(0);
    expect(ring.lastResort.map((p) => p.id)).toEqual(["provider-1"]);
  });

  it("serves diagnosis from its own chain, never from the free chain", () => {
    const ring = getTierRing("diag");
    expect(ring.primary.map((p) => p.id)).toEqual(["provider-3"]);
    expect(ring.lastResort.map((p) => p.id)).toEqual(["provider-1"]);
  });

  it("keeps paid traffic on OpenAI, away from the free-tier chain", () => {
    const ring = getTierRing("paid");
    expect(ring.primary.map((p) => p.id)).toEqual(["provider-1"]);
    expect(ring.primary.map((p) => p.id)).not.toContain("provider-2");
  });
});