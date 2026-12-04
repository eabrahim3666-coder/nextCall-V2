import { createHash } from 'crypto';

import { escapeHtml } from '@/lib/security';
import {
  PARTNER_DEFAULT_CURRENCY,
  type PartnerNotificationStatus,
  type PartnerNotificationType,
} from './constants';
import { formatCents } from './money';
import {
  PARTNER_REFERRAL_FALLBACK_ORIGIN,
  buildPartnerReferralLink,
} from './referral';

export const PARTNER_SUPPORT_EMAIL = 'support@getnextcall.com';
export const NOTIFICATION_EVENT_KEY_MAX_LENGTH = 300;

export const PARTNER_NOTIFICATION_STATUS_LABELS: Record<PartnerNotificationStatus, string> = {
  queued: 'Queued',
  sending: 'Sending',
  sent: 'Sent',
  sent_unknown: 'Sent, unconfirmed',
  failed: 'Failed',
  skipped: 'Skipped',
};

export const PARTNER_NOTIFICATION_LABELS: Record<PartnerNotificationType, string> = {
  'application.received': 'Application received',
  'application.approved': 'Application approved',
  'application.rejected': 'Application rejected',
  'payout.requested': 'Payout requested',
  'payout.paid': 'Payout paid',
  'payout.rejected': 'Payout rejected',
  'payout.failed': 'Payout failed',
  'statement.ready': 'Statement ready',
  'terms.updated': 'Terms updated',
  'tax.reminder': 'Tax reminder',
};

type CommonInput = {
  baseUrl?: string;
  supportEmail?: string;
};

export type PartnerNotificationMessageInput = CommonInput &
  (
    | {
        type: 'application.received';
        businessName: string;
        applicationReference: string;
      }
    | {
        type: 'application.approved';
        businessName: string;
        partnerCode: string;
      }
    | {
        type: 'application.rejected';
        businessName: string;
        applicationReference: string;
      }
    | {
        type: 'payout.requested';
        amountCents: number;
        currencyCode?: string;
        payoutReference: string;
        destinationMasked: string;
        requestedAt?: string;
      }
    | {
        type: 'payout.paid';
        amountCents: number;
        currencyCode?: string;
        payoutReference: string;
        paidAt?: string;
        payoneerReference?: string;
      }
    | {
        type: 'payout.rejected' | 'payout.failed';
        amountCents: number;
        currencyCode?: string;
        payoutReference: string;
      }
    | {
        type: 'statement.ready';
        period: string;
        periodLabel: string;
        commissionCents: number;
        paidCents: number;
        rowCount: number;
        currencyCode?: string;
      }
    | { type: 'terms.updated'; termsVersion: string }
    | { type: 'tax.reminder'; taxFormType?: string }
  );

export type PartnerNotificationMessage = {
  subject: string;
  html: string;
  text: string;
};

type Cta = { label: string; url: string };
type SummaryRow = { label: string; value: string };

function safeBaseUrl(value?: string): URL {
  let url: URL;
  try {
    url = new URL(value?.trim() || PARTNER_REFERRAL_FALLBACK_ORIGIN);
  } catch {
    throw new Error('Partner email base URL is invalid');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Partner email base URL must use http or https');
  }
  if (url.username || url.password) {
    throw new Error('Partner email base URL must not contain credentials');
  }
  return url;
}

function link(baseUrl: URL, path: string): string {
  return new URL(path, baseUrl.origin).toString();
}

function safeSupportEmail(value?: string): string {
  const email = value?.trim() || PARTNER_SUPPORT_EMAIL;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : PARTNER_SUPPORT_EMAIL;
}

