import 'server-only';

import { getCollection, withRetry } from '@/lib/astra';
import {
  PARTNER_COLLECTIONS,
  PARTNER_DEFAULT_SETTINGS_ID,
  PARTNER_ENTITIES,
  PARTNER_EARNING_STATUSES,
  type PartnerCollectionKey,
} from './constants';
import { codeReservationIdFor, isValidPartnerCode, normalizePartnerCode } from './ids';
import { buildDefaultPartnerSettings } from './policy';
import type { PartnerCodeReservationDoc, PartnerDoc, PartnerSettingsDoc } from './types';

export function getPartnerCollection(key: PartnerCollectionKey): any {
  return getCollection(PARTNER_COLLECTIONS[key]);
}

export async function getPartnerSettings(): Promise<PartnerSettingsDoc> {
  const found = (await withRetry(() =>
    getPartnerCollection('settings').findOne({ _id: PARTNER_DEFAULT_SETTINGS_ID })
  )) as PartnerSettingsDoc | null;
  const defaults = buildDefaultPartnerSettings();
  return found ? { ...defaults, ...found } : defaults;
}

export async function savePartnerSettings(
  patch: Partial<Omit<PartnerSettingsDoc, '_id' | 'updated_at'>>,
  actor: string
): Promise<PartnerSettingsDoc> {
  if (!actor.trim()) throw new Error('Settings actor is required');
  const now = new Date().toISOString();
  const update = {
    ...patch,
    _id: PARTNER_DEFAULT_SETTINGS_ID,
    entity: PARTNER_ENTITIES.settings,
    updated_by: actor.trim(),
    updated_at: now,
  };
  await withRetry(() =>
    getPartnerCollection('settings').updateOne(
      { _id: PARTNER_DEFAULT_SETTINGS_ID },
      { $set: update },
      { upsert: true }
    )
  );
  return getPartnerSettings();
}

export function isDuplicateKeyError(err: unknown): boolean {
  const error = err as { name?: string; message?: string };
  const message = String(error?.message ?? '').toLowerCase();
  return (
    error?.name === 'DuplicateKeyError' ||
    message.includes('already exists') ||
    message.includes('duplicate') ||
    message.includes('unique') ||
    message.includes('conflict')
  );
}

/**
 * Partner code uniqueness cannot be enforced by an index in Astra collections
 * (only `_id` is unique), so reserve the code as a deterministic `_id`.
 * Returns false when another application/partner already owns the code.
 */
export async function reservePartnerCode(code: string, partnerId: string): Promise<boolean> {
  const normalized = normalizePartnerCode(code);
  if (!isValidPartnerCode(normalized)) throw new Error('Invalid partner code');
  const doc: PartnerCodeReservationDoc = {
    _id: codeReservationIdFor(normalized),
    entity: PARTNER_ENTITIES.codeReservations,
    code: normalized,
    partner_id: partnerId.trim(),
    created_at: new Date().toISOString(),
  };
  if (!doc.partner_id) throw new Error('Partner id is required');
  try {
    await withRetry(() => getPartnerCollection('codeReservations').insertOne(doc));
    return true;
  } catch (err) {
    if (isDuplicateKeyError(err)) return false;
    throw err;
  }
}

export async function releasePartnerCode(code: string, partnerId: string): Promise<void> {
  if (!partnerId.trim()) throw new Error('Partner id is required');
  await withRetry(() =>
    getPartnerCollection('codeReservations').deleteOne({
      _id: codeReservationIdFor(code),
      partner_id: partnerId.trim(),
    })
  );
}

export async function getPartnerById(partnerId: string): Promise<PartnerDoc | null> {
  const id = partnerId.trim();
  if (!id) throw new Error('Partner id is required');
  return (await withRetry(() =>
    getPartnerCollection('partners').findOne({
      _id: id,
      entity: PARTNER_ENTITIES.partners,
    })
  )) as PartnerDoc | null;
}

export async function getPartnerByClerkUserId(clerkUserId: string): Promise<PartnerDoc | null> {
  return (await withRetry(() =>
    getPartnerCollection('partners').findOne({
      entity: PARTNER_ENTITIES.partners,
      clerk_user_id: clerkUserId.trim(),
    })
  )) as PartnerDoc | null;
}

/**
 * Lookup by partner code. `approved` partners are active in the program; `left`
 * partners keep earning on already-attributed customers but get no new ones
 * (see partnerCanEarnCommissions / partnerCanReceiveReferrals).
 */
export async function getPartnerByCode(code: string): Promise<PartnerDoc | null> {
  return (await withRetry(() =>
    getPartnerCollection('partners').findOne({
      entity: PARTNER_ENTITIES.partners,
      code: normalizePartnerCode(code),
      status: { $in: PARTNER_EARNING_STATUSES },
    })
  )) as PartnerDoc | null;
}
