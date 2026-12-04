import 'server-only';

import { withRetry } from '@/lib/astra';
import { PARTNER_ENTITIES } from './constants';
import {
  buildAdminCommissionRow,
  matchesAdminCommissionFilters,
  summarizeAdminCommissionRows,
  type AdminCommissionFilters,
  type AdminCommissionRow,
  type AdminCommissionStats,
} from './admin-commissions';
import {
  fetchAllCommissionsForAdmin,
  fetchAllPartnersForAdmin,
  fetchAllPayoutItemsForAdmin,
  fetchAllPayoutsForAdmin,
  fetchBusinessNamesForAdmin,
  fetchPayoutsByIdForAdmin,
} from './admin-data';
import { normalizeAdminSearch } from './admin-ops';
import { getPartnerCollection, getPartnerById } from './store';
import type {
  PartnerCommissionDoc,
  PartnerCommissionReversalDoc,
  PartnerDoc,
  PartnerPayoutDoc,
  PartnerPayoutItemDoc,
} from './types';

export type AdminCommissionListData = {
  rows: AdminCommissionRow[];
  stats: AdminCommissionStats;
  financialsAvailable: boolean;
  partial: boolean;
};

export type AdminCommissionDetailData = {
  row: AdminCommissionRow;
  reversals: PartnerCommissionReversalDoc[];
  financialsAvailable: boolean;
  partial: boolean;
};

function commissionIdOf(commission: PartnerCommissionDoc): string {
  return typeof commission.commission_id === 'string'
    ? commission.commission_id.trim()
    : typeof commission._id === 'string'
      ? commission._id.trim()
      : '';
}

function sortRows(rows: AdminCommissionRow[]): AdminCommissionRow[] {
  return [...rows].sort((a, b) => {
    const diff = Date.parse(b.earnedAt) - Date.parse(a.earnedAt);
    return Number.isFinite(diff) && diff !== 0 ? diff : b.commissionId.localeCompare(a.commissionId);
  });
}

export async function listAdminCommissionsForAdmin(
  filters: AdminCommissionFilters
): Promise<AdminCommissionListData> {
  const q = normalizeAdminSearch(filters.q);
  const commissions = await fetchAllCommissionsForAdmin();

  let partners: PartnerDoc[] = [];
  let payouts: PartnerPayoutDoc[] = [];
  let items: PartnerPayoutItemDoc[] = [];
  let financialsAvailable = true;
  let partial = false;

  try {
    [partners, payouts, items] = await Promise.all([
      fetchAllPartnersForAdmin(),
      fetchAllPayoutsForAdmin(),
      fetchAllPayoutItemsForAdmin(),
    ]);
  } catch (error) {
    console.error('Admin commission joins failed:', error);
    financialsAvailable = false;
    partial = true;
  }

  const partnersById = new Map<string, PartnerDoc>();
  for (const partner of partners) {
    if (typeof partner.partner_id === 'string' && partner.partner_id.trim()) {
      partnersById.set(partner.partner_id.trim(), partner);
    }
  }

  let businessNames = new Map<string, string>();
  try {
    businessNames = await fetchBusinessNamesForAdmin(
      commissions.map((commission) =>
        typeof commission.business_id === 'string' ? commission.business_id : ''
      )
    );
  } catch (error) {
    console.error('Admin commission business lookup failed:', error);
    partial = true;
  }

  const itemsByCommission = new Map<string, PartnerPayoutItemDoc[]>();
  for (const item of items) {
    const commissionId = typeof item.commission_id === 'string' ? item.commission_id.trim() : '';
    if (!commissionId) continue;
    const list = itemsByCommission.get(commissionId) ?? [];
    list.push(item);
    itemsByCommission.set(commissionId, list);
  }

  const rows = sortRows(
    commissions
      .map((commission) => {
        const commissionId = commissionIdOf(commission);
        const partnerId =
          typeof commission.partner_id === 'string' ? commission.partner_id.trim() : '';
        return buildAdminCommissionRow({
          commission,
          partner: partnersById.get(partnerId) ?? null,
          businessName: businessNames.get(commission.business_id) ?? null,
          items: itemsByCommission.get(commissionId) ?? [],
          payouts,
        });
      })
      .filter((row) =>
        matchesAdminCommissionFilters(row, {
          q,
          status: filters.status,
          feeStatus: filters.feeStatus,
          partnerId: filters.partnerId,
        })
      )
  );

  return {
    rows,
    stats: summarizeAdminCommissionRows(rows),
    financialsAvailable,
    partial: partial || !financialsAvailable,
  };
}

export async function getAdminCommissionForAdmin(
  commissionId: string
): Promise<AdminCommissionDetailData | null> {
  const id = commissionId.trim();
  if (!id) return null;

  const commissions = getPartnerCollection('commissions');
  let commission = (await withRetry(() =>
    commissions.findOne({ _id: id, entity: PARTNER_ENTITIES.commissions })
  )) as PartnerCommissionDoc | null;
  if (!commission) {
    commission = (await withRetry(() =>
      commissions.findOne({ commission_id: id, entity: PARTNER_ENTITIES.commissions })
    )) as PartnerCommissionDoc | null;
  }
  if (!commission) return null;

  const resolvedId = commissionIdOf(commission);
  let partial = false;
  let financialsAvailable = true;

  let items: PartnerPayoutItemDoc[] = [];
  try {
    items = (await withRetry(() =>
      getPartnerCollection('payoutItems')
        .find(
          { entity: PARTNER_ENTITIES.payoutItems, commission_id: resolvedId },
          { limit: 1000 }
        )
        .toArray()
    )) as PartnerPayoutItemDoc[];
  } catch (error) {
    console.error('Admin commission payout item lookup failed:', error);
    financialsAvailable = false;
    partial = true;
  }

  let payouts: PartnerPayoutDoc[] = [];
  try {
    payouts = await fetchPayoutsByIdForAdmin(
      items.map((item) => (typeof item.payout_id === 'string' ? item.payout_id : ''))
    );
  } catch (error) {
    console.error('Admin commission payout lookup failed:', error);
    financialsAvailable = false;
    partial = true;
  }

  let partner: PartnerDoc | null = null;
  try {
    const partnerId =
      typeof commission.partner_id === 'string' ? commission.partner_id.trim() : '';
    partner = partnerId ? await getPartnerById(partnerId) : null;
  } catch (error) {
    console.error('Admin commission partner lookup failed:', error);
    partial = true;
  }

  let businessNames = new Map<string, string>();
  try {
    businessNames = await fetchBusinessNamesForAdmin([
      typeof commission.business_id === 'string' ? commission.business_id : '',
    ]);
  } catch (error) {
    console.error('Admin commission business lookup failed:', error);
    partial = true;
  }

  let reversals: PartnerCommissionReversalDoc[] = [];
  try {
    reversals = (await withRetry(() =>
      getPartnerCollection('commissionReversals')
        .find(
          { entity: PARTNER_ENTITIES.commissionReversals, commission_id: resolvedId },
          { sort: { created_at: 1 }, limit: 1000 }
        )
        .toArray()
    )) as PartnerCommissionReversalDoc[];
  } catch (error) {
    console.error('Admin commission reversal lookup failed:', error);
    partial = true;
  }

  return {
    row: buildAdminCommissionRow({
      commission,
      partner,
      businessName: businessNames.get(commission.business_id) ?? null,
      items,
      payouts,
    }),
    reversals,
    financialsAvailable,
    partial,
  };
}