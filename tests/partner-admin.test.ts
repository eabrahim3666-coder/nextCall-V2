import { describe, expect, it } from 'vitest';

import {
  buildAdminCommissionRow,
  matchesAdminCommissionFilters,
  summarizeAdminCommissionRows,
} from '../lib/partner/admin-commissions';
import {
  buildAdminCommissionCsv,
  buildAdminPartnerCsv,
  buildAdminPartnerDirectoryRow,
  formatAdminMinPayoutInput,
  formatAdminRatePercent,
  normalizeAdminSearch,
  parseAdminMinPayoutCents,
  parseAdminRatePercentBps,
  summarizeAdminPartnerRows,
  validateAdminPartnerSettings,
} from '../lib/partner/admin-ops';
import { payoutReferenceFor } from '../lib/partner/payouts';
import type {
  PartnerCommissionDoc,
  PartnerDoc,
  PartnerPayoutDoc,
  PartnerPayoutItemDoc,
  PartnerSettingsDoc,
} from '../lib/partner/types';

function partner(overrides: Partial<PartnerDoc> = {}): PartnerDoc {
  return {
    _id: 'partner:1',
    partner_id: 'partner:1',
    clerk_user_id: 'user_1',
    type: 'affiliate',
    business_name: 'Acme Studio',
    email: 'owner@example.com',
    country: 'Bangladesh',
    status: 'approved',
    code: 'nextcall-acme',
    payout_provider: 'payoneer_manual',
    payout_email: 'payout@example.com',
    payout_destination_masked: 'p***@example.com',
    payout_method_verified_at: '2026-07-01T10:00:00.000Z',
    tax_form_type: 'W-8BEN',
    tax_form_status: 'verified',
    terms_version: '2026-07-01',
    terms_accepted_at: '2026-07-02T10:00:00.000Z',
    rate_bps: 2000,
    attribution_model: 'first_touch',
    attribution_window_days: 90,
    hold_days: 30,
    min_payout_cents: 5000,
    commission_policy_version: 'v1',
    approved_at: '2026-07-03T10:00:00.000Z',
    created_at: '2026-07-02T10:00:00.000Z',
    updated_at: '2026-07-03T10:00:00.000Z',
    ...overrides,
  };
}

function commission(overrides: Partial<PartnerCommissionDoc> = {}): PartnerCommissionDoc {
  return {
    _id: 'pcomm:txn_1',
    entity: 'partner_commission',
    commission_id: 'pcomm:txn_1',
    partner_id: 'partner:1',
    business_id: 'business_1',
    transaction_id: 'txn_1',
    subscription_id: 'sub_1',
    kind: 'subscription',
    gross_cents: 10000,
    tax_cents: 500,
    paddle_fee_cents: 100,
    eligible_cents: 9400,
    rate_bps: 2000,
    commission_cents: 1880,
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
    amount_cents: 1500,
    currency_code: 'USD',
    provider: 'payoneer_manual',
    status: 'paid',
    destination_masked: 'p***@example.com',
    requested_at: '2026-07-05T10:00:00.000Z',
    paid_at: '2026-07-07T10:00:00.000Z',
    reference: 'PAYONEER-123',
    idempotency_key: 'payout:1',
    ...overrides,
  };
}

function payoutItem(overrides: Partial<PartnerPayoutItemDoc> = {}): PartnerPayoutItemDoc {
  return {
    _id: 'ppitem:1',
    payout_item_id: 'ppitem:1',
    payout_id: 'ppayout:1',
    commission_id: 'pcomm:txn_1',
    amount_cents: 1000,
    currency_code: 'USD',
    status: 'allocated',
    created_at: '2026-07-05T10:00:00.000Z',
    ...overrides,
  };
}

const currentSettings: Pick<PartnerSettingsDoc, 'base_rate_bps' | 'min_payout_cents'> = {
  base_rate_bps: 2000,
  min_payout_cents: 5000,
};

