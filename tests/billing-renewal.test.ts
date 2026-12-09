import { describe, expect, it } from 'vitest';
import {
  isPastPeriodEnd,
  normalizeBillingMode,
  readBillingPeriodEnd,
} from '@/lib/billing/renewal';
import { formatLongDate } from '@/lib/format-date';
import { LEGAL_LAST_UPDATED_ISO, LEGAL_LAST_UPDATED_LABEL, LEGAL_POLICY_VERSION } from '@/lib/legal';

describe('billing renewal mode', () => {
  it('accepts the two known modes and falls back to auto', () => {
    expect(normalizeBillingMode('manual')).toBe('manual');
    expect(normalizeBillingMode('auto')).toBe('auto');
    expect(normalizeBillingMode('MANUAL')).toBe('auto');
    expect(normalizeBillingMode(undefined)).toBe('auto');
    expect(normalizeBillingMode(null, 'manual')).toBe('manual');
  });

  it('reads the paid period end from a Paddle subscription', () => {
    expect(
      readBillingPeriodEnd({ current_billing_period: { ends_at: '2026-12-31T00:00:00Z' } })
    ).toBe('2026-12-31T00:00:00Z');
    expect(readBillingPeriodEnd({ next_billed_at: '2027-01-31T00:00:00Z' })).toBe(
      '2027-01-31T00:00:00Z'
    );
    expect(readBillingPeriodEnd({ current_billing_period: null })).toBeNull();
    expect(readBillingPeriodEnd(null)).toBeNull();
    expect(readBillingPeriodEnd({ current_billing_period: { ends_at: '  ' } })).toBeNull();
  });

  it('only treats a parseable past timestamp as expired', () => {
    const now = new Date('2026-12-08T00:00:00Z');
    expect(isPastPeriodEnd('2026-12-07T23:59:59Z', now)).toBe(true);
    expect(isPastPeriodEnd('2026-12-08T00:00:00Z', now)).toBe(true);
    expect(isPastPeriodEnd('2026-12-09T00:00:00Z', now)).toBe(false);
    expect(isPastPeriodEnd(null, now)).toBe(false);
    expect(isPastPeriodEnd('not-a-date', now)).toBe(false);
  });
});

describe('legal revision date', () => {
  it('renders a fixed, locale-independent label', () => {
    expect(LEGAL_POLICY_VERSION).toBe('v5');
    // Fixed revision dates only: a `new Date()` label would re-date the policy daily.
    expect(LEGAL_LAST_UPDATED_ISO).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(LEGAL_LAST_UPDATED_LABEL).toBe(formatLongDate(LEGAL_LAST_UPDATED_ISO));
    expect(formatLongDate('2027-01-05')).toBe('January 5, 2027');
    expect(() => formatLongDate('2026-13-01')).toThrow();
  });
});
