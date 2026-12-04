import { PARTNER_DEFAULT_CURRENCY } from './constants';
import { netPartnerCommissionCents, reversedPartnerCommissionCents } from './ledger';
import { addCents, formatCents } from './money';
import { summarizePartnerPayoutBalanceFromRows } from './payouts';
import type {
  CommissionStatus,
  FeeStatus,
  PartnerCommissionDoc,
  PartnerPayoutDoc,
  PartnerPayoutItemDoc,
} from './types';

/** The page shows the newest slice; CSV export keeps the full ledger history. */
export const PARTNER_EARNINGS_LEDGER_LIMIT = 100;

export type PartnerLedgerRow = {
  commissionId: string;
  businessId: string;
  businessName: string;
  kind: 'subscription' | 'renewal';
  status: CommissionStatus;
  feeStatus: FeeStatus;
  grossCents: number;
  eligibleCents: number | null;
  netCommissionCents: number | null;
  reversedCents: number;
  currencyCode: string;
  earnedAt: string;
  availableAt: string | null;
  /** Manual admin void; partner-safe label only, never the internal reason. */
  voidedAt?: string | null;
  /** UTC YYYY-MM, or null when the Paddle earned date is malformed. */
  period: string | null;
};

export type PartnerEarningsSummary = {
  pendingCents: number;
  availableCents: number;
  reversedCents: number;
  netCommissionCents: number;
  customerPaymentsCents: number;
  paidCents: number;
  /** Allocated to requests that are waiting for a decision or are being processed. */
  reservedCents: number;
  /** Paid reversal that future commission must absorb before anything is payable. */
  negativeCarryCents: number;
  /** Available commission minus reserved, paid, and negative carry. */
  payableCents: number;
  mixedCurrency: boolean;
  currencyCode: string;
  lastEarnedAt: string | null;
};

export type PartnerStatementStatus = 'draft' | 'issued' | 'paid';

export type PartnerStatementSummary = {
  period: string;
  periodLabel: string;
  grossCents: number;
  eligibleCents: number;
  commissionCents: number;
  reversedCents: number;
  paidCents: number;
  currencyCode: string;
  status: PartnerStatementStatus;
  count: number;
  feePendingCount: number;
  latestEarnedAt: string | null;
};

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

