import { PARTNER_DEFAULT_CURRENCY, PARTNER_ENTITIES } from './constants';
import { commissionReversalIdFor } from './ids';
import { addCents, computeProportionalReversalCents, parseAmountToCents } from './money';
import type {
  CommissionStatus,
  PartnerCommissionDoc,
  PartnerCommissionReversalDoc,
  PartnerPayoutItemDoc,
} from './types';

export type PartnerCommissionReversalAction = 'refund' | 'chargeback';

export type PaddleAdjustmentTotals = {
  total?: unknown;
};

export type PaddleAdjustmentEventTotals = {
  totals?: PaddleAdjustmentTotals | null;
  details?: { totals?: PaddleAdjustmentTotals | null } | null;
};

export type PartnerCommissionReleaseUpdate = {
  status: 'available';
  updated_at: string;
};

export type PartnerCommissionReversalUpdate = {
  reversed_commission_cents: number;
  reversed_gross_cents: number;
  status: CommissionStatus;
  reversed_at: string;
  reversed_by: string;
  reversal_reason: PartnerCommissionReversalAction;
  updated_at: string;
};

export type PartnerCommissionReversalRecordInput = {
  commission: PartnerCommissionDoc;
  adjustmentId: string;
  action: PartnerCommissionReversalAction;
  refundedGrossCents: number;
  cumulativeRefundedGrossCents: number;
  amountCents: number;
  now?: Date | string;
};

export type PartnerLedgerBalances = {
  pendingCents: number;
  availableCents: number;
  paidCents: number;
  reversedCents: number;
  negativeCarryCents: number;
  /** Available money a payout may allocate after negative carry-forward. */
  payableCents: number;
  currencyCode: string | null;
  mixedCurrency: boolean;
};

export type PartnerLedgerInput = {
  commissions: PartnerCommissionDoc[];
  reversals?: PartnerCommissionReversalDoc[];
  payoutItems?: PartnerPayoutItemDoc[];
};

