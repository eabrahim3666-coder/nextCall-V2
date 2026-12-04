import { PARTNER_DEFAULT_CURRENCY, type PartnerStatus } from './constants';
import { partnerLedgerStatusLabel, partnerStatementPeriod } from './earnings';
import { netPartnerCommissionCents, reversedPartnerCommissionCents } from './ledger';
import { payoutReferenceFor } from './payouts';
import { commissionRiskSnapshot, partnerRiskSnapshot } from './risk';
import type {
  CommissionRiskState,
  CommissionStatus,
  FeeStatus,
  PartnerCommissionDoc,
  PartnerDoc,
  PartnerPayoutDoc,
  PartnerPayoutItemDoc,
  PartnerRiskState,
  PayoutItemStatus,
  PayoutStatus,
} from './types';

export type AdminCommissionPayoutLink = {
  payoutId: string;
  reference: string;
  status: PayoutStatus | 'unknown';
  itemStatus: PayoutItemStatus;
  amountCents: number;
  payoneerReference?: string;
};

export type AdminCommissionRow = {
  commissionId: string;
  partnerId: string;
  partnerName: string;
  partnerCode: string;
  businessId: string;
  businessName: string;
  transactionId: string;
  subscriptionId: string;
  kind: 'subscription' | 'renewal';
  status: CommissionStatus;
  statusLabel: string;
  feeStatus: FeeStatus;
  grossCents: number;
  taxCents: number;
  paddleFeeCents: number | null;
  eligibleCents: number | null;
  rateBps: number;
  commissionCents: number | null;
  reversedCommissionCents: number;
  netCommissionCents: number | null;
  reversedGrossCents: number;
  allocatedCents: number;
  paidCents: number;
  unallocatedCents: number;
  currencyCode: string;
  period: string | null;
  earnedAt: string;
  availableAt: string | null;
  reversedAt: string | null;
  voidedAt: string | null;
  voidedBy: string;
  voidReason: string;
  riskStatus: CommissionRiskState;
  riskReason: string;
  riskUpdatedAt: string | null;
  partnerStatus: PartnerStatus | null;
  partnerRiskStatus: PartnerRiskState;
  payoutLinks: AdminCommissionPayoutLink[];
};

export type AdminCommissionStats = {
  totalCount: number;
  feePendingCount: number;
  pendingCount: number;
  availableCount: number;
  reversedCount: number;
  grossCents: number;
  taxCents: number;
  paddleFeeCents: number;
  eligibleCents: number;
  commissionCents: number;
  reversedCommissionCents: number;
  netCommissionCents: number;
  reservedCents: number;
  paidCents: number;
  currencyCode: string;
  mixedCurrency: boolean;
};

