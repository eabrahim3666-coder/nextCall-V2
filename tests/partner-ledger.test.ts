import { describe, expect, it } from 'vitest';
import {
  buildPartnerCommissionReleaseUpdate,
  buildPartnerCommissionReversalRecord,
  buildPartnerCommissionReversalUpdate,
  isApprovedPaddleAdjustment,
  isCommissionReleasable,
  readPaddleAdjustmentAction,
  readPaddleAdjustmentGrossCents,
  summarizePartnerCommissionLedger,
} from '../lib/partner/ledger';
import { buildPartnerCommissionFeeCorrection } from '../lib/partner/commission';
import { commissionReversalIdFor } from '../lib/partner/ids';
import { summarizePartnerCommissions } from '../lib/partner/dashboard';
import type {
  PartnerCommissionDoc,
  PartnerCommissionReversalDoc,
  PartnerPayoutItemDoc,
} from '../lib/partner/types';

const NOW = new Date('2026-07-15T12:00:00.000Z');

function commission(overrides: Partial<PartnerCommissionDoc> = {}): PartnerCommissionDoc {
  return {
    _id: 'pcomm:txn_1',
    entity: 'partner_commission',
    commission_id: 'pcomm:txn_1',
    partner_id: 'partner:user_1',
    business_id: 'business_1',
    transaction_id: 'txn_1',
    kind: 'subscription',
    gross_cents: 29900,
    tax_cents: 1545,
    paddle_fee_cents: 1000,
    eligible_cents: 27355,
    rate_bps: 2000,
    commission_cents: 5471,
    currency_code: 'USD',
    commission_policy_version: 'v1',
    fee_status: 'known',
    status: 'pending',
    reversed_commission_cents: 0,
    earned_at: '2026-06-01T10:00:00.000Z',
    available_at: '2026-07-01T10:00:00.000Z',
    ...overrides,
  };
}

function reversal(overrides: Partial<PartnerCommissionReversalDoc> = {}): PartnerCommissionReversalDoc {
  return {
    _id: 'preversal:adj_1',
    entity: 'partner_commission_reversal',
    reversal_id: 'preversal:adj_1',
    commission_id: 'pcomm:txn_1',
    partner_id: 'partner:user_1',
    business_id: 'business_1',
    transaction_id: 'txn_1',
    adjustment_id: 'adj_1',
    action: 'refund',
    refunded_gross_cents: 2990,
    cumulative_refunded_gross_cents: 2990,
    amount_cents: 567,
    currency_code: 'USD',
    status: 'applied',
    created_at: '2026-07-10T10:00:00.000Z',
    ...overrides,
  };
}

function payoutItem(overrides: Partial<PartnerPayoutItemDoc> = {}): PartnerPayoutItemDoc {
  return {
    _id: 'ppitem:payout_1:pcomm:txn_1',
    entity: 'partner_payout_item',
    payout_item_id: 'ppitem:payout_1:pcomm:txn_1',
    payout_id: 'payout_1',
    commission_id: 'pcomm:txn_1',
    amount_cents: 5471,
    currency_code: 'USD',
    status: 'paid',
    created_at: '2026-07-05T10:00:00.000Z',
    ...overrides,
  };
}

