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
  /** Payout items drive payable/reserved balances; a failed read must pause requests. */
  payoutItemsAvailable: boolean;
  /** A business-name or payout-item read failed; totals may be incomplete. */
  partial: boolean;
};

export async function fetchPartnerCommissionRows(
  partnerId: string
): Promise<PartnerCommissionDoc[]> {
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

    let duplicateSeen = false;
    for (const row of rows) {
      const id = String(row._id ?? row.commission_id ?? '');
      if (!id) continue;
      if (byId.has(id)) {
        duplicateSeen = true;
      } else {
        byId.set(id, row);
      }
    }
    if (duplicateSeen) {
      throw new Error('Partner commission scan returned duplicate rows; refusing incomplete totals');
    }
    if (rows.length < PAGE_SIZE) break;
    if (page === MAX_PAGES - 1) {
      throw new Error('Partner commission scan hit the page cap; refusing incomplete totals');
    }
  }
  return [...byId.values()];
}

export async function fetchPartnerPayoutRows(partnerId: string): Promise<PartnerPayoutDoc[]> {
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

    let duplicateSeen = false;
    for (const row of rows) {
      const id = String(row._id ?? row.payout_id ?? '');
      if (!id) continue;
      if (byId.has(id)) {
        duplicateSeen = true;
      } else {
        byId.set(id, row);
      }
    }
    if (duplicateSeen) {
      throw new Error('Partner payout scan returned duplicate rows; refusing incomplete totals');
    }
    if (rows.length < PAGE_SIZE) break;
    if (page === MAX_PAGES - 1) {
      throw new Error('Partner payout scan hit the page cap; refusing incomplete totals');
    }
  }
  return [...byId.values()];
}

export async function fetchPartnerPayoutItems(
  payouts: readonly PartnerPayoutDoc[]
): Promise<PartnerPayoutItemDoc[]> {
  // All item states are needed: allocated items reserve payable commission and
  // paid items are held against their commission forever. Callers that build
  // statements filter on status themselves.
  const payoutIds = [
    ...new Set(payouts.map((payout) => payout.payout_id).filter(Boolean)),
  ];
  const byId = new Map<string, PartnerPayoutItemDoc>();

  for (let offset = 0; offset < payoutIds.length; offset += PAYOUT_ITEM_CHUNK) {
    const chunk = payoutIds.slice(offset, offset + PAYOUT_ITEM_CHUNK);
    const rows = (await withRetry(() =>
      getPartnerCollection('payoutItems')
        .find(
          { entity: PARTNER_ENTITIES.payoutItems, payout_id: { $in: chunk } },
          { limit: 5000 }
        )
        .toArray()
    )) as PartnerPayoutItemDoc[];
    if (rows.length >= 5000) {
      throw new Error('Partner payout-item scan hit the page cap; refusing incomplete totals');
    }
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
    fetchPartnerCommissionRows(partner.partner_id),
    fetchPartnerPayoutRows(partner.partner_id),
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
  let payoutItemsAvailable = true;
  try {
    payoutItems = await fetchPartnerPayoutItems(payouts);
  } catch (error) {
    console.error('Partner earnings payout item lookup failed:', error);
    payoutItemsAvailable = false;
    partial = true;
  }

  const rows = buildPartnerLedgerRows(commissions, names);
  const summary = summarizePartnerEarnings(rows, payouts, payoutItems);
  if (!payoutItemsAvailable) {
    // Never show an over-optimistic requestable balance after a failed read.
    summary.payableCents = 0;
    summary.reservedCents = 0;
    summary.negativeCarryCents = 0;
  }
  return {
    rows,
    summary,
    statements: buildPartnerStatements(rows, payoutItems, now),
    payoutItemsAvailable,
    partial,
  };
}
