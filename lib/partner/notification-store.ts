import 'server-only';

import { Resend } from 'resend';

import { withRetry } from '@/lib/astra';
import { fetchAllPartnersForAdmin } from './admin-data';
import { recordPartnerAudit } from './audit';
import { isValidEmail, normalizeEmail } from './application';
import { PARTNER_ENTITIES, type PartnerNotificationStatus, type PartnerNotificationType } from './constants';
import { getPartnerEarnings } from './earnings-store';
import { partnerStatementPeriod, partnerStatementPeriodLabel } from './earnings';
import { isPartnerEmailsEnabled, isPartnerProgramEnabled } from './flags';
import { applicationReferenceFor, newId } from './ids';
import {
  PARTNER_SUPPORT_EMAIL,
  buildPartnerNotification,
  normalizeTermsVersion,
  notificationDocIdFor,
  type PartnerNotificationMessage,
} from './notifications';
import { payoutReferenceFor } from './payouts';
import { PARTNER_REFERRAL_FALLBACK_ORIGIN } from './referral';
import { maskPayoutEmail, normalizeReviewReason } from './review';
import { getPartnerById, getPartnerCollection, isDuplicateKeyError } from './store';
import type {
  PartnerApplicationDoc,
  PartnerDoc,
  PartnerNotificationDoc,
  PartnerPayoutDoc,
} from './types';

export const PARTNER_NOTIFICATION_BATCH = 25;
export const PARTNER_NOTIFICATION_MAX_BATCH = 100;
export const MAX_PARTNER_NOTIFICATION_ATTEMPTS = 5;
export const PARTNER_NOTIFICATION_TTL_DAYS = 14;
const LEASE_MS = 10 * 60 * 1000;
const RETRY_LADDER_MS = [5 * 60_000, 30 * 60_000, 2 * 60 * 60_000, 12 * 60 * 60_000, 24 * 60 * 60_000];
const EXHAUSTED_RETRY_AT = '9999-12-31T00:00:00.000Z';

export type PartnerNotificationQueueResult = {
  notificationId: string;
  created: boolean;
};

export class PartnerNotificationError extends Error {
  readonly status: number;
  readonly saved?: boolean;

  constructor(message: string, status = 400, saved = false) {
    super(message);
    this.name = 'PartnerNotificationError';
    this.status = status;
    this.saved = saved;
  }
}

export type PartnerEmailConfig = {
  configured: boolean;
  from: string;
  baseUrl: string;
  supportEmail: string;
};

function envValue(env: NodeJS.ProcessEnv, key: string): string {
  const value = env[key];
  return typeof value === 'string' ? value.trim() : '';
}

function safeBaseUrl(value: string): string {
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return PARTNER_REFERRAL_FALLBACK_ORIGIN;
    }
    return url.origin;
  } catch {
    return PARTNER_REFERRAL_FALLBACK_ORIGIN;
  }
}

export function readPartnerEmailConfig(env: NodeJS.ProcessEnv = process.env): PartnerEmailConfig {
  const rawDomain = envValue(env, 'RESEND_FROM_DOMAIN');
  const domain = /^[a-z0-9.-]+$/i.test(rawDomain) ? rawDomain : 'getnextcall.com';
  const explicitFrom = envValue(env, 'PARTNER_EMAIL_FROM');
  const from =
    explicitFrom && !/[\r\n]/.test(explicitFrom)
      ? explicitFrom
      : `NextCall Partners <partners@${domain}>`;
  const baseUrl = safeBaseUrl(
    envValue(env, 'PARTNER_EMAIL_BASE_URL') || PARTNER_REFERRAL_FALLBACK_ORIGIN
  );
  const supportEmail = envValue(env, 'PARTNER_SUPPORT_EMAIL') || PARTNER_SUPPORT_EMAIL;
  return {
    configured: Boolean(envValue(env, 'RESEND_API_KEY')),
    from,
    baseUrl,
    supportEmail: isValidEmail(supportEmail) ? supportEmail : PARTNER_SUPPORT_EMAIL,
  };
}

function notificationCollection() {
  return getPartnerCollection('notifications');
}

