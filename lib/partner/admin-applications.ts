import 'server-only';

import { withRetry } from '@/lib/astra';
import { PARTNER_ENTITIES } from './constants';
import type { PartnerApplicationStatus } from './types';
import type { PartnerApplicationDoc, PartnerDoc } from './types';
import {
  applicationReferenceFor,
  generatePartnerCode,
  newId,
} from './ids';
import { recordPartnerAudit } from './audit';
import { queueApplicationDecisionNotification } from './notification-store';
import {
  buildPartnerProfileFromApplication,
  normalizeReviewReason,
} from './review';
import {
  getPartnerByClerkUserId,
  getPartnerCollection,
  getPartnerSettings,
  isDuplicateKeyError,
  releasePartnerCode,
  reservePartnerCode,
} from './store';

const MAX_CODE_ATTEMPTS = 12;

function applicationsCollection(): any {
  return getPartnerCollection('applications');
}

function partnersCollection(): any {
  return getPartnerCollection('partners');
}

function sortNewestFirst(applications: PartnerApplicationDoc[]): PartnerApplicationDoc[] {
  return [...applications].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export class PartnerReviewError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'PartnerReviewError';
    this.status = status;
  }
}

export type AdminApplicationFilters = {
  status?: PartnerApplicationStatus;
  q?: string;
};

export type AdminApplicationStats = {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
};

export async function listPartnerApplicationsForAdmin(
  filters: AdminApplicationFilters = {}
): Promise<PartnerApplicationDoc[]> {
  const filter: Record<string, unknown> = {
    entity: PARTNER_ENTITIES.applications,
  };
  if (filters.status) filter.status = filters.status;

  const found = (await withRetry(() =>
    applicationsCollection().find(filter).limit(500).toArray()
  )) as PartnerApplicationDoc[];

  const q = filters.q?.trim().toLowerCase() ?? '';
  const matched = q
    ? found.filter((application) => {
        const reference = applicationReferenceFor(application.application_id).toLowerCase();
        return (
          application.business_name.toLowerCase().includes(q) ||
          application.email.toLowerCase().includes(q) ||
          application.country.toLowerCase().includes(q) ||
          application.application_id.toLowerCase().includes(q) ||
          reference.includes(q)
        );
      })
    : found;

  return sortNewestFirst(matched);
}

export async function getPartnerApplicationForAdmin(
  id: string
): Promise<PartnerApplicationDoc | null> {
  const clean = id.trim();
  if (!clean) return null;

  const byId = (await withRetry(() =>
    applicationsCollection().findOne({
      entity: PARTNER_ENTITIES.applications,
      _id: clean,
    })
  )) as PartnerApplicationDoc | null;
  if (byId) return byId;

  const all = (await withRetry(() =>
    applicationsCollection().find({ entity: PARTNER_ENTITIES.applications }).toArray()
  )) as PartnerApplicationDoc[];
  const needle = clean.toLowerCase();
  return (
    all.find((application) => application.application_id.toLowerCase() === needle) ||
    all.find(
      (application) =>
        applicationReferenceFor(application.application_id).toLowerCase() === needle
    ) ||
    null
  );
}

export async function partnerApplicationStats(): Promise<AdminApplicationStats> {
  const entity = PARTNER_ENTITIES.applications;
  const [total, pending, approved, rejected] = (await Promise.all([
    withRetry(() => applicationsCollection().countDocuments({ entity }, 100000)),
    withRetry(() => applicationsCollection().countDocuments({ entity, status: 'pending' }, 100000)),
    withRetry(() => applicationsCollection().countDocuments({ entity, status: 'approved' }, 100000)),
    withRetry(() => applicationsCollection().countDocuments({ entity, status: 'rejected' }, 100000)),
  ])) as [number, number, number, number];
  return { total, pending, approved, rejected };
}

export async function countPendingPartnerApplications(): Promise<number> {
 return withRetry(() =>
 applicationsCollection().countDocuments(
 {
 entity: PARTNER_ENTITIES.applications,
 status: 'pending',
 },
 100000
 )
 );
}

type ReviewInput = {
  applicationId: string;
  adminId: string;
  reason: string;
  ipHash?: string;
};

export type PartnerReviewResult = {
  application: PartnerApplicationDoc;
  partner?: PartnerDoc;
};

function reviewReason(value: string): string {
  const result = normalizeReviewReason(value);
  if (!result.ok) throw new PartnerReviewError(result.message, 400);
  return result.reason;
}

async function requirePendingApplication(id: string): Promise<PartnerApplicationDoc> {
  const application = await getPartnerApplicationForAdmin(id);
  if (!application) throw new PartnerReviewError('Application not found.', 404);
  if (application.status !== 'pending') {
    throw new PartnerReviewError('This application has already been reviewed.', 409);
  }
  return application;
}

