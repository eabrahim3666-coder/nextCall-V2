import { PARTNER_ATTRIBUTION_MODEL, PARTNER_ENTITIES } from './constants';
import { attributionIdFor, isValidPartnerCode, normalizePartnerCode } from './ids';
import { attributionExpiresAt } from './policy';
import type { PartnerAttributionDoc } from './types';

/** The fields needed to decide whether a business is already a NextCall customer. */
export type PartnerAttributionBusiness = {
  status?: string | null;
  plan_type?: string | null;
  plan?: string | null;
  trial_started_at?: string | null;
  trial_ends_at?: string | null;
  paddle_customer_id?: string | null;
  paddle_subscription_id?: string | null;
  paddle_transaction_id?: string | null;
  [key: string]: unknown;
};

function hasText(value: unknown): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Existing customers are not eligible for partner attribution. Any paid or
 * trial relationship counts, even if the business later cancelled.
 */
export function isExistingPartnerCustomer(
  business: PartnerAttributionBusiness | null | undefined
): boolean {
  if (!business) return false;
  return (
    business.status === 'active' ||
    hasText(business.trial_started_at) ||
    hasText(business.trial_ends_at) ||
    hasText(business.paddle_customer_id) ||
    hasText(business.paddle_subscription_id) ||
    hasText(business.paddle_transaction_id)
  );
}

/** A partner must not earn commission on their own customer account. */
export function isSelfPartnerReferral(
  partnerClerkUserId: string,
  businessId: string
): boolean {
  const partnerUser = partnerClerkUserId.trim();
  const business = businessId.trim();
  return Boolean(partnerUser) && partnerUser === business;
}

/**
 * Builds the immutable first-touch attribution document. The deterministic
 * `_id` guarantees one attribution per business even under concurrent signup.
 */
export function buildPartnerSignupAttribution(input: {
  businessId: string;
  partnerId: string;
  code: string;
  now?: Date;
}): PartnerAttributionDoc {
  const businessId = input.businessId.trim();
  if (!businessId) throw new Error('Business id is required');

  const partnerId = input.partnerId.trim();
  if (!partnerId.startsWith('partner:')) throw new Error('Partner id is invalid');

  const code = normalizePartnerCode(input.code);
  if (!isValidPartnerCode(code)) throw new Error('Invalid partner code');

  const now = input.now ?? new Date();
  if (Number.isNaN(now.getTime())) throw new Error('Attribution time is invalid');

  const attributionId = attributionIdFor(businessId);
  const attributedAt = now.toISOString();

  return {
    _id: attributionId,
    entity: PARTNER_ENTITIES.attributions,
    attribution_id: attributionId,
    business_id: businessId,
    partner_id: partnerId,
    code,
    source: 'referral_link',
    model: PARTNER_ATTRIBUTION_MODEL,
    attributed_at: attributedAt,
    expires_at: attributionExpiresAt(attributedAt),
    status: 'active',
  };
}
