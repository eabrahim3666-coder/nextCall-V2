import {
  PARTNER_DEFAULT_CURRENCY,
  PARTNER_ENTITIES,
  PARTNER_POLICY_VERSION,
} from './constants';
import {
  attributionIdFor,
  commissionIdFor,
  isValidPartnerCode,
  normalizePartnerCode,
  subscriptionIdFor,
} from './ids';
import { computeCommissionCents, computeProportionalReversalCents, parseAmountToCents } from './money';
import { commissionAvailableAt } from './policy';
import type { FeeStatus, PartnerCommissionDoc, PartnerSubscriptionDoc } from './types';

export type PaddleCommissionTotals = {
  total?: unknown;
  tax?: unknown;
  fee?: unknown;
};

export type ParsedPaddleCommissionTotals = {
  grossCents: number;
  taxCents: number;
  paddleFeeCents: number | null;
  feeStatus: FeeStatus;
};

export type PartnerCommissionKind = 'subscription' | 'renewal';

export type PaddleCommissionEventTotals = {
  totals?: PaddleCommissionTotals | null;
  details?: { totals?: PaddleCommissionTotals | null } | null;
};

export type PartnerCommissionIdentity = {
  partnerId: string;
  code: string;
  businessId: string;
  plan?: string;
  purpose?: string;
};

export type PartnerSubscriptionLinkIdentity = {
  partner_id?: unknown;
  business_id?: unknown;
  attribution_id?: unknown;
};

export type PartnerCommissionSourceResolution =
  | {
      status: 'resolved';
      source: 'subscription_link' | 'custom_data';
      partnerId: string;
      businessId: string;
      attributionId?: string;
      code?: string;
    }
  | {
      status: 'unresolved';
      reason: 'missing_identity' | 'invalid_subscription_link';
    };

export type PartnerCommissionFeeCorrection = {
  gross_cents: number;
  tax_cents: number;
  paddle_fee_cents: number;
  eligible_cents: number;
  commission_cents: number;
  reversed_commission_cents: number;
  status: 'pending' | 'reversed';
  fee_status: 'known';
  available_at: string;
  updated_at: string;
};

function readText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Paddle Billing puts transaction totals under `details.totals`; older event
 * fixtures and hand-built payloads put them at the top level. Read the real
 * shape first, then fall back, so a webhook shape change cannot silently turn
 * a known fee into fee_pending.
 */