describe('commission hold release', () => {
  it('releases a known-fee commission only after its available_at time', () => {
    const due = commission({ available_at: '2026-07-15T12:00:00.000Z' });
    expect(isCommissionReleasable(due, NOW)).toBe(true);
    expect(buildPartnerCommissionReleaseUpdate(due, NOW)).toEqual({
      status: 'available',
      updated_at: NOW.toISOString(),
    });

    expect(
      isCommissionReleasable(commission({ available_at: '2026-07-15T12:00:00.001Z' }), NOW)
    ).toBe(false);
  });

  it('never releases fee-pending, reversed, or zero-commission rows', () => {
    expect(isCommissionReleasable(commission({ fee_status: 'fee_pending' }), NOW)).toBe(false);
    expect(isCommissionReleasable(commission({ status: 'reversed' }), NOW)).toBe(false);
    expect(isCommissionReleasable(commission({ commission_cents: 0 }), NOW)).toBe(false);
    expect(buildPartnerCommissionReleaseUpdate(commission({ fee_status: 'fee_pending' }), NOW)).toBeNull();
  });

  it('still releases the unrefunded remainder of a partially reversed commission', () => {
    const partial = commission({ reversed_commission_cents: 567 });
    expect(isCommissionReleasable(partial, NOW)).toBe(true);
    expect(buildPartnerCommissionReleaseUpdate(partial, NOW)?.status).toBe('available');
  });
});

describe('refund and chargeback reversals', () => {
  it('reverses a partial refund proportionally without editing the snapshot', () => {
    const update = buildPartnerCommissionReversalUpdate({
      commission: commission({ status: 'available' }),
      adjustmentId: 'adj_1',
      action: 'refund',
      cumulativeRefundedGrossCents: 2990,
      currentReversedCents: 0,
      now: NOW,
    });
    expect(update).toEqual({
      reversed_commission_cents: 547,
      reversed_gross_cents: 2990,
      status: 'available',
      reversed_at: NOW.toISOString(),
      reversed_by: 'paddle_adjustment:adj_1',
      reversal_reason: 'refund',
      updated_at: NOW.toISOString(),
    });
    expect(commission().gross_cents).toBe(29900);
    expect(commission().commission_cents).toBe(5471);
  });

  it('marks a fully refunded commission reversed and caps the reversal', () => {
    const full = buildPartnerCommissionReversalUpdate({
      commission: commission(),
      adjustmentId: 'adj_1',
      action: 'chargeback',
      cumulativeRefundedGrossCents: 999999,
      currentReversedCents: 0,
      now: NOW,
    });
    expect(full).toMatchObject({
      reversed_commission_cents: 5471,
      reversed_gross_cents: 29900,
      status: 'reversed',
      reversal_reason: 'chargeback',
    });

    expect(
      buildPartnerCommissionReversalUpdate({
        commission: commission({ status: 'reversed', reversed_commission_cents: 5471 }),
        adjustmentId: 'adj_1',
        action: 'refund',
        cumulativeRefundedGrossCents: 29900,
        currentReversedCents: 5471,
        now: NOW,
      })
    ).toBeNull();
  });

  it('marks a fee-pending commission reversed when the whole gross is refunded', () => {
    const update = buildPartnerCommissionReversalUpdate({
      commission: commission({ fee_status: 'fee_pending', commission_cents: null }),
      adjustmentId: 'adj_2',
      action: 'refund',
      cumulativeRefundedGrossCents: 29900,
      currentReversedCents: 0,
      now: NOW,
    });
    expect(update).toMatchObject({
      reversed_commission_cents: 0,
      reversed_gross_cents: 29900,
      status: 'reversed',
    });
  });

  it('keeps a partial refund out of a fee_pending commission when the fee finally arrives', () => {
    const correction = buildPartnerCommissionFeeCorrection({
      commission: commission({
        fee_status: 'fee_pending',
        commission_cents: null,
        eligible_cents: null,
        reversed_gross_cents: 2990,
      }),
      grossCents: 29900,
      taxCents: 1545,
      paddleFeeCents: 1000,
      now: NOW,
    });
    expect(correction).toMatchObject({
      commission_cents: 5471,
      reversed_commission_cents: 547,
      status: 'pending',
      fee_status: 'known',
    });
  });

  it('builds one deterministic ledger row per Paddle adjustment', () => {
    const record = buildPartnerCommissionReversalRecord({
      commission: commission(),
      adjustmentId: 'adj_1',
      action: 'refund',
      refundedGrossCents: 2990,
      cumulativeRefundedGrossCents: 2990,
      amountCents: 567,
      now: NOW,
    });
    expect(record._id).toBe('preversal:adj_1');
    expect(record.reversal_id).toBe(commissionReversalIdFor('adj_1'));
    expect(record).toMatchObject({
      entity: 'partner_commission_reversal',
      commission_id: 'pcomm:txn_1',
      amount_cents: 567,
      status: 'applied',
    });
  });

  it('reads approved refund/chargeback events and their nested totals', () => {
    expect(readPaddleAdjustmentAction(' REFUND ')).toBe('refund');
    expect(readPaddleAdjustmentAction('chargeback')).toBe('chargeback');
    expect(readPaddleAdjustmentAction('credit')).toBeNull();
    expect(isApprovedPaddleAdjustment('approved')).toBe(true);
    expect(isApprovedPaddleAdjustment('pending_approval')).toBe(false);
    expect(readPaddleAdjustmentGrossCents({ details: { totals: { total: '29.90' } } })).toBe(2990);
    expect(readPaddleAdjustmentGrossCents({ totals: { total: 29.9 } })).toBe(2990);
    expect(readPaddleAdjustmentGrossCents({ totals: { total: '-29.90' } })).toBe(2990);
    expect(readPaddleAdjustmentGrossCents({ totals: { total: '0' } })).toBeNull();
    expect(readPaddleAdjustmentGrossCents({ totals: { total: 'bad' } })).toBeNull();
  });
});

