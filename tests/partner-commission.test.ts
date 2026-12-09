import { describe, expect, it } from 'vitest';

import {
  buildPartnerCommission,
  buildPartnerCommissionFeeCorrection,
  buildPartnerSubscriptionLink,
  parsePartnerCheckoutCustomData,
  parsePaddleCommissionTotals,
  readPaddleCommissionTotals,
  resolvePartnerCommissionSource,
} from '../lib/partner/commission';

const NOW = new Date('2026-06-01T10:00:00.000Z');

function commissionInput() {
  return {
    transactionId: 'txn_1',
    subscriptionId: 'sub_1',
    partnerId: 'partner:user_9',
    businessId: 'user_1',
    kind: 'subscription' as const,
    rateBps: 2000,
    totals: parsePaddleCommissionTotals({ total: '299', tax: '15.45', fee: '10' }),
    currencyCode: 'usd',
    earnedAt: NOW,
    policyVersion: 'v1',
  };
}

describe('Paddle commission totals', () => {
  it('snapshots gross, tax, fee, eligible, and commission in integer cents', () => {
    const commission = buildPartnerCommission(commissionInput());

    expect(commission).toMatchObject({
      _id: 'pcomm:txn_1',
      entity: 'partner_commission',
      commission_id: 'pcomm:txn_1',
      partner_id: 'partner:user_9',
      business_id: 'user_1',
      transaction_id: 'txn_1',
      subscription_id: 'sub_1',
      kind: 'subscription',
      gross_cents: 29900,
      tax_cents: 1545,
      paddle_fee_cents: 1000,
      eligible_cents: 27355,
      rate_bps: 2000,
      commission_cents: 5471,
      currency_code: 'USD',
      fx_rate: 1,
      commission_policy_version: 'v1',
      fee_status: 'known',
      status: 'pending',
      earned_at: '2026-06-01T10:00:00.000Z',
      available_at: '2026-07-01T10:00:00.000Z',
    });
  });

  it('does not estimate a commission when the Paddle fee is missing', () => {
    const commission = buildPartnerCommission({
      ...commissionInput(),
      totals: parsePaddleCommissionTotals({ total: '299', tax: '15.45', fee: null }),
    });

    expect(commission).toMatchObject({
      gross_cents: 29900,
      tax_cents: 1545,
      paddle_fee_cents: null,
      eligible_cents: null,
      commission_cents: null,
      fee_status: 'fee_pending',
      status: 'pending',
    });
    expect(commission).not.toHaveProperty('available_at');
  });

  it('treats malformed totals as fee_pending rather than zero', () => {
    const totals = parsePaddleCommissionTotals({ total: '299', tax: 'bad', fee: '10' });
    expect(totals).toMatchObject({
      grossCents: 29900,
      taxCents: 0,
      paddleFeeCents: null,
      feeStatus: 'fee_pending',
    });
  });

  it('never keeps a fee or available_at on a partially parsed transaction', () => {
    const commission = buildPartnerCommission({
      ...commissionInput(),
      totals: parsePaddleCommissionTotals({ total: 'not-money', tax: '0', fee: '10' }),
    });

    expect(commission).toMatchObject({
      gross_cents: 0,
      tax_cents: 0,
      paddle_fee_cents: null,
      eligible_cents: null,
      commission_cents: null,
      fee_status: 'fee_pending',
    });
    expect(commission).not.toHaveProperty('available_at');
  });

  it('does not finalize a commission when the Paddle tax is missing', () => {
    const totals = parsePaddleCommissionTotals({ total: '299', fee: '10' });
    expect(totals).toMatchObject({
      grossCents: 29900,
      taxCents: 0,
      paddleFeeCents: null,
      feeStatus: 'fee_pending',
    });

    const commission = buildPartnerCommission({
      ...commissionInput(),
      totals,
    });
    expect(commission).toMatchObject({
      gross_cents: 29900,
      fee_status: 'fee_pending',
      eligible_cents: null,
      commission_cents: null,
    });
    expect(commission).not.toHaveProperty('available_at');
  });

  it('deducts the transaction tax and Paddle fee once each', () => {
    const totals = parsePaddleCommissionTotals({ total: '100', tax: '10', fee: '5' });
    const commission = buildPartnerCommission({ ...commissionInput(), totals });

    // 100.00 gross - 10.00 tax - 5.00 fee = 85.00 eligible, 20% = 17.00.
    expect(commission.eligible_cents).toBe(8500);
    expect(commission.commission_cents).toBe(1700);
  });

  it('allows zero tax and a zero fee', () => {
    const totals = parsePaddleCommissionTotals({ total: '100', tax: '0', fee: '0' });
    expect(totals).toMatchObject({
      grossCents: 10000,
      taxCents: 0,
      paddleFeeCents: 0,
      feeStatus: 'known',
    });
  });
});

