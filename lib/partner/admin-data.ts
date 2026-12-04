import 'server-only';

import { businessesCollection, withRetry } from '@/lib/astra';
import { PARTNER_ENTITIES } from './constants';
import { getPartnerCollection } from './store';
import type {
  PartnerCommissionDoc,
  PartnerDoc,
  PartnerPayoutDoc,
  PartnerPayoutItemDoc,
} from './types';

const PAGE_SIZE = 500;
const MAX_PAGES = 40;
const LOOKUP_CHUNK = 100;

type Identified = { _id?: unknown };

function keyOf(row: Identified): string {
  return typeof row._id === 'string' ? row._id.trim() : '';
}

async function scanEntity<T extends Identified>(input: {
  collection: 'partners' | 'commissions' | 'payouts' | 'payoutItems';
  entity: string;
  sortField: string;
}): Promise<T[]> {
  const byId = new Map<string, T>();
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const rows = (await withRetry(() =>
      getPartnerCollection(input.collection)
        .find(
          { entity: input.entity },
          { sort: { [input.sortField]: -1 }, limit: PAGE_SIZE, skip: page * PAGE_SIZE }
        )
        .toArray()
    )) as T[];

    let duplicateSeen = false;
    for (const row of rows) {
      const key = keyOf(row);
      if (!key) continue;
      if (byId.has(key)) {
        duplicateSeen = true;
      } else {
        byId.set(key, row);
      }
    }
    if (duplicateSeen) {
      throw new Error(
        `Admin partner ${input.collection} scan returned duplicate rows; refusing incomplete totals`
      );
    }
    if (rows.length < PAGE_SIZE) break;
    if (page === MAX_PAGES - 1) {
      throw new Error(
        `Admin partner ${input.collection} scan hit the page cap; refusing incomplete totals`
      );
    }
  }
  return [...byId.values()];
}

export async function fetchAllPartnersForAdmin(): Promise<PartnerDoc[]> {
  return scanEntity<PartnerDoc>({
    collection: 'partners',
    entity: PARTNER_ENTITIES.partners,
    sortField: 'created_at',
  });
}

export async function fetchAllCommissionsForAdmin(): Promise<PartnerCommissionDoc[]> {
  return scanEntity<PartnerCommissionDoc>({
    collection: 'commissions',
    entity: PARTNER_ENTITIES.commissions,
    sortField: 'earned_at',
  });
}

export async function fetchAllPayoutsForAdmin(): Promise<PartnerPayoutDoc[]> {
  return scanEntity<PartnerPayoutDoc>({
    collection: 'payouts',
    entity: PARTNER_ENTITIES.payouts,
    sortField: 'requested_at',
  });
}

export async function fetchAllPayoutItemsForAdmin(): Promise<PartnerPayoutItemDoc[]> {
  return scanEntity<PartnerPayoutItemDoc>({
    collection: 'payoutItems',
    entity: PARTNER_ENTITIES.payoutItems,
    sortField: 'created_at',
  });
}

export async function fetchBusinessNamesForAdmin(
  businessIds: readonly string[]
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  const ids = [...new Set(businessIds.map((id) => id.trim()).filter(Boolean))];
  for (let offset = 0; offset < ids.length; offset += LOOKUP_CHUNK) {
    const chunk = ids.slice(offset, offset + LOOKUP_CHUNK);
    const businesses = (await withRetry(() =>
      businessesCollection.find(
          { business_id: { $in: chunk } },
          { projection: { business_id: 1, business_name: 1 }, limit: chunk.length }
        )
        .toArray()
    )) as { business_id?: unknown; business_name?: unknown }[];
    for (const business of businesses) {
      if (typeof business.business_id !== 'string') continue;
      if (business.business_name !== undefined && typeof business.business_name !== 'string') continue;
      names.set(business.business_id, business.business_name?.trim() || 'Referred business');
    }
  }
  return names;
}

export async function fetchPayoutsByIdForAdmin(
  payoutIds: readonly string[]
): Promise<PartnerPayoutDoc[]> {
  const ids = [...new Set(payoutIds.map((id) => id.trim()).filter(Boolean))];
  if (ids.length === 0) return [];
  const rows: PartnerPayoutDoc[] = [];
  for (let offset = 0; offset < ids.length; offset += LOOKUP_CHUNK) {
    const chunk = ids.slice(offset, offset + LOOKUP_CHUNK);
    const found = (await withRetry(() =>
      getPartnerCollection('payouts')
        .find(
          { entity: PARTNER_ENTITIES.payouts, payout_id: { $in: chunk } },
          { limit: 1000 }
        )
        .toArray()
    )) as PartnerPayoutDoc[];
    rows.push(...found);
  }
  return rows;
}