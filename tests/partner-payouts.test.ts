import { describe, expect, it } from 'vitest';

import { payoutGuardIdFor, payoutItemIdFor } from '../lib/partner/ids';
import {
  allocatePartnerPayout,
  buildPartnerPayoutDisplayRows,
  canTransitionPartnerPayout,
  isOpenPartnerPayoutStatus,
  parsePartnerPayoutAmount,
  payoutReferenceFor,
  payoutTimelineDates,
  selectOpenPartnerPayout,
  summarizePartnerPayoutBalance,
  validatePartnerPayoutAction,
  validatePartnerPayoutAllocationSet,
  validatePartnerPayoutRequest,
} from '../lib/partner/payouts';
import type {
  PartnerCommissionDoc,
  PartnerPayoutDoc,
  PartnerPayoutItemDoc,
} from '../lib/partner/types';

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
    status: 'available',
    earned_at: '2026-06-01T10:00:00.000Z',
    available_at: '2026-07-01T10:00:00.000Z',
    reversed_commission_cents: 0,
    reversed_gross_cents: 0,
    ...overrides,
  };
}

function payout(overrides: Partial<PartnerPayoutDoc> = {}): PartnerPayoutDoc {
  return {
    _id: 'ppayout:1',
    payout_id: 'ppayout:1',
    partner_id: 'partner:1',
    amount_cents: 8000,
    currency_code: 'USD',
    provider: 'payoneer_manual',
    status: 'requested',
    destination_masked: 'p***@example.com',
    requested_at: '2026-07-05T10:00:00.000Z',
    idempotency_key: 'payout:1',
    ...overrides,
  };
}

function payoutItem(overrides: Partial<PartnerPayoutItemDoc> = {}): PartnerPayoutItemDoc {
  return {
    _id: 'ppitem:ppayout:1:pcomm:txn_1',
    payout_item_id: 'ppitem:ppayout:1:pcomm:txn_1',
    payout_id: 'ppayout:1',
    commission_id: 'pcomm:txn_1',
    amount_cents: 1980,
    currency_code: 'USD',
    status: 'allocated',
    created_at: '2026-07-05T10:00:00.000Z',
    ...overrides,
  };
}

describe('partner payout balance', () => {
  it('reserves allocated and paid money before computing payable', () => {
    const balance = summarizePartnerPayoutBalance(
      [commission({ commission_id: 'pcomm:txn_1', commission_cents: 10000 })],
      [
        payoutItem({ amount_cents: 3000, status: 'allocated' }),
        payoutItem({ amount_cents: 2000, status: 'paid' }),
      ]
    );

    expect(balance).toMatchObject({
      availableCommissionCents: 10000,
      reservedCents: 3000,
      paidCents: 2000,
      negativeCarryCents: 0,
      payableCents: 5000,
      currencyCode: 'USD',
      mixedCurrency: false,
    });
  });

  it('carries a paid reversal against future available commission', () => {
    const balance = summarizePartnerPayoutBalance(
      [
        commission({
          commission_id: 'pcomm:reversed',
          status: 'reversed',
          commission_cents: 1000,
          reversed_commission_cents: 1000,
        }),
        commission({ commission_id: 'pcomm:available', commission_cents: 800 }),
      ],
      [payoutItem({ commission_id: 'pcomm:reversed', amount_cents: 500, status: 'paid' })]
    );

    expect(balance).toMatchObject({
      availableCommissionCents: 800,
      negativeCarryCents: 500,
      payableCents: 300,
    });
  });

  it('never treats a fee-pending commission as payable', () => {
    const balance = summarizePartnerPayoutBalance([
      commission({
        status: 'pending',
        fee_status: 'fee_pending',
        commission_cents: null,
        eligible_cents: null,
        paddle_fee_cents: null,
      }),
    ]);

    expect(balance.payableCents).toBe(0);
  });
});

describe('partner payout amount input', () => {
  it('parses dollars and commas to integer cents', () => {
    expect(parsePartnerPayoutAmount('$1,000.25')).toEqual({ ok: true, amountCents: 100025 });
    expect(parsePartnerPayoutAmount('80')).toEqual({ ok: true, amountCents: 8000 });
    expect(parsePartnerPayoutAmount(1.5)).toEqual({ ok: true, amountCents: 150 });
  });

  it('rejects empty, negative, fractional-cent, and zero amounts', () => {
    for (const value of ['', '   ', '-10', '10.001', '0', 'abc', null]) {
      expect(parsePartnerPayoutAmount(value).ok).toBe(false);
    }
  });
});