describe('Paddle webhook totals', () => {
  it('reads the real details.totals shape and prefers it over top-level totals', () => {
    const totals = readPaddleCommissionTotals({
      details: {
        totals: { total: '299', tax: '15.45', fee: '10' },
      },
      totals: { total: '999', tax: '0', fee: '0' },
    });

    expect(totals).toMatchObject({
      grossCents: 29900,
      taxCents: 1545,
      paddleFeeCents: 1000,
      feeStatus: 'known',
    });
  });

  it('falls back to top-level totals for legacy or fixture payloads', () => {
    const totals = readPaddleCommissionTotals({
      totals: { total: '100', tax: '0', fee: '5' },
    });

    expect(totals).toMatchObject({
      grossCents: 10000,
      paddleFeeCents: 500,
      feeStatus: 'known',
    });
  });
});

describe('fee corrections', () => {
  it('updates only a fee_pending snapshot and schedules the hold from earned_at', () => {
    const pending = buildPartnerCommission({
      ...commissionInput(),
      totals: parsePaddleCommissionTotals({ total: '299', tax: '15.45', fee: null }),
    });

    const correction = buildPartnerCommissionFeeCorrection({
      commission: pending,
      grossCents: 29900,
      taxCents: 1545,
      paddleFeeCents: 1000,
      now: new Date('2026-06-02T10:00:00.000Z'),
    });

    expect(correction).toMatchObject({
      eligible_cents: 27355,
      commission_cents: 5471,
      fee_status: 'known',
      available_at: '2026-07-01T10:00:00.000Z',
      updated_at: '2026-06-02T10:00:00.000Z',
    });
    expect(buildPartnerCommissionFeeCorrection({
      commission: { ...pending, ...correction! },
      grossCents: 29900,
      taxCents: 1545,
      paddleFeeCents: 1000,
    })).toBeNull();
  });

  it('never corrects a reversed or available commission', () => {
    const pending = buildPartnerCommission({
      ...commissionInput(),
      totals: parsePaddleCommissionTotals({ total: '299', tax: '15.45', fee: null }),
    });

    expect(buildPartnerCommissionFeeCorrection({
      commission: { ...pending, status: 'reversed' },
      grossCents: 29900,
      taxCents: 1545,
      paddleFeeCents: 1000,
    })).toBeNull();

    expect(buildPartnerCommissionFeeCorrection({
      commission: { ...pending, status: 'available' },
      grossCents: 29900,
      taxCents: 1545,
      paddleFeeCents: 1000,
    })).toBeNull();
  });
});

describe('partner checkout identity and subscription links', () => {
  it('reads only a complete signed partner identity from checkout custom_data', () => {
    expect(parsePartnerCheckoutCustomData({
      partner_id: ' partner:user_9 ',
      partner_code: ' pabcd2345 ',
      clerk_user_id: ' user_1 ',
      plan: ' standard ',
    })).toEqual({
      partnerId: 'partner:user_9',
      code: 'PABCD2345',
      businessId: 'user_1',
      plan: 'standard',
    });

    expect(parsePartnerCheckoutCustomData({
      partner_id: 'partner:user_9',
      clerk_user_id: 'user_1',
    })).toBeNull();
  });

  it('lets the stored subscription link win over later custom_data', () => {
    expect(resolvePartnerCommissionSource({
      subscriptionLink: {
        partner_id: 'partner:user_9',
        business_id: 'user_1',
        attribution_id: 'pattr:user_1',
      },
      customData: {
        partnerId: 'partner:user_8',
        code: 'PZZZZ2345',
        businessId: 'user_1',
      },
    })).toEqual({
      status: 'resolved',
      source: 'subscription_link',
      partnerId: 'partner:user_9',
      businessId: 'user_1',
      attributionId: 'pattr:user_1',
    });
  });

  it('builds one deterministic subscription link per Paddle subscription', () => {
    const link = buildPartnerSubscriptionLink({
      subscriptionId: 'sub_1',
      partnerId: 'partner:user_9',
      businessId: 'user_1',
      attributionId: 'pattr:user_1',
      now: NOW,
    });

    expect(link).toEqual({
      _id: 'psub:sub_1',
      entity: 'partner_subscription',
      subscription_id: 'sub_1',
      partner_id: 'partner:user_9',
      business_id: 'user_1',
      attribution_id: 'pattr:user_1',
      created_at: '2026-06-01T10:00:00.000Z',
    });
  });

  it('rejects incomplete partner identities', () => {
    expect(() => buildPartnerCommission({
      ...commissionInput(),
      partnerId: 'user_9',
    })).toThrow(/partner id/i);
  });
});