function nowIso(now: Date): string {
  return now.toISOString();
}

function addDays(iso: string, days: number): string {
  return new Date(new Date(iso).getTime() + days * 24 * 60 * 60 * 1000).toISOString();
}

function assertMessage(message: PartnerNotificationMessage): void {
  if (!message.subject.trim() || message.subject.length > 200 || /[\r\n]/.test(message.subject)) {
    throw new PartnerNotificationError('Notification subject is invalid.', 400);
  }
  if (!message.html.trim() || message.html.length > 100_000) {
    throw new PartnerNotificationError('Notification body is invalid.', 400);
  }
  if (!message.text.trim()) {
    throw new PartnerNotificationError('Notification text body is required.', 400);
  }
}

async function enqueue(input: {
  type: PartnerNotificationType;
  eventKey: string;
  message: PartnerNotificationMessage;
  recipient: string;
  partnerId?: string;
  applicationId?: string;
  now?: Date;
}): Promise<PartnerNotificationQueueResult> {
  const recipient = normalizeEmail(input.recipient || '');
  if (!isValidEmail(recipient)) {
    throw new PartnerNotificationError('Partner email address is invalid.', 400);
  }
  assertMessage(input.message);
  const eventKey = input.eventKey.trim();
  const id = notificationDocIdFor(eventKey);
  const now = input.now ?? new Date();
  if (Number.isNaN(now.getTime())) {
    throw new PartnerNotificationError('Notification timestamp is invalid.', 400);
  }
  const createdAt = nowIso(now);
  const notificationId = newId('pntf');
  const doc: PartnerNotificationDoc = {
    _id: id,
    entity: 'partner_notification',
    notification_id: notificationId,
    type: input.type,
    event_key: eventKey,
    ...(input.partnerId ? { partner_id: input.partnerId.trim() } : {}),
    ...(input.applicationId ? { application_id: input.applicationId.trim() } : {}),
    recipient_email: recipient,
    recipient_masked: maskPayoutEmail(recipient),
    subject: input.message.subject.trim(),
    html: input.message.html,
    text: input.message.text,
    status: 'queued',
    attempts: 0,
    next_attempt_at: createdAt,
    expires_at: addDays(createdAt, PARTNER_NOTIFICATION_TTL_DAYS),
    last_error: null,
    provider_message_id: null,
    created_at: createdAt,
    updated_at: createdAt,
  };

  try {
    await withRetry(() => notificationCollection().insertOne(doc));
    return { notificationId, created: true };
  } catch (error) {
    if (isDuplicateKeyError(error)) return { notificationId: id, created: false };
    throw error;
  }
}

type SafeEnqueueInput = Omit<Parameters<typeof enqueue>[0], 'message'> & {
  message: () => PartnerNotificationMessage;
};

