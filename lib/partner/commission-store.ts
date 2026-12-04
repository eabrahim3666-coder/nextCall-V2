import 'server-only';

import { businessesCollection, withRetry } from '@/lib/astra';
import { getActivePartnerAttribution } from './attribution-store';
import {
  buildPartnerCommission,
  buildPartnerCommissionFeeCorrection,
  buildPartnerSubscriptionLink,
  parsePartnerCheckoutCustomData,
  resolvePartnerCommissionSource,
  readPaddleCommissionTotals,
  type PartnerCommissionKind,
  type PartnerCommissionSourceResolution,
} from './commission';
import { PARTNER_ENTITIES } from './constants';
import { attributionIdFor, commissionIdFor, subscriptionIdFor } from './ids';
import { isSelfPartnerReferral } from './attribution';
import { partnerCanEarnCommissions } from './risk';
import {
  getPartnerByCode,
  getPartnerById,
  getPartnerCollection,
  isDuplicateKeyError,
} from './store';
import type { PartnerCommissionDoc, PartnerDoc, PartnerSubscriptionDoc } from './types';

export type PaddlePartnerCommissionEvent = {
  id?: string;
  subscription_id?: string | null;
  currency_code?: string | null;
  billed_at?: string | null;
  totals?: {
    total?: unknown;
    tax?: unknown;
    fee?: unknown;
  } | null;
  details?: {
    totals?: {
      total?: unknown;
      tax?: unknown;
      fee?: unknown;
    } | null;
  } | null;
  custom_data?: unknown;
};

export type PartnerSubscriptionLinkOutcome =
  | { status: 'linked'; subscription: PartnerSubscriptionDoc }
  | { status: 'existing'; subscription: PartnerSubscriptionDoc }
  | {
      status: 'skipped';
      reason:
        | 'missing_subscription'
        | 'missing_partner_identity'
        | 'partner_not_eligible'
        | 'self_referral'
        | 'attribution_mismatch';
    };

export type PartnerCommissionSkipReason =
  | 'missing_transaction'
  | 'missing_subscription'
  | 'excluded_purpose'
  | 'excluded_plan'
  | 'missing_identity'
  | 'invalid_subscription_link'
  | 'partner_not_eligible'
  | 'partner_suspended'
  | 'self_referral'
  | 'attribution_mismatch';

export type PartnerCommissionOutcome =
  | { status: 'created'; commission: PartnerCommissionDoc }
  | { status: 'existing'; commission: PartnerCommissionDoc }
  | { status: 'skipped'; reason: PartnerCommissionSkipReason };

export type PartnerCommissionCorrectionOutcome =
  | { status: 'corrected'; commission: PartnerCommissionDoc }
  | { status: 'skipped'; reason: 'missing_transaction' | 'commission_missing' | 'fee_pending' | 'not_pending' };

function readText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function readCustomDataPurpose(value: unknown): string {
  if (!value || typeof value !== 'object') return '';
  return readText((value as Record<string, unknown>).purpose);
}

export async function getPartnerSubscriptionById(
  subscriptionId: string
): Promise<PartnerSubscriptionDoc | null> {
  const id = readText(subscriptionId);
  if (!id) throw new Error('Subscription id is required');
  return (await withRetry(() =>
    getPartnerCollection('subscriptions').findOne({
      _id: subscriptionIdFor(id),
      entity: PARTNER_ENTITIES.subscriptions,
    })
  )) as PartnerSubscriptionDoc | null;
}

export async function getPartnerCommissionByTransaction(
  transactionId: string
): Promise<PartnerCommissionDoc | null> {
  const id = readText(transactionId);
  if (!id) throw new Error('Transaction id is required');
  return (await withRetry(() =>
    getPartnerCollection('commissions').findOne({
      _id: commissionIdFor(id),
      entity: PARTNER_ENTITIES.commissions,
    })
  )) as PartnerCommissionDoc | null;
}

async function findPriorCommissionForSubscription(
  subscriptionId: string
): Promise<PartnerCommissionDoc | null> {
  return (await withRetry(() =>
    getPartnerCollection('commissions').findOne({
      entity: PARTNER_ENTITIES.commissions,
      subscription_id: subscriptionId,
    })
  )) as PartnerCommissionDoc | null;
}

async function insertSubscriptionLink(
  link: PartnerSubscriptionDoc
): Promise<PartnerSubscriptionLinkOutcome> {
  try {
    await withRetry(() => getPartnerCollection('subscriptions').insertOne(link));
    return { status: 'linked', subscription: link };
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    const existing = await getPartnerSubscriptionById(link.subscription_id);
    if (!existing) throw error;
    return { status: 'existing', subscription: existing };
  }
}

