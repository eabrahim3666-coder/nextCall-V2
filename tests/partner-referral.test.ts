import { describe, expect, it } from 'vitest';

import {
  buildPartnerReferralDestination,
  buildPartnerReferralLink,
  createPartnerReferralCookiePayload,
  normalizePartnerCountry,
  PARTNER_REFERRAL_COOKIE_MAX_AGE_SECONDS,
  PARTNER_REFERRAL_COOKIE_NAME,
  partnerReferralCookieOptions,
  partnerReferralPathFor,
  safePartnerReferrer,
  sanitizePartnerReferralUtm,
  signPartnerReferralCookie,
  verifyPartnerReferralCookie,
} from '../lib/partner/referral';

const CODE = 'PABCDEFGH';
const CLICK_ID = 'pclick:00000000-0000-4000-8000-000000000001';
const PARTNER_ID = 'partner:user_2abc';
const SECRET = 'test-partner-cookie-secret-v1';
const ISSUED_AT = new Date('2026-07-01T00:00:00.000Z');

function payload(now: Date = ISSUED_AT) {
  return createPartnerReferralCookiePayload(
    { clickId: CLICK_ID, partnerId: PARTNER_ID, code: CODE },
    now
  );
}

describe('partner referral links', () => {
  it('builds absolute same-origin links from a valid code', () => {
    expect(partnerReferralPathFor('pabcdefgh')).toBe('/r/PABCDEFGH');
    expect(buildPartnerReferralLink('https://www.getnextcall.com', CODE)).toBe(
      'https://www.getnextcall.com/r/PABCDEFGH'
    );
    expect(buildPartnerReferralLink('https://www.getnextcall.com/some/path', ' pabcdefgh ')).toBe(
      'https://www.getnextcall.com/r/PABCDEFGH'
    );
  });

  it('rejects invalid codes and unsafe base URLs', () => {
    expect(() => partnerReferralPathFor('not-a-code')).toThrow();
    expect(() => buildPartnerReferralLink('javascript:alert(1)', CODE)).toThrow();
    expect(() => buildPartnerReferralLink('https://user:pass@example.com', CODE)).toThrow();
    expect(() => buildPartnerReferralLink('not a url', CODE)).toThrow();
  });

  it('forwards only safe UTM parameters and adds the partner reference', () => {
    const params = new URLSearchParams({
      utm_source: ' newsletter ',
      utm_medium: 'email',
      utm_campaign: 'spring sale',
      utm_content: '',
      ref: 'SPOOFED',
      next: 'https://evil.example',
      email: 'customer@example.com',
    });
    const destination = new URL(
      buildPartnerReferralDestination('pabcdefgh', params, 'https://www.getnextcall.com')
    );

    expect(destination.pathname).toBe('/');
    expect(destination.searchParams.get('ref')).toBe(CODE);
    expect(destination.searchParams.get('utm_source')).toBe('newsletter');
    expect(destination.searchParams.get('utm_medium')).toBe('email');
    expect(destination.searchParams.get('utm_campaign')).toBe('spring sale');
    expect(destination.searchParams.has('utm_content')).toBe(false);
    expect(destination.searchParams.has('next')).toBe(false);
    expect(destination.searchParams.has('email')).toBe(false);
  });

  it('caps UTM values and strips control characters', () => {
    const longValue = 'a'.repeat(300);
    expect(sanitizePartnerReferralUtm(`  ${longValue}  `)).toHaveLength(200);
    expect(sanitizePartnerReferralUtm('hello\u0000world')).toBe('hello world');
    expect(sanitizePartnerReferralUtm('   ')).toBeNull();
  });

  it('falls back to the homepage for an invalid code', () => {
    const destination = new URL(
      buildPartnerReferralDestination('bad', new URLSearchParams(), 'https://www.getnextcall.com')
    );
    expect(destination.toString()).toBe('https://www.getnextcall.com/');
  });
});

describe('partner referral metadata helpers', () => {
  it('keeps only the referrer origin and path', () => {
    expect(safePartnerReferrer('https://news.example.com/post?email=a@b.com#top')).toBe(
      'https://news.example.com/post'
    );
    expect(safePartnerReferrer('not a url')).toBeNull();
    expect(safePartnerReferrer('javascript:alert(1)')).toBeNull();
    expect(safePartnerReferrer('https://user:pass@example.com/post')).toBeNull();
  });

  it('normalizes only two-letter country headers', () => {
    expect(normalizePartnerCountry('bd')).toBe('BD');
    expect(normalizePartnerCountry('USA')).toBeNull();
    expect(normalizePartnerCountry('XX')).toBeNull();
    expect(normalizePartnerCountry(null)).toBeNull();
  });
});

describe('signed partner referral cookie', () => {
  it('creates a 90-day HttpOnly SameSite=Lax session cookie', () => {
    const value = payload();
    const options = partnerReferralCookieOptions(value, true);

    expect(PARTNER_REFERRAL_COOKIE_NAME).toBe('nc_partner_ref');
    expect(PARTNER_REFERRAL_COOKIE_MAX_AGE_SECONDS).toBe(90 * 24 * 60 * 60);
    expect(new Date(value.expires_at).getTime() - new Date(value.issued_at).getTime()).toBe(
      PARTNER_REFERRAL_COOKIE_MAX_AGE_SECONDS * 1000
    );
    expect(options).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: PARTNER_REFERRAL_COOKIE_MAX_AGE_SECONDS,
    });
    expect(options.expires.toISOString()).toBe(value.expires_at);
  });

  it('signs and verifies the click reference', async () => {
    const value = payload();
    const token = await signPartnerReferralCookie(value, SECRET);
    expect(token).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(await verifyPartnerReferralCookie(token, SECRET, new Date('2026-08-01T00:00:00.000Z'))).toEqual(
      value
    );
  });

  it('rejects expired, tampered, and malformed cookies', async () => {
    const value = payload();
    const token = await signPartnerReferralCookie(value, SECRET);
    const [encoded, signature] = token.split('.');
    const tamperedSignature = `${signature.slice(0, -1)}${signature.endsWith('A') ? 'B' : 'A'}`;

    expect(
      await verifyPartnerReferralCookie(token, SECRET, new Date(value.expires_at))
    ).toBeNull();
    expect(await verifyPartnerReferralCookie(token, 'wrong-secret-is-long-enough', ISSUED_AT)).toBeNull();
    expect(await verifyPartnerReferralCookie(`${encoded}.${tamperedSignature}`, SECRET, ISSUED_AT)).toBeNull();
    expect(await verifyPartnerReferralCookie('not-a-token', SECRET, ISSUED_AT)).toBeNull();
    expect(await verifyPartnerReferralCookie(`${encoded}.bad`, SECRET, ISSUED_AT)).toBeNull();
  });

  it('rejects a cookie issued in the future', async () => {
    const value = payload(new Date('2026-08-01T00:00:00.000Z'));
    const token = await signPartnerReferralCookie(value, SECRET);
    expect(await verifyPartnerReferralCookie(token, SECRET, ISSUED_AT)).toBeNull();
  });

  it('rejects invalid click and partner identifiers', () => {
    expect(() =>
      createPartnerReferralCookiePayload(
        { clickId: 'click:1', partnerId: PARTNER_ID, code: CODE },
        ISSUED_AT
      )
    ).toThrow();
    expect(() =>
      createPartnerReferralCookiePayload(
        { clickId: CLICK_ID, partnerId: 'user_1', code: CODE },
        ISSUED_AT
      )
    ).toThrow();
  });
});
