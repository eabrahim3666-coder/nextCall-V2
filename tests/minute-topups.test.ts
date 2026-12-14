import { describe, expect, it } from 'vitest';

import {
  MINUTE_BATCH_SIZE,
  MINUTE_MIN_PURCHASE,
  MINUTE_PRICE_USD,
  minutePurchaseOptions,
} from '@/lib/plans';

describe('minute top-ups', () => {
  it('keeps the minimum purchase an even number of batches', () => {
    expect(MINUTE_MIN_PURCHASE % MINUTE_BATCH_SIZE).toBe(0);
  });

  it('never offers a purchase below the enforced minimum', () => {
    for (const plan of ['standard', 'premium'] as const) {
      const options = minutePurchaseOptions(plan);
      expect(options.length).toBeGreaterThan(0);
      expect(Math.min(...options)).toBe(MINUTE_MIN_PURCHASE);
    }
  });

  it('caps a single top-up at the plan allowance', () => {
    expect(Math.max(...minutePurchaseOptions('standard'))).toBe(600);
    expect(Math.max(...minutePurchaseOptions('premium'))).toBe(1000);
  });

  it('offers batches in steps of the batch size', () => {
    expect(minutePurchaseOptions('standard')).toEqual([200, 250, 300, 350, 400, 450, 500, 550, 600]);
    for (const n of minutePurchaseOptions('premium')) {
      expect(n % MINUTE_BATCH_SIZE).toBe(0);
    }
  });

  it('prices a 200-minute top-up above its delivery cost', () => {
    // $0.0654/min is the verified Retell + LLM + Telnyx cost per minute.
    const costPerMinute = 0.0654;
    expect(MINUTE_PRICE_USD).toBeGreaterThan(costPerMinute);
    expect(MINUTE_MIN_PURCHASE * MINUTE_PRICE_USD).toBeCloseTo(14, 6);
  });
});
