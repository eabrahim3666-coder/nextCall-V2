import 'server-only';

import { PARTNER_PAYOUTS_FLAG, PARTNER_PROGRAM_FLAG } from './constants';
import type { PartnerFeatureFlags } from './types';

function enabled(value: string | undefined): boolean {
  return value === '1' || value?.toLowerCase() === 'true';
}

/**
 * Kill switches off by default. An unset flag must never expose an
 * application, referral URL, or payout action in production.
 */
export function readPartnerFeatureFlags(env: NodeJS.ProcessEnv = process.env): PartnerFeatureFlags {
  return {
    program_enabled: enabled(env[PARTNER_PROGRAM_FLAG]),
    payouts_enabled: enabled(env[PARTNER_PAYOUTS_FLAG]),
    manual_adjustment_reason_required: true,
  };
}

export function isPartnerProgramEnabled(): boolean {
  return readPartnerFeatureFlags().program_enabled;
}

export function isPartnerPayoutsEnabled(): boolean {
  return readPartnerFeatureFlags().payouts_enabled;
}

export function assertPartnerPayoutsEnabled(): void {
  if (!isPartnerPayoutsEnabled()) {
    throw new Error('Partner payouts are disabled');
  }
}
