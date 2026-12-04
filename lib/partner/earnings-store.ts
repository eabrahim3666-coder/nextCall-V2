import 'server-only';

import { businessesCollection, withRetry } from '@/lib/astra';
import { PARTNER_ENTITIES } from './constants';
import {
  buildPartnerLedgerRows,
  buildPartnerStatements,
  summarizePartnerEarnings,
  type PartnerEarningsSummary,
  type PartnerLedgerRow,
  type PartnerStatementSummary,
} from './earnings';
import { getPartnerCollection } from './store';
import type {
  PartnerCommissionDoc,
  PartnerDoc,
  PartnerPayoutDoc,
  PartnerPayoutItemDoc,
} from './types';

const PAGE_SIZE = 500;
const MAX_PAGES = 40;
const BUSINESS_LOOKUP_CHUNK = 100;
const PAYOUT_ITEM_CHUNK = 100;

export type PartnerEarningsData = {
  rows: PartnerLedgerRow[];
  summary: PartnerEarningsSummary;
  statements: PartnerStatementSummary[];
  /** A business-name or paid-item read failed; totals may be incomplete. */
  partial: boolean;
};

async function fetchCommissionRows(partnerId: string): Promise<PartnerCommissionDoc[]> {
  const byId = new Map<string, PartnerCommissionDoc>();
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const rows = (await withRetry(() =>
      getPartnerCollection('commissions')
        .find(
          { entity: PARTNER_ENTITIES.commissions, partner_id: partnerId },
          { sort: { earned_at: -1 }, limit: PAGE_SIZE, skip: page * PAGE_SIZE }
        )
        .toArray()
    )) as PartnerCommissionDoc[];

    let added = 0;
    for (const row of rows) {
      const id = String(row._id ?? row.commission_id ?? '');
      if (id && !byId.has(id)) {
        byId.set(id, row);
        added += 1;
      }
    }
    if (rows.length < PAGE_SIZE || added === 0) break;
    if (page === MAX_PAGES - 1) {
      console.warn('Partner earnings commission scan hit the page cap');
    }
  }
  return [...byId.values()];
}

async function fetchPayoutRows(partnerId: string): Promise<PartnerPayoutDoc[]> {
  const byId = new Map<string, PartnerPayoutDoc>();
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const rows = (await withRetry(() =>
      getPartnerCollection('payouts')
        .find(
          { entity: PARTNER_ENTITIES.payouts, partner_id: partnerId },
          { sort: { requested_at: -1 }, limit: PAGE_SIZE, skip: page * PAGE_SIZE }
        )
        .toArray()
    )) as PartnerPayoutDoc[];

    let added = 0;
    for (const row of rows) {
      const id = String(row._id ?? row.payout_id ?? '');
      if (id && !byId.has(id)) {
        byId.set(id, row);
        added += 1;
      }
    }
    if (rows.length < PAGE_SIZE || added === 0) break;
    if (page === MAX_PAGES - 1) {
      console.warn('Partner earnings payout scan hit the page cap');
    }
  }
  return [...byId.values()];
}

async function fetchPaidPayoutItems(
  payouts: readonly PartnerPayoutDoc[]
): Promise<PartnerPayoutItemDoc[]> {
  // A payout item can only count as paid when its parent payout is paid.
  const payoutIds = [
    ...new Set(
      payouts
        .filter((payout) => payout.status === 'paid')
        .map((payout) => payout.payout_id)
        .filter(Boolean)
    ),
  ];
  const byId = new Map<string, PartnerPayoutItemDoc>();

  for (let offset = 0; offset < payoutIds.length; offset += PAYOUT_ITEM_CHUNK) {
    const chunk = payoutIds.slice(offset, offset + PAYOUT_ITEM_CHUNK);
    const rows = (await withRetry(() =>
      getPartnerCollection('payoutItems')
        .find(
          { entity: PARTNER_ENTITIES.payoutItems, payout_id: { $in: chunk }, status: 'paid' },
          { limit: 5000 }
        )
        .toArray()
    )) as PartnerPayoutItemDoc[];
    for (const row of rows) {
      const id = String(row._id ?? row.payout_item_id ?? '');
      if (id) byId.set(id, row);
    }
  }
  return [...byId.values()];
}

async function fetchBusinessNames(
  businessIds: readonly string[]
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  const ids = [...new Set(businessIds.filter(Boolean))];
  for (let offset = 0; offset < ids.length; offset += BUSINESS_LOOKUP_CHUNK) {
    const chunk = ids.slice(offset, offset + BUSINESS_LOOKUP_CHUNK);
    const businesses = (await withRetry(() =>
      businessesCollection
        .find(
          { business_id: { $in: chunk } },
          { projection: { business_id: 1, business_name: 1 }, limit: chunk.length }
        )
        .toArray()
    )) as { business_id?: unknown; business_name?: unknown }[];
    for (const business of businesses) {
      if (typeof business.business_id !== 'string') continue;
      if (typeof business.business_name !== 'string' || !business.business_name.trim()) continue;
      names.set(business.business_id, business.business_name.trim());
    }
  }
  return names;
}

/** Reads the approved partner's own commissions, payouts, and paid items. */
export async function getPartnerEarnings(
  partner: PartnerDoc,
  now: Date = new Date()
): Promise<PartnerEarningsData> {
  const [commissions, payouts] = await Promise.all([
    fetchCommissionRows(partner.partner_id),
    fetchPayoutRows(partner.partner_id),
  ]);

  let partial = false;
  let names = new Map<string, string>();
  try {
    names = await fetchBusinessNames(commissions.map((commission) => commission.business_id));
  } catch (error) {
    console.error('Partner earnings business name lookup failed:', error);
    partial = true;
  }

  let payoutItems: PartnerPayoutItemDoc[] = [];
  try {
    payoutItems = await fetchPaidPayoutItems(payouts);
  } catch (error) {
    console.error('Partner earnings payout item lookup failed:', error);
    partial = true;
  }

  const rows = buildPartnerLedgerRows(commissions, names);
  return {
    rows,
    summary: summarizePartnerEarnings(rows, payouts),
    statements: buildPartnerStatements(rows, payoutItems, now),
    partial,
  };
}
