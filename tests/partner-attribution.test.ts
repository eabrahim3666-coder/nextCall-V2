import { describe, expect, it } from 'vitest';

import {
  buildPartnerSignupAttribution,
  isExistingPartnerCustomer,
  isSelfPartnerReferral,
} from '../lib/partner/attribution';

describe('partner signup attribution eligibility', () => {
  it('does not treat a new or in-progress onboarding as an existing customer', () => {
    expect(isExistingPartnerCustomer(null)).toBe(false);
    expect(isExistingPartnerCustomer({})).toBe(false);
    expect(isExistingPartnerCustomer({ status: 'pending' })).toBe(false);
    expect(isExistingPartnerCustomer({ plan_type: 'standard', plan: 'standard' })).toBe(false);
    expect(isExistingPartnerCustomer({ status: 'pending', trial_ends_at: '' })).toBe(false);
  });

  it('blocks active, trial, and formerly paid customers', () => {
    expect(isExistingPartnerCustomer({ status: 'active' })).toBe(true);
    expect(isExistingPartnerCustomer({ trial_started_at: '2026-06-01T00:00:00.000Z' })).toBe(true);
    expect(isExistingPartnerCustomer({ trial_ends_at: '2026-06-04T00:00:00.000Z' })).toBe(true);
    expect(isExistingPartnerCustomer({ paddle_customer_id: 'ctm_1' })).toBe(true);
    expect(isExistingPartnerCustomer({ paddle_subscription_id: 'sub_1' })).toBe(true);
    expect(isExistingPartnerCustomer({ paddle_transaction_id: 'txn_1' })).toBe(true);
  });

  it('blocks a partner from referring their own customer account', () => {
    expect(isSelfPartnerReferral('user_1', 'user_1')).toBe(true);
    expect(isSelfPartnerReferral(' user_1 ', 'user_1')).toBe(true);
    expect(isSelfPartnerReferral('user_1', 'user_2')).toBe(false);
    expect(isSelfPartnerReferral('', '')).toBe(false);
  });
});

describe('buildPartnerSignupAttribution', () => {
  const now = new Date('2026-06-01T10:00:00.000Z');

  it('builds one deterministic first-touch attribution with a 90-day expiry', () => {
    const doc = buildPartnerSignupAttribution({
      businessId: ' user_1 ',
      partnerId: 'partner:user_9',
      code: ' pabcd2345 ',
      now,
    });

    expect(doc).toMatchObject({
      _id: 'pattr:user_1',
      entity: 'partner_attribution',
      attribution_id: 'pattr:user_1',
      business_id: 'user_1',
      partner_id: 'partner:user_9',
      code: 'PABCD2345',
      source: 'referral_link',
      model: 'first_touch',
      status: 'active',
      attributed_at: '2026-06-01T10:00:00.000Z',
      expires_at: '2026-08-30T10:00:00.000Z',
    });
  });

  it('never creates a second id for the same business', () => {
    const first = buildPartnerSignupAttribution({
      businessId: 'user_1',
      partnerId: 'partner:user_9',
      code: 'PABCD2345',
      now,
    });
    const second = buildPartnerSignupAttribution({
      businessId: 'user_1',
      partnerId: 'partner:user_8',
      code: 'PZZZZ2345',
      now: new Date('2026-06-02T10:00:00.000Z'),
    });

    expect(first._id).toBe(second._id);
  });

  it('rejects invalid identities and codes', () => {
    expect(() =>
      buildPartnerSignupAttribution({
        businessId: '',
        partnerId: 'partner:user_9',
        code: 'PABCD2345',
        now,
      })
    ).toThrow(/business id/i);

    expect(() =>
      buildPartnerSignupAttribution({
        businessId: 'user_1',
        partnerId: 'user_9',
        code: 'PABCD2345',
        now,
      })
    ).toThrow(/partner id/i);

    expect(() =>
      buildPartnerSignupAttribution({
        businessId: 'user_1',
        partnerId: 'partner:user_9',
        code: 'bad-code',
        now,
      })
    ).toThrow(/partner code/i);

    expect(() =>
      buildPartnerSignupAttribution({
        businessId: 'user_1',
        partnerId: 'partner:user_9',
        code: 'PABCD2345',
        now: new Date('invalid'),
      })
    ).toThrow(/time/i);
  });
});
