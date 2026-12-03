import { describe, expect, it } from 'vitest';
import {
  PARTNER_BASE_RATE_BPS,
  PARTNER_HOLD_DAYS,
  PARTNER_MIN_PAYOUT_CENTS,
} from '../lib/partner/constants';
import {
  attributionIdFor,
  codeReservationIdFor,
  commissionIdFor,
  generatePartnerCode,
  isValidPartnerCode,
  isValidStatementPeriod,
  makePartnerReference,
  newClickId,
  normalizePartnerCode,
  partnerIdFor,
  payoutItemIdFor,
  statementIdFor,
  subscriptionIdFor,
} from '../lib/partner/ids';
import {
  addCents,
  computeCommissionCents,
  computeEligibleCents,
  computeProportionalReversalCents,
  formatCents,
  parseAmountToCents,
} from '../lib/partner/money';
import {
  addDays,
  attributionExpiresAt,
  buildDefaultPartnerSettings,
  commissionAvailableAt,
  isAttributionActive,
  meetsMinimumPayout,
} from '../lib/partner/policy';

describe('partner money helpers', () => {
  it('parses Paddle decimal strings into integer cents', () => {
    expect(parseAmountToCents('299')).toBe(29900);
    expect(parseAmountToCents('299.9')).toBe(29990);
    expect(parseAmountToCents('299.99')).toBe(29999);
    expect(parseAmountToCents('0')).toBe(0);
    expect(parseAmountToCents('-12.34')).toBe(-1234);
    expect(parseAmountToCents(20.5)).toBe(2050);
  });

  it('rejects non-decimal or over-precision amounts', () => {
    expect(() => parseAmountToCents('1,234.56')).toThrow();
    expect(() => parseAmountToCents('12.345')).toThrow();
    expect(() => parseAmountToCents('12abc')).toThrow();
    expect(() => parseAmountToCents('')).toThrow();
  });

  it('formats cents with grouping and a fixed two-decimal fraction', () => {
    expect(formatCents(29900)).toBe('$299.00');
    expect(formatCents(123456)).toBe('$1,234.56');
    expect(formatCents(-5)).toBe('-$0.05');
  });

  it('computes eligible revenue as gross minus tax and Paddle fee', () => {
    expect(computeEligibleCents({ grossCents: 29900, taxCents: 1545, paddleFeeCents: 0 })).toBe(28355);
    expect(computeEligibleCents({ grossCents: 29900, taxCents: 1545, paddleFeeCents: 1000 })).toBe(27355);
    expect(computeEligibleCents({ grossCents: 100, taxCents: 80, paddleFeeCents: 30 })).toBe(0);
  });

  it('applies the 20% rate to eligible revenue and rounds to cents', () => {
    expect(
      computeCommissionCents({ grossCents: 29900, taxCents: 1545, paddleFeeCents: 0, rateBps: 2000 })
    ).toEqual({ eligibleCents: 28355, commissionCents: 5671 });
    expect(
      computeCommissionCents({ grossCents: 29900, taxCents: 1545, paddleFeeCents: 1000, rateBps: 2000 })
    ).toEqual({ eligibleCents: 27355, commissionCents: 5471 });
  });

  it('rejects invalid commission rates', () => {
    expect(() =>
      computeCommissionCents({ grossCents: 100, taxCents: 0, paddleFeeCents: 0, rateBps: 10001 })
    ).toThrow();
    expect(() =>
      computeCommissionCents({ grossCents: 100, taxCents: 0, paddleFeeCents: 0, rateBps: -1 })
    ).toThrow();
  });

  it('computes immutable proportional reversals, capped at the commission', () => {
    expect(
      computeProportionalReversalCents({
        commissionCents: 5671,
        refundedGrossCents: 2990,
        originalGrossCents: 29900,
      })
    ).toBe(567);
    expect(
      computeProportionalReversalCents({
        commissionCents: 5671,
        refundedGrossCents: 29900,
        originalGrossCents: 29900,
      })
    ).toBe(5671);
    expect(
      computeProportionalReversalCents({
        commissionCents: 5671,
        refundedGrossCents: 999999,
        originalGrossCents: 29900,
      })
    ).toBe(5671);
  });

  it('adds integer cents without floating point drift', () => {
    expect(addCents(1, 2, 3)).toBe(6);
    expect(() => addCents(1, 1.5)).toThrow();
  });
});

