import 'server-only';

import {
  adminSearchMatches,
  buildAdminPartnerDirectoryRow,
  normalizeAdminSearch,
  summarizeAdminPartnerRows,
  type AdminPartnerDirectoryRow,
  type AdminPartnerStats,
} from './admin-ops';
import { buildAdminCommissionRow, type AdminCommissionRow } from './admin-commissions';
import {
  fetchAllCommissionsForAdmin,
  fetchAllPartnersForAdmin,
  fetchAllPayoutItemsForAdmin,
  fetchAllPayoutsForAdmin,
  fetchBusinessNamesForAdmin,
} from './admin-data';
import { fetchPartnerCommissionRows, fetchPartnerPayoutItems, fetchPartnerPayoutRows } from './earnings-store';
import { buildPartnerPayoutDisplayRows, type PartnerPayoutDisplayRow } from './payouts';
import { getPartnerById } from './store';
import type { PartnerStatus } from './constants';
import type { PartnerCommissionDoc, PartnerDoc, PartnerPayoutItemDoc } from './types';

export type AdminPartnerListFilters = {
  q: string;
  status?: PartnerStatus;
};

export type AdminPartnerListData = {
  rows: AdminPartnerDirectoryRow[];
  stats: AdminPartnerStats;
  financialsAvailable: boolean;
  partial: boolean;
};

export type AdminPartnerDetailData = {
  partner: PartnerDoc;
  row: AdminPartnerDirectoryRow;
  commissions: AdminCommissionRow[];
  payouts: PartnerPayoutDisplayRow[];
  financialsAvailable: boolean;
  partial: boolean;
};

function sortRowsNewest(rows: AdminPartnerDirectoryRow[]): AdminPartnerDirectoryRow[] {
  return [...rows].sort((a, b) => {
    const aTime = Date.parse(a.createdAt);
    const bTime = Date.parse(b.createdAt);
    const diff = (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0);
    return diff !== 0 ? diff : a.code.localeCompare(b.code);
  });
}

export async function listAdminPartnersForAdmin(
  filters: AdminPartnerListFilters = { q: '' }
): Promise<AdminPartnerListData> {
  const q = normalizeAdminSearch(filters.q);
  const partners = await fetchAllPartnersForAdmin();

  let commissions: PartnerCommissionDoc[] = [];
  let payoutItems: PartnerPayoutItemDoc[] = [];
  let financialsAvailable = true;
  try {
    [commissions, payoutItems] = await Promise.all([
      fetchAllCommissionsForAdmin(),
      fetchAllPayoutItemsForAdmin(),
    ]);
  } catch (error) {
    console.error('Admin partner directory financial scan failed:', error);
    financialsAvailable = false;
  }

  const commissionsByPartner = new Map<string, PartnerCommissionDoc[]>();
  for (const commission of commissions) {
    const partnerId = typeof commission.partner_id === 'string' ? commission.partner_id.trim() : '';
    if (!partnerId) continue;
    const list = commissionsByPartner.get(partnerId) ?? [];
    list.push(commission);
    commissionsByPartner.set(partnerId, list);
  }

  const itemsByPartner = new Map<string, PartnerPayoutItemDoc[]>();
  if (financialsAvailable) {
    try {
      const payouts = await fetchAllPayoutsForAdmin();
      const partnerByPayout = new Map<string, string>();
      for (const payout of payouts) {
        const payoutId = typeof payout.payout_id === 'string' ? payout.payout_id.trim() : '';
        const partnerId = typeof payout.partner_id === 'string' ? payout.partner_id.trim() : '';
        if (payoutId && partnerId) partnerByPayout.set(payoutId, partnerId);
      }
      for (const item of payoutItems) {
        const partnerId = partnerByPayout.get(item.payout_id);
        if (!partnerId) continue;
        const list = itemsByPartner.get(partnerId) ?? [];
        list.push(item);
        itemsByPartner.set(partnerId, list);
      }
    } catch (error) {
      console.error('Admin partner directory payout scan failed:', error);
      financialsAvailable = false;
    }
  }

  const allRows = partners
    .map((partner) => {
      const partnerId = typeof partner.partner_id === 'string' ? partner.partner_id.trim() : '';
      return buildAdminPartnerDirectoryRow({
        partner,
        commissions: commissionsByPartner.get(partnerId) ?? [],
        payoutItems: itemsByPartner.get(partnerId) ?? [],
        financialsAvailable,
      });
    });

  const rows = sortRowsNewest(
    allRows.filter((row) => {
      if (filters.status && row.status !== filters.status) return false;
      return adminSearchMatches(
        q,
        row.businessName,
        row.email,
        row.code,
        row.partnerId,
        row.country
      );
    })
  );

  return {
    rows,
    stats: summarizeAdminPartnerRows(allRows),
    financialsAvailable,
    partial: !financialsAvailable,
  };
}

export async function getAdminPartnerDetail(
  partnerId: string
): Promise<AdminPartnerDetailData | null> {
  const id = partnerId.trim();
  if (!id) return null;
  const partner = await getPartnerById(id);
  if (!partner) return null;

  let partial = false;
  const commissions = await fetchPartnerCommissionRows(id);

  let payouts: Awaited<ReturnType<typeof fetchPartnerPayoutRows>> = [];
  let payoutItems: PartnerPayoutItemDoc[] = [];
  let financialsAvailable = true;
  try {
    payouts = await fetchPartnerPayoutRows(id);
    payoutItems = await fetchPartnerPayoutItems(payouts);
  } catch (error) {
    console.error('Admin partner detail payout scan failed:', error);
    financialsAvailable = false;
    partial = true;
  }

  let businessNames = new Map<string, string>();
  try {
    businessNames = await fetchBusinessNamesForAdmin(
      commissions.map((commission) =>
        typeof commission.business_id === 'string' ? commission.business_id : ''
      )
    );
  } catch (error) {
    console.error('Admin partner detail business lookup failed:', error);
    partial = true;
  }

  const row = buildAdminPartnerDirectoryRow({
    partner,
    commissions,
    payoutItems,
    financialsAvailable,
  });

  const commissionRows = commissions
    .map((commission) =>
      buildAdminCommissionRow({
        commission,
        partner,
        businessName: businessNames.get(commission.business_id) ?? null,
        items: payoutItems.filter((item) => item.commission_id === commission.commission_id),
        payouts,
      })
    )
    .sort((a, b) => {
      const diff = Date.parse(b.earnedAt) - Date.parse(a.earnedAt);
      return Number.isFinite(diff) && diff !== 0 ? diff : b.commissionId.localeCompare(a.commissionId);
    });

  return {
    partner,
    row,
    commissions: commissionRows,
    payouts: buildPartnerPayoutDisplayRows(payouts, payoutItems),
    financialsAvailable,
    partial,
  };
}