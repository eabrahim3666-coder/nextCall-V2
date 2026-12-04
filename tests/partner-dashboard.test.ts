import { describe, expect, it } from 'vitest';

import {
  referralConversionPercent,
  selectRecentPartnerCommissions,
  summarizePartnerCommissions,
  summarizePartnerPayouts,
} from '../lib/partner/dashboard';
import type { PartnerCommissionDoc, PartnerPayoutDoc } from '../lib/partner/types';

function commission(overrides: Partial<PartnerCommissionDoc> = {}): PartnerCommissionDoc {
  return {
    _id: 'pcomm:txn_1',
    entity: 'partner_commission',
    commission_id: 'pcomm:txn_1',
    partner_id: 'partner:1',
    business_id: 'user_1',
    transaction_id: 'txn_1',
    kind: 'subscription',
    gross_cents: 10000,
    tax_cents: 0,
    paddle_fee_cents: 100,
    eligible_cents: 9900,
    rate_bps: 2000,
    commission_cents: 1980,
    currency_code: 'USD',
    commission_policy_version: 'v1',
    fee_status: 'known',
    status: 'pending',
    earned_at: '2026-06-01T10:00:00.000Z',
    ...overrides,
  };
}

function payout(overrides: Partial<PartnerPayoutDoc> = {}): PartnerPayoutDoc {
  return {
    _id: 'ppayout:1',
    payout_id: 'ppayout:1',
    partner_id: 'partner:1',
    amount_cents: 5000,
    currency_code: 'USD',
    provider: 'payoneer_manual',
    status: 'paid',
    destination_masked: 'p***@example.com',
    requested_at: '2026-06-01T10:00:00.000Z',
    idempotency_key: 'payout:1',
    ...overrides,
  };
}

describe('partner dashboard helpers', () => {
  it('summarizes commission statuses without exposing fee or tax data', () => {
    const summary = summarizePartnerCommissions([
      commission({ earned_at: '2026-06-01T10:00:00.000Z' }),
      commission({
        _id: 'pcomm:txn_2',
        commission_id: 'pcomm:txn_2',
        transaction_id: 'txn_2',
        status: 'available',
        commission_cents: 3960,
        earned_at: '2026-07-01T10:00:00.000Z',
      }),
      commission({
        _id: 'pcomm:txn_3',
        commission_id: 'pcomm:txn_3',
        transaction_id: 'txn_3',
        status: 'reversed',
        commission_cents: 990,
        earned_at: '2026-07-02T10:00:00.000Z',
      }),
      commission({
        _id: 'pcomm:txn_4',
        commission_id: 'pcomm:txn_4',
        transaction_id: 'txn_4',
        status: 'pending',
        fee_status: 'fee_pending',
        paddle_fee_cents: null,
        eligible_cents: null,
        commission_cents: null,
        earned_at: '2026-07-03T10:00:00.000Z',
      }),
    ]);

    expect(summary).toMatchObject({
      pendingCents: 1980,
      availableCents: 3960,
      reversedCents: 990,
      feePendingCount: 1,
      currencyCode: 'USD',
      lastEarnedAt: '2026-07-03T10:00:00.000Z',
    });
    expect(summary).not.toHaveProperty('grossCents');
    expect(summary).not.toHaveProperty('paddleFeeCents');
    expect(summary).not.toHaveProperty('taxCents');
  });

  it('keeps fee-pending commissions out of earnings totals', () => {
    const summary = summarizePartnerCommissions([
      commission({ commission_cents: null, fee_status: 'fee_pending' }),
    ]);

    expect(summary.pendingCents).toBe(0);
    expect(summary.availableCents).toBe(0);
    expect(summary.feePendingCount).toBe(1);
  });

  it('summarizes paid and open payouts', () => {
    const summary = summarizePartnerPayouts([
      payout({ paid_at: '2026-06-10T10:00:00.000Z' }),
      payout({
        _id: 'ppayout:2',
        payout_id: 'ppayout:2',
        amount_cents: 3000,
        paid_at: '2026-07-01T10:00:00.000Z',
      }),
      payout({
        _id: 'ppayout:3',
        payout_id: 'ppayout:3',
        status: 'requested',
        amount_cents: 7000,
        requested_at: '2026-07-04T10:00:00.000Z',
      }),
      payout({
        _id: 'ppayout:4',
        payout_id: 'ppayout:4',
        status: 'approved',
        amount_cents: 8000,
        requested_at: '2026-07-05T10:00:00.000Z',
      }),
    ]);

    expect(summary).toMatchObject({
      paidCents: 8000,
      paidCount: 2,
      lastPaidAt: '2026-07-01T10:00:00.000Z',
      currencyCode: 'USD',
    });
    expect(summary.openPayout).toEqual({
      payoutId: 'ppayout:4',
      status: 'approved',
      amountCents: 8000,
      requestedAt: '2026-07-05T10:00:00.000Z',
    });
  });

  it('selects the most recent commissions and honours the display limit', () => {
    const rows = Array.from({ length: 6 }, (_, index) =>
      commission({
        _id: `pcomm:txn_${index}`,
        commission_id: `pcomm:txn_${index}`,
        earned_at: `2026-07-0${index + 1}T10:00:00.000Z`,
      })
    );

    const recent = selectRecentPartnerCommissions(rows, 3);
    expect(recent.map((row) => row.commission_id)).toEqual([
      'pcomm:txn_5',
      'pcomm:txn_4',
      'pcomm:txn_3',
    ]);
  });

  it('returns a referral conversion rate only when clicks are known', () => {
    expect(referralConversionPercent(2, 10)).toBe(20);
    expect(referralConversionPercent(1, 3)).toBe(33.3);
    expect(referralConversionPercent(2, 0)).toBeNull();
    expect(referralConversionPercent(null, 10)).toBeNull();
    expect(referralConversionPercent(2, null)).toBeNull();
  });
});
