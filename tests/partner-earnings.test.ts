import { describe, expect, it } from 'vitest';

import {
  buildPartnerEarningsCsv,
  buildPartnerLedgerRows,
  buildPartnerStatements,
  partnerLedgerStatusLabel,
  partnerStatementPeriod,
  partnerStatementPeriodLabel,
  summarizePartnerEarnings,
} from '../lib/partner/earnings';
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
    status: 'pending',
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
    amount_cents: 5000,
    currency_code: 'USD',
    provider: 'payoneer_manual',
    status: 'paid',
    destination_masked: 'p***@example.com',
    requested_at: '2026-07-01T10:00:00.000Z',
    paid_at: '2026-07-02T10:00:00.000Z',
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
    status: 'paid',
    created_at: '2026-07-02T10:00:00.000Z',
    ...overrides,
  };
}

describe('partner earnings ledger', () => {
  it('derives UTC statement periods and rejects malformed dates', () => {
    expect(partnerStatementPeriod('2026-06-30T23:59:59.999Z')).toBe('2026-06');
    expect(partnerStatementPeriod('2026-07-01T00:00:00.000Z')).toBe('2026-07');
    expect(partnerStatementPeriod('not-a-date')).toBeNull();
    expect(partnerStatementPeriod(null)).toBeNull();
    expect(partnerStatementPeriodLabel('2026-06')).toBe('June 2026');
    expect(partnerStatementPeriodLabel('nope')).toBe('nope');
  });

  it('builds partner-safe rows with net commission after partial reversals', () => {
    const rows = buildPartnerLedgerRows(
      [
        commission({
          reversed_commission_cents: 198,
          reversed_gross_cents: 1000,
          status: 'available',
        }),
      ],
      new Map([['user_1', 'Bright Dental']])
    );

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      commissionId: 'pcomm:txn_1',
      businessName: 'Bright Dental',
      status: 'available',
      feeStatus: 'known',
      grossCents: 10000,
      eligibleCents: 9900,
      netCommissionCents: 1782,
      reversedCents: 198,
      period: '2026-06',
    });
    expect(rows[0]).not.toHaveProperty('taxCents');
    expect(rows[0]).not.toHaveProperty('paddleFeeCents');
  });

  it('does not invent commission while the Paddle fee is pending', () => {
    const [row] = buildPartnerLedgerRows([
      commission({
        fee_status: 'fee_pending',
        paddle_fee_cents: null,
        eligible_cents: null,
        commission_cents: null,
      }),
    ]);

    expect(row).toMatchObject({
      grossCents: 10000,
      eligibleCents: null,
      netCommissionCents: null,
      status: 'pending',
      feeStatus: 'fee_pending',
    });
    expect(partnerLedgerStatusLabel(row)).toBe('Fee pending');
  });

  it('sorts the newest commissions first and falls back to a private business label', () => {
    const rows = buildPartnerLedgerRows([
      commission({
        _id: 'pcomm:txn_old',
        commission_id: 'pcomm:txn_old',
        earned_at: '2026-05-01T10:00:00.000Z',
      }),
      commission({
        _id: 'pcomm:txn_new',
        commission_id: 'pcomm:txn_new',
        earned_at: '2026-06-01T10:00:00.000Z',
      }),
    ]);

    expect(rows.map((row) => row.commissionId)).toEqual(['pcomm:txn_new', 'pcomm:txn_old']);
    expect(rows[0].businessName).toBe('Referred business');
  });

  it('summarizes pending, available, reversed, paid, and lifetime customer payments', () => {
    const rows = buildPartnerLedgerRows([
      commission({
        _id: 'pcomm:pending',
        commission_id: 'pcomm:pending',
        gross_cents: 10000,
        commission_cents: 1980,
        earned_at: '2026-06-01T10:00:00.000Z',
      }),
      commission({
        _id: 'pcomm:available',
        commission_id: 'pcomm:available',
        gross_cents: 20000,
        eligible_cents: 19800,
        commission_cents: 3960,
        reversed_commission_cents: 396,
        status: 'available',
        earned_at: '2026-07-01T10:00:00.000Z',
      }),
      commission({
        _id: 'pcomm:reversed',
        commission_id: 'pcomm:reversed',
        gross_cents: 5000,
        commission_cents: 990,
        reversed_commission_cents: 990,
        status: 'reversed',
        earned_at: '2026-07-02T10:00:00.000Z',
      }),
      commission({
        _id: 'pcomm:fee',
        commission_id: 'pcomm:fee',
        gross_cents: 4000,
        eligible_cents: null,
        paddle_fee_cents: null,
        commission_cents: null,
        fee_status: 'fee_pending',
        earned_at: '2026-07-03T10:00:00.000Z',
      }),
    ]);

    const summary = summarizePartnerEarnings(rows, [
      payout(),
      payout({
        _id: 'ppayout:requested',
        payout_id: 'ppayout:requested',
        status: 'requested',
        requested_at: '2026-07-05T10:00:00.000Z',
        paid_at: undefined,
        amount_cents: 7000,
      }),
    ]);

    expect(summary).toMatchObject({
      pendingCents: 1980,
      availableCents: 3564,
      reversedCents: 1386,
      netCommissionCents: 5544,
      customerPaymentsCents: 39000,
      paidCents: 5000,
      currencyCode: 'USD',
      lastEarnedAt: '2026-07-03T10:00:00.000Z',
    });
  });
});

