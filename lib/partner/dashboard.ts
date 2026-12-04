import { PARTNER_DEFAULT_CURRENCY } from './constants';
import { netPartnerCommissionCents, reversedPartnerCommissionCents } from './ledger';
import type { PartnerPayoutBalance } from './payouts';
import type {
  CommissionStatus,
  PartnerCommissionDoc,
  PartnerPayoutDoc,
  PayoutStatus,
} from './types';

export const PARTNER_DASHBOARD_RECENT_LIMIT = 5;

export type PartnerCommissionSummary = {
  pendingCents: number;
  availableCents: number;
  reversedCents: number;
  feePendingCount: number;
  currencyCode: string;
  lastEarnedAt: string | null;
};

export type PartnerOpenPayout = {
  payoutId: string;
  status: PayoutStatus;
  amountCents: number;
  requestedAt: string;
};

export type PartnerPayoutSummary = {
  paidCents: number;
  paidCount: number;
  lastPaidAt: string | null;
  openPayout: PartnerOpenPayout | null;
  currencyCode: string;
};

export type PartnerDashboardActivity = {
  commissionId: string;
  businessName: string;
  kind: 'subscription' | 'renewal';
  status: CommissionStatus;
  commissionCents: number | null;
  earnedAt: string;
};

export type PartnerDashboardData = {
  clicks: { total: number | null; last30Days: number | null };
  referrals: { total: number | null; active: number | null };
  commissions: PartnerCommissionSummary | null;
  payouts: PartnerPayoutSummary | null;
  /** Derived from all payout items; null when either side could not be read. */
  payoutBalance: PartnerPayoutBalance | null;
  recentActivity: PartnerDashboardActivity[];
  recentActivityAvailable: boolean;
  partial: boolean;
};

function safeCents(value: unknown): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

function isOpenPayout(status: PayoutStatus): boolean {
  return status === 'requested' || status === 'approved' || status === 'processing';
}

function laterIso(current: string | null, currentMs: number, candidate: unknown): { iso: string | null; ms: number } {
  if (typeof candidate !== 'string') return { iso: current, ms: currentMs };
  const ms = Date.parse(candidate);
  if (!Number.isFinite(ms)) return { iso: current, ms: currentMs };
  return ms > currentMs ? { iso: candidate, ms } : { iso: current, ms: currentMs };
}

export function summarizePartnerCommissions(
  commissions: readonly PartnerCommissionDoc[]
): PartnerCommissionSummary {
  let pendingCents = 0;
  let availableCents = 0;
  let reversedCents = 0;
  let feePendingCount = 0;
  let lastEarnedAt: string | null = null;
  let lastEarnedMs = Number.NEGATIVE_INFINITY;
  let currencyCode = PARTNER_DEFAULT_CURRENCY;

  for (const commission of commissions) {
    if (commission.commission_cents === null || commission.commission_cents === undefined) {
      feePendingCount += 1;
    }
    if (commission.status === 'pending') pendingCents += netPartnerCommissionCents(commission);
    if (commission.status === 'available') availableCents += netPartnerCommissionCents(commission);
    reversedCents += reversedPartnerCommissionCents(commission);
    if (typeof commission.currency_code === 'string' && commission.currency_code.trim()) {
      currencyCode = commission.currency_code.trim().toUpperCase();
    }
    const next = laterIso(lastEarnedAt, lastEarnedMs, commission.earned_at);
    lastEarnedAt = next.iso;
    lastEarnedMs = next.ms;
  }

  return {
    pendingCents,
    availableCents,
    reversedCents,
    feePendingCount,
    currencyCode,
    lastEarnedAt,
  };
}

export function summarizePartnerPayouts(
  payouts: readonly PartnerPayoutDoc[]
): PartnerPayoutSummary {
  let paidCents = 0;
  let paidCount = 0;
  let lastPaidAt: string | null = null;
  let lastPaidMs = Number.NEGATIVE_INFINITY;
  let openPayout: PartnerOpenPayout | null = null;
  let openRequestedMs = Number.NEGATIVE_INFINITY;
  let currencyCode = PARTNER_DEFAULT_CURRENCY;

  for (const payout of payouts) {
    if (typeof payout.currency_code === 'string' && payout.currency_code.trim()) {
      currencyCode = payout.currency_code.trim().toUpperCase();
    }
    if (payout.status === 'paid') {
      paidCents += safeCents(payout.amount_cents);
      paidCount += 1;
      const next = laterIso(lastPaidAt, lastPaidMs, payout.paid_at ?? payout.requested_at);
      lastPaidAt = next.iso;
      lastPaidMs = next.ms;
    }
    if (isOpenPayout(payout.status)) {
      const requestedMs = Date.parse(payout.requested_at);
      const requested = Number.isFinite(requestedMs) ? requestedMs : 0;
      if (!openPayout || requested > openRequestedMs) {
        openPayout = {
          payoutId: payout.payout_id,
          status: payout.status,
          amountCents: safeCents(payout.amount_cents),
          requestedAt: payout.requested_at,
        };
        openRequestedMs = requested;
      }
    }
  }

  return { paidCents, paidCount, lastPaidAt, openPayout, currencyCode };
}

export function selectRecentPartnerCommissions(
  commissions: readonly PartnerCommissionDoc[],
  limit = PARTNER_DASHBOARD_RECENT_LIMIT
): PartnerCommissionDoc[] {
  const safeLimit = Math.max(1, Math.min(20, Math.floor(limit)));
  return [...commissions]
    .sort((a, b) => {
      const aMs = Date.parse(a.earned_at);
      const bMs = Date.parse(b.earned_at);
      return (Number.isFinite(bMs) ? bMs : 0) - (Number.isFinite(aMs) ? aMs : 0);
    })
    .slice(0, safeLimit);
}

export function referralConversionPercent(
  referrals: number | null,
  clicks: number | null
): number | null {
  if (referrals === null || clicks === null) return null;
  if (!Number.isFinite(referrals) || !Number.isFinite(clicks)) return null;
  if (clicks <= 0 || referrals < 0) return null;
  return Math.round((referrals / clicks) * 1000) / 10;
}
