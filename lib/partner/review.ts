import { isValidPartnerCode, normalizePartnerCode, partnerIdFor } from './ids';
import { getPartnerRateBps } from './policy';
import type { PartnerApplicationDoc, PartnerDoc, PartnerSettingsDoc } from './types';

/** Admin decisions must carry a short audit note; rejections use the same rule. */
export const PARTNER_REVIEW_REASON_LIMITS = {
  min: 5,
  max: 1000,
} as const;

export type PartnerReviewReasonResult =
  | { ok: true; reason: string }
  | { ok: false; message: string };

export function normalizeReviewReason(value: unknown): PartnerReviewReasonResult {
  const raw = typeof value === 'string' ? value : '';
  const reason = raw.replace(/\s+/g, ' ').trim();

  if (!reason) {
    return { ok: false, message: 'Add a review note before approving or rejecting.' };
  }
  if (reason.length < PARTNER_REVIEW_REASON_LIMITS.min) {
    return {
      ok: false,
      message: `Review note must be at least ${PARTNER_REVIEW_REASON_LIMITS.min} characters.`,
    };
  }
  if (reason.length > PARTNER_REVIEW_REASON_LIMITS.max) {
    return {
      ok: false,
      message: `Review note must be under ${PARTNER_REVIEW_REASON_LIMITS.max + 1} characters.`,
    };
  }

  return { ok: true, reason };
}

/** Payout addresses are private; admins only need a support-friendly hint. */
export function maskPayoutEmail(email: string): string {
  const value = email.trim().toLowerCase();
  const at = value.lastIndexOf('@');
  if (at <= 0 || at === value.length - 1) return '—';
  const local = value.slice(0, at);
  const domain = value.slice(at + 1);
  const visible = local.slice(0, 1) || '*';
  return `${visible}***@${domain}`;
}

export type BuildPartnerProfileInput = {
  application: PartnerApplicationDoc;
  partnerId: string;
  code: string;
  settings: Pick<
    PartnerSettingsDoc,
    | 'base_rate_bps'
    | 'attribution_model'
    | 'attribution_window_days'
    | 'hold_days'
    | 'min_payout_cents'
    | 'commission_policy_version'
  >;
  now?: Date;
};

/**
 * Build the immutable approval snapshot. Settings are copied onto the partner
 * so a later policy change does not rewrite an approved partner's terms.
 */
export function buildPartnerProfileFromApplication(
  input: BuildPartnerProfileInput
): PartnerDoc {
  const { application } = input;
  const partnerId = input.partnerId.trim();
  if (!partnerId) throw new Error('Partner id is required');

  const code = normalizePartnerCode(input.code);
  if (!isValidPartnerCode(code)) throw new Error('Invalid partner code');

  const now = input.now ?? new Date();
  if (Number.isNaN(now.getTime())) throw new Error('Invalid approval timestamp');
  const nowIso = now.toISOString();

  return {
    _id: partnerIdFor(application.clerk_user_id),
    partner_id: partnerId,
    clerk_user_id: application.clerk_user_id,
    type: application.type,
    business_name: application.business_name,
    email: application.email,
    country: application.country,
    status: 'approved',
    code,
    payout_provider: 'payoneer_manual',
    payout_email: application.payout_email,
 payout_email_key: application.payout_email,
    payout_destination_masked: maskPayoutEmail(application.payout_email),
    tax_form_type: application.tax_form_type,
    tax_form_status: 'missing',
    terms_version: application.terms_version,
    terms_accepted_at: application.terms_accepted_at,
    rate_bps: getPartnerRateBps(input.settings),
    attribution_model: input.settings.attribution_model,
    attribution_window_days: input.settings.attribution_window_days,
    hold_days: input.settings.hold_days,
    min_payout_cents: input.settings.min_payout_cents,
    commission_policy_version: input.settings.commission_policy_version,
    approved_at: nowIso,
    created_at: nowIso,
    updated_at: nowIso,
  };
}
