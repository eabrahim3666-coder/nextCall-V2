import 'server-only';

import { withRetry } from '@/lib/astra';
import { PARTNER_ENTITIES } from './constants';
import type { PartnerApplicationDoc } from './types';
import {
  applicationDocIdFor,
  newApplicationId,
} from './ids';
import { getPartnerCollection, isDuplicateKeyError } from './store';
import type { ValidatedPartnerApplication } from './application';

function applicationsCollection(): any {
  return getPartnerCollection('applications');
}

function sortNewestFirst(applications: PartnerApplicationDoc[]): PartnerApplicationDoc[] {
  return [...applications].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function listPartnerApplicationsForUser(
  clerkUserId: string
): Promise<PartnerApplicationDoc[]> {
  const userId = clerkUserId.trim();
  if (!userId) throw new Error('Clerk user id is required');

  const found = (await withRetry(() =>
    applicationsCollection().find({ entity: PARTNER_ENTITIES.applications, clerk_user_id: userId }).toArray()
  )) as PartnerApplicationDoc[];
  return sortNewestFirst(found);
}

export async function findPartnerApplicationByEmail(
  emailKey: string
): Promise<PartnerApplicationDoc | null> {
  const key = emailKey.trim().toLowerCase();
  if (!key) return null;

  return (await withRetry(() =>
    applicationsCollection().findOne({ entity: PARTNER_ENTITIES.applications, email_key: key })
  )) as PartnerApplicationDoc | null;
}

export type CreatePartnerApplicationInput = {
  clerkUserId: string;
  attempt: number;
  application: ValidatedPartnerApplication;
  termsVersion: string;
};

/**
 * Append-only insert with a deterministic per-user attempt key. A concurrent
 * duplicate loses the `_id` race and returns null instead of creating a second
 * open application.
 */
export async function createPartnerApplication(
  input: CreatePartnerApplicationInput
): Promise<PartnerApplicationDoc | null> {
  const userId = input.clerkUserId.trim();
  if (!userId) throw new Error('Clerk user id is required');
  const termsVersion = input.termsVersion.trim();
  if (!termsVersion) throw new Error('Terms version is required');

  const now = new Date().toISOString();
  const doc: PartnerApplicationDoc = {
    _id: applicationDocIdFor(userId, input.attempt),
    entity: PARTNER_ENTITIES.applications,
 application_id: newApplicationId(),
    clerk_user_id: userId,
    type: 'affiliate',
    business_name: input.application.business_name,
    business_name_key: input.application.business_name_key,
    email: input.application.email,
    email_key: input.application.email_key,
    country: input.application.country,
    website: input.application.website,
    ...(input.application.social ? { social: input.application.social } : {}),
    audience: input.application.audience,
    promotion_plan: input.application.promotion_plan,
    payout_email: input.application.payout_email,
    ...(input.application.tax_form_type ? { tax_form_type: input.application.tax_form_type } : {}),
    terms_version: termsVersion,
    terms_accepted_at: now,
    status: 'pending',
    created_at: now,
    updated_at: now,
  };

  try {
    await withRetry(() => applicationsCollection().insertOne(doc));
    return doc;
  } catch (error) {
    if (isDuplicateKeyError(error)) return null;
    throw error;
  }
}
