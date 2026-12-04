import { PARTNER_ATTRIBUTION_WINDOW_DAYS } from './constants';
import { isValidPartnerCode, normalizePartnerCode } from './ids';

/** The single first-touch referral cookie. The backend click record remains the source of truth. */
export const PARTNER_REFERRAL_COOKIE_NAME = 'nc_partner_ref';
export const PARTNER_REFERRAL_COOKIE_VERSION = 1;
export const PARTNER_REFERRAL_COOKIE_MAX_AGE_SECONDS =
  PARTNER_ATTRIBUTION_WINDOW_DAYS * 24 * 60 * 60;
export const PARTNER_REFERRAL_DESTINATION_PATH = '/';
export const PARTNER_REFERRAL_PATH_PREFIX = '/r/';
export const PARTNER_REFERRAL_FALLBACK_ORIGIN = 'https://www.getnextcall.com';

/** Only campaign parameters are forwarded; arbitrary query strings are discarded. */
export const PARTNER_REFERRAL_UTM_PARAMETERS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
] as const;

const UTM_VALUE_MAX_LENGTH = 200;
const REFERRER_MAX_LENGTH = 512;
const COOKIE_TOKEN_MAX_LENGTH = 2048;
const COOKIE_ID_MAX_LENGTH = 160;
const COOKIE_SECRET_MIN_LENGTH = 16;
const CLOCK_SKEW_MS = 5 * 60 * 1000;

export type PartnerReferralUtmKey = (typeof PARTNER_REFERRAL_UTM_PARAMETERS)[number];

export type PartnerReferralCookiePayload = {
  v: typeof PARTNER_REFERRAL_COOKIE_VERSION;
  click_id: string;
  partner_id: string;
  code: string;
  issued_at: string;
  expires_at: string;
};

export function partnerReferralPathFor(code: string): string {
  const normalized = normalizePartnerCode(code);
  if (!isValidPartnerCode(normalized)) throw new Error('Invalid partner code');
  return `${PARTNER_REFERRAL_PATH_PREFIX}${normalized}`;
}

export function buildPartnerReferralLink(baseUrl: string, code: string): string {
  let base: URL;
  try {
    base = new URL(baseUrl);
  } catch {
    throw new Error('Partner referral base URL is invalid');
  }
  if (base.protocol !== 'http:' && base.protocol !== 'https:') {
    throw new Error('Partner referral base URL must use http or https');
  }
  if (base.username || base.password) {
    throw new Error('Partner referral base URL must not contain credentials');
  }
  return new URL(partnerReferralPathFor(code), base.origin).toString();
}

function singleLine(value: string, maxLength: number): string | null {
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;
  return cleaned.slice(0, maxLength);
}

/** Keep campaign values bounded and free of control characters before forwarding. */
export function sanitizePartnerReferralUtm(value: string | null): string | null {
  if (value === null) return null;
  return singleLine(value, UTM_VALUE_MAX_LENGTH);
}

export function buildPartnerReferralDestination(
  code: string,
  searchParams: URLSearchParams,
  baseUrl: string = PARTNER_REFERRAL_FALLBACK_ORIGIN
): string {
  const destination = new URL(PARTNER_REFERRAL_DESTINATION_PATH, baseUrl);
  const normalized = normalizePartnerCode(code);
  if (!isValidPartnerCode(normalized)) return destination.toString();

  destination.searchParams.set('ref', normalized);
  for (const key of PARTNER_REFERRAL_UTM_PARAMETERS) {
    const value = sanitizePartnerReferralUtm(searchParams.get(key));
    if (value) destination.searchParams.set(key, value);
  }
  return destination.toString();
}

/** Store only the referrer origin and path. Query strings can contain customer text. */
export function safePartnerReferrer(value: string | null | undefined): string | null {
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.username || url.password) return null;
  const safe = `${url.origin}${url.pathname}`;
  return safe.length <= REFERRER_MAX_LENGTH ? safe : null;
}

export function normalizePartnerCountry(value: string | null | undefined): string | null {
  const country = value?.trim().toUpperCase();
  if (!country || !/^[A-Z]{2}$/.test(country)) return null;
  if (country === 'XX' || country === 'ZZ') return null;
  return country;
}

