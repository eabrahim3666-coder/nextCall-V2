import 'server-only';

import { withRetry } from '@/lib/astra';
import { PARTNER_ENTITIES } from './constants';
import type { PartnerLaunchMetrics } from './launch-policy';
import { getPartnerCollection } from './store';

function count(filter: Record<string, unknown>): Promise<number> {
  return withRetry(() =>
    getPartnerCollection('partners').countDocuments(filter, 100000)
  ) as Promise<number>;
}

function entityCount(
  entity: string,
  filter: Record<string, unknown> = {}
): Promise<number> {
  return count({ entity, ...filter });
}

/**
 * `risk_status` is intentionally not in Astra's shared filter allow-list, so a
 * filtered count would fail the launch page. Read commission risk states through
 * the indexed `entity` path and count them locally instead of requiring a schema
 * migration just to render diagnostics.
 */
async function countCommissionsInRiskReview(): Promise<number> {
  const rows = (await withRetry(() =>
    getPartnerCollection('partners')
      .find({ entity: PARTNER_ENTITIES.commissions })
      .limit(100000)
      .project({ risk_status: 1 })
      .toArray()
  )) as Array<{ risk_status?: string }>;
  return rows.filter((row) => row.risk_status === 'review').length;
}

/**
 * Read-only launch counters. A failed read must reject so the page can show
 * “unavailable” rather than an optimistic zero. No partner or customer text
 * is selected.
 */
export async function readPartnerLaunchMetrics(): Promise<PartnerLaunchMetrics> {
  const [
    pendingApplications,
    approvedPartners,
    pendingCommissions,
    availableCommissions,
    openPayouts,
    commissionsInRiskReview,
    failedNotifications,
    sentUnknownNotifications,
  ] = (await Promise.all([
    entityCount(PARTNER_ENTITIES.applications, { status: 'pending' }),
    entityCount(PARTNER_ENTITIES.partners, { status: 'approved' }),
    entityCount(PARTNER_ENTITIES.commissions, { status: 'pending' }),
    entityCount(PARTNER_ENTITIES.commissions, { status: 'available' }),
    entityCount(PARTNER_ENTITIES.payouts, {
      status: { $in: ['requested', 'approved', 'processing'] },
    }),
    countCommissionsInRiskReview(),
    entityCount(PARTNER_ENTITIES.notifications, { status: 'failed' }),
    entityCount(PARTNER_ENTITIES.notifications, { status: 'sent_unknown' }),
  ])) as [number, number, number, number, number, number, number, number];

  return {
    pending_applications: pendingApplications,
    approved_partners: approvedPartners,
    pending_commissions: pendingCommissions,
    available_commissions: availableCommissions,
    open_payouts: openPayouts,
    commissions_in_risk_review: commissionsInRiskReview,
    failed_notifications: failedNotifications,
    sent_unknown_notifications: sentUnknownNotifications,
  };
}
