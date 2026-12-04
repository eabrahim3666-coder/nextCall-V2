import 'server-only';

import { recordPartnerAudit } from './audit';
import {
  validateAdminPartnerSettings,
  type AdminSettingsChangedField,
  type AdminSettingsFieldErrors,
} from './admin-ops';
import { getPartnerSettings, savePartnerSettings } from './store';
import type { PartnerSettingsDoc } from './types';

export type PartnerSettingsUpdateResult = {
  settings: PartnerSettingsDoc;
  changed: AdminSettingsChangedField[];
};

export class PartnerSettingsError extends Error {
  readonly status: number;
  readonly errors?: AdminSettingsFieldErrors;
  readonly saved?: boolean;

  constructor(
    message: string,
    status = 400,
    options?: { errors?: AdminSettingsFieldErrors; saved?: boolean }
  ) {
    super(message);
    this.name = 'PartnerSettingsError';
    this.status = status;
    this.errors = options?.errors;
    this.saved = options?.saved;
  }
}

function editableSnapshot(settings: PartnerSettingsDoc): Record<string, unknown> {
  return {
    base_rate_bps: settings.base_rate_bps,
    min_payout_cents: settings.min_payout_cents,
  };
}

export async function updateAdminPartnerSettings(input: {
  actor: string;
  baseRatePercent: unknown;
  minPayoutAmount: unknown;
  reason: unknown;
  ipHash?: string;
}): Promise<PartnerSettingsUpdateResult> {
  const actor = input.actor.trim();
  if (!actor) throw new PartnerSettingsError('Admin session is required.', 401);

  const current = await getPartnerSettings();
  const validation = validateAdminPartnerSettings({
    baseRatePercent: input.baseRatePercent,
    minPayoutAmount: input.minPayoutAmount,
    reason: input.reason,
    current,
  });
  if (!validation.ok) {
    throw new PartnerSettingsError('Fix the highlighted settings fields.', 400, {
      errors: validation.errors,
    });
  }

  if (validation.changed.length === 0) {
    return { settings: current, changed: [] };
  }

  const patch: Record<string, unknown> = {};
  if (validation.changed.includes('base_rate_bps')) {
    patch.base_rate_bps = validation.baseRateBps;
  }
  if (validation.changed.includes('min_payout_cents')) {
    patch.min_payout_cents = validation.minPayoutCents;
  }

  const saved = await savePartnerSettings(patch, actor);

  try {
    await recordPartnerAudit({
      actor,
      action: 'settings.update',
      target: 'partner_settings:settings',
      reason: validation.reason,
      before: editableSnapshot(current),
      after: editableSnapshot(saved),
      ipHash: input.ipHash,
    });
  } catch (error) {
    console.error('Partner settings audit failed after save:', error);
    throw new PartnerSettingsError(
      'Settings were saved, but the audit log could not be written. Verify the current values before retrying; do not save again blindly.',
      500,
      { saved: true }
    );
  }

  return { settings: saved, changed: validation.changed };
}