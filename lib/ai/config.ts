/**
 * Shared AI provider configuration.
 *
 * Providers are declared with numbered environment slots and are tried in the
 * order they are declared (provider 1 is primary, provider 2 the fallback, …):
 *
 *   AI_PROVIDER_1_TYPE=openai
 *   AI_PROVIDER_1_API_KEY=...
 *   AI_PROVIDER_1_MODEL=...
 *
 *   AI_PROVIDER_2_TYPE=gemini
 *   AI_PROVIDER_2_API_KEY=...
 *   AI_PROVIDER_2_MODEL=...
 *
 *   # AI_PROVIDER_3_... etc — add as many as you need, no code change.
 *
 * Design rules:
 *   - The FIRST missing TYPE ends the scan (a numbering gap stops the list).
 *   - A provider's endpoint is derived from its TYPE, never guessed — except
 *     for self-hosted routers (type "freellmapi"), which have no canonical host
 *     and therefore MUST supply AI_PROVIDER_<n>_BASE_URL.
 *   - Backward compatible: if no AI_PROVIDER_* slots exist, the legacy
 *     OPENAI_API_KEY (+ optional OPENAI_MODEL) becomes provider 1.
 *   - Placeholder values are treated as "not configured" so the app keeps
 *     running on whatever providers ARE configured.
 *   - Never logged with a secret value, and never exposed via any endpoint.
 *
 * Tier rings:
 *   Providers are grouped into per-plan rings (see `getTierRing` below). The
 *   "paid" ring (standard/premium) is every declared provider in order plus the
 *   rotating Groq pool; the "free" ring (trial) is the same minus OpenAI (which
 *   is parked as the final last resort) and minus the self-hosted router slots;
 *   and the "diag" ring (error diagnosis) leads with the router slots.
 *   Overridable per ring via
 *   AI_TIER_<FREE|PAID|DIAG>_<PRIMARY|POOL|LAST_RESORT>.
 */

export type AiProviderType = "openai" | "gemini" | "groq" | "freellmapi";

export type AiProvider = {
  /** Stable, non-secret identifier (e.g. "provider-1"). Used for pinning + logs. */
  id: string;
  type: AiProviderType;
  apiKey: string;
  model: string;
  /** Undefined = the OpenAI SDK's default endpoint. */
  baseURL?: string;
};

/** Endpoint per provider type. Derived, never hardcoded per-model. */
export const PROVIDER_BASE_URLS: Record<AiProviderType, string | undefined> = {
  // undefined -> https://api.openai.com/v1 (SDK default)
  openai: undefined,
  // Google's OpenAI-compatible endpoint (https://ai.google.dev/gemini-api/docs/openai)
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai/",
  // Groq's OpenAI-compatible endpoint (https://console.groq.com/docs/openai)
  groq: "https://api.groq.com/openai/v1/",
  // A self-hosted, OpenAI-compatible router (FreeLLMAPI): it pools many free
  // providers behind one /v1 endpoint and does its own health-aware failover.
  // There is no canonical host, so the URL MUST come from
  // AI_PROVIDER_<n>_BASE_URL.
  freellmapi: undefined,
};

/** Provider types whose endpoint must be supplied per slot (no canonical host). */
export const PROVIDER_TYPES_NEEDING_BASE_URL: AiProviderType[] = ["freellmapi"];

/**
 * Model used when only the legacy OPENAI_API_KEY is configured. This preserves
 * the exact pre-migration behaviour (every call site used "gpt-4o-mini").
 */
export const LEGACY_OPENAI_MODEL = "gpt-4o-mini";

const MAX_PROVIDER_SLOTS = 12;

/** Values that are obvious placeholders rather than real credentials. */
const PLACEHOLDER_VALUE = /^(paste_|your_|placeholder|none|null|undefined|changeme|xxx+)/i;

const warned = new Set<string>();

function warnOnce(key: string, message: string): void {
  if (warned.has(key)) return;
  warned.add(key);
  // Mirrors lib/openai.ts: warn, never throw — a bad env must not crash a build.
  console.warn(`[ai/config] ${message}`);
}

export function isAiProviderType(value: string): value is AiProviderType {
  return value === "openai" || value === "gemini" || value === "groq" || value === "freellmapi";
}

function isPlaceholder(value: string): boolean {
  return PLACEHOLDER_VALUE.test(value.trim());
}

type RawSlot = { type: string; apiKey: string; model: string; baseURL: string };

function readSlot(index: number): RawSlot | null {
  const prefix = `AI_PROVIDER_${index}_`;
  const type = (process.env[`${prefix}TYPE`] || "").trim().toLowerCase();
  if (!type) return null; // gap -> end of the provider list
  return {
    type,
    apiKey: (process.env[`${prefix}API_KEY`] || "").trim(),
    model: (process.env[`${prefix}MODEL`] || "").trim(),
    // Optional endpoint override (required for self-hosted routers).
    baseURL: (process.env[`${prefix}BASE_URL`] || "").trim(),
  };
}

