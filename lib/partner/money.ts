/**
 * Money is always stored as integer minor units (cents). Never do commission
 * arithmetic in floating point: Paddle reports decimal strings, and a single
 * binary rounding drift breaks reconciliation and partner trust.
 */

export type CommissionCalculation = {
  eligibleCents: number;
  commissionCents: number;
};

const MONEY_RE = /^-?\d+(?:\.\d{1,2})?$/;

function assertSafeCents(value: number, label: string): void {
  if (!Number.isSafeInteger(value)) {
    throw new Error(`${label} must be a safe integer number of cents`);
  }
}

/** Parse a Paddle-style decimal amount ("299", "299.9", "299.00") to cents. */
export function parseAmountToCents(value: string | number): number {
  const raw = String(value).trim();
  if (!MONEY_RE.test(raw)) {
    throw new Error(`Invalid money amount: ${raw || '(empty)'}`);
  }

  const negative = raw.startsWith('-');
  const unsigned = negative ? raw.slice(1) : raw;
  const [whole, fraction = ''] = unsigned.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  assertSafeCents(cents, 'money amount');
  return negative ? -cents : cents;
}

export function formatCents(cents: number, currencyCode = 'USD'): string {
  assertSafeCents(cents, 'money amount');
  const symbol = currencyCode.toUpperCase() === 'USD' ? '$' : `${currencyCode.toUpperCase()} `;
  const negative = cents < 0;
  const absolute = Math.abs(cents);
  const whole = Math.floor(absolute / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fraction = String(absolute % 100).padStart(2, '0');
  return `${negative ? '-' : ''}${symbol}${whole}.${fraction}`;
}

export function computeEligibleCents(input: {
  grossCents: number;
  taxCents: number;
  paddleFeeCents: number;
}): number {
  assertSafeCents(input.grossCents, 'gross amount');
  assertSafeCents(input.taxCents, 'tax amount');
  assertSafeCents(input.paddleFeeCents, 'Paddle fee');
  if (input.grossCents < 0 || input.taxCents < 0 || input.paddleFeeCents < 0) {
    throw new Error('gross, tax, and Paddle fee must be non-negative');
  }
  return Math.max(0, input.grossCents - input.taxCents - input.paddleFeeCents);
}

/**
 * Commission policy v1:
 *   eligible = gross - tax - Paddle fee
 *   commission = round(eligible * rate_bps / 10000)
 *
 * `paddleFeeCents` is deliberately required. A missing fee must be handled by
 * the caller as fee_pending (no estimated commission), never passed as zero.
 */
export function computeCommissionCents(input: {
  grossCents: number;
  taxCents: number;
  paddleFeeCents: number;
  rateBps: number;
}): CommissionCalculation {
  if (!Number.isSafeInteger(input.rateBps) || input.rateBps < 0 || input.rateBps > 10000) {
    throw new Error('rateBps must be an integer between 0 and 10000');
  }
  const eligibleCents = computeEligibleCents(input);
  return {
    eligibleCents,
    commissionCents: Math.round((eligibleCents * input.rateBps) / 10000),
  };
}

/**
 * Immutable reversals are proportional to the refunded gross amount. The
 * result is capped at the original commission and never goes negative.
 */
export function computeProportionalReversalCents(input: {
  commissionCents: number;
  refundedGrossCents: number;
  originalGrossCents: number;
}): number {
  assertSafeCents(input.commissionCents, 'commission amount');
  assertSafeCents(input.refundedGrossCents, 'refunded amount');
  assertSafeCents(input.originalGrossCents, 'original gross amount');
  if (input.commissionCents < 0 || input.refundedGrossCents < 0) {
    throw new Error('commission and refunded amount must be non-negative');
  }
  if (input.originalGrossCents <= 0) {
    return input.refundedGrossCents > 0 ? input.commissionCents : 0;
  }
  if (input.refundedGrossCents >= input.originalGrossCents) {
    return input.commissionCents;
  }
  return Math.min(
    input.commissionCents,
    Math.round((input.commissionCents * input.refundedGrossCents) / input.originalGrossCents)
  );
}

export function isFeePending(feeCents: number | null | undefined): boolean {
  return feeCents === null || feeCents === undefined;
}

export function addCents(...values: number[]): number {
  let total = 0;
  for (const value of values) {
    assertSafeCents(value, 'money amount');
    total += value;
  }
  assertSafeCents(total, 'money total');
  return total;
}
