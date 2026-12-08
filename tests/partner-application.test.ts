import { describe, expect, it } from 'vitest';

import {
  emptyPartnerApplicationValues,
  isValidEmail,
  normalizeEmail,
  normalizeProfileUrl,
  PARTNER_APPLICATION_LIMITS,
  validatePartnerApplication,
} from '../lib/partner/application';
import {
  applicationDocIdFor,
  applicationReferenceFor,
} from '../lib/partner/ids';

const VALID_INPUT = {
  business_name: '  Northstar   Growth Studio  ',
  email: ' Hello@Example.COM ',
  country: ' Bangladesh ',
  website: 'northstar.example',
  social: 'https://linkedin.com/in/northstar',
  audience: 'Agency owners and local service businesses in the United States.',
  promotion_plan:
    'I will write a monthly newsletter and record a tutorial for my audience. Every mention will disclose that I may earn a commission.',
  payout_email: 'PAY@Example.com',
  tax_form_type: 'W-8BEN',
  terms_accepted: 'on',
  terms_version: 'v1',
};

describe('partner application validation', () => {
  it('normalizes a valid application and comparison keys', () => {
    const result = validatePartnerApplication(VALID_INPUT, 'v1');

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data).toMatchObject({
      business_name: 'Northstar Growth Studio',
      business_name_key: 'northstar growth studio',
      email: 'hello@example.com',
      email_key: 'hello@example.com',
      country: 'Bangladesh',
      website: 'https://northstar.example/',
      social: 'https://linkedin.com/in/northstar',
      payout_email: 'pay@example.com',
      payout_email_key: 'pay@example.com',
      tax_form_type: 'W-8BEN',
    });
  });

  it('requires every application field and preserves submitted values', () => {
    const result = validatePartnerApplication({}, 'v1');

    expect(result.ok).toBe(false);
    if (result.ok) return;

    expect(Object.keys(result.fieldErrors)).toEqual(
      expect.arrayContaining([
        'business_name',
        'email',
        'country',
        'website',
        'audience',
        'promotion_plan',
        'payout_email',
        'terms_accepted',
      ])
    );
    expect(result.values).toEqual(emptyPartnerApplicationValues());
  });

  it('rejects malformed emails, URLs, and unchecked terms', () => {
    const result = validatePartnerApplication(
      {
        ...VALID_INPUT,
        email: 'not-an-email',
        website: 'ftp://example.com',
        social: 'https://user:pass@example.com',
        payout_email: 'pay@example',
        terms_accepted: 'off',
      },
      'v1'
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;

    expect(result.fieldErrors.email).toBeTruthy();
    expect(result.fieldErrors.website).toBeTruthy();
    expect(result.fieldErrors.social).toBeTruthy();
    expect(result.fieldErrors.payout_email).toBeTruthy();
    expect(result.fieldErrors.terms_accepted).toBeTruthy();
  });

  it('accepts an application with no tax form selected', () => {
    // Partner Program Terms section 07: no single tax form is mandatory.
    const result = validatePartnerApplication({ ...VALID_INPUT, tax_form_type: '' }, 'v1');

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.tax_form_type).toBeUndefined();
  });

  it('ignores a tax form value outside the supported list', () => {
    const result = validatePartnerApplication({ ...VALID_INPUT, tax_form_type: '1099' }, 'v1');

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.tax_form_type).toBeUndefined();
  });

  it('blocks a stale terms version even when the checkbox is checked', () => {
    const result = validatePartnerApplication(VALID_INPUT, 'v2');

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.message).toMatch(/updated terms/i);
    expect(result.fieldErrors.terms_accepted).toMatch(/changed/i);
  });

  it('enforces max lengths after trimming', () => {
    const result = validatePartnerApplication(
      {
        ...VALID_INPUT,
        business_name: 'x'.repeat(PARTNER_APPLICATION_LIMITS.businessName.max + 1),
        audience: 'x'.repeat(PARTNER_APPLICATION_LIMITS.audience.max + 1),
        promotion_plan: 'x'.repeat(PARTNER_APPLICATION_LIMITS.promotionPlan.max + 1),
      },
      'v1'
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.business_name).toMatch(/under/i);
    expect(result.fieldErrors.audience).toMatch(/under/i);
    expect(result.fieldErrors.promotion_plan).toMatch(/under/i);
  });

  it('accepts social-only profiles by normalizing the protocol', () => {
    const result = validatePartnerApplication(
      { ...VALID_INPUT, website: 'linkedin.com/in/northstar' },
      'v1'
    );

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.website).toBe('https://linkedin.com/in/northstar');
  });
});

describe('partner application identity', () => {
  it('builds a deterministic per-user attempt key', () => {
    expect(applicationDocIdFor('user_123', 1)).toBe('papp:user_123:1');
    expect(applicationDocIdFor(' user_123 ', 2)).toBe('papp:user_123:2');
    expect(() => applicationDocIdFor('', 1)).toThrow();
    expect(() => applicationDocIdFor('user_123', 0)).toThrow();
    expect(() => applicationDocIdFor('user_123', 1.5)).toThrow();
  });

  it('creates a short support reference from the random application id', () => {
    expect(applicationReferenceFor('papp:12345678-aaaa-bbbb-cccc-123456789abc')).toBe(
      'APP-56789ABC'
    );
    expect(() => applicationReferenceFor('')).toThrow();
  });
});

describe('partner application formatting helpers', () => {
  it('normalizes email case and whitespace', () => {
    expect(normalizeEmail('  A@Example.COM ')).toBe('a@example.com');
    expect(isValidEmail('a@example.com')).toBe(true);
    expect(isValidEmail('a@example')).toBe(false);
  });

  it('normalizes web and social URLs and rejects non-http protocols', () => {
    expect(normalizeProfileUrl('example.com')).toBe('https://example.com/');
    expect(normalizeProfileUrl('https://example.com/path')).toBe('https://example.com/path');
    expect(normalizeProfileUrl('ftp://example.com')).toBeNull();
    expect(normalizeProfileUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeProfileUrl('https://user:pass@example.com')).toBeNull();
    expect(normalizeProfileUrl('')).toBeNull();
  });
});