async function markApplicationReviewed(
  application: PartnerApplicationDoc,
  status: 'approved' | 'rejected',
  adminId: string,
  reason: string
): Promise<PartnerApplicationDoc | null> {
  const now = new Date().toISOString();
  const set: Record<string, unknown> = {
    status,
    reviewed_by: adminId,
    reviewed_at: now,
    review_notes: reason,
    updated_at: now,
  };
  if (status === 'approved') set.approved_at = now;
  else {
    set.rejected_at = now;
    set.rejected_reason = reason;
  }

  const result = (await withRetry(() =>
 applicationsCollection().updateOne(
 {
 _id: application._id,
 entity: PARTNER_ENTITIES.applications,
 status: 'pending',
 },
 { $set: set }
 )
)) as { matchedCount?: number };
if (!result.matchedCount) return null;

  return (await withRetry(() =>
    applicationsCollection().findOne({
      _id: application._id,
      entity: PARTNER_ENTITIES.applications,
    })
  )) as PartnerApplicationDoc | null;
}

async function rollbackCreatedPartner(partner: PartnerDoc): Promise<void> {
  try {
    await withRetry(() =>
      partnersCollection().deleteOne({
        _id: partner._id,
        entity: PARTNER_ENTITIES.partners,
        status: 'approved',
      })
    );
  } catch (error) {
    console.error('Partner review rollback delete failed:', error);
  }
  try {
    await releasePartnerCode(partner.code, partner.partner_id);
  } catch (error) {
    console.error('Partner review rollback code release failed:', error);
  }
}

async function createApprovedPartner(
  application: PartnerApplicationDoc
): Promise<{ partner: PartnerDoc; created: boolean }> {
  const settings = await getPartnerSettings();
  const partnerId = newId('partner');

  for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt += 1) {
    const code = generatePartnerCode();
    const reserved = await reservePartnerCode(code, partnerId);
    if (!reserved) continue;

    try {
      const doc = buildPartnerProfileFromApplication({
        application,
        partnerId,
        code,
        settings,
      });
      await withRetry(() => partnersCollection().insertOne(doc));
      return { partner: doc, created: true };
    } catch (error) {
      await releasePartnerCode(code, partnerId);
      if (isDuplicateKeyError(error)) {
        const existing = await getPartnerByClerkUserId(application.clerk_user_id);
        if (existing) return { partner: existing, created: false };
      }
      throw error;
    }
  }

  throw new PartnerReviewError(
    'Could not reserve a unique partner code. Try again in a moment.',
    503
  );
}

async function recordReviewAudit(input: {
  adminId: string;
  application: PartnerApplicationDoc;
  action: 'application.approve' | 'application.reject';
  reason: string;
  after: Record<string, unknown>;
  ipHash?: string;
}): Promise<void> {
  await recordPartnerAudit({
    actor: input.adminId,
    action: input.action,
    target: input.application.application_id,
    reason: input.reason,
    before: { status: 'pending' },
    after: input.after,
    ipHash: input.ipHash,
  });
}

export async function approvePartnerApplication(
  input: ReviewInput
): Promise<PartnerReviewResult> {
  const adminId = input.adminId.trim();
  if (!adminId) throw new PartnerReviewError('Admin session is required.', 401);
  const reason = reviewReason(input.reason);
  const application = await requirePendingApplication(input.applicationId);

  let partner = await getPartnerByClerkUserId(application.clerk_user_id);
  let createdPartner: PartnerDoc | null = null;

  if (!partner) {
    const created = await createApprovedPartner(application);
    partner = created.partner;
    if (created.created) createdPartner = partner;
  }

  if (partner.status !== 'approved') {
    throw new PartnerReviewError(
      'A partner record already exists for this account and is not active. Contact engineering before approving.',
      409
    );
  }

  const updated = await markApplicationReviewed(application, 'approved', adminId, reason);
  if (!updated) {
    if (createdPartner) await rollbackCreatedPartner(createdPartner);
    throw new PartnerReviewError('This application was reviewed by someone else.', 409);
  }

  try {
    await recordReviewAudit({
      adminId,
      application,
      action: 'application.approve',
      reason,
      after: {
        status: 'approved',
        partner_id: partner.partner_id,
        partner_code: partner.code,
      },
      ipHash: input.ipHash,
    });
  } catch (error) {
    console.error('Partner approval audit failed:', error);
    throw new PartnerReviewError(
      'The application was approved, but the audit record could not be written. Contact engineering before taking further action.',
      500
    );
  }

  await queueApplicationDecisionNotification({
    application: updated,
    partner,
    approved: true,
  });

  return { application: updated, partner };
}

export async function rejectPartnerApplication(
  input: ReviewInput
): Promise<PartnerReviewResult> {
  const adminId = input.adminId.trim();
  if (!adminId) throw new PartnerReviewError('Admin session is required.', 401);
  const reason = reviewReason(input.reason);
  const application = await requirePendingApplication(input.applicationId);

  const updated = await markApplicationReviewed(application, 'rejected', adminId, reason);
  if (!updated) {
    throw new PartnerReviewError('This application was reviewed by someone else.', 409);
  }

  try {
    await recordReviewAudit({
      adminId,
      application,
      action: 'application.reject',
      reason,
      after: { status: 'rejected' },
      ipHash: input.ipHash,
    });
  } catch (error) {
    console.error('Partner rejection audit failed:', error);
    throw new PartnerReviewError(
      'The application was rejected, but the audit record could not be written. Contact engineering before taking further action.',
      500
    );
  }

  await queueApplicationDecisionNotification({
    application: updated,
    partner: null,
    approved: false,
  });

  return { application: updated };
}