async function enqueueSafely(input: SafeEnqueueInput): Promise<void> {
  try {
    const { message, ...rest } = input;
    await enqueue({ ...rest, message: message() });
  } catch (error) {
    console.error('Partner notification enqueue failed:', {
      type: input.type,
      eventKey: input.eventKey,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

function messageFor(
  type: PartnerNotificationType,
  payload: Record<string, unknown>,
  config: PartnerEmailConfig
): PartnerNotificationMessage {
  return buildPartnerNotification({
    ...(payload as object),
    type,
    baseUrl: config.baseUrl,
    supportEmail: config.supportEmail,
  } as Parameters<typeof buildPartnerNotification>[0]);
}

export async function queueApplicationReceivedNotification(
  application: PartnerApplicationDoc
): Promise<void> {
  const config = readPartnerEmailConfig();
  await enqueueSafely({
    type: 'application.received',
    eventKey: `application.received:${application.application_id}`,
    recipient: application.email,
    applicationId: application.application_id,
    message: () =>
      messageFor(
        'application.received',
        {
          businessName: application.business_name,
          applicationReference: applicationReferenceFor(application.application_id),
        },
        config
      ),
  });
}

export async function queueApplicationDecisionNotification(input: {
  application: PartnerApplicationDoc;
  partner?: PartnerDoc | null;
  approved: boolean;
}): Promise<void> {
  const config = readPartnerEmailConfig();
  const { application } = input;
  if (input.approved) {
    if (!input.partner) {
      console.error('Approved partner notification skipped: partner record is missing.');
      return;
    }
    const partner = input.partner;
    await enqueueSafely({
      type: 'application.approved',
      eventKey: `application.approved:${application.application_id}`,
      recipient: partner.email || application.email,
      applicationId: application.application_id,
      partnerId: partner.partner_id,
      message: () =>
        messageFor(
          'application.approved',
          { businessName: application.business_name, partnerCode: partner.code },
          config
        ),
    });
    return;
  }

  await enqueueSafely({
    type: 'application.rejected',
    eventKey: `application.rejected:${application.application_id}`,
    recipient: application.email,
    applicationId: application.application_id,
    message: () =>
      messageFor(
        'application.rejected',
        {
          businessName: application.business_name,
          applicationReference: applicationReferenceFor(application.application_id),
        },
        config
      ),
  });
}

export async function queuePayoutStatusNotification(input: {
  partner: PartnerDoc;
  payout: PartnerPayoutDoc;
  type: 'payout.requested' | 'payout.paid' | 'payout.rejected' | 'payout.failed';
  now?: Date;
}): Promise<void> {
  const config = readPartnerEmailConfig();
  const { payout, partner } = input;
  await enqueueSafely({
    type: input.type,
    eventKey: `${input.type}:${payout.payout_id}`,
    recipient: partner.email,
    partnerId: partner.partner_id,
    now: input.now,
    message: () => {
      const payload: Record<string, unknown> = {
        amountCents: payout.amount_cents,
        currencyCode: payout.currency_code,
        payoutReference: payoutReferenceFor(payout.payout_id),
      };
      if (input.type === 'payout.requested') {
        payload.destinationMasked = payout.destination_masked;
        payload.requestedAt = payout.requested_at;
      }
      if (input.type === 'payout.paid') {
        payload.paidAt = payout.paid_at;
        payload.payoneerReference = payout.reference;
      }
      return messageFor(input.type, payload, config);
    },
  });
}

async function sendWithResend(input: {
  to: string;
  subject: string;
  html: string;
  text: string;
  config: PartnerEmailConfig;
}): Promise<string> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    throw new PartnerNotificationError(
      'Email delivery is not configured. Set RESEND_API_KEY before enabling partner email.',
      503
    );
  }
  const resend = new Resend(apiKey);
  const result = await resend.emails.send({
    from: input.config.from,
    to: input.to,
    replyTo: input.config.supportEmail,
    subject: input.subject,
    html: input.html,
    text: input.text,
  });
  if (result.error) {
    throw new Error(`${result.error.name}: ${result.error.message}`);
  }
  if (!result.data?.id) {
    throw new Error('Email provider did not return a message id.');
  }
  return result.data.id;
}

function retryDelayMs(attempts: number): number {
  const index = Math.min(Math.max(attempts - 1, 0), RETRY_LADDER_MS.length - 1);
  return RETRY_LADDER_MS[index];
}

function errorText(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(/[\r\n]+/g, ' ').slice(0, 500);
}

export type PartnerNotificationProcessOutcome = {
  disabled: boolean;
  reason?: 'program_disabled' | 'emails_disabled';
  scanned: number;
  sent: number;
  failed: number;
  skipped: number;
  unknown: number;
};

/**
 * Send due notifications. The queued -> sending claim is atomic, and a stale
 * claim is parked as sent_unknown rather than risking a duplicate email.
 */
export async function processPartnerNotifications(input?: {
  now?: Date;
  limit?: number;
}): Promise<PartnerNotificationProcessOutcome> {
  const empty = { scanned: 0, sent: 0, failed: 0, skipped: 0, unknown: 0 };
  if (!isPartnerProgramEnabled()) {
    return { disabled: true, reason: 'program_disabled', ...empty };
  }
  if (!isPartnerEmailsEnabled()) {
    return { disabled: true, reason: 'emails_disabled', ...empty };
  }

  const config = readPartnerEmailConfig();
  if (!config.configured) {
    throw new PartnerNotificationError(
      'Email delivery is not configured. Set RESEND_API_KEY before enabling partner email.',
      503
    );
  }

  const now = input?.now ?? new Date();
  if (Number.isNaN(now.getTime())) {
    throw new PartnerNotificationError('Notification timestamp is invalid.', 400);
  }
  const nowValue = nowIso(now);
  const requestedLimit = input?.limit ?? PARTNER_NOTIFICATION_BATCH;
  const limit = Number.isFinite(requestedLimit)
    ? Math.min(PARTNER_NOTIFICATION_MAX_BATCH, Math.max(1, Math.floor(requestedLimit)))
    : PARTNER_NOTIFICATION_BATCH;

  const staleCutoff = new Date(now.getTime() - LEASE_MS).toISOString();
  const stale = (await withRetry(() =>
    notificationCollection()
      .find(
        { entity: PARTNER_ENTITIES.notifications, status: 'sending', updated_at: { $lt: staleCutoff } },
        { limit: 20 }
      )
      .toArray()
  )) as PartnerNotificationDoc[];
  for (const row of stale) {
    await withRetry(() =>
      notificationCollection().updateOne(
        { _id: row._id, status: 'sending' },
        {
          $set: {
            status: 'sent_unknown',
            last_error: 'Delivery was interrupted; the provider may have accepted this email.',
            updated_at: nowValue,
          },
        }
      )
    );
  }

  const rows = (await withRetry(() =>
    notificationCollection()
      .find(
        {
          entity: PARTNER_ENTITIES.notifications,
          status: { $in: ['queued', 'failed'] },
          next_attempt_at: { $lte: nowValue },
        },
        { sort: { next_attempt_at: 1 }, limit }
      )
      .toArray()
  )) as PartnerNotificationDoc[];

  let sent = 0;
  let failed = 0;
  let skipped = 0;
  let unknown = 0;
  for (const row of rows) {
    if (row.expires_at <= nowValue) {
      await withRetry(() =>
        notificationCollection().updateOne(
          { _id: row._id, status: row.status },
          {
            $set: {
              status: 'skipped',
              last_error: 'Expired before delivery.',
              updated_at: nowValue,
            },
          }
        )
      );
      skipped += 1;
      continue;
    }
    if ((row.attempts ?? 0) >= MAX_PARTNER_NOTIFICATION_ATTEMPTS) {
      await withRetry(() =>
        notificationCollection().updateOne(
          { _id: row._id, status: row.status },
          {
            $set: {
              next_attempt_at: EXHAUSTED_RETRY_AT,
              last_error: row.last_error || 'Retry limit reached.',
              updated_at: nowValue,
            },
          }
        )
      );
      skipped += 1;
      continue;
    }

    const claimToken = newId('pclaim');
    const claimed = (await withRetry(() =>
      notificationCollection().updateOne(
        {
          _id: row._id,
          status: row.status,
          next_attempt_at: row.next_attempt_at,
        },
        {
          $set: {
            status: 'sending',
            claim_token: claimToken,
            attempts: (row.attempts ?? 0) + 1,
            updated_at: nowValue,
          },
        }
      )
    )) as { matchedCount?: number };
    if (!claimed.matchedCount) continue;

    let providerId: string;
    try {
      providerId = await sendWithResend({
        to: row.recipient_email,
        subject: row.subject,
        html: row.html,
        text: row.text,
        config,
      });
    } catch (error) {
      const attempts = (row.attempts ?? 0) + 1;
      const exhausted = attempts >= MAX_PARTNER_NOTIFICATION_ATTEMPTS;
      await withRetry(() =>
        notificationCollection().updateOne(
          { _id: row._id, status: 'sending', claim_token: claimToken },
          {
            $set: {
              status: 'failed',
              attempts,
              next_attempt_at: exhausted
                ? EXHAUSTED_RETRY_AT
                : new Date(now.getTime() + retryDelayMs(attempts)).toISOString(),
              last_error: errorText(error),
              claim_token: null,
              updated_at: nowValue,
            },
          }
        )
      );
      failed += 1;
      continue;
    }

    try {
      await withRetry(() =>
        notificationCollection().updateOne(
          { _id: row._id, status: 'sending', claim_token: claimToken },
          {
            $set: {
              status: 'sent',
              provider_message_id: providerId,
              sent_at: nowValue,
              last_error: null,
              claim_token: null,
              updated_at: nowValue,
            },
          }
        )
      );
      sent += 1;
    } catch (error) {
      // The provider accepted the email; never mark this row retryable.
      // A stale lease will park it as sent_unknown for manual review.
      console.error('Partner notification sent but status update failed:', errorText(error));
      unknown += 1;
    }
  }

  return {
    disabled: false,
    scanned: rows.length,
    sent,
    failed,
    skipped,
    unknown: stale.length + unknown,
  };
}

function previousUtcPeriod(now: Date): string {
  const previous = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  return partnerStatementPeriod(previous.toISOString())!;
}

export async function queuePartnerStatementNotifications(input?: {
  now?: Date;
}): Promise<{
  period: string;
  scanned: number;
  queued: number;
  duplicate: number;
  failed: number;
  skipped: number;
}> {
  const now = input?.now ?? new Date();
  if (Number.isNaN(now.getTime())) {
    throw new PartnerNotificationError('Statement timestamp is invalid.', 400);
  }
  const period = previousUtcPeriod(now);
  const periodLabel = partnerStatementPeriodLabel(period);
  const config = readPartnerEmailConfig();
  const partners = (await fetchAllPartnersForAdmin()).filter(
    (partner) => partner.status === 'approved'
  );

  let queued = 0;
  let duplicate = 0;
  let failed = 0;
  let skipped = 0;
  for (const partner of partners) {
    try {
      const data = await getPartnerEarnings(partner, now);
      if (data.partial || !data.payoutItemsAvailable) {
        skipped += 1;
        continue;
      }
      const statement = data.statements.find((item) => item.period === period);
      if (!statement || statement.count < 1) {
        skipped += 1;
        continue;
      }
      const result = await enqueue({
        type: 'statement.ready',
        eventKey: `statement.ready:${partner.partner_id}:${period}`,
        recipient: partner.email,
        partnerId: partner.partner_id,
        now,
        message: messageFor(
          'statement.ready',
          {
            period,
            periodLabel,
            commissionCents: statement.commissionCents,
            paidCents: statement.paidCents,
            rowCount: statement.count,
            currencyCode: statement.currencyCode,
          },
          config
        ),
      });
      if (result.created) queued += 1;
      else duplicate += 1;
    } catch (error) {
      failed += 1;
      console.error('Partner statement notification failed:', {
        partnerId: partner.partner_id,
        error: errorText(error),
      });
    }
  }

  return { period, scanned: partners.length, queued, duplicate, failed, skipped };
}

export async function queueTaxReminderNotification(input: {
  partnerId: string;
  reason: unknown;
  adminId: string;
  ipHash?: string;
  now?: Date;
}): Promise<PartnerNotificationQueueResult & { partner: PartnerDoc }> {
  const adminId = input.adminId.trim();
  if (!adminId) throw new PartnerNotificationError('Admin session is required.', 401);
  const reason = normalizeReviewReason(input.reason);
  if (!reason.ok) throw new PartnerNotificationError(reason.message, 400);
  const partnerId = input.partnerId.trim();
  if (!partnerId) throw new PartnerNotificationError('Partner id is required.', 400);
  const partner = await getPartnerById(partnerId);
  if (!partner) throw new PartnerNotificationError('Partner not found.', 404);
  if (partner.status !== 'approved') {
    throw new PartnerNotificationError('Only approved partners can receive a tax reminder.', 409);
  }
  if (partner.tax_form_status === 'verified') {
    throw new PartnerNotificationError('This partner\'s tax form is already verified.', 409);
  }
  const now = input.now ?? new Date();
  if (Number.isNaN(now.getTime())) {
    throw new PartnerNotificationError('Notification timestamp is invalid.', 400);
  }
  const period = nowIso(now).slice(0, 7);
  const config = readPartnerEmailConfig();
  const result = await enqueue({
    type: 'tax.reminder',
    eventKey: `tax.reminder:${partner.partner_id}:${period}`,
    recipient: partner.email,
    partnerId: partner.partner_id,
    now,
    message: messageFor(
      'tax.reminder',
      { taxFormType: partner.tax_form_type },
      config
    ),
  });

  try {
    await recordPartnerAudit({
      actor: adminId,
      action: 'notification.tax_reminder',
      target: partner.partner_id,
      reason: reason.reason,
      before: { tax_form_status: partner.tax_form_status ?? 'missing' },
      after: { notification_id: result.notificationId, created: result.created },
      ipHash: input.ipHash,
    });
  } catch (error) {
    console.error('Tax reminder audit failed:', error);
    throw new PartnerNotificationError(
      'The tax reminder was queued, but the audit record could not be written. Do not repeat this action; contact engineering.',
      500,
      true
    );
  }

  return { ...result, partner };
}

export async function queueTermsUpdateNotifications(input: {
  termsVersion: unknown;
  reason: unknown;
  adminId: string;
  ipHash?: string;
  now?: Date;
}): Promise<{
  version: string;
  scanned: number;
  queued: number;
  duplicate: number;
  failed: number;
}> {
  const adminId = input.adminId.trim();
  if (!adminId) throw new PartnerNotificationError('Admin session is required.', 401);
  const versionResult = normalizeTermsVersion(input.termsVersion);
  if (!versionResult.ok) throw new PartnerNotificationError(versionResult.message, 400);
  const reason = normalizeReviewReason(input.reason);
  if (!reason.ok) throw new PartnerNotificationError(reason.message, 400);
  const now = input.now ?? new Date();
  if (Number.isNaN(now.getTime())) {
    throw new PartnerNotificationError('Notification timestamp is invalid.', 400);
  }

  const config = readPartnerEmailConfig();
  const partners = (await fetchAllPartnersForAdmin()).filter(
    (partner) => partner.status === 'approved'
  );
  let queued = 0;
  let duplicate = 0;
  let failed = 0;
  for (const partner of partners) {
    try {
      const result = await enqueue({
        type: 'terms.updated',
        eventKey: `terms.updated:${versionResult.version}:${partner.partner_id}`,
        recipient: partner.email,
        partnerId: partner.partner_id,
        now,
        message: messageFor(
          'terms.updated',
          { termsVersion: versionResult.version },
          config
        ),
      });
      if (result.created) queued += 1;
      else duplicate += 1;
    } catch (error) {
      failed += 1;
      console.error('Terms notification failed:', {
        partnerId: partner.partner_id,
        error: errorText(error),
      });
    }
  }

  try {
    await recordPartnerAudit({
      actor: adminId,
      action: 'notification.terms_broadcast',
      target: `partner_terms:${versionResult.version}`,
      reason: reason.reason,
      before: null,
      after: { queued, duplicate, failed, partner_count: partners.length },
      ipHash: input.ipHash,
    });
  } catch (error) {
    console.error('Terms notification audit failed:', error);
    throw new PartnerNotificationError(
      'The terms notifications were queued, but the audit record could not be written. Do not broadcast again; contact engineering.',
      500,
      true
    );
  }

  return { version: versionResult.version, scanned: partners.length, queued, duplicate, failed };
}

export async function retryPartnerNotification(input: {
  notificationId: string;
  adminId: string;
  reason: unknown;
  ipHash?: string;
  now?: Date;
}): Promise<PartnerNotificationDoc> {
  const adminId = input.adminId.trim();
  if (!adminId) throw new PartnerNotificationError('Admin session is required.', 401);
  const reason = normalizeReviewReason(input.reason);
  if (!reason.ok) throw new PartnerNotificationError(reason.message, 400);
  const notificationId = input.notificationId.trim();
  if (!notificationId) throw new PartnerNotificationError('Notification id is required.', 400);
  const existing = (await withRetry(() =>
    notificationCollection().findOne({
      entity: PARTNER_ENTITIES.notifications,
      notification_id: notificationId,
    })
  )) as PartnerNotificationDoc | null;
  if (!existing) throw new PartnerNotificationError('Notification not found.', 404);
  if (existing.status !== 'failed') {
    throw new PartnerNotificationError(
      'Only a failed notification can be retried. A sent or interrupted message must not be resent blindly.',
      409
    );
  }
  const now = input.now ?? new Date();
  if (Number.isNaN(now.getTime())) {
    throw new PartnerNotificationError('Notification timestamp is invalid.', 400);
  }
  const nowValue = nowIso(now);
  const update = {
    status: 'queued' as const,
    attempts: 0,
    next_attempt_at: nowValue,
    expires_at: addDays(nowValue, PARTNER_NOTIFICATION_TTL_DAYS),
    last_error: null,
    claim_token: null,
    updated_at: nowValue,
  };
  const result = (await withRetry(() =>
    notificationCollection().updateOne(
      { _id: existing._id, status: 'failed' },
      { $set: update }
    )
  )) as { matchedCount?: number };
  if (!result.matchedCount) {
    throw new PartnerNotificationError('This notification changed. Reload before retrying.', 409);
  }

  try {
    await recordPartnerAudit({
      actor: adminId,
      action: 'notification.retry',
      target: existing.notification_id,
      reason: reason.reason,
      before: { status: existing.status, attempts: existing.attempts, last_error: existing.last_error },
      after: { status: 'queued', attempts: 0 },
      ipHash: input.ipHash,
    });
  } catch (error) {
    console.error('Notification retry audit failed:', error);
    throw new PartnerNotificationError(
      'The retry was queued, but the audit record could not be written. Do not repeat this action; contact engineering.',
      500,
      true
    );
  }

  return { ...existing, ...update };
}

export type AdminNotificationRow = {
  notificationId: string;
  type: PartnerNotificationType;
  status: PartnerNotificationStatus;
  recipientMasked: string;
  subject: string;
  attempts: number;
  createdAt: string;
  sentAt: string | null;
  lastError: string | null;
  partnerId: string | null;
};

export type AdminNotificationListData = {
  rows: AdminNotificationRow[];
  counts: Record<PartnerNotificationStatus, number>;
  limit: number;
};

const LIST_LIMIT = 200;

export async function listPartnerNotificationsForAdmin(input?: {
  status?: string;
}): Promise<AdminNotificationListData> {
  const requestedStatus = input?.status;
  const validStatus =
    typeof requestedStatus === 'string' &&
    (['queued', 'sending', 'sent', 'sent_unknown', 'failed', 'skipped'] as string[]).includes(
      requestedStatus
    )
      ? (requestedStatus as PartnerNotificationStatus)
      : null;
  const filter: Record<string, unknown> = { entity: PARTNER_ENTITIES.notifications };
  if (validStatus) filter.status = validStatus;

  const rows = (await withRetry(() =>
    notificationCollection()
      .find(filter, { sort: { created_at: -1 }, limit: LIST_LIMIT })
      .toArray()
  )) as PartnerNotificationDoc[];

  const statuses: PartnerNotificationStatus[] = [
    'queued',
    'sending',
    'sent',
    'sent_unknown',
    'failed',
    'skipped',
  ];
  const counts = { queued: 0, sending: 0, sent: 0, sent_unknown: 0, failed: 0, skipped: 0 };
  const countRows = await Promise.all(
    statuses.map(async (item) => {
      const count = (await withRetry(() =>
        notificationCollection().countDocuments(
          { entity: PARTNER_ENTITIES.notifications, status: item },
          100000
        )
      )) as number;
      return [item, count] as const;
    })
  );
  for (const [item, count] of countRows) counts[item] = count;

  return {
    limit: LIST_LIMIT,
    counts,
    rows: rows.map((row) => ({
      notificationId: row.notification_id,
      type: row.type,
      status: row.status,
      recipientMasked: row.recipient_masked,
      subject: row.subject,
      attempts: row.attempts,
      createdAt: row.created_at,
      sentAt: row.sent_at ?? null,
      lastError: row.last_error ?? null,
      partnerId: row.partner_id ?? null,
    })),
  };
}