describe('partner identity helpers', () => {
  it('builds deterministic canonical IDs', () => {
    expect(partnerIdFor('user_123')).toBe('partner:user_123');
    expect(attributionIdFor('business_1')).toBe('pattr:business_1');
    expect(subscriptionIdFor('sub_123')).toBe('psub:sub_123');
    expect(commissionIdFor('txn_123')).toBe('pcomm:txn_123');
    expect(payoutItemIdFor('payout_1', 'pcomm_txn_1')).toBe('ppitem:payout_1:pcomm_txn_1');
    expect(statementIdFor('partner:user_1', '2026-03')).toBe('pstmt:partner:user_1:2026-03');
    expect(codeReservationIdFor('pabcdefgh')).toBe('code:PABCDEFGH');
  });

  it('creates prefixed random IDs for append-only records', () => {
    expect(newClickId()).toMatch(/^pclick:[0-9a-f-]{36}$/i);
  });

  it('rejects empty IDs and invalid statement periods', () => {
    expect(() => partnerIdFor('  ')).toThrow();
    expect(() => attributionIdFor('')).toThrow();
    expect(() => statementIdFor('partner:1', '2026-13')).toThrow();
    expect(isValidStatementPeriod('2026-00')).toBe(false);
    expect(isValidStatementPeriod('2026-12')).toBe(true);
  });

  it('generates readable codes without ambiguous characters', () => {
    expect(generatePartnerCode(() => 0)).toBe('PAAAAAAAA');
    expect(generatePartnerCode(() => 255)).toBe('P99999999');
    expect(isValidPartnerCode('PABCDEFGH')).toBe(true);
    expect(normalizePartnerCode(' pabcdefgh ')).toBe('PABCDEFGH');
    expect(isValidPartnerCode('PABCDEFG0')).toBe(false);
    expect(isValidPartnerCode('PABCDEFG')).toBe(false);
  });

  it('derives the human-readable reference from the code', () => {
    expect(makePartnerReference('pabcdefgh')).toBe('NC-ABCDEFGH');
    expect(() => makePartnerReference('bad')).toThrow();
  });
});

describe('partner policy', () => {
  const attributedAt = new Date('2026-01-01T00:00:00.000Z');

  it('uses a 90-day first-touch attribution window', () => {
    expect(attributionExpiresAt(attributedAt)).toBe('2026-04-01T00:00:00.000Z');
    expect(isAttributionActive('2026-01-02T00:00:00.000Z', attributedAt)).toBe(true);
    expect(isAttributionActive('2026-01-01T00:00:00.000Z', attributedAt)).toBe(false);
  });

  it('holds commissions for 30 days', () => {
    expect(PARTNER_HOLD_DAYS).toBe(30);
    expect(commissionAvailableAt('2026-01-01T00:00:00.000Z')).toBe('2026-01-31T00:00:00.000Z');
    expect(addDays('2026-01-01T00:00:00.000Z', 1).toISOString()).toBe('2026-01-02T00:00:00.000Z');
  });

  it('enforces the $50 minimum on available commission', () => {
    expect(PARTNER_MIN_PAYOUT_CENTS).toBe(5000);
    expect(meetsMinimumPayout(4999)).toBe(false);
    expect(meetsMinimumPayout(5000)).toBe(true);
    expect(meetsMinimumPayout(10000, 10000)).toBe(true);
    expect(meetsMinimumPayout(9999, 10000)).toBe(false);
    expect(() => meetsMinimumPayout(-1)).toThrow();
  });

  it('returns policy defaults with the base 20% rate', () => {
    const defaults = buildDefaultPartnerSettings(attributedAt);
    expect(defaults.base_rate_bps).toBe(PARTNER_BASE_RATE_BPS);
    expect(defaults.base_rate_bps).toBe(2000);
    expect(defaults.attribution_window_days).toBe(90);
    expect(defaults.hold_days).toBe(30);
    expect(defaults.min_payout_cents).toBe(5000);
    expect(defaults.payout_provider).toBe('payoneer_manual');
    expect(defaults.payout_cadence).toBe('monthly');
    expect(defaults.updated_at).toBe('2026-01-01T00:00:00.000Z');
  });
});