export function createPartnerReferralCookiePayload(
  input: { clickId: string; partnerId: string; code: string },
  now: Date = new Date()
): PartnerReferralCookiePayload {
  const clickId = input.clickId.trim();
  const partnerId = input.partnerId.trim();
  const code = normalizePartnerCode(input.code);
  if (!clickId.startsWith('pclick:') || clickId.length > COOKIE_ID_MAX_LENGTH) {
    throw new Error('Partner click id is invalid');
  }
  if (!partnerId.startsWith('partner:') || partnerId.length > COOKIE_ID_MAX_LENGTH) {
    throw new Error('Partner id is invalid');
  }
  if (!isValidPartnerCode(code)) throw new Error('Invalid partner code');
  if (Number.isNaN(now.getTime())) throw new Error('Referral cookie time is invalid');

  return {
    v: PARTNER_REFERRAL_COOKIE_VERSION,
    click_id: clickId,
    partner_id: partnerId,
    code,
    issued_at: now.toISOString(),
    expires_at: new Date(
      now.getTime() + PARTNER_REFERRAL_COOKIE_MAX_AGE_SECONDS * 1000
    ).toISOString(),
  };
}

function assertCookieSecret(secret: string): void {
  if (secret.trim().length < COOKIE_SECRET_MIN_LENGTH) {
    throw new Error('Partner tracking secret is missing or too short');
  }
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(value: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('Invalid base64url value');
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

function isValidIsoDate(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(new Date(value).getTime());
}

function isValidCookiePayload(value: unknown): value is PartnerReferralCookiePayload {
  if (!value || typeof value !== 'object') return false;
  const payload = value as Partial<PartnerReferralCookiePayload>;
  return (
    payload.v === PARTNER_REFERRAL_COOKIE_VERSION &&
    typeof payload.click_id === 'string' &&
    payload.click_id.startsWith('pclick:') &&
    payload.click_id.length <= COOKIE_ID_MAX_LENGTH &&
    typeof payload.partner_id === 'string' &&
    payload.partner_id.startsWith('partner:') &&
    payload.partner_id.length <= COOKIE_ID_MAX_LENGTH &&
    typeof payload.code === 'string' &&
    isValidPartnerCode(payload.code) &&
    isValidIsoDate(payload.issued_at) &&
    isValidIsoDate(payload.expires_at)
  );
}

export async function signPartnerReferralCookie(
  payload: PartnerReferralCookiePayload,
  secret: string
): Promise<string> {
  assertCookieSecret(secret);
  if (!isValidCookiePayload(payload)) throw new Error('Partner referral cookie payload is invalid');
  const encoded = base64UrlEncode(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = await crypto.subtle.sign(
    'HMAC',
    await hmacKey(secret),
    new TextEncoder().encode(encoded)
  );
  return `${encoded}.${base64UrlEncode(new Uint8Array(signature))}`;
}

export async function verifyPartnerReferralCookie(
  token: string,
  secret: string,
  now: Date = new Date()
): Promise<PartnerReferralCookiePayload | null> {
  assertCookieSecret(secret);
  if (!token || token.length > COOKIE_TOKEN_MAX_LENGTH) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, signaturePart] = parts;
  let signature: Uint8Array<ArrayBuffer>;
  try {
    signature = base64UrlDecode(signaturePart);
  } catch {
    return null;
  }
  if (signature.length !== 32) return null;

  let validSignature = false;
  try {
    validSignature = await crypto.subtle.verify(
      'HMAC',
      await hmacKey(secret),
      signature,
      new TextEncoder().encode(encoded)
    );
  } catch {
    return null;
  }
  if (!validSignature) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(base64UrlDecode(encoded)));
  } catch {
    return null;
  }
  if (!isValidCookiePayload(parsed)) return null;

  const issuedAt = new Date(parsed.issued_at).getTime();
  const expiresAt = new Date(parsed.expires_at).getTime();
  const nowMs = now.getTime();
  if (Number.isNaN(nowMs)) return null;
  if (expiresAt - issuedAt !== PARTNER_REFERRAL_COOKIE_MAX_AGE_SECONDS * 1000) return null;
  if (issuedAt > nowMs + CLOCK_SKEW_MS) return null;
  if (nowMs >= expiresAt) return null;
  return parsed;
}

export function partnerReferralCookieOptions(
  payload: Pick<PartnerReferralCookiePayload, 'expires_at'>,
  secure: boolean = process.env.NODE_ENV === 'production'
) {
  return {
    httpOnly: true,
    secure,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: PARTNER_REFERRAL_COOKIE_MAX_AGE_SECONDS,
    expires: new Date(payload.expires_at),
  };
}
