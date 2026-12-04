import { describe, expect, it } from 'vitest';

import { PARTNER_NOTIFICATION_TYPES } from '../lib/partner/constants';
import {
  PARTNER_NOTIFICATION_LABELS,
  buildPartnerNotification,
  normalizeTermsVersion,
  notificationDocIdFor,
  type PartnerNotificationMessageInput,
} from '../lib/partner/notifications';

const BASE = 'https://www.getnextcall.com';

const MESSAGES: PartnerNotificationMessageInput[] = [
  {
    type: 'application.received',
    businessName: 'Acme Studio',
    applicationReference: 'APP-12345678',
  },
  {
    type: 'application.approved',
    businessName: 'Acme Studio',
    partnerCode: 'PABCDEFGH',
  },
  {
    type: 'application.rejected',
    businessName: 'Acme Studio',
    applicationReference: 'APP-12345678',
  },
  {
    type: 'payout.requested',
    amountCents: 5000,
    payoutReference: 'PO-123',
    destinationMasked: 'a***@example.com',
    requestedAt: '2026-01-10T12:00:00.000Z',
  },
  {
    type: 'payout.paid',
    amountCents: 5000,
    payoutReference: 'PO-123',
    paidAt: '2026-01-12T12:00:00.000Z',
    payoneerReference: 'PAY-9',
  },
  { type: 'payout.rejected', amountCents: 5000, payoutReference: 'PO-123' },
  { type: 'payout.failed', amountCents: 5000, payoutReference: 'PO-123' },
  {
    type: 'statement.ready',
    period: '2026-01',
    periodLabel: 'January 2026',
    commissionCents: 12500,
    paidCents: 5000,
    rowCount: 3,
  },
  { type: 'terms.updated', termsVersion: 'v2.1' },
  { type: 'tax.reminder', taxFormType: 'W-8BEN' },
];

describe('partner notification templates', () => {
  it('renders every notification type with a subject, HTML, and text body', () => {
    for (const message of MESSAGES) {
      const rendered = buildPartnerNotification({ ...message, baseUrl: BASE });
      expect(rendered.subject.length, message.type).toBeGreaterThan(8);
      expect(rendered.html, message.type).toContain('<!doctype html>');
      expect(rendered.html, message.type).toContain('NextCall Partner Program');
      expect(rendered.text, message.type).toContain('Questions?');
    }
  });

  it('includes the referral code and link after approval', () => {
    const rendered = buildPartnerNotification({
      type: 'application.approved',
      businessName: 'Acme Studio',
      partnerCode: 'PABCDEFGH',
      baseUrl: BASE,
    });
    expect(rendered.html).toContain('PABCDEFGH');
    expect(rendered.html).toContain('https://www.getnextcall.com/r/PABCDEFGH');
    expect(rendered.text).toContain('Open partner dashboard: https://www.getnextcall.com/partner');
  });

  it('escapes partner-controlled business names in HTML', () => {
    const rendered = buildPartnerNotification({
      type: 'application.received',
      businessName: '<script>alert(1)</script>',
      applicationReference: 'APP-1',
      baseUrl: BASE,
    });
    expect(rendered.html).not.toContain('<script>');
    expect(rendered.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('shows payout amounts without leaking a full destination email', () => {
    const rendered = buildPartnerNotification({
      type: 'payout.requested',
      amountCents: 5000,
      payoutReference: 'PO-123',
      destinationMasked: 'a***@example.com',
      baseUrl: BASE,
    });
    expect(rendered.html).toContain('$50.00');
    expect(rendered.html).toContain('a***@example.com');
    expect(rendered.html).not.toContain('owner@example.com');
  });

  it('links a statement to the closed period page', () => {
    const rendered = buildPartnerNotification({
      type: 'statement.ready',
      period: '2026-01',
      periodLabel: 'January 2026',
      commissionCents: 12500,
      paidCents: 0,
      rowCount: 3,
      baseUrl: BASE,
    });
    expect(rendered.html).toContain('/partner/earnings/statements/2026-01');
    expect(rendered.text).toContain('Commission earned: $125.00');
  });

  it('uses a fallback support address for an invalid override', () => {
    const rendered = buildPartnerNotification({
      type: 'tax.reminder',
      baseUrl: BASE,
      supportEmail: 'not-an-email',
    });
    expect(rendered.html).toContain('support@getnextcall.com');
  });

  it('rejects unsafe base URLs', () => {
    expect(() =>
      buildPartnerNotification({
        type: 'terms.updated',
        termsVersion: 'v2',
        baseUrl: 'javascript:alert(1)',
      })
    ).toThrow('http or https');
  });
});

describe('notification identity and validation', () => {
  it('builds a stable id for one event and a different id for another', () => {
    const first = notificationDocIdFor('payout.paid:PO-1');
    expect(first).toBe(notificationDocIdFor('payout.paid:PO-1'));
    expect(first).not.toBe(notificationDocIdFor('payout.paid:PO-2'));
    expect(first.startsWith('pnotif:')).toBe(true);
  });

  it('rejects empty and oversized event keys', () => {
    expect(() => notificationDocIdFor('   ')).toThrow('required');
    expect(() => notificationDocIdFor('x'.repeat(301))).toThrow('too long');
  });

  it('accepts bounded v-prefixed terms versions', () => {
    expect(normalizeTermsVersion(' v2.1 ')).toEqual({ ok: true, version: 'v2.1' });
    expect(normalizeTermsVersion('2.1').ok).toBe(false);
    expect(normalizeTermsVersion('v2.1.3').ok).toBe(false);
  });

  it('labels every declared notification type', () => {
    for (const type of PARTNER_NOTIFICATION_TYPES) {
      expect(PARTNER_NOTIFICATION_LABELS[type].length).toBeGreaterThan(3);
    }
  });
});
