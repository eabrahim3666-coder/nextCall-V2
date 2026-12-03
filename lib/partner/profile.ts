import { isValidEmail, normalizeEmail } from './application';

export const PARTNER_PAYOUT_EMAIL_MAX = 254;

export type PartnerPayoutVerification = 'verified' | 'pending';

/** A verified timestamp is the only signal that a payout destination was reviewed. */
export function payoutVerificationState(
  verifiedAt: string | null | undefined,
): PartnerPayoutVerification {
  if (typeof verifiedAt !== 'string' || !verifiedAt.trim()) return 'pending';
  const parsed = new Date(verifiedAt);
  return Number.isNaN(parsed.getTime()) ? 'pending' : 'verified';
}
export type PartnerPayoutEmailResult =
  | { ok: true; email: string }
  | { ok: false; message: string };

/** Partners may change only the email connected to their Payoneer account. */
export function validatePartnerPayoutEmail(value: unknown): PartnerPayoutEmailResult {
  const email = normalizeEmail(typeof value === 'string' ? value : '');

  if (!email) {
    return { ok: false, message: 'Enter the email connected to your Payoneer account.' };
  }
  if (email.length > PARTNER_PAYOUT_EMAIL_MAX) {
    return { ok: false, message: `Keep the payout email under ${PARTNER_PAYOUT_EMAIL_MAX + 1} characters.` };
  }
  if (!isValidEmail(email)) {
    return { ok: false, message: 'Enter a valid email connected to your Payoneer account.' };
  }

  return { ok: true, email };
}
