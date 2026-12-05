import { describe, expect, it } from 'vitest';

import {
  PARTNER_MARKETING_ASSETS,
  PARTNER_MARKETING_CAPTIONS,
  PARTNER_DISCLOSURE_SHORT,
  buildPartnerMarketingLink,
  renderPartnerCaption,
} from '../lib/partner/marketing';

const BASE = 'https://www.getnextcall.com';
const CODE = 'PABCDEFGH';

describe('partner marketing links', () => {
  it('returns the plain referral link when no campaign is supplied', () => {
    expect(buildPartnerMarketingLink(BASE, CODE)).toBe(`${BASE}/r/${CODE}`);
  });

  it('adds only the campaign parameters the redirect forwards', () => {
    const link = buildPartnerMarketingLink(BASE, CODE, {
      utm_source: 'linkedin',
      utm_campaign: 'partner_program_launch',
      utm_content: 'square_post',
      utm_term: 'agency_audience',
    });
    const url = new URL(link);
    expect(url.pathname).toBe(`/r/${CODE}`);
    expect(url.searchParams.get('utm_source')).toBe('linkedin');
    expect(url.searchParams.get('utm_medium')).toBe('partner');
    expect(url.searchParams.get('utm_campaign')).toBe('partner_program_launch');
    expect(url.searchParams.get('utm_content')).toBe('square_post');
    expect(url.searchParams.get('utm_term')).toBe('agency_audience');
  });

  it('drops unknown parameters and sanitizes control characters and length', () => {
    const link = buildPartnerMarketingLink(BASE, CODE, {
      utm_source: 'linked in\nlaunch',
      ...({ ref: 'POTHERCODE', utm_bad: 'drop-me' } as Record<string, string>),
    });
    const url = new URL(link);
    expect(url.searchParams.get('utm_source')).toBe('linked in launch');
    expect(url.searchParams.has('ref')).toBe(false);
    expect(url.searchParams.has('utm_bad')).toBe(false);
    expect(url.searchParams.get('utm_medium')).toBe('partner');
  });

  it('rejects an invalid partner code or base URL', () => {
    expect(() => buildPartnerMarketingLink(BASE, 'bad code')).toThrow();
    expect(() => buildPartnerMarketingLink('javascript:alert(1)', CODE)).toThrow();
  });
});

describe('partner marketing copy', () => {
  it('replaces the link and disclosure in every template that uses them', () => {
    const link = buildPartnerMarketingLink(BASE, CODE);
    for (const caption of PARTNER_MARKETING_CAPTIONS) {
      const rendered = renderPartnerCaption(caption.template, link);
      expect(rendered, caption.id).not.toContain('{{LINK}}');
      expect(rendered, caption.id).not.toContain('{{DISCLOSURE}}');
      expect(rendered.length, caption.id).toBeGreaterThan(20);
    }
  });

  it('includes the required disclosure in the social captions that make a commission claim', () => {
    const link = buildPartnerMarketingLink(BASE, CODE);
    for (const id of ['linkedin', 'x', 'instagram']) {
      const caption = PARTNER_MARKETING_CAPTIONS.find((item) => item.id === id);
      expect(caption, id).toBeDefined();
      const rendered = renderPartnerCaption(caption!.template, link, PARTNER_DISCLOSURE_SHORT);
      expect(rendered.toLowerCase(), id).toMatch(/commission|ad:/);
    }
  });

  it('has a complete asset inventory with public paths', () => {
    expect(PARTNER_MARKETING_ASSETS.length).toBeGreaterThanOrEqual(6);
    for (const asset of PARTNER_MARKETING_ASSETS) {
      expect(asset.png).toMatch(/^\/partner-assets\/nextcall-partner-.+\.png$/);
      expect(asset.svg).toMatch(/^\/partner-assets\/nextcall-partner-.+\.svg$/);
      expect(asset.dimensions.length).toBeGreaterThan(3);
    }
  });
});
