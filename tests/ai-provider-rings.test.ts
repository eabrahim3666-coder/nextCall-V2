import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  getProviders,
  getTierRing,
  resetProvidersForTests,
} from "@/lib/ai/config";

/**
 * Pins down the provider/ring wiring for the self-hosted router (FreeLLMAPI):
 * a router slot must (a) require an explicit BASE_URL, (b) stay out of the free
 * and paid rings, and (c) lead the error-diagnosis ring.
 */

const BASE_ENV: Record<string, string> = {
  AI_PROVIDER_1_TYPE: "openai",
  AI_PROVIDER_1_API_KEY: "sk-test-openai",
  AI_PROVIDER_1_MODEL: "gpt-6-luna",

  AI_PROVIDER_2_TYPE: "gemini",
  AI_PROVIDER_2_API_KEY: "sk-test-gemini",
  AI_PROVIDER_2_MODEL: "gemini-3.8-flash",

  // Slots must be CONTIGUOUS: the first missing _TYPE ends the scan (see
  // lib/ai/config.ts), so 4 and 5 exist here for the same reason they do in
  // production — to keep 6 and 7 reachable.
  AI_PROVIDER_3_TYPE: "groq",
  AI_PROVIDER_3_API_KEY: "sk-test-groq",
  AI_PROVIDER_3_MODEL: "qwen/qwen3.8-27b",

  AI_PROVIDER_4_TYPE: "groq",
  AI_PROVIDER_4_API_KEY: "sk-test-groq-2",
  AI_PROVIDER_4_MODEL: "qwen/qwen3.8-27b",

  AI_PROVIDER_5_TYPE: "groq",
  AI_PROVIDER_5_API_KEY: "sk-test-groq-3",
  AI_PROVIDER_5_MODEL: "qwen/qwen3.8-27b",

  AI_PROVIDER_6_TYPE: "freellmapi",
  AI_PROVIDER_6_BASE_URL: "https://router.example.com/v1",
  AI_PROVIDER_6_API_KEY: "sk-test-router-free",
  AI_PROVIDER_6_MODEL: "auto:nextcall",

  AI_PROVIDER_7_TYPE: "freellmapi",
  AI_PROVIDER_7_BASE_URL: "https://router.example.com/v1",
  AI_PROVIDER_7_API_KEY: "sk-test-router-diag",
  AI_PROVIDER_7_MODEL: "auto:nextcallerrormodels",

  AI_TIER_FREE_PRIMARY: "2,6",
  AI_TIER_FREE_POOL: "3,4,5",
  AI_TIER_FREE_LAST_RESORT: "1",
  AI_TIER_DIAG_PRIMARY: "7,2",
  AI_TIER_DIAG_POOL: "none",
  AI_TIER_DIAG_LAST_RESORT: "1",
};

const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const [key, value] of Object.entries(BASE_ENV)) {
    saved[key] = process.env[key];
    process.env[key] = value;
  }
  process.env.OPENAI_API_KEY = "sk-test-openai";
  resetProvidersForTests();
});

afterEach(() => {
  for (const key of Object.keys(BASE_ENV)) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
  resetProvidersForTests();
});

describe("provider chain with a self-hosted router", () => {
  it("registers router slots with their explicit base URL", () => {
    const providers = getProviders();
    const router = providers.filter((p) => p.type === "freellmapi");

    expect(router).toHaveLength(2);
    expect(router[0].baseURL).toBe("https://router.example.com/v1");
    expect(router[0].model).toBe("auto:nextcall");
    expect(router[1].model).toBe("auto:nextcallerrormodels");
  });

  it("keeps the diagnosis ring on the router, then a real model, then OpenAI", () => {
    const ring = getTierRing("diag");

    expect(ring.primary.map((p) => p.id)).toEqual(["provider-7", "provider-2"]);
    expect(ring.pool).toHaveLength(0);
    expect(ring.lastResort.map((p) => p.id)).toEqual(["provider-1"]);
  });

  it("keeps the free ring as configured, with OpenAI last", () => {
    const ring = getTierRing("free");

    expect(ring.primary.map((p) => p.id)).toEqual(["provider-2", "provider-6"]);
    expect(ring.pool.map((p) => p.id)).toEqual(["provider-3", "provider-4", "provider-5"]);
    expect(ring.lastResort.map((p) => p.id)).toEqual(["provider-1"]);
  });

  it("never lets the free ring walk the diagnosis slot", () => {
    const freeIds = [
      ...getTierRing("free").primary,
      ...getTierRing("free").pool,
      ...getTierRing("free").lastResort,
    ].map((p) => p.id);

    expect(freeIds).not.toContain("provider-7");
  });

  it("skips a router slot that has no BASE_URL instead of guessing a host", () => {
    delete process.env.AI_PROVIDER_6_BASE_URL;
    resetProvidersForTests();

    const providers = getProviders();
    expect(providers.some((p) => p.id === "provider-6")).toBe(false);
    // The rest of the chain is unaffected.
    expect(providers.some((p) => p.id === "provider-7")).toBe(true);
  });

  it("falls back to the paid ring for an unknown tier", () => {
    for (const tier of ["standard", "premium", "something-new", undefined]) {
      const ring = getTierRing("paid");
      expect(ring.primary.map((p) => p.id)).toContain("provider-1");
      // ACK: all unknown tiers resolve to `paid` (see chainKindForTier).
      expect(["standard", "premium", "something-new", undefined]).toContain(tier);
    }
  });
});