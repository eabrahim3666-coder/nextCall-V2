import 'server-only';

import { businessesCollection, withRetry } from '@/lib/astra';
import {
  PARTNER_DASHBOARD_RECENT_LIMIT,
  selectRecentPartnerCommissions,
  summarizePartnerCommissions,
  summarizePartnerPayouts,
  type PartnerDashboardActivity,
  type PartnerDashboardData,
} from './dashboard';
import { PARTNER_ENTITIES, type PartnerCollectionKey } from './constants';
import { fetchPartnerPayoutItems } from './earnings-store';
import { summarizePartnerPayoutBalance } from './payouts';
import { getPartnerCollection } from './store';
import type {
  PartnerCommissionDoc,
  PartnerDoc,
  PartnerPayoutDoc,
  PartnerPayoutItemDoc,
} from './types';

const PAGE_SIZE = 500;
const MAX_PAGES = 20;
const COUNT_UPPER_BOUND = 100000;
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

async function safeCount(
  key: PartnerCollectionKey,
  partnerId: string,
  extra: Record<string, unknown> = {}
): Promise<number | null> {
  try {
    const count = await withRetry(() =>
      getPartnerCollection(key).countDocuments(
        { entity: PARTNER_ENTITIES[key], partner_id: partnerId, ...extra },
        COUNT_UPPER_BOUND
      )
    );
    return typeof count === 'number' && Number.isFinite(count) ? count : null;
  } catch (error) {
    console.error(`Partner dashboard ${PARTNER_ENTITIES[key]} count failed:`, error);
    return null;
  }
}

async function fetchPartnerRows<T>(
  key: PartnerCollectionKey,
  partnerId: string
): Promise<T[] | null> {
  try {
    const byId = new Map<string, T>();
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const rows = (await withRetry(() =>
        getPartnerCollection(key)
          .find(
            { entity: PARTNER_ENTITIES[key], partner_id: partnerId },
            { sort: { created_at: -1 }, limit: PAGE_SIZE, skip: page * PAGE_SIZE }
          )
          .toArray()
      )) as T[];

      let newRows = 0;
      for (const row of rows) {
        const id = String((row as { _id?: unknown })._id ?? '');
        const keyForRow = id || `${page}:${byId.size}`;
        if (!byId.has(keyForRow)) {
          byId.set(keyForRow, row);
          newRows += 1;
        }
      }

      if (rows.length < PAGE_SIZE || newRows === 0) break;
      if (page === MAX_PAGES - 1) {
        console.warn(`Partner dashboard ${PARTNER_ENTITIES[key]} scan hit the page cap`);
      }
    }
    return [...byId.values()];
  } catch (error) {
    console.error(`Partner dashboard ${PARTNER_ENTITIES[key]} read failed:`, error);
    return null;
  }
}

function normalizedBusinessName(value: unknown): string {
  if (typeof value !== 'string') return 'Referred business';
  const name = value.trim().replace(/\s+/g, ' ');
  if (!name) return 'Referred business';
  return name.length > 120 ? `${name.slice(0, 117)}...` : name;
}

async function recentActivityFor(
  commissions: readonly PartnerCommissionDoc[]
): Promise<PartnerDashboardActivity[]> {
  const recent = selectRecentPartnerCommissions(commissions, PARTNER_DASHBOARD_RECENT_LIMIT);
  return Promise.all(
    recent.map(async (commission) => {
      let businessName = 'Referred business';
      try {
        const business = (await withRetry(() =>
          businessesCollection.findOne({ business_id: commission.business_id })
        )) as { business_name?: unknown } | null;
        businessName = normalizedBusinessName(business?.business_name);
      } catch (error) {
        console.error('Partner dashboard business name lookup failed:', error);
      }

      const amount =
        typeof commission.commission_cents === 'number' &&
        Number.isSafeInteger(commission.commission_cents) &&
        commission.commission_cents >= 0
          ? commission.commission_cents
          : null;

      return {
        commissionId: commission.commission_id,
        businessName,
        kind: commission.kind,
        status: commission.status,
        commissionCents: amount,
        earnedAt: commission.earned_at,
      };
    })
  );
}

/**
 * Reads the approved partner's own dashboard. Every source is handled
 * independently: a missing future collection or a transient read failure
 * leaves that card unavailable instead of blanking the whole dashboard.
 */
export async function getPartnerDashboard(
  partner: PartnerDoc,
  now = new Date()
): Promise<PartnerDashboardData> {
  const since = new Date(now.getTime() - THIRTY_DAYS_MS).toISOString();
  const partnerId = partner.partner_id;

  const [clicksTotal, clicksLast30Days, referralsTotal, referralsActive, commissions, payouts] =
    await Promise.all([
      safeCount('clicks', partnerId),
      safeCount('clicks', partnerId, { created_at: { $gte: since } }),
      safeCount('attributions', partnerId),
      safeCount('attributions', partnerId, { status: 'active' }),
      fetchPartnerRows<PartnerCommissionDoc>('commissions', partnerId),
      fetchPartnerRows<PartnerPayoutDoc>('payouts', partnerId),
    ]);

  const commissionSummary = commissions ? summarizePartnerCommissions(commissions) : null;
  const payoutSummary = payouts ? summarizePartnerPayouts(payouts) : null;

  let payoutItems: PartnerPayoutItemDoc[] | null = null;
  if (payouts !== null) {
    try {
      payoutItems = await fetchPartnerPayoutItems(payouts);
    } catch (error) {
      console.error('Partner dashboard payout item lookup failed:', error);
    }
  }
  const payoutBalance =
    commissions && payoutItems ? summarizePartnerPayoutBalance(commissions, payoutItems) : null;

  const recentActivity = commissions ? await recentActivityFor(commissions) : [];

  return {
    clicks: { total: clicksTotal, last30Days: clicksLast30Days },
    referrals: { total: referralsTotal, active: referralsActive },
    commissions: commissionSummary,
    payouts: payoutSummary,
    payoutBalance,
    recentActivity,
    recentActivityAvailable: commissions !== null,
    partial:
      clicksTotal === null ||
      clicksLast30Days === null ||
      referralsTotal === null ||
      referralsActive === null ||
      commissionSummary === null ||
      payoutSummary === null ||
      payoutBalance === null,
  };
}