describe('admin partner directory rows', () => {
  it('derives a masked payout state and available/reserved/payable totals', () => {
    const row = buildAdminPartnerDirectoryRow({
      partner: partner({ payout_destination_masked: '' }),
      commissions: [commission()],
      payoutItems: [
        payoutItem({ status: 'allocated', amount_cents: 1000 }),
        payoutItem({ _id: 'ppitem:2', payout_item_id: 'ppitem:2', status: 'paid', amount_cents: 500 }),
      ],
      financialsAvailable: true,
    });

    expect(row.payoutMethodState).toBe('verified');
    expect(row.payoutDestinationMasked).toBe('p***@example.com');
    expect(row.netCommissionCents).toBe(1880);
    expect(row.availableCents).toBe(1880);
    expect(row.reservedCents).toBe(1000);
    expect(row.paidCents).toBe(500);
    expect(row.payableCents).toBe(380);
    expect(row.commissionCount).toBe(1);
  });

  it('marks a blank payout email missing even when a stale verification timestamp exists', () => {
    const row = buildAdminPartnerDirectoryRow({
      partner: partner({ payout_email: '', payout_destination_masked: undefined }),
      commissions: [],
      payoutItems: [],
      financialsAvailable: true,
    });

    expect(row.payoutMethodState).toBe('missing');
    expect(row.payoutDestinationMasked).toBe('—');
  });

  it('keeps fee-pending commissions out of the net total', () => {
    const row = buildAdminPartnerDirectoryRow({
      partner: partner(),
      commissions: [
        commission(),
        commission({
          _id: 'pcomm:txn_pending',
          commission_id: 'pcomm:txn_pending',
          transaction_id: 'txn_pending',
          fee_status: 'fee_pending',
          commission_cents: null,
          paddle_fee_cents: null,
          eligible_cents: null,
          status: 'pending',
        }),
      ],
      payoutItems: [],
      financialsAvailable: true,
    });

    expect(row.commissionCount).toBe(2);
    expect(row.netCommissionCents).toBe(1880);
    expect(row.pendingCents).toBe(0);
  });

  it('does not present optimistic financial totals when item scans fail', () => {
    const row = buildAdminPartnerDirectoryRow({
      partner: partner(),
      commissions: [commission()],
      payoutItems: [payoutItem()],
      financialsAvailable: false,
    });

    expect(row.financialsAvailable).toBe(false);
    expect(row.availableCents).toBe(0);
    expect(row.reservedCents).toBe(0);
    expect(row.payableCents).toBe(0);
  });
});

describe('admin partner summaries and search', () => {
  it('counts statuses and totals across directory rows', () => {
    const approved = buildAdminPartnerDirectoryRow({
      partner: partner({ payout_email: 'payout@example.com' }),
      commissions: [commission()],
      payoutItems: [],
      financialsAvailable: true,
    });
    const rejected = buildAdminPartnerDirectoryRow({
      partner: partner({
        _id: 'partner:2',
        partner_id: 'partner:2',
        status: 'rejected',
        payout_email: '',
      }),
      commissions: [],
      payoutItems: [],
      financialsAvailable: true,
    });

    const stats = summarizeAdminPartnerRows([approved, rejected]);
    expect(stats).toMatchObject({
      total: 2,
      approved: 1,
      rejected: 1,
      payableCents: 1880,
      currencyCode: 'USD',
      mixedCurrency: false,
    });
  });

  it('normalizes search and matches case-insensitively', () => {
    expect(normalizeAdminSearch('  ACME   Studio  ')).toBe('acme studio');
    expect(normalizeAdminSearch('x'.repeat(150))).toHaveLength(100);
  });
});

describe('admin settings validation', () => {
  it('parses percentages and dollar amounts and reports changed fields', () => {
    const result = validateAdminPartnerSettings({
      baseRatePercent: '25.50',
      minPayoutAmount: '75.50',
      reason: '  raise the future default  ',
      current: currentSettings,
    });

    expect(result).toEqual({
      ok: true,
      baseRateBps: 2550,
      minPayoutCents: 7550,
      changed: ['base_rate_bps', 'min_payout_cents'],
      reason: 'raise the future default',
    });
    expect(formatAdminRatePercent(2550)).toBe('25.5');
    expect(formatAdminMinPayoutInput(7550)).toBe('75.50');
  });

  it('returns no changed fields when values are unchanged', () => {
    const result = validateAdminPartnerSettings({
      baseRatePercent: '20',
      minPayoutAmount: '50.00',
      reason: 'no-op review',
      current: currentSettings,
    });

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.changed).toEqual([]);
  });

  it('rejects malformed rates, amounts below the $50 floor, and missing reasons', () => {
    expect(parseAdminRatePercentBps('20.999')).toMatchObject({ ok: false });
    expect(parseAdminRatePercentBps('101')).toMatchObject({ ok: false });
    expect(parseAdminMinPayoutCents('49.99')).toMatchObject({ ok: false });

    const result = validateAdminPartnerSettings({
      baseRatePercent: '20',
      minPayoutAmount: '50',
      reason: 'x',
      current: currentSettings,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.reason).toBeTruthy();
  });
});