/**
 * Build the ordered provider chain from the environment.
 *
 * Exposed (not just memoized) so tests can exercise it against controlled env.
 */
export function resolveProviders(): AiProvider[] {
  const providers: AiProvider[] = [];

  for (let index = 1; index <= MAX_PROVIDER_SLOTS; index++) {
    const slot = readSlot(index);
    if (!slot) break;

    const slotName = `AI_PROVIDER_${index}`;

    if (!isAiProviderType(slot.type)) {
      warnOnce(
        `unknown-type:${slotName}`,
        `${slotName}_TYPE="${slot.type}" is not a supported provider type (openai|gemini|groq|freellmapi) — skipping this slot.`
      );
      continue;
    }

    let apiKey = slot.apiKey;
    let model = slot.model;

    // Backward compatibility: provider 1 (OpenAI) falls back to the legacy
    // OPENAI_API_KEY / OPENAI_MODEL vars when the slot omits them.
    if (index === 1 && slot.type === "openai") {
      if (!apiKey) apiKey = (process.env.OPENAI_API_KEY || "").trim();
      if (!model) model = (process.env.OPENAI_MODEL || LEGACY_OPENAI_MODEL).trim();
    }

    if (isPlaceholder(apiKey)) {
      warnOnce(
        `placeholder:${slotName}`,
        `${slotName}_API_KEY is still a placeholder — provider "${slotName}" is not active.`
      );
      continue;
    }
    if (!apiKey) {
      warnOnce(`nokey:${slotName}`, `${slotName}_API_KEY is missing — provider "${slotName}" is not active.`);
      continue;
    }
    if (!model) {
      warnOnce(`nomodel:${slotName}`, `${slotName}_MODEL is missing — provider "${slotName}" is not active.`);
      continue;
    }

    // Endpoint: an explicit per-slot BASE_URL wins (self-hosted routers have no
    // canonical host); otherwise it is derived from TYPE, never guessed.
    const baseURL = slot.baseURL || PROVIDER_BASE_URLS[slot.type];
    if (!baseURL && PROVIDER_TYPES_NEEDING_BASE_URL.includes(slot.type)) {
      warnOnce(
        `nobase:${slotName}`,
        `${slotName}_BASE_URL is required for provider type "${slot.type}" — provider "${slotName}" is not active.`
      );
      continue;
    }

    providers.push({
      id: `provider-${index}`,
      type: slot.type,
      apiKey,
      model,
      baseURL,
    });
  }

  if (providers.length > 0) return providers;

  // Legacy bridge: no numbered slots at all -> use OPENAI_API_KEY only.
  const legacyKey = (process.env.OPENAI_API_KEY || "").trim();
  if (legacyKey && !isPlaceholder(legacyKey)) {
    return [
      {
        id: "provider-1",
        type: "openai",
        apiKey: legacyKey,
        model: (process.env.OPENAI_MODEL || LEGACY_OPENAI_MODEL).trim(),
        baseURL: undefined,
      },
    ];
  }

  warnOnce(
    "no-providers",
    "No AI providers configured. Set AI_PROVIDER_1_TYPE/API_KEY/MODEL (and optionally AI_PROVIDER_2_*), or OPENAI_API_KEY. AI features will return a controlled error until then."
  );
  return [];
}

let cached: AiProvider[] | null = null;

/** Memoized provider chain (read once per process, like the other clients). */
export function getProviders(): AiProvider[] {
  if (cached === null) cached = resolveProviders();
  return cached;
}

// --- Tier rings (per-plan provider chains + round-robin pool) ---------------

/**
 * Which provider ring a request belongs to.
 *
 * "diag" is the error-diagnosis ring: infrastructure work runs on its own
 * quality/latency profile, so it gets its own provider order.
 */
export type AiChainKind = "free" | "paid" | "diag";

/**
 * A tier's ring. `primary` providers are always tried first, in declared
 * order. `pool` is the round-robin group (the Groq slots): the client
 * advances its start position on every request so usage spreads evenly
 * across the keys, and an error always walks to the next provider. Because
 * the pool is rotated -- never truncated -- a walking error wraps around and
 * still reaches every provider exactly once. `lastResort` runs only after
 * every primary and pool provider failed (the free ring parks OpenAI there).
 */
export type AiTierRing = {
  primary: AiProvider[];
  pool: AiProvider[];
  lastResort: AiProvider[];
};

/**
 * Parse an AI_TIER_*_PRIMARY / AI_TIER_*_POOL override: a comma-separated
 * list of slot numbers ("3,4,5"), "none" for an explicitly empty list, or
 * unset/empty for the default grouping. Invalid entries are dropped with a
 * one-time warning.
 */