function readText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function assertCents(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative safe integer number of cents`);
  }
}

function readCents(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  try {
    return parseAmountToCents(value);
  } catch {
    return null;
  }
}

function readDate(value: Date | string | undefined, label: string): Date {
  const date = value instanceof Date ? value : value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) throw new Error(`${label} is invalid`);
  return date;
}

function safeCommissionCents(commission: Pick<PartnerCommissionDoc, 'commission_cents'>): number {
  const value = commission.commission_cents;
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : 0;
}

function safeStoredReversalCents(
  commission: Pick<PartnerCommissionDoc, 'reversed_commission_cents'>
): number {
  const value = commission.reversed_commission_cents;
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : 0;
}

/** Paddle may put adjustment totals at the top level or under details. */
export function readPaddleAdjustmentGrossCents(
  data: PaddleAdjustmentEventTotals | null | undefined
): number | null {
  const totals = data?.details?.totals ?? data?.totals;
  const cents = readCents(totals?.total);
  return cents !== null && cents !== 0 ? Math.abs(cents) : null;
}

export function readPaddleAdjustmentAction(value: unknown): PartnerCommissionReversalAction | null {
  const action = readText(value).toLowerCase();
  return action === 'refund' || action === 'chargeback' ? action : null;
}

export function isApprovedPaddleAdjustment(value: unknown): boolean {
  return readText(value).toLowerCase() === 'approved';
}

/**
 * A fee_pending commission is not releasable: nothing may become payout money
 * until Paddle gives a final fee. Partial reversals still release the remainder
 * after the hold, because only the refunded share is no longer eligible.
 */
export function isCommissionReleasable(
  commission: Pick<
    PartnerCommissionDoc,
    'status' | 'fee_status' | 'available_at' | 'commission_cents' | 'reversed_commission_cents'
  >,
  now: Date = new Date()
): boolean {
  if (commission.status !== 'pending') return false;
  if (commission.fee_status !== 'known') return false;
  const commissionCents = safeCommissionCents(commission);
  if (commissionCents <= 0) return false;
  if (safeStoredReversalCents(commission) >= commissionCents) return false;
  const availableAt = readText(commission.available_at);
  if (!availableAt) return false;
  const available = new Date(availableAt);
  if (Number.isNaN(available.getTime())) return false;
  return available.getTime() <= now.getTime();
}

export function buildPartnerCommissionReleaseUpdate(
  commission: Pick<
    PartnerCommissionDoc,
    'status' | 'fee_status' | 'available_at' | 'commission_cents' | 'reversed_commission_cents'
  >,
  now: Date = new Date()
): PartnerCommissionReleaseUpdate | null {
  if (!isCommissionReleasable(commission, now)) return null;
  return { status: 'available', updated_at: now.toISOString() };
}

export function netPartnerCommissionCents(
  commission: Pick<PartnerCommissionDoc, 'status' | 'commission_cents' | 'reversed_commission_cents'>
): number {
  const base = safeCommissionCents(commission);
  if (commission.status === 'reversed') return 0;
  return Math.max(0, base - reversedPartnerCommissionCents(commission));
}

export function reversedPartnerCommissionCents(
  commission: Pick<PartnerCommissionDoc, 'status' | 'commission_cents' | 'reversed_commission_cents'>
): number {
  const base = safeCommissionCents(commission);
  const stored = safeStoredReversalCents(commission);
  if (stored > 0) return Math.min(base, stored);
  return commission.status === 'reversed' ? base : 0;
}

/**
 * Refund/chargeback reversals are cumulative. The same adjustment can arrive
 * as adjustment.created and adjustment.updated, so this builder compares the
 * target against the already stored total instead of adding blindly.
 */
export function buildPartnerCommissionReversalUpdate(input: {
  commission: Pick<
    PartnerCommissionDoc,
    'status' | 'gross_cents' | 'commission_cents' | 'reversed_commission_cents'
  >;
  adjustmentId: string;
  action: PartnerCommissionReversalAction;
  cumulativeRefundedGrossCents: number;
  currentReversedCents?: number;
  now?: Date | string;
}): PartnerCommissionReversalUpdate | null {
  const adjustmentId = readText(input.adjustmentId);
  if (!adjustmentId) throw new Error('Paddle adjustment id is required');
  if (input.action !== 'refund' && input.action !== 'chargeback') {
    throw new Error('Unsupported commission reversal action');
  }
  const grossCents = input.commission.gross_cents;
  assertCents(grossCents, 'original gross amount');
  const cumulativeRefunded = input.cumulativeRefundedGrossCents;
  assertCents(cumulativeRefunded, 'cumulative refunded amount');
  const commissionCents = safeCommissionCents(input.commission);
  const current =
    input.currentReversedCents ?? safeStoredReversalCents(input.commission);
  assertCents(current, 'reversed commission');

  const cappedRefundedGross = Math.min(grossCents, cumulativeRefunded);
  const target =
    commissionCents > 0
      ? computeProportionalReversalCents({
          commissionCents,
          refundedGrossCents: cappedRefundedGross,
          originalGrossCents: grossCents,
        })
      : 0;
  const next = Math.min(commissionCents, Math.max(current, target));
  const fullyReversed =
    commissionCents > 0 ? next >= commissionCents : cappedRefundedGross >= grossCents;
  const nextStatus: CommissionStatus = fullyReversed ? 'reversed' : input.commission.status;
  if (next === current && nextStatus === input.commission.status) return null;

  const now = readDate(input.now, 'reversal time');
  return {
    reversed_commission_cents: next,
    reversed_gross_cents: cappedRefundedGross,
    status: nextStatus,
    reversed_at: now.toISOString(),
    reversed_by: `paddle_adjustment:${adjustmentId}`,
    reversal_reason: input.action,
    updated_at: now.toISOString(),
  };
}

export function buildPartnerCommissionReversalRecord(
  input: PartnerCommissionReversalRecordInput
): PartnerCommissionReversalDoc {
  const adjustmentId = readText(input.adjustmentId);
  if (!adjustmentId) throw new Error('Paddle adjustment id is required');
  if (input.action !== 'refund' && input.action !== 'chargeback') {
    throw new Error('Unsupported commission reversal action');
  }
  assertCents(input.refundedGrossCents, 'refunded amount');
  if (input.refundedGrossCents <= 0) throw new Error('Refunded amount must be positive');
  assertCents(input.cumulativeRefundedGrossCents, 'cumulative refunded amount');
  assertCents(input.amountCents, 'reversal amount');
  if (!input.commission.commission_id) throw new Error('Commission id is required');
  const now = readDate(input.now, 'reversal time');
  const reversalId = commissionReversalIdFor(adjustmentId);
  return {
    _id: reversalId,
    entity: PARTNER_ENTITIES.commissionReversals,
    reversal_id: reversalId,
    commission_id: input.commission.commission_id,
    partner_id: input.commission.partner_id,
    business_id: input.commission.business_id,
    transaction_id: input.commission.transaction_id,
    ...(input.commission.subscription_id
      ? { subscription_id: input.commission.subscription_id }
      : {}),
    adjustment_id: adjustmentId,
    action: input.action,
    refunded_gross_cents: input.refundedGrossCents,
    cumulative_refunded_gross_cents: input.cumulativeRefundedGrossCents,
    amount_cents: input.amountCents,
    currency_code: input.commission.currency_code || PARTNER_DEFAULT_CURRENCY,
    status: 'applied',
    created_at: now.toISOString(),
  };
}

export function sumPartnerReversalRefundedGrossCents(
  reversals: Pick<PartnerCommissionReversalDoc, 'refunded_gross_cents'>[]
): number {
  return reversals.reduce((total, reversal) => {
    if (
      !Number.isSafeInteger(reversal.refunded_gross_cents) ||
      reversal.refunded_gross_cents < 0
    ) {
      throw new Error('Refunded amount must be a non-negative safe integer');
    }
    return addCents(total, reversal.refunded_gross_cents);
  }, 0);
}

export function sumPartnerReversedCents(
  reversals: Pick<PartnerCommissionReversalDoc, 'amount_cents'>[]
): number {
  return reversals.reduce((total, reversal) => {
    if (!Number.isSafeInteger(reversal.amount_cents) || reversal.amount_cents < 0) {
      throw new Error('Reversal amount must be a non-negative safe integer');
    }
    return addCents(total, reversal.amount_cents);
  }, 0);
}

/**
 * The ledger is derived: commission snapshots hold the earned amount, reversal
 * rows hold refund/chargeback deltas, and paid payout items hold settled money.
 * A paid commission reversed later therefore produces negative carry-forward
 * automatically instead of rewriting the immutable commission.
 */
export function summarizePartnerCommissionLedger(
  input: PartnerLedgerInput
): PartnerLedgerBalances {
  const reversalByCommission = new Map<string, PartnerCommissionReversalDoc[]>();
  for (const reversal of input.reversals ?? []) {
    const rows = reversalByCommission.get(reversal.commission_id) ?? [];
    rows.push(reversal);
    reversalByCommission.set(reversal.commission_id, rows);
  }

  const paidByCommission = new Map<string, number>();
  for (const item of input.payoutItems ?? []) {
    if (item.status !== 'paid') continue;
    if (!Number.isSafeInteger(item.amount_cents) || item.amount_cents < 0) {
      throw new Error('Paid payout item amount is invalid');
    }
    paidByCommission.set(
      item.commission_id,
      addCents(paidByCommission.get(item.commission_id) ?? 0, item.amount_cents)
    );
  }

  let pendingCents = 0;
  let availableCents = 0;
  let paidCents = 0;
  let reversedCents = 0;
  let negativeCarryCents = 0;
  const currencies = new Set<string>();

  for (const commission of input.commissions) {
    const base = safeCommissionCents(commission);
    const rows = reversalByCommission.get(commission.commission_id);
    const reversed = rows
      ? Math.min(base, sumPartnerReversedCents(rows))
      : reversedPartnerCommissionCents(commission);
    const net = commission.status === 'reversed' ? 0 : Math.max(0, base - reversed);
    if (commission.status === 'pending') pendingCents = addCents(pendingCents, net);
    if (commission.status === 'available') availableCents = addCents(availableCents, net);
    reversedCents = addCents(reversedCents, reversed);

    const paid = paidByCommission.get(commission.commission_id) ?? 0;
    paidCents = addCents(paidCents, paid);
    negativeCarryCents = addCents(negativeCarryCents, Math.max(0, paid - net));
    if (commission.currency_code) currencies.add(commission.currency_code);
  }

  return {
    pendingCents,
    availableCents,
    paidCents,
    reversedCents,
    negativeCarryCents,
    payableCents: Math.max(0, availableCents - negativeCarryCents),
    currencyCode: currencies.size === 1 ? [...currencies][0] : null,
    mixedCurrency: currencies.size > 1,
  };
}