export function readPaddleCommissionTotals(
  data: PaddleCommissionEventTotals | null | undefined
): ParsedPaddleCommissionTotals {
  return parsePaddleCommissionTotals(data?.details?.totals ?? data?.totals);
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

function assertCents(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative safe integer number of cents`);
  }
}

function readCurrencyCode(value: unknown): string {
  const code = readText(value).toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : PARTNER_DEFAULT_CURRENCY;
}

/**
 * Paddle totals are read once at the webhook boundary.
 *
 * `total` is the finalized amount the customer paid, `tax` is the transaction
 * tax Paddle collected from that customer, and `fee` is Paddle's processing
 * fee. They are three separate fields of the same finalized transaction, so
 * each one is deducted exactly once — the fee never contains the tax, and
 * earnings is never used on top of them (that would deduct twice).
 *
 * A missing or unparseable value makes the snapshot fee_pending, never zero:
 * M10 must not release a commission that was calculated from an incomplete
 * transaction. Tax is included in that rule — a transaction with no tax field
 * is unknown, not untaxed.
 */
export function parsePaddleCommissionTotals(
  totals: PaddleCommissionTotals | null | undefined
): ParsedPaddleCommissionTotals {
  const gross = readCents(totals?.total);
  const tax = readCents(totals?.tax);
  const fee = readCents(totals?.fee);

  const grossCents = gross !== null && gross >= 0 ? gross : 0;
  const taxKnown = tax !== null && tax >= 0;
  const taxCents = taxKnown ? tax : 0;
  const feeKnown = fee !== null && fee >= 0;
  const complete = gross !== null && gross >= 0 && taxKnown && feeKnown;
  // Do not keep a fee value next to an incomplete gross/tax snapshot: M10
  // must never calculate a payout from a partially parsed transaction.
  const paddleFeeCents = complete && fee !== null ? fee : null;

  return {
    grossCents,
    taxCents,
    paddleFeeCents,
    feeStatus: complete ? 'known' : 'fee_pending',
  };
}

/** Builds the one immutable commission snapshot for a Paddle transaction. */
export function buildPartnerCommission(input: {
  transactionId: string;
  subscriptionId?: string | null;
  partnerId: string;
  businessId: string;
  kind: PartnerCommissionKind;
  rateBps: number;
  totals: ParsedPaddleCommissionTotals;
  currencyCode?: string | null;
  fxRate?: number | null;
  earnedAt?: Date | string;
  policyVersion?: string | null;
}): PartnerCommissionDoc {
  const transactionId = readText(input.transactionId);
  if (!transactionId) throw new Error('Transaction id is required');

  const partnerId = readText(input.partnerId);
  if (!partnerId.startsWith('partner:')) throw new Error('Partner id is invalid');

  const businessId = readText(input.businessId);
  if (!businessId) throw new Error('Business id is required');
  if (input.kind !== 'subscription' && input.kind !== 'renewal') {
    throw new Error('Commission kind is invalid');
  }

  const { grossCents, taxCents, paddleFeeCents } = input.totals;
  assertCents(grossCents, 'Gross amount');
  assertCents(taxCents, 'Tax amount');
  if (paddleFeeCents !== null) assertCents(paddleFeeCents, 'Paddle fee');

  const feeKnown = input.totals.feeStatus === 'known' && paddleFeeCents !== null;
  const feeStatus: 'known' | 'fee_pending' = feeKnown ? 'known' : 'fee_pending';
  const calculation = !feeKnown
    ? null
    : computeCommissionCents({
        grossCents,
        taxCents,
        paddleFeeCents,
        rateBps: input.rateBps,
      });

  const earnedAt = readDate(input.earnedAt, 'Earned time');
  const earnedAtIso = earnedAt.toISOString();
  const commissionId = commissionIdFor(transactionId);
  const subscriptionId = readText(input.subscriptionId);
  const fxRate = input.fxRate ?? 1;
  if (!Number.isFinite(fxRate) || fxRate <= 0) throw new Error('FX rate is invalid');

  return {
    _id: commissionId,
    entity: PARTNER_ENTITIES.commissions,
    commission_id: commissionId,
    partner_id: partnerId,
    business_id: businessId,
    transaction_id: transactionId,
    ...(subscriptionId ? { subscription_id: subscriptionId } : {}),
    kind: input.kind,
    gross_cents: grossCents,
    tax_cents: taxCents,
    paddle_fee_cents: feeKnown ? paddleFeeCents : null,
    eligible_cents: calculation?.eligibleCents ?? null,
    rate_bps: input.rateBps,
    commission_cents: calculation?.commissionCents ?? null,
    currency_code: readCurrencyCode(input.currencyCode),
    fx_rate: fxRate,
    commission_policy_version: readText(input.policyVersion) || PARTNER_POLICY_VERSION,
    fee_status: feeStatus,
    status: 'pending',
    reversed_commission_cents: 0,
    reversed_gross_cents: 0,
    earned_at: earnedAtIso,
    updated_at: earnedAtIso,
    ...(calculation
      ? { available_at: commissionAvailableAt(earnedAtIso) }
      : {}),
  };
}

/**
 * Only a fee_pending commission may receive fee/data corrections. Once the fee
 * is known the snapshot is immutable; a later event must not rewrite it.
 */
export function buildPartnerCommissionFeeCorrection(input: {
  commission: PartnerCommissionDoc;
  grossCents: number;
  taxCents: number;
  paddleFeeCents: number;
  now?: Date;
}): PartnerCommissionFeeCorrection | null {
  if (
    input.commission.fee_status !== 'fee_pending' ||
    input.commission.status !== 'pending'
  ) {
    return null;
  }

  assertCents(input.grossCents, 'Gross amount');
  assertCents(input.taxCents, 'Tax amount');
  assertCents(input.paddleFeeCents, 'Paddle fee');
  const calculation = computeCommissionCents({
    grossCents: input.grossCents,
    taxCents: input.taxCents,
    paddleFeeCents: input.paddleFeeCents,
    rateBps: input.commission.rate_bps,
  });
  const now = readDate(input.now, 'Correction time');
  const priorReversedGross = input.commission.reversed_gross_cents;
  const cumulativeRefundedGrossCents =
    typeof priorReversedGross === 'number' &&
    Number.isSafeInteger(priorReversedGross) &&
    priorReversedGross > 0
      ? priorReversedGross
      : 0;
  const reversedCents = cumulativeRefundedGrossCents
    ? computeProportionalReversalCents({
        commissionCents: calculation.commissionCents,
        refundedGrossCents: cumulativeRefundedGrossCents,
        originalGrossCents: input.grossCents,
      })
    : 0;

  return {
    gross_cents: input.grossCents,
    tax_cents: input.taxCents,
    paddle_fee_cents: input.paddleFeeCents,
    eligible_cents: calculation.eligibleCents,
    commission_cents: calculation.commissionCents,
    reversed_commission_cents: reversedCents,
    status: reversedCents >= calculation.commissionCents ? 'reversed' : 'pending',
    fee_status: 'known',
    available_at: commissionAvailableAt(input.commission.earned_at),
    updated_at: now.toISOString(),
  };
}

export function buildPartnerSubscriptionLink(input: {
  subscriptionId: string;
  partnerId: string;
  businessId: string;
  attributionId?: string | null;
  now?: Date;
}): PartnerSubscriptionDoc {
  const subscriptionId = readText(input.subscriptionId);
  if (!subscriptionId) throw new Error('Subscription id is required');

  const partnerId = readText(input.partnerId);
  if (!partnerId.startsWith('partner:')) throw new Error('Partner id is invalid');

  const businessId = readText(input.businessId);
  if (!businessId) throw new Error('Business id is required');

  const attributionId = readText(input.attributionId) || attributionIdFor(businessId);
  if (!attributionId.startsWith('pattr:')) throw new Error('Attribution id is invalid');

  const now = readDate(input.now, 'Link time');
  const linkId = subscriptionIdFor(subscriptionId);

  return {
    _id: linkId,
    entity: PARTNER_ENTITIES.subscriptions,
    subscription_id: subscriptionId,
    partner_id: partnerId,
    business_id: businessId,
    attribution_id: attributionId,
    created_at: now.toISOString(),
  };
}

/** Reads partner fields from Paddle custom_data. Both id and code are required. */
export function parsePartnerCheckoutCustomData(customData: unknown): PartnerCommissionIdentity | null {
  if (!customData || typeof customData !== 'object') return null;
  const data = customData as Record<string, unknown>;
  const partnerId = readText(data.partner_id);
  const code = normalizePartnerCode(readText(data.partner_code));
  const businessId = readText(data.clerk_user_id);

  if (!partnerId.startsWith('partner:') || !isValidPartnerCode(code) || !businessId) {
    return null;
  }

  const plan = readText(data.plan);
  const purpose = readText(data.purpose);
  return {
    partnerId,
    code,
    businessId,
    ...(plan ? { plan } : {}),
    ...(purpose ? { purpose } : {}),
  };
}

/**
 * The subscription link wins over custom_data. A renewal must never move to a
 * different partner because a later checkout sent different custom_data.
 */
export function resolvePartnerCommissionSource(input: {
  subscriptionLink?: PartnerSubscriptionLinkIdentity | null;
  customData?: PartnerCommissionIdentity | null;
}): PartnerCommissionSourceResolution {
  if (input.subscriptionLink) {
    const partnerId = readText(input.subscriptionLink.partner_id);
    const businessId = readText(input.subscriptionLink.business_id);
    if (!partnerId.startsWith('partner:') || !businessId) {
      return { status: 'unresolved', reason: 'invalid_subscription_link' };
    }
    const attributionId = readText(input.subscriptionLink.attribution_id);
    return {
      status: 'resolved',
      source: 'subscription_link',
      partnerId,
      businessId,
      ...(attributionId ? { attributionId } : {}),
    };
  }

  if (input.customData) {
    return {
      status: 'resolved',
      source: 'custom_data',
      partnerId: input.customData.partnerId,
      businessId: input.customData.businessId,
      code: input.customData.code,
    };
  }

  return { status: 'unresolved', reason: 'missing_identity' };
}
