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
    entityCount(PARTNER_ENTITIES.commissions, { risk_status: 'review' }),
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