function parseSlotList(value: string | undefined, envName: string): number[] | "none" | null {
  const trimmed = (value || "").trim();
  if (!trimmed) return null;
  if (trimmed.toLowerCase() === "none") return "none";

  const slots: number[] = [];
  for (const part of trimmed.split(",")) {
    const slot = Number.parseInt(part.trim(), 10);
    if (!Number.isInteger(slot) || slot < 1 || slot > MAX_PROVIDER_SLOTS) {
      warnOnce(
        `tier-list:${envName}:${part.trim()}`,
        `${envName} contains an invalid slot "${part.trim()}" -- ignoring it.`
      );
      continue;
    }
    slots.push(slot);
  }
  return slots;
}

function providersForSlots(slots: number[] | "none", all: AiProvider[]): AiProvider[] {
  if (slots === "none") return [];
  return slots
    .map((n) => all.find((p) => p.id === `provider-${n}`))
    .filter((p): p is AiProvider => Boolean(p));
}

/**
 * Default grouping: the Groq slots form the rotating pool (several accounts
 * of the same provider, spread round-robin); everything else is primary.
 * The free ring additionally skips OpenAI so trial traffic can never burn
 * paid OpenAI quota.
 */
function defaultTierRing(kind: AiChainKind, all: AiProvider[]): AiTierRing {
  const pool = all.filter((p) => p.type === "groq");
  const router = all.filter((p) => p.type === "freellmapi");

  // The diag ring is the self-hosted router: it already walks its own curated
  // fallback chain internally, so behind it we keep the ordinary providers as a
  // safety net only when no router slot exists.
  if (kind === "diag") {
    const primary = router.length > 0 ? router : all.filter((p) => p.type !== "groq");
    return { primary, pool, lastResort: [] };
  }

  // Free and paid rings deliberately EXCLUDE the router slots: a router slot is
  // bound to one curated chain (free-tier traffic vs error diagnosis), so letting
  // the free ring walk them would cross the two chains and the two keys.
  const primary = all.filter(
    (p) =>
      p.type !== "groq" &&
      p.type !== "freellmapi" &&
      (kind === "paid" || p.type !== "openai")
  );
  // The free ring keeps OpenAI only as a FINAL last resort: trial traffic
  // costs $0 while any free provider is alive, and reaches GPT only after
  // every other free provider failed. The paid ring already leads with OpenAI,
  // so it needs no last resort.
  const lastResort = kind === "free" ? all.filter((p) => p.type === "openai") : [];
  return { primary, pool, lastResort };
}

function resolveTierRing(kind: AiChainKind, all: AiProvider[]): AiTierRing {
  const tierName = kind.toUpperCase();
  const primarySpec = parseSlotList(
    process.env[`AI_TIER_${tierName}_PRIMARY`],
    `AI_TIER_${tierName}_PRIMARY`
  );
  const poolSpec = parseSlotList(process.env[`AI_TIER_${tierName}_POOL`], `AI_TIER_${tierName}_POOL`);
  const lastResortSpec = parseSlotList(
    process.env[`AI_TIER_${tierName}_LAST_RESORT`],
    `AI_TIER_${tierName}_LAST_RESORT`
  );

  // Each segment is overridden independently: an env var only replaces its own
  // segment, and unset variables keep the default grouping. So e.g. setting
  // AI_TIER_FREE_LAST_RESORT=none removes the OpenAI last resort while the
  // Gemini primary and Groq pool stay intact.
  const defaults = defaultTierRing(kind, all);
  const ring: AiTierRing = {
    primary: primarySpec === null ? defaults.primary : providersForSlots(primarySpec, all),
    pool: poolSpec === null ? defaults.pool : providersForSlots(poolSpec, all),
    lastResort:
      lastResortSpec === null ? defaults.lastResort : providersForSlots(lastResortSpec, all),
  };

  // Safety net: a tier must never be stranded without providers while the app
  // has any at all (a typo'd override, or slots that failed validation).
  if (
    ring.primary.length === 0 &&
    ring.pool.length === 0 &&
    ring.lastResort.length === 0 &&
    all.length > 0
  ) {
    warnOnce(
      `tier-empty:${tierName}`,
      `AI_TIER_${tierName}_* resolves to an empty ring -- falling back to all ${all.length} provider(s).`
    );
    return { primary: all, pool: [], lastResort: [] };
  }
  return ring;
}

const tierRings = new Map<AiChainKind, AiTierRing>();

/** Memoized provider ring for a plan kind (derived from the provider chain). */
export function getTierRing(kind: AiChainKind): AiTierRing {
  let ring = tierRings.get(kind);
  if (!ring) {
    ring = resolveTierRing(kind, getProviders());
    tierRings.set(kind, ring);
  }
  return ring;
}

export function hasConfiguredProvider(): boolean {
  return getProviders().length > 0;
}

/** Secret-free view for health/ops output. */
export function getProviderSummaries(): { id: string; type: AiProviderType; model: string }[] {
  return getProviders().map((p) => ({ id: p.id, type: p.type, model: p.model }));
}

/** Test-only: drop the memoized chain and tier rings so env changes take effect. */
export function resetProvidersForTests(): void {
  cached = null;
  tierRings.clear();
  warned.clear();
}