describe('partner payout request validation', () => {
  const base = {
    partnerStatus: 'approved' as const,
    payoutEmail: 'partner@example.com',
    payoutMethodVerifiedAt: '2026-07-01T10:00:00.000Z',
    amountCents: 8000,
    payableCents: 10000,
    minPayoutCents: 5000,
    hasOpenPayout: false,
    mixedCurrency: false,
    currencyCode: 'USD',
  };

  it('accepts a verified request within the payable balance', () => {
    expect(validatePartnerPayoutRequest(base)).toEqual({ ok: true });
  });

  it('blocks unapproved partners, unverified destinations, and duplicate open requests', () => {
    expect(validatePartnerPayoutRequest({ ...base, partnerStatus: 'suspended' }).ok).toBe(false);
    expect(validatePartnerPayoutRequest({ ...base, payoutMethodVerifiedAt: null }).ok).toBe(false);
    expect(validatePartnerPayoutRequest({ ...base, hasOpenPayout: true }).ok).toBe(false);
  });

  it('enforces the $50 minimum on both balance and request', () => {
    expect(validatePartnerPayoutRequest({ ...base, payableCents: 4900, amountCents: 4900 }).ok).toBe(false);
    expect(validatePartnerPayoutRequest({ ...base, amountCents: 4900 }).ok).toBe(false);
  });

  it('blocks over-requests and mixed currencies', () => {
    expect(validatePartnerPayoutRequest({ ...base, amountCents: 10001 }).ok).toBe(false);
    expect(validatePartnerPayoutRequest({ ...base, mixedCurrency: true }).ok).toBe(false);
  });
});