function safeCents(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function normalizedCurrency(value: unknown): string {
  return typeof value === 'string' && value.trim()
    ? value.trim().toUpperCase()
    : PARTNER_DEFAULT_CURRENCY;
}

function normalizedBusinessName(value: string | undefined): string {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (!name) return 'Referred business';
  return name.length > 120 ? `${name.slice(0, 117)}...` : name;
}

function laterIso(current: string | null, candidate: string | null | undefined): string | null {
  if (!candidate) return current;
  const candidateMs = Date.parse(candidate);
  if (!Number.isFinite(candidateMs)) return current;
  if (current === null) return candidate;
  const currentMs = Date.parse(current);
  return !Number.isFinite(currentMs) || candidateMs > currentMs ? candidate : current;
}

/** Paddle epochs are UTC; a commission belongs to the UTC month it was earned. */
export function partnerStatementPeriod(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${date.getUTCFullYear()}-${month}`;
}

export function isPartnerStatementPeriod(value: string): boolean {
  return MONTH_PATTERN.test(value);
}

export function partnerStatementPeriodLabel(period: string): string {
  if (!isPartnerStatementPeriod(period)) return period;
  const date = new Date(`${period}-01T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return period;
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function partnerLedgerStatusLabel(
  row: Pick<PartnerLedgerRow, 'status' | 'feeStatus' | 'voidedAt'>
): string {
  if (row.voidedAt) return 'Voided';
  if (row.status === 'available') return 'Available';
  if (row.status === 'reversed') return 'Reversed';
  if (row.feeStatus === 'fee_pending') return 'Fee pending';
  return 'Pending';
}

/** Builds partner-visible rows only: no tax, Paddle fee, customer email, or calls. */
export function buildPartnerLedgerRows(
  commissions: readonly PartnerCommissionDoc[],
  businessNames: ReadonlyMap<string, string> = new Map()
): PartnerLedgerRow[] {
  return commissions
    .map((commission): PartnerLedgerRow | null => {
      const commissionId = typeof commission.commission_id === 'string' ? commission.commission_id.trim() : '';
      if (!commissionId) return null;
      const grossCents = safeCents(commission.gross_cents) ?? 0;
      const eligibleCents = safeCents(commission.eligible_cents);
      // The M10 ledger helper maps a missing commission to zero for balance
      // math; the partner UI must instead keep fee_pending explicitly pending.
      const net = commission.commission_cents === null || commission.commission_cents === undefined
        ? null
        : netPartnerCommissionCents(commission);
      const reversed = safeCents(reversedPartnerCommissionCents(commission)) ?? 0;
      const earnedAt = typeof commission.earned_at === 'string' ? commission.earned_at : '';
      return {
        commissionId,
        businessId: typeof commission.business_id === 'string' ? commission.business_id : '',
        businessName: normalizedBusinessName(businessNames.get(commission.business_id)),
        kind: commission.kind === 'renewal' ? 'renewal' : 'subscription',
        status: commission.status,
        feeStatus: commission.fee_status,
        grossCents,
        eligibleCents,
        netCommissionCents: net,
        reversedCents: reversed,
        currencyCode: normalizedCurrency(commission.currency_code),
        earnedAt,
        availableAt: typeof commission.available_at === 'string' ? commission.available_at : null,
        voidedAt: typeof commission.voided_at === 'string' ? commission.voided_at : null,
        period: partnerStatementPeriod(earnedAt),
      };
    })
    .filter((row): row is PartnerLedgerRow => row !== null)
    .sort((a, b) => {
      const aMs = Date.parse(a.earnedAt);
      const bMs = Date.parse(b.earnedAt);
      return (Number.isFinite(bMs) ? bMs : 0) - (Number.isFinite(aMs) ? aMs : 0);
    });
}

export function summarizePartnerEarnings(
  rows: readonly PartnerLedgerRow[],
  payouts: readonly PartnerPayoutDoc[] = [],
  payoutItems: readonly PartnerPayoutItemDoc[] = []
): PartnerEarningsSummary {
  let pendingCents = 0;
  let availableCents = 0;
  let reversedCents = 0;
  let netCommissionCents = 0;
  let customerPaymentsCents = 0;
  let paidCents = 0;
  let lastEarnedAt: string | null = null;
  let currencyCode = PARTNER_DEFAULT_CURRENCY;

  for (const row of rows) {
    if (row.status === 'pending' && row.netCommissionCents !== null) {
      pendingCents = addCents(pendingCents, row.netCommissionCents);
    }
    if (row.status === 'available' && row.netCommissionCents !== null) {
      availableCents = addCents(availableCents, row.netCommissionCents);
    }
    reversedCents = addCents(reversedCents, row.reversedCents);
    if (row.netCommissionCents !== null) {
      netCommissionCents = addCents(netCommissionCents, row.netCommissionCents);
    }
    customerPaymentsCents = addCents(customerPaymentsCents, row.grossCents);
    lastEarnedAt = laterIso(lastEarnedAt, row.earnedAt);
    currencyCode = row.currencyCode;
  }

  for (const payout of payouts) {
    if (payout.status !== 'paid') continue;
    const amount = safeCents(payout.amount_cents) ?? 0;
    paidCents = addCents(paidCents, amount);
  }

  const balance = summarizePartnerPayoutBalanceFromRows(rows, payoutItems);
  return {
    pendingCents,
    availableCents,
    reversedCents,
    netCommissionCents,
    customerPaymentsCents,
    paidCents,
    reservedCents: balance.reservedCents,
    negativeCarryCents: balance.negativeCarryCents,
    payableCents: balance.payableCents,
    mixedCurrency: balance.mixedCurrency,
    currencyCode,
    lastEarnedAt,
  };
}

function paidCentsByCommission(
  items: readonly PartnerPayoutItemDoc[]
): Map<string, number> {
  const paid = new Map<string, number>();
  for (const item of items) {
    if (item.status !== 'paid') continue;
    const commissionId = typeof item.commission_id === 'string' ? item.commission_id.trim() : '';
    if (!commissionId) continue;
    const amount = safeCents(item.amount_cents);
    if (amount === null) continue;
    paid.set(commissionId, addCents(paid.get(commissionId) ?? 0, amount));
  }
  return paid;
}

/**
 * Statements cover closed UTC months only. The current month stays a live ledger
 * until it closes. Statement totals use net commission, so reversals lower the
 * month total without editing the immutable commission snapshot.
 */
export function buildPartnerStatements(
  rows: readonly PartnerLedgerRow[],
  payoutItems: readonly PartnerPayoutItemDoc[] = [],
  now: Date = new Date()
): PartnerStatementSummary[] {
  const nowPeriod = partnerStatementPeriod(now.toISOString());
  const paidByCommission = paidCentsByCommission(payoutItems);
  const byPeriod = new Map<string, PartnerLedgerRow[]>();

  for (const row of rows) {
    if (!row.period || !isPartnerStatementPeriod(row.period)) continue;
    if (nowPeriod !== null && row.period >= nowPeriod) continue;
    const periodRows = byPeriod.get(row.period) ?? [];
    periodRows.push(row);
    byPeriod.set(row.period, periodRows);
  }

  const statements: PartnerStatementSummary[] = [];
  for (const [period, periodRows] of byPeriod) {
    let grossCents = 0;
    let eligibleCents = 0;
    let commissionCents = 0;
    let reversedCents = 0;
    let paidCents = 0;
    let feePendingCount = 0;
    let latestEarnedAt: string | null = null;
    let currencyCode = PARTNER_DEFAULT_CURRENCY;

    for (const row of periodRows) {
      grossCents = addCents(grossCents, row.grossCents);
      if (row.eligibleCents !== null) eligibleCents = addCents(eligibleCents, row.eligibleCents);
      if (row.netCommissionCents !== null) {
        commissionCents = addCents(commissionCents, row.netCommissionCents);
      }
      if (row.feeStatus === 'fee_pending') feePendingCount += 1;
      reversedCents = addCents(reversedCents, row.reversedCents);
      paidCents = addCents(paidCents, paidByCommission.get(row.commissionId) ?? 0);
      latestEarnedAt = laterIso(latestEarnedAt, row.earnedAt);
      currencyCode = row.currencyCode;
    }

    statements.push({
      period,
      periodLabel: partnerStatementPeriodLabel(period),
      grossCents,
      eligibleCents,
      commissionCents,
      reversedCents,
      paidCents,
      currencyCode,
      status: 'draft',
      count: periodRows.length,
      feePendingCount,
      latestEarnedAt,
    });
  }

  return statements.sort((a, b) => b.period.localeCompare(a.period));
}

const CSV_HEADER = [
  'Date (UTC)',
  'Business',
  'Type',
  'Status',
  'Customer payment',
  'Eligible revenue',
  'Commission',
  'Currency',
  'Statement period',
] as const;

function csvCell(value: string): string {
  // Spreadsheet formula injection: a business name must never execute. A
  // leading apostrophe is visible only to spreadsheet software.
  const guarded = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${guarded.replace(/"/g, '""')}"`;
}

function csvDate(value: string): string {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

export function buildPartnerEarningsCsv(rows: readonly PartnerLedgerRow[]): string {
  const lines = [CSV_HEADER.map(csvCell).join(',')];
  for (const row of rows) {
    lines.push(
      [
        csvDate(row.earnedAt),
        row.businessName,
        row.kind === 'renewal' ? 'Renewal' : 'Subscription',
        partnerLedgerStatusLabel(row),
        formatCents(row.grossCents, row.currencyCode),
        row.eligibleCents === null ? 'Pending' : formatCents(row.eligibleCents, row.currencyCode),
        row.netCommissionCents === null
          ? 'Pending'
          : formatCents(row.netCommissionCents, row.currencyCode),
        row.currencyCode,
        row.period ?? '',
      ]
        .map(csvCell)
        .join(',')
    );
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