describe('admin commission rows', () => {
  it('links allocated and paid payout items to their payout status', () => {
    const row = buildAdminCommissionRow({
      commission: commission(),
      partner: partner(),
      businessName: 'Referred Co',
      items: [
        payoutItem({ status: 'allocated', amount_cents: 1000 }),
        payoutItem({ _id: 'ppitem:2', payout_item_id: 'ppitem:2', status: 'paid', amount_cents: 500 }),
      ],
      payouts: [payout()],
    });

    expect(row.statusLabel).toBe('Available');
    expect(row.businessName).toBe('Referred Co');
    expect(row.netCommissionCents).toBe(1880);
    expect(row.allocatedCents).toBe(1000);
    expect(row.paidCents).toBe(500);
    expect(row.unallocatedCents).toBe(380);
    expect(row.payoutLinks).toHaveLength(2);
    expect(row.payoutLinks[0]).toMatchObject({
      status: 'paid',
      itemStatus: 'allocated',
      payoneerReference: 'PAYONEER-123',
    });
    expect(row.payoutLinks[0].reference).toBe(payoutReferenceFor('ppayout:1'));
  });

  it('keeps a fee-pending row unknown instead of showing a zero commission', () => {
    const row = buildAdminCommissionRow({
      commission: commission({
        fee_status: 'fee_pending',
        commission_cents: null,
        paddle_fee_cents: null,
        eligible_cents: null,
        status: 'pending',
      }),
      partner: partner(),
      businessName: null,
    });

    expect(row.feeStatus).toBe('fee_pending');
    expect(row.commissionCents).toBeNull();
    expect(row.netCommissionCents).toBeNull();
    expect(row.unallocatedCents).toBe(0);
    expect(row.businessName).toBe('Referred business');
  });

  it('filters by status, fee state, partner, and payout reference', () => {
    const row = buildAdminCommissionRow({
      commission: commission(),
      partner: partner(),
      businessName: 'Referred Co',
      items: [payoutItem()],
      payouts: [payout()],
    });

    expect(matchesAdminCommissionFilters(row, { q: '', partnerId: 'partner:1' })).toBe(true);
    expect(matchesAdminCommissionFilters(row, { q: '', partnerId: 'partner:2' })).toBe(false);
    expect(matchesAdminCommissionFilters(row, { q: '', status: 'pending' })).toBe(false);
    expect(matchesAdminCommissionFilters(row, { q: 'txn_1' })).toBe(true);
    expect(matchesAdminCommissionFilters(row, { q: row.payoutLinks[0].reference.slice(0, 6) })).toBe(true);
  });

  it('summarizes fee-pending, status, and money totals', () => {
    const known = buildAdminCommissionRow({
      commission: commission(),
      partner: partner(),
      items: [payoutItem({ status: 'allocated', amount_cents: 1000 })],
      payouts: [payout()],
    });
    const pending = buildAdminCommissionRow({
      commission: commission({
        _id: 'pcomm:txn_2',
        commission_id: 'pcomm:txn_2',
        transaction_id: 'txn_2',
        fee_status: 'fee_pending',
        commission_cents: null,
        paddle_fee_cents: null,
        eligible_cents: null,
        status: 'pending',
      }),
      partner: partner(),
    });

    expect(summarizeAdminCommissionRows([known, pending])).toMatchObject({
      totalCount: 2,
      feePendingCount: 1,
      pendingCount: 1,
      availableCount: 1,
      netCommissionCents: 1880,
      reservedCents: 1000,
      currencyCode: 'USD',
      mixedCurrency: false,
    });
  });
});

describe('admin CSV exports', () => {
  it('writes a BOM, CRLF lines, masked destinations, and formula-safe cells', () => {
    const row = buildAdminPartnerDirectoryRow({
      partner: partner({ business_name: '=HYPERLINK("bad")' }),
      commissions: [commission()],
      payoutItems: [],
      financialsAvailable: true,
    });
    const csv = buildAdminPartnerCsv([row]);

    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('\r\n');
    expect(csv).toContain('payout_destination_masked');
    expect(csv).not.toContain('payout@example.com');
    expect(csv).toContain('"\'=HYPERLINK');
    expect(csv).toContain('p***@example.com');
  });

  it('exports internal commission figures and payout references without customer data', () => {
    const row = buildAdminCommissionRow({
      commission: commission(),
      partner: partner(),
      businessName: 'Referred Co',
      items: [payoutItem()],
      payouts: [payout()],
    });
    const csv = buildAdminCommissionCsv([row]);

    expect(csv).toContain('paddle_fee_cents');
    expect(csv).toContain('PAYONEER-123');
    expect(csv).toContain(payoutReferenceFor('ppayout:1'));
    expect(csv).not.toContain('owner@example.com');
    expect(csv).not.toContain('payout@example.com');
  });
});