/**
 * Stores the immutable subscription-to-partner link. An existing link always
 * wins, so a renewal can never be reassigned by later custom_data.
 */
export async function ensurePartnerSubscriptionLink(input: {
  subscriptionId: string;
  customData?: unknown;
  now?: Date;
}): Promise<PartnerSubscriptionLinkOutcome> {
  const subscriptionId = readText(input.subscriptionId);
  if (!subscriptionId) return { status: 'skipped', reason: 'missing_subscription' };

  const existing = await getPartnerSubscriptionById(subscriptionId);
  if (existing) return { status: 'existing', subscription: existing };

  const customData = parsePartnerCheckoutCustomData(input.customData);
  if (!customData) return { status: 'skipped', reason: 'missing_partner_identity' };

  const partner = await getPartnerByCode(customData.code);
  if (!partner || partner.partner_id !== customData.partnerId) {
    return { status: 'skipped', reason: 'partner_not_eligible' };
  }
  if (isSelfPartnerReferral(partner.clerk_user_id, customData.businessId)) {
    return { status: 'skipped', reason: 'self_referral' };
  }

  const attribution = await getActivePartnerAttribution(customData.businessId);
  if (attribution && attribution.partner_id !== partner.partner_id) {
    return { status: 'skipped', reason: 'attribution_mismatch' };
  }

  const link = buildPartnerSubscriptionLink({
    subscriptionId,
    partnerId: partner.partner_id,
    businessId: customData.businessId,
    attributionId: attribution?.attribution_id || attributionIdFor(customData.businessId),
    now: input.now,
  });

  return insertSubscriptionLink(link);
}

export async function linkPartnerSubscriptionFromPaddle(
  data: PaddlePartnerCommissionEvent
): Promise<PartnerSubscriptionLinkOutcome> {
  const subscriptionId = readText(data.subscription_id) || readText(data.id);
  return ensurePartnerSubscriptionLink({
    subscriptionId,
    customData: data.custom_data,
  });
}

async function insertCommission(
  commission: PartnerCommissionDoc
): Promise<PartnerCommissionOutcome> {
  try {
    await withRetry(() => getPartnerCollection('commissions').insertOne(commission));
    return { status: 'created', commission };
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    const existing = await getPartnerCommissionByTransaction(commission.transaction_id);
    if (!existing) throw error;
    return { status: 'existing', commission: existing };
  }
}

async function resolvePartner(
  source: Extract<PartnerCommissionSourceResolution, { status: 'resolved' }>
): Promise<PartnerDoc | null> {
  if (source.source === 'subscription_link') {
    return getPartnerById(source.partnerId);
  }
  const partner = await getPartnerByCode(source.code || '');
  return partner && partner.partner_id === source.partnerId ? partner : null;
}

function invalidSourceReason(
  source: Extract<PartnerCommissionSourceResolution, { status: 'unresolved' }>
): PartnerCommissionSkipReason {
  return source.reason === 'invalid_subscription_link'
    ? 'invalid_subscription_link'
    : 'missing_identity';
}

/**
 * Called only for Paddle `transaction.completed`. It creates at most one
 * immutable commission per transaction and links the subscription first.
 */
