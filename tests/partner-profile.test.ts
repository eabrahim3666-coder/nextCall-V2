import { describe, expect, it } from 'vitest';

import {
  PARTNER_PAYOUT_EMAIL_MAX,
  payoutVerificationState,
  validatePartnerPayoutEmail,
} from '../lib/partner/profile';

describe('partner payout profile', () => {
  it('normalizes a valid Payoneer email', () => {
    expect(validatePartnerPayoutEmail('  Pay@Example.COM ')).toEqual({
      ok: true,
      email: 'pay@example.com',
    });
  });

  it('requires a valid payout email', () => {
    expect(validatePartnerPayoutEmail('')).toMatchObject({ ok: false });
    expect(validatePartnerPayoutEmail('   ')).toMatchObject({ ok: false });
    expect(validatePartnerPayoutEmail('broken')).toMatchObject({ ok: false });
    expect(validatePartnerPayoutEmail('pay@example')).toMatchObject({ ok: false });
  });

  it('accepts an email at the length limit and rejects longer values', () => {
    const suffix = '@example.com';
    const atLimit = `${'a'.repeat(PARTNER_PAYOUT_EMAIL_MAX - suffix.length)}${suffix}`;
    expect(atLimit).toHaveLength(PARTNER_PAYOUT_EMAIL_MAX);
    expect(validatePartnerPayoutEmail(atLimit)).toMatchObject({ ok: true });
    expect(validatePartnerPayoutEmail(`x${atLimit}`)).toMatchObject({ ok: false });
  });

  it('ignores non-string values', () => {
    expect(validatePartnerPayoutEmail(null)).toMatchObject({ ok: false });
    expect(validatePartnerPayoutEmail({ email: 'pay@example.com' })).toMatchObject({ ok: false });
  });
});

describe('partner payout verification state', () => {
  it('treats a valid timestamp as verified and everything else as pending', () => {
    expect(payoutVerificationState('2026-05-01T10:00:00.000Z')).toBe('verified');
    expect(payoutVerificationState(null)).toBe('pending');
    expect(payoutVerificationState(undefined)).toBe('pending');
    expect(payoutVerificationState('   ')).toBe('pending');
    expect(payoutVerificationState('not-a-date')).toBe('pending');
  });
});