function safeCents(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function validIso(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : value;
}

function currency(value: unknown): string {
  const code = text(value).toUpperCase();
  return code || PARTNER_DEFAULT_CURRENCY;
}

function commissionStatusLabel(
  status: CommissionStatus,
  feeStatus: FeeStatus,
  voidedAt: string | null
): string {
  return partnerLedgerStatusLabel({ status, feeStatus, voidedAt });
}

export function buildAdminCommissionRow(input: {
  commission: PartnerCommissionDoc;
  partner: PartnerDoc | null;
  businessName?: string | null;
  items?: readonly PartnerPayoutItemDoc[];
  payouts?: readonly PartnerPayoutDoc[];
}): AdminCommissionRow {
  const { commission, partner } = input;
  const commissionId = text(commission.commission_id) || text(commission._id);
  const knownFee = commission.fee_status === 'known';
  const commissionCents = knownFee ? safeCents(commission.commission_cents) : null;
  const netCommissionCents = knownFee ? netPartnerCommissionCents(commission) : null;
  const reversedCommissionCents = safeCents(reversedPartnerCommissionCents(commission)) ?? 0;
  const voidedAt = validIso(commission.voided_at);
  const risk = commissionRiskSnapshot(commission);

  const payoutsById = new Map<string, PartnerPayoutDoc>();
  for (const payout of input.payouts ?? []) {
    const payoutId = text(payout.payout_id) || text(payout._id);
    if (payoutId) payoutsById.set(payoutId, payout);
  }

  const payoutLinks: AdminCommissionPayoutLink[] = [];
  let allocatedCents = 0;
  let paidCents = 0;
  for (const item of input.items ?? []) {
    const payoutId = text(item.payout_id);
    if (!payoutId) continue;
    const amountCents = safeCents(item.amount_cents) ?? 0;
    if (item.status === 'allocated') allocatedCents += amountCents;
    if (item.status === 'paid') paidCents += amountCents;
    const payout = payoutsById.get(payoutId);
    const payoneerReference = payout ? text(payout.reference) : '';
    payoutLinks.push({
      payoutId,
      reference: payoutReferenceFor(payoutId),
      status: payout?.status ?? 'unknown',
      itemStatus: item.status,
      amountCents,
      payoneerReference: payoneerReference || undefined,
    });
  }
  payoutLinks.sort((a, b) => {
    if (a.itemStatus !== b.itemStatus) return a.itemStatus === 'allocated' ? -1 : 1;
    return a.payoutId.localeCompare(b.payoutId);
  });

  const heldCents = allocatedCents + paidCents;
  const unallocatedCents =
    netCommissionCents === null ? 0 : Math.max(0, netCommissionCents - heldCents);

  return {
    commissionId,
    partnerId: text(commission.partner_id) || text(partner?.partner_id),
    partnerName: text(partner?.business_name) || 'Unknown partner',
    partnerCode: text(partner?.code).toUpperCase(),
    businessId: text(commission.business_id),
    businessName: text(input.businessName) || 'Referred business',
    transactionId: text(commission.transaction_id),
    subscriptionId: text(commission.subscription_id),
    kind: commission.kind === 'renewal' ? 'renewal' : 'subscription',
    status: commission.status,
    statusLabel: commissionStatusLabel(commission.status, commission.fee_status, voidedAt),
    feeStatus: commission.fee_status,
    grossCents: safeCents(commission.gross_cents) ?? 0,
    taxCents: safeCents(commission.tax_cents) ?? 0,
    paddleFeeCents: safeCents(commission.paddle_fee_cents),
    eligibleCents: safeCents(commission.eligible_cents),
    rateBps: safeCents(commission.rate_bps) ?? 0,
    commissionCents,
    reversedCommissionCents,
    netCommissionCents,
    reversedGrossCents: safeCents(commission.reversed_gross_cents) ?? 0,
    allocatedCents,
    paidCents,
    unallocatedCents,
    currencyCode: currency(commission.currency_code),
    period: partnerStatementPeriod(validIso(commission.earned_at)),
    earnedAt: validIso(commission.earned_at) ?? '',
    availableAt: validIso(commission.available_at),
    reversedAt: validIso(commission.reversed_at),
    voidedAt,
    voidedBy: text(commission.voided_by),
    voidReason: text(commission.void_reason),
    riskStatus: risk.state,
    riskReason: risk.reason,
    riskUpdatedAt: risk.updatedAt,
    partnerStatus: partner?.status ?? null,
    partnerRiskStatus: partner ? partnerRiskSnapshot(partner).state : 'clear',
    payoutLinks,
  };
}

export function summarizeAdminCommissionRows(
  rows: readonly AdminCommissionRow[]
): AdminCommissionStats {
  const stats: AdminCommissionStats = {
    totalCount: rows.length,
    feePendingCount: 0,
    pendingCount: 0,
    availableCount: 0,
    reversedCount: 0,
    grossCents: 0,
    taxCents: 0,
    paddleFeeCents: 0,
    eligibleCents: 0,
    commissionCents: 0,
    reversedCommissionCents: 0,
    netCommissionCents: 0,
    reservedCents: 0,
    paidCents: 0,
    currencyCode: PARTNER_DEFAULT_CURRENCY,
    mixedCurrency: false,
  };
  const currencies = new Set<string>();
  for (const row of rows) {
    if (row.feeStatus === 'fee_pending') stats.feePendingCount += 1;
    if (row.status === 'pending') stats.pendingCount += 1;
    if (row.status === 'available') stats.availableCount += 1;
    if (row.status === 'reversed') stats.reversedCount += 1;
    stats.grossCents += row.grossCents;
    stats.taxCents += row.taxCents;
    stats.paddleFeeCents += row.paddleFeeCents ?? 0;
    stats.eligibleCents += row.eligibleCents ?? 0;
    stats.commissionCents += row.commissionCents ?? 0;
    stats.reversedCommissionCents += row.reversedCommissionCents;
    stats.netCommissionCents += row.netCommissionCents ?? 0;
    stats.reservedCents += row.allocatedCents;
    stats.paidCents += row.paidCents;
    currencies.add(row.currencyCode);
  }
  if (currencies.size === 1) stats.currencyCode = [...currencies][0] ?? PARTNER_DEFAULT_CURRENCY;
  if (currencies.size > 1) stats.mixedCurrency = true;
  return stats;
}

export type AdminCommissionFilters = {
  q: string;
  status?: CommissionStatus;
  feeStatus?: FeeStatus;
  partnerId?: string;
};

export function matchesAdminCommissionFilters(
  row: AdminCommissionRow,
  filters: AdminCommissionFilters
): boolean {
  if (filters.status && row.status !== filters.status) return false;
  if (filters.feeStatus && row.feeStatus !== filters.feeStatus) return false;
  if (filters.partnerId && row.partnerId !== filters.partnerId) return false;
  if (!filters.q) return true;
  const query = filters.q.toLowerCase();
  return [
    row.commissionId,
    row.partnerName,
    row.partnerCode,
    row.partnerId,
    row.businessName,
    row.transactionId,
    row.subscriptionId,
    ...row.payoutLinks.map((link) => link.reference),
  ].some((value) => value.toLowerCase().includes(query));
}
