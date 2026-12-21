import 'server-only';

import { PARTNER_EMAILS_FLAG, PARTNER_PAYOUTS_FLAG, PARTNER_PROGRAM_FLAG } from './constants';
import type { PartnerFeatureFlags } from './types';

function enabled(value: string | undefined): boolean {
  if (value === undefined || value.trim() === '') return true;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes' || normalized === 'on') {
    return true;
  }
  return false;
}

/**
 * Partner features are on by default so an unset environment does not silently
 * close the program. Set a flag explicitly to `false` (or `0`, `no`, `off`) to
 * pause that surface as a kill switch.
 */
export function readPartnerFeatureFlags(env: NodeJS.ProcessEnv = process.env): PartnerFeatureFlags {
  return {
    program_enabled: enabled(env[PARTNER_PROGRAM_FLAG]),
    payouts_enabled: enabled(env[PARTNER_PAYOUTS_FLAG]),
    emails_enabled: enabled(env[PARTNER_EMAILS_FLAG]),
    manual_adjustment_reason_required: true,
  };
}

export function isPartnerProgramEnabled(): boolean {
  return readPartnerFeatureFlags().program_enabled;
}

export function isPartnerPayoutsEnabled(): boolean {
  return readPartnerFeatureFlags().payouts_enabled;
}

/**
 * Email is a separate kill switch. A program can be live while delivery is
 * paused for a provider incident or a dry launch.
 */
export function isPartnerEmailsEnabled(): boolean {
  return readPartnerFeatureFlags().emails_enabled;
}

export function assertPartnerPayoutsEnabled(): void {
  if (!isPartnerPayoutsEnabled()) {
    throw new Error('Partner payouts are disabled');
  }
}
