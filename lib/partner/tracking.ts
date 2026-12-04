import 'server-only';

import crypto from 'node:crypto';
import { isIP } from 'node:net';

import { normalizePartnerCountry } from './referral';

const TRACKING_SECRET_MIN_LENGTH = 16;

/**
 * A dedicated PARTNER_COOKIE_SECRET is preferred. Falling back to the Clerk
 * secret keeps existing deployments working without a new required value.
 * Tracking fails closed (no cookie, no hashes) when neither is configured.
 */
export function getPartnerTrackingSecret(): string | null {
  const secret =
    process.env.PARTNER_COOKIE_SECRET?.trim() || process.env.CLERK_SECRET_KEY?.trim() || '';
  return secret.length >= TRACKING_SECRET_MIN_LENGTH ? secret : null;
}

export function hashPartnerTrackingValue(
  value: string | null | undefined,
  scope: 'ip' | 'user-agent',
  secret: string | null = getPartnerTrackingSecret()
): string | null {
  const trimmed = value?.trim();
  if (!trimmed || !secret) return null;
  return crypto
    .createHmac('sha256', secret)
    .update(`nextcall.partner.click.${scope}.v1\n${trimmed}`)
    .digest('hex');
}

export function readPartnerClientIp(headers: Headers): string | null {
  const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const candidates = [forwarded, headers.get('x-real-ip')?.trim()];
  for (const candidate of candidates) {
    if (candidate && isIP(candidate)) return candidate;
  }
  return null;
}

export function readPartnerCountry(headers: Headers): string | null {
  return normalizePartnerCountry(
    headers.get('x-vercel-ip-country') || headers.get('cf-ipcountry')
  );
}