function formatDate(value?: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function renderLayout(input: {
  heading: string;
  paragraphs: string[];
  rows?: SummaryRow[];
  cta?: Cta;
  note?: string;
  footer?: string;
  supportEmail: string;
}): { html: string; text: string } {
  const rows = input.rows ?? [];
  const support = input.supportEmail;
  const rowHtml = rows.length
    ? `<table role="presentation" style="width:100%;border-collapse:collapse;margin:0 0 22px;">${rows
        .map(
          (row) =>
            `<tr><td style="padding:7px 0;border-bottom:1px solid #e4e4e7;color:#71717a;font-size:13px;">${escapeHtml(row.label)}</td><td style="padding:7px 0;border-bottom:1px solid #e4e4e7;color:#18181b;font-size:13px;text-align:right;">${escapeHtml(row.value)}</td></tr>`
        )
        .join('')}</table>`
    : '';
  const paragraphHtml = input.paragraphs
    .map(
      (paragraph) =>
        `<p style="margin:0 0 16px;color:#3f3f46;font-size:15px;line-height:1.65;">${escapeHtml(paragraph)}</p>`
    )
    .join('');
  const ctaHtml = input.cta
    ? `<p style="margin:0 0 22px;"><a href="${escapeHtml(input.cta.url)}" style="display:inline-block;background:#18181b;color:#ffffff;text-decoration:none;padding:11px 18px;border-radius:8px;font-size:14px;font-weight:600;">${escapeHtml(input.cta.label)}</a></p>`
    : '';
  const noteHtml = input.note
    ? `<p style="margin:0 0 18px;padding:12px 14px;border-radius:8px;background:#f4f4f5;color:#52525b;font-size:12px;line-height:1.6;">${escapeHtml(input.note)}</p>`
    : '';
  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#fafafa;">
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;max-width:560px;margin:0 auto;padding:30px 22px;">
<p style="margin:0 0 26px;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#71717a;">NextCall Partner Program</p>
<h1 style="margin:0 0 18px;color:#18181b;font-size:24px;line-height:1.25;">${escapeHtml(input.heading)}</h1>
${paragraphHtml}${rowHtml}${ctaHtml}${noteHtml}
<p style="margin:26px 0 0;padding-top:18px;border-top:1px solid #e4e4e7;color:#a1a1aa;font-size:11px;line-height:1.6;">
${escapeHtml(input.footer || 'This is a transactional message about your NextCall partner account.')}<br>
Questions? Email <a href="mailto:${escapeHtml(support)}" style="color:#52525b;">${escapeHtml(support)}</a>.
</p></div></body></html>`;

  const textLines = [
    input.heading,
    '',
    ...input.paragraphs,
    ...(rows.length ? ['', ...rows.map((row) => `${row.label}: ${row.value}`)] : []),
    ...(input.cta ? ['', `${input.cta.label}: ${input.cta.url}`] : []),
    ...(input.note ? ['', input.note] : []),
    '',
    input.footer || 'This is a transactional message about your NextCall partner account.',
    `Questions? ${support}`,
  ];
  return { html, text: textLines.join('\n') };
}

function money(cents: number, currencyCode?: string): string {
  return formatCents(cents, currencyCode?.trim() || PARTNER_DEFAULT_CURRENCY);
}

export function buildPartnerNotification(
  input: PartnerNotificationMessageInput
): PartnerNotificationMessage {
  const base = safeBaseUrl(input.baseUrl);
  const supportEmail = safeSupportEmail(input.supportEmail);

  if (input.type === 'application.received') {
    const content = renderLayout({
      heading: 'Application received',
      paragraphs: [
        `Thanks for applying to the NextCall Partner Program, ${input.businessName}.`,
        'Our partner team will review your application and email you with a decision.',
      ],
      rows: [{ label: 'Application', value: input.applicationReference }],
      cta: { label: 'View application status', url: link(base, '/partners/apply') },
      note: 'No referral link is active until the application is approved.',
      supportEmail,
    });
    return { subject: 'We received your NextCall partner application', ...content };
  }

  if (input.type === 'application.approved') {
    const referralLink = buildPartnerReferralLink(base.origin, input.partnerCode);
    const content = renderLayout({
      heading: "You're approved",
      paragraphs: [
        `Welcome to the NextCall Partner Program, ${input.businessName}.`,
        'Share your referral link with businesses that could use a 24/7 AI phone agent.',
      ],
      rows: [
        { label: 'Partner code', value: input.partnerCode },
        { label: 'Referral link', value: referralLink },
      ],
      cta: { label: 'Open partner dashboard', url: link(base, '/partner') },
      note: 'Commission terms, attribution, and payout rules are shown in your partner dashboard.',
      supportEmail,
    });
    return { subject: "You're approved for the NextCall Partner Program", ...content };
  }

  if (input.type === 'application.rejected') {
    const content = renderLayout({
      heading: 'Application update',
      paragraphs: [
        `Thanks for your interest in the NextCall Partner Program, ${input.businessName}.`,
        'We are not able to approve this application at this time.',
      ],
      rows: [{ label: 'Application', value: input.applicationReference }],
      note: 'If you believe this was a mistake, reply to this email and the partner team will take another look.',
      supportEmail,
    });
    return { subject: 'Update on your NextCall partner application', ...content };
  }

  if (input.type === 'payout.requested') {
    const requested = formatDate(input.requestedAt);
    const content = renderLayout({
      heading: 'Payout request received',
      paragraphs: [`We received your payout request for ${money(input.amountCents, input.currencyCode)}.`],
      rows: [
        { label: 'Reference', value: input.payoutReference },
        { label: 'Destination', value: input.destinationMasked },
        ...(requested ? [{ label: 'Requested', value: requested }] : []),
      ],
      cta: { label: 'View payouts', url: link(base, '/partner/payouts') },
      note: 'The partner team reviews requests before sending money through Payoneer. We will email you when the payout is paid or if it cannot be completed.',
      supportEmail,
    });
    return { subject: `Payout request received — ${input.payoutReference}`, ...content };
  }

  if (input.type === 'payout.paid') {
    const paid = formatDate(input.paidAt);
    const content = renderLayout({
      heading: 'Payout paid',
      paragraphs: [`${money(input.amountCents, input.currencyCode)} was sent through Payoneer.`],
      rows: [
        { label: 'Reference', value: input.payoutReference },
        ...(paid ? [{ label: 'Paid', value: paid }] : []),
        ...(input.payoneerReference
          ? [{ label: 'Payoneer reference', value: input.payoneerReference }]
          : []),
      ],
      cta: { label: 'View payouts', url: link(base, '/partner/payouts') },
      note: 'Allow time for Payoneer to make the funds available in your account.',
      supportEmail,
    });
    return { subject: `Payout paid — ${input.payoutReference}`, ...content };
  }

  if (input.type === 'payout.rejected' || input.type === 'payout.failed') {
    const rejected = input.type === 'payout.rejected';
    const content = renderLayout({
      heading: rejected ? 'Payout not approved' : 'Payout could not be completed',
      paragraphs: [
        `Your ${money(input.amountCents, input.currencyCode)} payout request was not completed.`,
      ],
      rows: [{ label: 'Reference', value: input.payoutReference }],
      cta: { label: 'View payouts', url: link(base, '/partner/payouts') },
      note: 'No money was sent. The commissions reserved for this request were released back to your available balance.',
      supportEmail,
    });
    return {
      subject: rejected
        ? `Payout not approved — ${input.payoutReference}`
        : `Payout could not be completed — ${input.payoutReference}`,
      ...content,
    };
  }

  if (input.type === 'statement.ready') {
    const content = renderLayout({
      heading: `${input.periodLabel} statement is ready`,
      paragraphs: ['Your monthly partner statement is available in the partner dashboard.'],
      rows: [
        { label: 'Commission earned', value: money(input.commissionCents, input.currencyCode) },
        { label: 'Paid to date', value: money(input.paidCents, input.currencyCode) },
        { label: 'Ledger entries', value: String(input.rowCount) },
      ],
      cta: {
        label: 'View statement',
        url: link(base, `/partner/earnings/statements/${encodeURIComponent(input.period)}`),
      },
      note: 'Statements cover closed months. The current month remains a live ledger until it closes.',
      supportEmail,
    });
    return { subject: `Your ${input.periodLabel} partner statement is ready`, ...content };
  }

  if (input.type === 'terms.updated') {
    const content = renderLayout({
      heading: 'Partner Terms updated',
      paragraphs: [
        `The NextCall Partner Program Terms have been updated to ${input.termsVersion}.`,
        'Please review the updated terms before your next referral.',
      ],
      cta: { label: 'Review Partner Terms', url: link(base, '/partners/terms') },
      note: 'If you do not agree with the updated terms, contact the partner team before continuing to participate.',
      supportEmail,
    });
    return { subject: `NextCall Partner Terms updated to ${input.termsVersion}`, ...content };
  }

  if (input.type === 'tax.reminder') {
    const content = renderLayout({
      heading: 'Tax form needed',
      paragraphs: [
        'A tax form is required before your next partner payout can be released.',
        'The partner team collects tax forms separately and will contact you with the next step.',
      ],
      ...(input.taxFormType ? { rows: [{ label: 'Form on file', value: input.taxFormType }] } : {}),
      cta: { label: 'Open partner settings', url: link(base, '/partner/settings') },
      note: 'Do not send tax IDs or banking details by email. NextCall never stores your bank or card details.',
      supportEmail,
    });
    return { subject: 'Tax form needed before your next partner payout', ...content };
  }

  throw new Error('Unsupported partner notification type.');
}

/** Deterministic id so a retried hook cannot enqueue the same email twice. */
export function notificationDocIdFor(eventKey: string): string {
  const key = eventKey.trim();
  if (!key) throw new Error('Notification event key is required');
  if (key.length > NOTIFICATION_EVENT_KEY_MAX_LENGTH) {
    throw new Error('Notification event key is too long');
  }
  const digest = createHash('sha256').update(key).digest('hex').slice(0, 40);
  return `pnotif:${digest}`;
}

export function normalizeTermsVersion(value: unknown):
  | { ok: true; version: string }
  | { ok: false; message: string } {
  const version = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!version) return { ok: false, message: 'Terms version is required.' };
  if (!/^v\d{1,3}(?:\.\d{1,3})?$/.test(version)) {
    return { ok: false, message: 'Terms version must look like v2 or v2.1.' };
  }
  return { ok: true, version };
}