describe('partner payout allocation', () => {
  const now = new Date('2026-07-10T10:00:00.000Z');

  it('allocates oldest available commissions first and allows a partial item', () => {
    const result = allocatePartnerPayout({
      commissions: [
        commission({
          commission_id: 'pcomm:new',
          commission_cents: 4000,
          available_at: '2026-07-02T10:00:00.000Z',
        }),
        commission({
          commission_id: 'pcomm:old',
          commission_cents: 6000,
          available_at: '2026-07-01T10:00:00.000Z',
        }),
      ],
      payoutItems: [],
      amountCents: 8000,
      now,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.allocations).toEqual([
      expect.objectContaining({ commissionId: 'pcomm:old', amountCents: 6000 }),
      expect.objectContaining({ commissionId: 'pcomm:new', amountCents: 2000 }),
    ]);
  });

  it('subtracts existing allocated and paid items from each commission', () => {
    const result = allocatePartnerPayout({
      commissions: [
        commission({
          commission_id: 'pcomm:old',
          commission_cents: 6000,
          available_at: '2026-07-01T10:00:00.000Z',
        }),
        commission({
          commission_id: 'pcomm:new',
          commission_cents: 4000,
          available_at: '2026-07-02T10:00:00.000Z',
        }),
      ],
      payoutItems: [
        payoutItem({ commission_id: 'pcomm:old', amount_cents: 1000, status: 'allocated' }),
        payoutItem({ commission_id: 'pcomm:new', amount_cents: 500, status: 'paid' }),
      ],
      amountCents: 4500,
      now,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.allocations[0]).toMatchObject({ commissionId: 'pcomm:old', amountCents: 4500 });
    expect(result.allocations).toHaveLength(1);
  });

  it('skips pending, fee-pending, future, reversed, and fully held commissions', () => {
    const result = allocatePartnerPayout({
      commissions: [
        commission({ commission_id: 'pcomm:pending', status: 'pending' }),
        commission({ commission_id: 'pcomm:fee', fee_status: 'fee_pending' }),
        commission({ commission_id: 'pcomm:future', available_at: '2026-08-01T10:00:00.000Z' }),
        commission({ commission_id: 'pcomm:reversed', status: 'reversed' }),
        commission({ commission_id: 'pcomm:held', commission_cents: 1000 }),
        commission({ commission_id: 'pcomm:ok', commission_cents: 5000 }),
      ],
      payoutItems: [payoutItem({ commission_id: 'pcomm:held', amount_cents: 1000, status: 'allocated' })],
      amountCents: 5000,
      now,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.allocations.map((allocation) => allocation.commissionId)).toEqual(['pcomm:ok']);
  });

  it('fails closed on mixed currency and insufficient balances', () => {
    const mixed = allocatePartnerPayout({
      commissions: [
        commission({ commission_id: 'pcomm:usd' }),
        commission({ commission_id: 'pcomm:eur', currency_code: 'EUR' }),
      ],
      payoutItems: [],
      amountCents: 5000,
      now,
    });
    expect(mixed).toMatchObject({ ok: false, code: 'mixed_currency' });

    const short = allocatePartnerPayout({
      commissions: [commission({ commission_id: 'pcomm:small', commission_cents: 1000 })],
      payoutItems: [],
      amountCents: 5000,
      now,
    });
    expect(short).toMatchObject({ ok: false, code: 'insufficient_balance' });
  });
});

describe('partner payout allocation integrity', () => {
  it('accepts a matching allocation set and rejects a changed commission', () => {
    const valid = validatePartnerPayoutAllocationSet({
      payout: payout({ amount_cents: 1980 }),
      items: [payoutItem({ amount_cents: 1980 })],
      commissions: [commission()],
    });
    expect(valid).toEqual({ ok: true });

    const changed = validatePartnerPayoutAllocationSet({
      payout: payout({ amount_cents: 1980 }),
      items: [payoutItem({ amount_cents: 1980 })],
      commissions: [commission({ reversed_commission_cents: 500 })],
    });
    expect(changed.ok).toBe(false);
  });
});

describe('partner payout admin workflow', () => {
  it('allows only documented status transitions', () => {
    expect(canTransitionPartnerPayout('requested', 'approved')).toBe(true);
    expect(canTransitionPartnerPayout('approved', 'processing')).toBe(true);
    expect(canTransitionPartnerPayout('processing', 'paid')).toBe(true);
    expect(canTransitionPartnerPayout('requested', 'paid')).toBe(false);
    expect(canTransitionPartnerPayout('paid', 'rejected')).toBe(false);
    expect(canTransitionPartnerPayout('processing', 'failed')).toBe(true);
  });

  it('requires a reason for every transition and a Payoneer reference for paid', () => {
    const approve = validatePartnerPayoutAction({
      action: 'approve',
      status: 'requested',
      reason: 'Verified the request against the ledger.',
    });
    expect(approve).toMatchObject({ ok: true, targetStatus: 'approved' });

    expect(
      validatePartnerPayoutAction({ action: 'approve', status: 'requested', reason: 'no' }).ok
    ).toBe(false);
    expect(
      validatePartnerPayoutAction({
        action: 'paid',
        status: 'processing',
        reason: 'Payoneer payment settled.',
        reference: '',
      }).ok
    ).toBe(false);
    expect(
      validatePartnerPayoutAction({
        action: 'paid',
        status: 'processing',
        reason: 'Payoneer payment settled.',
        reference: 'PAY-12345',
      })
    ).toMatchObject({ ok: true, targetStatus: 'paid', reference: 'PAY-12345' });
  });
});

describe('partner payout display rows', () => {
  it('builds a deterministic reference and a partner-safe row without internal notes', () => {
    const rows = buildPartnerPayoutDisplayRows(
      [payout({ notes: 'internal bank detail must not leak' })],
      [payoutItem()]
    );
    expect(rows[0]).toMatchObject({
      payoutId: 'ppayout:1',
      reference: 'NC-1',
      amountCents: 8000,
      status: 'requested',
      destinationMasked: 'p***@example.com',
      itemCount: 1,
      allocatedCents: 1980,
    });
    expect(JSON.stringify(rows[0])).not.toContain('tax_cents');
    expect(JSON.stringify(rows[0])).not.toContain('paddle_fee_cents');
    expect(JSON.stringify(rows[0])).not.toContain('payout_email');
    expect(JSON.stringify(rows[0])).not.toContain('internal bank detail');
    expect(payoutReferenceFor('ppayout:abc-def')).toBe('NC-ABCDEF');
  });

  it('derives stable deterministic lock and allocation IDs', () => {
    expect(payoutGuardIdFor(' partner:1 ')).toBe('ppayoutguard:partner:1');
    expect(payoutItemIdFor(' ppayout:1 ', ' pcomm:txn_1 ')).toBe(
      'ppitem:ppayout:1:pcomm:txn_1'
    );
    expect(() => payoutGuardIdFor('   ')).toThrow('Partner id is required');
    expect(() => payoutItemIdFor('', 'pcomm:txn_1')).toThrow(
      'Payout id and commission id are required'
    );
  });

  it('selects the single open request and renders only present timeline dates', () => {
    const rows = buildPartnerPayoutDisplayRows([
      payout({
        payout_id: 'ppayout:paid',
        _id: 'ppayout:paid',
        status: 'paid',
        requested_at: '2026-06-01T10:00:00.000Z',
      }),
      payout({
        payout_id: 'ppayout:open',
        _id: 'ppayout:open',
        status: 'approved',
        requested_at: '2026-07-01T10:00:00.000Z',
        approved_at: '2026-07-02T10:00:00.000Z',
      }),
    ]);
    expect(isOpenPartnerPayoutStatus('requested')).toBe(true);
    expect(isOpenPartnerPayoutStatus('rejected')).toBe(false);
    expect(selectOpenPartnerPayout(rows)?.payoutId).toBe('ppayout:open');
    expect(payoutTimelineDates(rows[0]).map((entry) => entry.label)).toEqual([
      'Requested',
      'Approved',
    ]);
  });
});