describe('negative carry-forward', () => {
  it('derives negative carry when a paid commission is later refunded', () => {
    const balances = summarizePartnerCommissionLedger({
      commissions: [
        commission({
          status: 'reversed',
          reversed_commission_cents: 5471,
        }),
      ],
      reversals: [reversal({ amount_cents: 5471, refunded_gross_cents: 29900 })],
      payoutItems: [payoutItem()],
    });
    expect(balances).toMatchObject({
      pendingCents: 0,
      availableCents: 0,
      paidCents: 5471,
      reversedCents: 5471,
      negativeCarryCents: 5471,
      payableCents: 0,
      currencyCode: 'USD',
    });
  });

  it('offsets future available commissions against the carry-forward', () => {
    const future = commission({
      _id: 'pcomm:txn_2',
      commission_id: 'pcomm:txn_2',
      transaction_id: 'txn_2',
      status: 'available',
      commission_cents: 12000,
      reversed_commission_cents: 0,
    });
    const balances = summarizePartnerCommissionLedger({
      commissions: [
        commission({ status: 'reversed', reversed_commission_cents: 5471 }),
        future,
      ],
      reversals: [reversal({ amount_cents: 5471, refunded_gross_cents: 29900 })],
      payoutItems: [payoutItem()],
    });
    expect(balances.availableCents).toBe(12000);
    expect(balances.negativeCarryCents).toBe(5471);
    expect(balances.payableCents).toBe(6529);
  });

  it('nets a partial reversal and keeps the remaining commission available', () => {
    const balances = summarizePartnerCommissionLedger({
      commissions: [commission({ status: 'available', reversed_commission_cents: 547 })],
      reversals: [reversal({ amount_cents: 547 })],
    });
    expect(balances).toMatchObject({
      availableCents: 4924,
      reversedCents: 547,
      negativeCarryCents: 0,
      payableCents: 4924,
    });
  });

  it('shows net balances on the partner dashboard after a partial refund', () => {
    const summary = summarizePartnerCommissions([
      commission({ status: 'available', reversed_commission_cents: 2500 }),
      commission({
        _id: 'pcomm:txn_2',
        commission_id: 'pcomm:txn_2',
        transaction_id: 'txn_2',
        status: 'pending',
        commission_cents: 1000,
        reversed_commission_cents: 0,
      }),
    ]);
    expect(summary.availableCents).toBe(2971);
    expect(summary.pendingCents).toBe(1000);
    expect(summary.reversedCents).toBe(2500);
  });
});