describe('partner monthly statements', () => {
  it('closes past UTC months only and totals net commission and paid items', () => {
    const rows = buildPartnerLedgerRows([
      commission({
        _id: 'pcomm:jan',
        commission_id: 'pcomm:jan',
        gross_cents: 10000,
        eligible_cents: 9900,
        commission_cents: 1980,
        earned_at: '2026-01-15T10:00:00.000Z',
        available_at: '2026-02-14T10:00:00.000Z',
        status: 'available',
      }),
      commission({
        _id: 'pcomm:feb',
        commission_id: 'pcomm:feb',
        gross_cents: 20000,
        eligible_cents: 19800,
        commission_cents: 3960,
        reversed_commission_cents: 396,
        earned_at: '2026-02-15T10:00:00.000Z',
        status: 'available',
      }),
      commission({
        _id: 'pcomm:fee',
        commission_id: 'pcomm:fee',
        gross_cents: 4000,
        eligible_cents: null,
        paddle_fee_cents: null,
        commission_cents: null,
        fee_status: 'fee_pending',
        earned_at: '2026-02-20T10:00:00.000Z',
      }),
      commission({
        _id: 'pcomm:current',
        commission_id: 'pcomm:current',
        gross_cents: 30000,
        eligible_cents: 29700,
        commission_cents: 5940,
        earned_at: '2026-04-02T10:00:00.000Z',
      }),
    ]);

    const statements = buildPartnerStatements(
      rows,
      [
        payoutItem({ commission_id: 'pcomm:jan', amount_cents: 1980, status: 'paid' }),
        payoutItem({
          _id: 'ppitem:allocated',
          payout_item_id: 'ppitem:allocated',
          commission_id: 'pcomm:feb',
          amount_cents: 3564,
          status: 'allocated',
        }),
      ],
      new Date('2026-04-10T12:00:00.000Z')
    );

    expect(statements.map((statement) => statement.period)).toEqual(['2026-02', '2026-01']);
    expect(statements[0]).toMatchObject({
      periodLabel: 'February 2026',
      grossCents: 24000,
      eligibleCents: 19800,
      commissionCents: 3564,
      reversedCents: 396,
      paidCents: 0,
      count: 2,
      feePendingCount: 1,
      status: 'draft',
    });
    expect(statements[1]).toMatchObject({
      grossCents: 10000,
      commissionCents: 1980,
      paidCents: 1980,
      count: 1,
      feePendingCount: 0,
    });
  });

  it('returns no statements when every commission is in the current month', () => {
    const rows = buildPartnerLedgerRows([
      commission({ earned_at: '2026-04-02T10:00:00.000Z' }),
    ]);
    expect(buildPartnerStatements(rows, [], new Date('2026-04-10T12:00:00.000Z'))).toEqual([]);
  });
});

describe('partner earnings CSV', () => {
  it('exports partner-safe columns, guards spreadsheet formulas, and escapes quotes', () => {
    const rows = buildPartnerLedgerRows(
      [
        commission({
          commission_id: 'pcomm:txn_1',
          business_id: 'user_1',
          earned_at: '2026-06-01T10:00:00.000Z',
        }),
        commission({
          _id: 'pcomm:txn_2',
          commission_id: 'pcomm:txn_2',
          business_id: 'user_2',
          gross_cents: 5000,
          eligible_cents: null,
          commission_cents: null,
          paddle_fee_cents: null,
          fee_status: 'fee_pending',
          earned_at: '2026-06-02T10:00:00.000Z',
        }),
      ],
      new Map([
        ['user_2', '=HYPERLINK("https://evil.test")'],
        ['user_1', 'Bright, Dental "North"'],
      ])
    );

    const csv = buildPartnerEarningsCsv(rows);
    expect(csv.startsWith('\uFEFF"Date (UTC)"')).toBe(true);
    expect(csv).toContain('\r\n');
    expect(csv).not.toMatch(/Paddle fee|Tax/i);
    expect(csv).toContain('"Bright, Dental ""North"""');
    expect(csv).toContain('HYPERLINK(""https://evil.test"")');
    expect(csv).toContain('"Pending"');
    expect(csv).toContain('"2026-06-01"');
  });

  it('emits a header-only CSV when there are no transactions', () => {
    const csv = buildPartnerEarningsCsv([]);
    expect(csv.trim().split('\r\n')).toHaveLength(1);
  });
});
