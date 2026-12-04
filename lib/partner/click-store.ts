import 'server-only';

import { withRetry } from '@/lib/astra';
import { PARTNER_ENTITIES } from './constants';
import { newClickId } from './ids';
import { getPartnerCollection } from './store';
import type { PartnerClickDoc } from './types';

const PATH_MAX_LENGTH = 500;
const REFERRER_MAX_LENGTH = 512;
const HASH_PATTERN = /^[a-f0-9]{64}$/;

export type PartnerClickInput = {
  partnerId: string;
  code: string;
  path: string;
  referrer?: string | null;
  country?: string | null;
  ipHash?: string | null;
  uaHash?: string | null;
};

function optionalText(value: string | null | undefined, maxLength: number): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLength);
}

function optionalHash(value: string | null | undefined): string | undefined {
  return value && HASH_PATTERN.test(value) ? value : undefined;
}

export async function getPartnerClickById(clickId: string): Promise<PartnerClickDoc | null> {
  const id = clickId.trim();
  if (!id.startsWith('pclick:') || id.length > 160) return null;
  return (await withRetry(() =>
    getPartnerCollection('clicks').findOne({
      _id: id,
      entity: PARTNER_ENTITIES.clicks,
    })
  )) as PartnerClickDoc | null;
}

export async function recordPartnerClick(input: PartnerClickInput): Promise<PartnerClickDoc> {
  const clickId = newClickId();
  const path = input.path.trim();
  if (!path.startsWith('/') || path.length > PATH_MAX_LENGTH) {
    throw new Error('Partner click path is invalid');
  }

  const doc: PartnerClickDoc = {
    _id: clickId,
    entity: PARTNER_ENTITIES.clicks,
    click_id: clickId,
    partner_id: input.partnerId.trim(),
    code: input.code.trim().toUpperCase(),
    path,
    created_at: new Date().toISOString(),
  };
  if (!doc.partner_id) throw new Error('Partner id is required');

  const referrer = optionalText(input.referrer, REFERRER_MAX_LENGTH);
  const country = optionalText(input.country, 2)?.toUpperCase();
  const ipHash = optionalHash(input.ipHash);
  const uaHash = optionalHash(input.uaHash);
  if (referrer) doc.referrer = referrer;
  if (country && /^[A-Z]{2}$/.test(country)) doc.country = country;
  if (ipHash) doc.ip_hash = ipHash;
  if (uaHash) doc.ua_hash = uaHash;

  await withRetry(() => getPartnerCollection('clicks').insertOne(doc));
  return doc;
}
