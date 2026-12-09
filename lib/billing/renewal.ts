/**
 * How a paid NextCall subscription is renewed.
 *
 * - `auto`   — the default. Paddle charges the saved payment method every
 *              month until the customer cancels.
 * - `manual` — no automatic charge. The customer pays each month from
 *              Dashboard → Settings → Billing. If the paid period ends with no
 *              new payment, access drops to `past_due` and the paywall returns.
 *
 * The mode never changes price, plan or the commission math — only who starts
 * the next payment. Manual mode is opt-in per deployment (see
 * NEXT_PUBLIC_BILLING_MANUAL_MODE_ENABLED) so a bad rollout cannot surprise
 * existing subscribers.
 */
export type BillingMode = "auto" | "manual";

export const BILLING_MODES: readonly BillingMode[] = ["auto", "manual"];

export const BILLING_MODE_LABELS: Record<BillingMode, string> = {
    auto: "Automatic monthly renewal",
    manual: "Pay manually each month",
};

export const DEFAULT_BILLING_MODE: BillingMode = "auto";

export function normalizeBillingMode(value: unknown, fallback: BillingMode = DEFAULT_BILLING_MODE): BillingMode {
    return value === "auto" || value === "manual" ? value : fallback;
}

/**
 * Manual renewal is a rollout flag, read on both server and client, hence the
 * NEXT_PUBLIC_ prefix. Anything other than an explicit truthy value disables it.
 */
export function isManualBillingEnabled(): boolean {
    const raw = String(process.env.NEXT_PUBLIC_BILLING_MANUAL_MODE_ENABLED ?? "").trim().toLowerCase();
    return raw === "1" || raw === "true" || raw === "yes" || raw === "on";
}

type PaddleSubscriptionLike = {
    current_billing_period?: { starts_at?: string; ends_at?: string } | null;
    next_billed_at?: string | null;
    status?: string;
};

/** Reads the end of the paid period from a Paddle subscription object. */
export function readBillingPeriodEnd(source: unknown): string | null {
    if (!source || typeof source !== "object") return null;
    const sub = source as PaddleSubscriptionLike;
    const endsAt = sub.current_billing_period?.ends_at ?? sub.next_billed_at;
    return typeof endsAt === "string" && endsAt.trim() ? endsAt : null;
}

/** True only for a parseable timestamp that is at or before `now`. */
export function isPastPeriodEnd(periodEnd: unknown, now: Date = new Date()): boolean {
    if (typeof periodEnd !== "string" || !periodEnd.trim()) return false;
    const end = Date.parse(periodEnd);
    if (Number.isNaN(end)) return false;
    return end <= now.getTime();
}
