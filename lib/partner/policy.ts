import {
  PARTNER_ATTRIBUTION_MODEL,
  PARTNER_ATTRIBUTION_WINDOW_DAYS,
  PARTNER_BASE_RATE_BPS,
  PARTNER_DEFAULT_CURRENCY,
  PARTNER_ENTITIES,
  PARTNER_HOLD_DAYS,
  PARTNER_MIN_PAYOUT_CENTS,
  PARTNER_PAYOUT_CADENCE,
  PARTNER_PAYOUT_PROVIDER,
  PARTNER_POLICY_VERSION,
} from './constants';
import type { PartnerSettingsDoc } from './types';

export type PartnerPolicy = {
  version: string;
  attributionModel: 'first_touch';
  attributionWindowDays: number;
  holdDays: number;
  baseRateBps: number;
  minPayoutCents: number;
  payoutCadence: 'monthly';
  payoutProvider: 'payoneer_manual';
  defaultCurrency: string;
};

export const PARTNER_POLICY_V1: PartnerPolicy = {
  version: PARTNER_POLICY_VERSION,
  attributionModel: PARTNER_ATTRIBUTION_MODEL,
  attributionWindowDays: PARTNER_ATTRIBUTION_WINDOW_DAYS,
  holdDays: PARTNER_HOLD_DAYS,
  baseRateBps: PARTNER_BASE_RATE_BPS,
  minPayoutCents: PARTNER_MIN_PAYOUT_CENTS,
  payoutCadence: PARTNER_PAYOUT_CADENCE,
  payoutProvider: PARTNER_PAYOUT_PROVIDER,
  defaultCurrency: PARTNER_DEFAULT_CURRENCY,
};

const DAY_MS = 24 * 60 * 60 * 1000;

export function addDays(date: Date | string, days: number): Date {
  const start = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(start.getTime())) throw new Error('Invalid date');
  if (!Number.isInteger(days)) throw new Error('Days must be an integer');
  return new Date(start.getTime() + days * DAY_MS);
}

export function attributionExpiresAt(attributedAt: Date | string): string {
  return addDays(attributedAt, PARTNER_ATTRIBUTION_WINDOW_DAYS).toISOString();
}

export function isAttributionActive(expiresAt: Date | string, now: Date = new Date()): boolean {
  const expiry = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
  return !Number.isNaN(expiry.getTime()) && now.getTime() < expiry.getTime();
}

export function commissionAvailableAt(earnedAt: Date | string): string {
  return addDays(earnedAt, PARTNER_HOLD_DAYS).toISOString();
}

/** The $50 threshold is applied to available (unreserved) commissions. */
export function meetsMinimumPayout(
  availableCents: number,
  minimumCents: number = PARTNER_MIN_PAYOUT_CENTS
): boolean {
  if (!Number.isSafeInteger(availableCents) || availableCents < 0) {
    throw new Error('Available commission must be a non-negative integer number of cents');
  }
  if (!Number.isSafeInteger(minimumCents) || minimumCents < 0) {
    throw new Error('Minimum payout must be a non-negative integer number of cents');
  }
  return availableCents >= minimumCents;
}

export function buildDefaultPartnerSettings(now: Date = new Date()): PartnerSettingsDoc {
  return {
    _id: 'settings',
    entity: PARTNER_ENTITIES.settings,
    base_rate_bps: PARTNER_BASE_RATE_BPS,
    attribution_model: PARTNER_ATTRIBUTION_MODEL,
    attribution_window_days: PARTNER_ATTRIBUTION_WINDOW_DAYS,
    hold_days: PARTNER_HOLD_DAYS,
    min_payout_cents: PARTNER_MIN_PAYOUT_CENTS,
    payout_cadence: PARTNER_PAYOUT_CADENCE,
    payout_provider: PARTNER_PAYOUT_PROVIDER,
    commission_policy_version: PARTNER_POLICY_VERSION,
    terms_version: PARTNER_POLICY_VERSION,
    default_currency: PARTNER_DEFAULT_CURRENCY,
    updated_at: now.toISOString(),
  };
}

export function getPartnerRateBps(settings: Pick<PartnerSettingsDoc, 'base_rate_bps'>): number {
  const rate = settings.base_rate_bps;
  if (!Number.isInteger(rate) || rate < 0 || rate > 10000) {
    throw new Error('Partner commission rate is invalid');
  }
  return rate;
}
