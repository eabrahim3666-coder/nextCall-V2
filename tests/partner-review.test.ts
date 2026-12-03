import { describe, expect, it } from 'vitest';

import {
  buildPartnerProfileFromApplication,
  maskPayoutEmail,
  normalizeReviewReason,
  PARTNER_REVIEW_REASON_LIMITS,
} from '../lib/partner/review';
import type { PartnerApplicationDoc } from '../lib/partner/types';

const APPLICATION: PartnerApplicationDoc = {
  _id: 'papp:user_123:1',
  entity: 'partner_application',
  application_id: 'papp:12345678-aaaa-bbbb-cccc-123456789abc',
  clerk_user_id: 'user_123',
  type: 'affiliate',
  business_name: 'Northstar Growth Studio',
  business_name_key: 'northstar growth studio',
  email: 'hello@example.com',
  email_key: 'hello@example.com',
  country: 'Bangladesh',
  website: 'https://northstar.example/',
  audience: 'Agency owners and local service businesses in the United States.',
  promotion_plan:
    'I will write a monthly newsletter and record a tutorial for my audience. Every mention will disclose that I may earn a commission.',
  payout_email: 'pay@example.com',
  payout_email_key: 'pay@example.com',
  tax_form_type: 'W-8BEN',
  terms_version: 'v1',
  terms_accepted_at: '2026-05-01T10:00:00.000Z',
  status: 'pending',
  created_at: '2026-05-01T10:00:00.000Z',
  updated_at: '2026-05-01T10:00:00.000Z',
};

const SETTINGS = {
  base_rate_bps: 2000,
  attribution_model: 'first_touch' as const,
  attribution_window_days: 90,
  hold_days: 30,
  min_payout_cents: 5000,
  commission_policy_version: 'v1',
};

describe('partner review helpers', () => {
  it('normalizes and validates the mandatory review note', () => {
    expect(normalizeReviewReason('  Checked   the site and audience. ')).toEqual({
      ok: true,
      reason: 'Checked the site and audience.',
    });
    expect(normalizeReviewReason('')).toMatchObject({ ok: false });
    expect(normalizeReviewReason('nope')).toMatchObject({ ok: false });
    expect(
      normalizeReviewReason('x'.repeat(PARTNER_REVIEW_REASON_LIMITS.max + 1))
    ).toMatchObject({ ok: false });
  });

  it('masks the private payout address', () => {
    expect(maskPayoutEmail(' PAY@Example.com ')).toBe('p***@example.com');
    expect(maskPayoutEmail('broken')).toBe('—');
  });

  it('builds an immutable approved partner snapshot', () => {
    const now = new Date('2026-05-02T12:00:00.000Z');
    const partner = buildPartnerProfileFromApplication({
      application: APPLICATION,
      partnerId: 'partner:abc',
      code: 'pa2345678',
      settings: SETTINGS,
      now,
    });

    expect(partner).toMatchObject({
      _id: 'partner:user_123',
      partner_id: 'partner:abc',
      clerk_user_id: 'user_123',
      status: 'approved',
      code: 'PA2345678',
      payout_provider: 'payoneer_manual',
      payout_email: 'pay@example.com',
      payout_destination_masked: 'p***@example.com',
      tax_form_type: 'W-8BEN',
      tax_form_status: 'missing',
      terms_version: 'v1',
      terms_accepted_at: '2026-05-01T10:00:00.000Z',
      rate_bps: 2000,
      attribution_model: 'first_touch',
      attribution_window_days: 90,
      hold_days: 30,
      min_payout_cents: 5000,
      commission_policy_version: 'v1',
      approved_at: '2026-05-02T12:00:00.000Z',
      created_at: '2026-05-02T12:00:00.000Z',
      updated_at: '2026-05-02T12:00:00.000Z',
    });
  });

  it('rejects invalid partner codes and rates before creating a record', () => {
    expect(() =>
      buildPartnerProfileFromApplication({
        application: APPLICATION,
        partnerId: 'partner:abc',
        code: 'bad-code',
        settings: SETTINGS,
      })
    ).toThrow(/invalid partner code/i);

    expect(() =>
      buildPartnerProfileFromApplication({
        application: APPLICATION,
        partnerId: 'partner:abc',
        code: 'PA2345678',
        settings: { ...SETTINGS, base_rate_bps: 10001 },
      })
    ).toThrow(/rate/i);
  });
});
