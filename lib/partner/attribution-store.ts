import 'server-only';

import { withRetry } from '@/lib/astra';
import {
  buildPartnerSignupAttribution,
  isExistingPartnerCustomer,
  isSelfPartnerReferral,
  type PartnerAttributionBusiness,
} from './attribution';
import { getPartnerClickById } from './click-store';
import { PARTNER_ENTITIES } from './constants';
import { isPartnerProgramEnabled } from './flags';
import { attributionIdFor, normalizePartnerCode } from './ids';
import { verifyPartnerReferralCookie } from './referral';
import { partnerCanReceiveReferrals } from './risk';
import { getPartnerByCode, getPartnerCollection, isDuplicateKeyError } from './store';
import { getPartnerTrackingSecret } from './tracking';
import type { PartnerAttributionDoc } from './types';

export type PartnerAttributionSkipReason =
  | 'program_disabled'
  | 'missing_cookie'
  | 'invalid_cookie'
  | 'click_missing'
  | 'click_mismatch'
  | 'partner_not_eligible'
  | 'self_referral'
  | 'existing_customer'
  | 'already_attributed';

export type PartnerAttributionOutcome =
  | { status: 'attributed'; attribution: PartnerAttributionDoc }
  | { status: 'skipped'; reason: PartnerAttributionSkipReason };

export async function getPartnerAttributionByBusiness(
  businessId: string
): Promise<PartnerAttributionDoc | null> {
  const id = attributionIdFor(businessId);
  return (await withRetry(() =>
    getPartnerCollection('attributions').findOne({
      _id: id,
      entity: PARTNER_ENTITIES.attributions,
    })
  )) as PartnerAttributionDoc | null;
}

export async function getActivePartnerAttribution(
  businessId: string
): Promise<PartnerAttributionDoc | null> {
  const attribution = await getPartnerAttributionByBusiness(businessId);
  return attribution?.status === 'active' ? attribution : null;
}

/**
 * Claims first-touch attribution at business signup. The signed cookie is
 * verified again here; its query values are never trusted. `existingBusiness`
 * must be captured before onboarding mutates the business document so an
 * already-paid customer cannot become newly attributable.
 */
export async function claimPartnerSignupAttribution(input: {
  businessId: string;
  cookieToken?: string | null;
  existingBusiness: PartnerAttributionBusiness | null;
  now?: Date;
}): Promise<PartnerAttributionOutcome> {
  if (!isPartnerProgramEnabled()) return { status: 'skipped', reason: 'program_disabled' };

  const token = input.cookieToken?.trim();
  if (!token) return { status: 'skipped', reason: 'missing_cookie' };

  const secret = getPartnerTrackingSecret();
  if (!secret) return { status: 'skipped', reason: 'invalid_cookie' };

  const now = input.now ?? new Date();
  const payload = await verifyPartnerReferralCookie(token, secret, now);
  if (!payload) return { status: 'skipped', reason: 'invalid_cookie' };

  const click = await getPartnerClickById(payload.click_id);
  if (!click) return { status: 'skipped', reason: 'click_missing' };
  if (
    click.partner_id !== payload.partner_id ||
    normalizePartnerCode(click.code) !== payload.code
  ) {
    return { status: 'skipped', reason: 'click_mismatch' };
  }

  const partner = await getPartnerByCode(payload.code);
  if (!partner || partner.partner_id !== payload.partner_id) {
    return { status: 'skipped', reason: 'partner_not_eligible' };
  }
  // A partner who left keeps earning on existing customers but gets no new ones.
  if (!partnerCanReceiveReferrals(partner)) {
    return { status: 'skipped', reason: 'partner_not_eligible' };
  }

  if (isSelfPartnerReferral(partner.clerk_user_id, input.businessId)) {
    return { status: 'skipped', reason: 'self_referral' };
  }
  if (isExistingPartnerCustomer(input.existingBusiness)) {
    return { status: 'skipped', reason: 'existing_customer' };
  }

  const existingAttribution = await getPartnerAttributionByBusiness(input.businessId);
  if (existingAttribution) return { status: 'skipped', reason: 'already_attributed' };

  const attribution = buildPartnerSignupAttribution({
    businessId: input.businessId,
    partnerId: payload.partner_id,
    code: payload.code,
    now,
  });

  try {
    await withRetry(() => getPartnerCollection('attributions').insertOne(attribution));
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return { status: 'skipped', reason: 'already_attributed' };
    }
    throw error;
  }

  return { status: 'attributed', attribution };
}
