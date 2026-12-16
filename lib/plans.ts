/**
 * Single source of truth for what each plan costs and what it includes.
 *
 * Both the marketing pricing section (`components/pricing.tsx`) and the in-app
 * paywall (`app/dashboard/_components/Paywall.tsx`) render from this module, so
 * the two lists can never drift apart again. Prices here are display values
 * only: the amount actually charged comes from the Paddle price ID configured
 * for each plan in `.env`, so a change here must be mirrored in Paddle.
 */

export type PlanId = "trial" | "standard" | "premium";

export type Plan = {
  id: PlanId;
  name: string;
  subtitle: string;
  /** Display price, e.g. "$275". Charging is driven by the Paddle price ID. */
  price: string;
  period: string;
  /** Included AI call minutes per billing cycle. */
  minutes: number;
  /** Included phone numbers. */
  phoneNumbers: number;
  free: boolean;
  /** Highlighted as the recommended plan on the marketing page. */
  highlight: boolean;
  /** Badge text on the marketing page; `null` hides the badge. */
  badge: string | null;
  /** "Includes everything in X, plus:" heading; `null` for the first paid plan. */
  label: string | null;
  ctaText: string;
  /** Things the plan does not include, struck through on the paywall. */
  excludes: string[];
  /** Included features. Append `⚠Coming soon` to flag an unfinished feature. */
  features: string[];
};

export const PLANS: Plan[] = [
  {
    id: "trial",
    name: "Free Trial",
    subtitle: "Try your AI receptionist for 3 days.",
    price: "$0",
    period: "/3 days",
    minutes: 30,
    phoneNumbers: 1,
    free: true,
    highlight: false,
    badge: "Free",
    label: null,
    ctaText: "Start 3-Day Trial",
    excludes: ["No follow-up emails", "No Zapier integrations"],
    features: [
      "AI answers calls 24/7",
      "1 phone number",
      "Appointment booking",
      "Basic call dashboard",
    ],
  },
  {
    id: "standard",
    name: "Standard",
    subtitle: "For small businesses getting started with AI",
    price: "$275",
    period: "/month",
    minutes: 600,
    phoneNumbers: 1,
    free: false,
    highlight: true,
    badge: "Best Value",
    label: "Includes everything in Trial, plus:",
    ctaText: "Get Standard",
    excludes: [],
    features: [
      "AI answers calls 24/7",
      "AI text-back — customers can text your number",
      "Follow-up emails after every call",
      "Calendar sync + appointment reminders",
      "1 phone number",
      "Call dashboard, transcripts & recordings",
      "Knowledge base training",
      "Custom greeting & tone",
      "Instant price quotes from your price list",
      "Emergency call routing",
      "Daily & weekly summary emails",
      "Email support",
    ],
  },
  {
    id: "premium",
    name: "Premium",
    subtitle: "For growing businesses\nthat want to win every call",
    price: "$375",
    period: "/month",
    minutes: 1000,
    phoneNumbers: 3,
    free: false,
    highlight: false,
    badge: "Most Popular",
    label: "Includes everything in Standard, plus:",
    ctaText: "Get Premium",
    excludes: [],
    features: [
      "3 phone numbers (+ buy more anytime)",
      "Hot-lead instant alerts",
      "Missed-call auto-SMS",
      "Advanced analytics: lead value & revenue tracking",
      "Conversion funnel, peak-hours heatmap & AI performance score",
      "Marketing channel / call source breakdown",
      "Facebook & Instagram DMs⚠Coming soon",
      "Outbound webhook (Zapier / n8n / Make)",
      "Priority support chat",
    ],
  },
];

export function getPlan(id: PlanId): Plan {
  const plan = PLANS.find((p) => p.id === id);
  if (!plan) throw new Error(`Unknown plan: ${id}`);
  return plan;
}

/**
 * Minute top-ups are sold in fixed batches. The amount charged is the Paddle
 * price behind NEXT_PUBLIC_PADDLE_*_MINUTES_PRICE_ID, so the rates below only
 * have to be kept in sync with Paddle manually.
 */
export const MINUTE_BATCH_SIZE = 50;
/** Minimum purchase, in minutes. Keep an even multiple of MINUTE_BATCH_SIZE. */
export const MINUTE_MIN_PURCHASE = 200;

/**
 * The only top-up sizes we sell. Every minute above the plan allowance is
 * delivered at voice COGS (~$0.0654/min, and $0.0704/min once background
 * speech cancellation is on), so these prices keep ~10% margin even with
 * noise cancellation enabled. Changing a price here must be mirrored in the
 * Paddle price IDs and in docs/legal/04-pricing-and-billing-policy.txt.
 */
export const MINUTE_PACKS: ReadonlyArray<{ minutes: number; priceUsd: number }> = [
  { minutes: 200, priceUsd: 16 },
  { minutes: 500, priceUsd: 40 },
];

/** Display price for a top-up size (USD). Throws if the size is unsold. */
export function minutePackPrice(minutes: number): number {
  const pack = MINUTE_PACKS.find((p) => p.minutes === minutes);
  if (!pack) throw new Error(`Unknown minute pack: ${minutes}`);
  return pack.priceUsd;
}

/** Top-up sizes a paid plan may buy (never more than its monthly allowance). */
export function minutePurchaseOptions(planId: PlanId): number[] {
  const allowance = getPlan(planId).minutes;
  return MINUTE_PACKS.map((p) => p.minutes).filter((n) => n <= allowance);
}
