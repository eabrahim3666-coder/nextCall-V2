import { describe, expect, it } from 'vitest';

import {
  MINUTE_BATCH_SIZE,
  MINUTE_MIN_PURCHASE,
  MINUTE_PACKS,
  minutePackPrice,
  minutePurchaseOptions,
} from '@/lib/plans';

describe('minute top-ups', () => {
  it('keeps the minimum purchase an even number of batches', () => {
    expect(MINUTE_MIN_PURCHASE % MINUTE_BATCH_SIZE).toBe(0);
    expect(Math.min(...MINUTE_PACKS.map((p) => p.minutes))).toBe(MINUTE_MIN_PURCHASE);
  });

  it('only sells the 200 and 500 minute packs', () => {
    expect(MINUTE_PACKS.map((p) => p.minutes)).toEqual([200, 500]);
    expect(minutePackPrice(200)).toBe(16);
    expect(minutePackPrice(500)).toBe(40);
    expect(() => minutePackPrice(1000)).toThrow();
  });

  it('never offers a purchase below the enforced minimum', () => {
    for (const plan of ['standard', 'premium'] as const) {
      const options = minutePurchaseOptions(plan);
      expect(options.length).toBeGreaterThan(0);
      expect(Math.min(...options)).toBe(MINUTE_MIN_PURCHASE);
    }
  });

  it('keeps every pack inside the plan allowance', () => {
    expect(minutePurchaseOptions('standard')).toEqual([200, 500]);
    expect(minutePurchaseOptions('premium')).toEqual([200, 500]);
  });

  it('prices every pack above its delivery cost, even with noise cancellation', () => {
    // $0.0704/min is the verified Retell + LLM + Telnyx cost per minute once
    // background speech cancellation (+$0.005/min) is enabled.
    const costPerMinuteWithBvc = 0.0704;
    for (const pack of MINUTE_PACKS) {
      const totalCost = pack.minutes * costPerMinuteWithBvc;
      const margin = (pack.priceUsd - totalCost) / pack.priceUsd;
      expect(pack.priceUsd).toBeGreaterThan(totalCost);
      expect(margin).toBeGreaterThan(0.09);
    }
  });
});