export async function recordPartnerCommissionFromPaddle(
  data: PaddlePartnerCommissionEvent,
  now: Date = new Date()
): Promise<PartnerCommissionOutcome> {
  const transactionId = readText(data.id);
  if (!transactionId) return { status: 'skipped', reason: 'missing_transaction' };

  const existing = await getPartnerCommissionByTransaction(transactionId);
  if (existing) return { status: 'existing', commission: existing };

  const purpose = readCustomDataPurpose(data.custom_data);
  if (purpose && purpose !== 'subscription') {
    return { status: 'skipped', reason: 'excluded_purpose' };
  }

  const customData = parsePartnerCheckoutCustomData(data.custom_data);

  const subscriptionId = readText(data.subscription_id);
  if (!subscriptionId) return { status: 'skipped', reason: 'missing_subscription' };

  let link = await getPartnerSubscriptionById(subscriptionId);
  let source = resolvePartnerCommissionSource({ subscriptionLink: link, customData });
  if (source.status === 'unresolved') {
    return { status: 'skipped', reason: invalidSourceReason(source) };
  }

  let partner = await resolvePartner(source);
  if (!partner) return { status: 'skipped', reason: 'partner_not_eligible' };
  if (isSelfPartnerReferral(partner.clerk_user_id, source.businessId)) {
    return { status: 'skipped', reason: 'self_referral' };
  }

  if (!link) {
    const linkOutcome = await ensurePartnerSubscriptionLink({
      subscriptionId,
      customData: data.custom_data,
      now,
    });
    if (linkOutcome.status === 'skipped') {
      return {
        status: 'skipped',
        reason: linkOutcome.reason === 'attribution_mismatch'
          ? 'attribution_mismatch'
          : linkOutcome.reason === 'self_referral'
            ? 'self_referral'
            : linkOutcome.reason === 'missing_partner_identity'
              ? 'missing_identity'
              : 'partner_not_eligible',
      };
    }
    link = linkOutcome.subscription;
  }

  if (link) {
    source = resolvePartnerCommissionSource({ subscriptionLink: link });
    if (source.status === 'resolved') {
      const linkedPartner = await resolvePartner(source);
      if (!linkedPartner) return { status: 'skipped', reason: 'partner_not_eligible' };
      partner = linkedPartner;
    }
  }

  const businessId = source.status === 'resolved' ? source.businessId : '';
  if (!businessId) return { status: 'skipped', reason: 'missing_identity' };
  if (isSelfPartnerReferral(partner.clerk_user_id, businessId)) {
    return { status: 'skipped', reason: 'self_referral' };
  }
  // Suspension must stop renewals too, not only brand-new referrals. Returning
  // a settled skip keeps Paddle retries idempotent and leaves old snapshots intact.
  if (!partnerCanEarnCommissions(partner)) {
    return { status: 'skipped', reason: 'partner_suspended' };
  }

  const business = await businessesCollection.findOne({ business_id: businessId });
  const plan = customData?.plan || business?.plan_type || '';
  if (plan === 'trial') return { status: 'skipped', reason: 'excluded_plan' };

  const priorCommission = await findPriorCommissionForSubscription(subscriptionId);
  const kind: PartnerCommissionKind = priorCommission ? 'renewal' : 'subscription';
  const totals = readPaddleCommissionTotals(data);
  const earnedAt = readText(data.billed_at) || now.toISOString();

  const commission = buildPartnerCommission({
    transactionId,
    subscriptionId,
    partnerId: partner.partner_id,
    businessId,
    kind,
    rateBps: partner.rate_bps,
    totals,
    currencyCode: data.currency_code,
    fxRate: 1,
    earnedAt,
    policyVersion: partner.commission_policy_version,
  });

  return insertCommission(commission);
}

/**
 * `transaction.updated` may complete a missing Paddle fee. It only touches a
 * fee_pending commission and compares-and-swaps on that status, so concurrent
 * deliveries cannot create or rewrite a finalized snapshot.
 */
export async function correctPartnerCommissionFromPaddle(
  data: PaddlePartnerCommissionEvent,
  now: Date = new Date()
): Promise<PartnerCommissionCorrectionOutcome> {
  const transactionId = readText(data.id);
  if (!transactionId) return { status: 'skipped', reason: 'missing_transaction' };

  const existing = await getPartnerCommissionByTransaction(transactionId);
  if (!existing) return { status: 'skipped', reason: 'commission_missing' };
  if (existing.fee_status !== 'fee_pending') return { status: 'skipped', reason: 'not_pending' };

  const totals = readPaddleCommissionTotals(data);
  if (totals.paddleFeeCents === null) return { status: 'skipped', reason: 'fee_pending' };

  const correction = buildPartnerCommissionFeeCorrection({
    commission: existing,
    grossCents: totals.grossCents,
    taxCents: totals.taxCents,
    paddleFeeCents: totals.paddleFeeCents,
    now,
  });
  if (!correction) return { status: 'skipped', reason: 'not_pending' };

  const result = await withRetry(() =>
    getPartnerCollection('commissions').updateOne(
      { _id: existing._id, fee_status: 'fee_pending' },
      { $set: correction }
    )
  );
  const matched = (result as { matchedCount?: number } | null)?.matchedCount;
  if (matched !== 1) {
    const fresh = await getPartnerCommissionByTransaction(transactionId);
    if (!fresh) return { status: 'skipped', reason: 'commission_missing' };
    return { status: 'skipped', reason: fresh.fee_status === 'fee_pending' ? 'fee_pending' : 'not_pending' };
  }

  const updated = await getPartnerCommissionByTransaction(transactionId);
  if (!updated) return { status: 'skipped', reason: 'commission_missing' };
  return { status: 'corrected', commission: updated };
}
