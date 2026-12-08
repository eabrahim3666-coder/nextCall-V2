import 'server-only';

import { withRetry } from '@/lib/astra';
import { PARTNER_ENTITIES } from './constants';
import { recordPartnerAudit } from './audit';
import { validatePartnerPayoutEmail } from './profile';
import { maskPayoutEmail } from './review';
import { getPartnerByClerkUserId, getPartnerCollection } from './store';
import type { PartnerDoc } from './types';

function partnersCollection(): any {
  return getPartnerCollection('partners');
}

export class PartnerAccountError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'PartnerAccountError';
    this.status = status;
  }
}

export type PartnerPayoutEmailUpdateResult = {
  partner: PartnerDoc;
  changed: boolean;
};

export async function updatePartnerPayoutEmail(input: {
  clerkUserId: string;
  payoutEmail: unknown;
  ipHash?: string;
}): Promise<PartnerPayoutEmailUpdateResult> {
  const clerkUserId = input.clerkUserId.trim();
  if (!clerkUserId) throw new PartnerAccountError('Sign in to continue.', 401);

  const validated = validatePartnerPayoutEmail(input.payoutEmail);
  if (!validated.ok) throw new PartnerAccountError(validated.message, 400);

  const partner = await getPartnerByClerkUserId(clerkUserId);
  if (!partner) throw new PartnerAccountError('Partner account not found.', 404);
  // A partner who left the program keeps earning on renewals, so they must still
  // be able to fix the payout email their monthly statement is sent to.
  if (partner.status !== 'approved' && partner.status !== 'left') {
    throw new PartnerAccountError('This partner account is not active.', 403);
  }

  if (partner.payout_email.trim().toLowerCase() === validated.email) {
    return { partner, changed: false };
  }

  const now = new Date().toISOString();
  const update = {
    payout_email: validated.email,
    payout_email_key: validated.email,
    payout_destination_masked: maskPayoutEmail(validated.email),
    payout_method_verified_at: null,
    updated_at: now,
  };

  const result = (await withRetry(() =>
    partnersCollection().updateOne(
      {
        _id: partner._id,
        entity: PARTNER_ENTITIES.partners,
        clerk_user_id: clerkUserId,
        status: partner.status,
 ...(partner.payout_email_key ? { payout_email_key: partner.payout_email_key } : {}),
      },
      { $set: update }
    )
  )) as { matchedCount?: number };
  if (!result.matchedCount) {
    throw new PartnerAccountError('Partner account changed. Reload and try again.', 409);
  }

  const updated = (await withRetry(() =>
    partnersCollection().findOne({
      _id: partner._id,
      entity: PARTNER_ENTITIES.partners,
    })
  )) as PartnerDoc | null;
  if (!updated) throw new PartnerAccountError('Partner account not found.', 404);

  try {
    await recordPartnerAudit({
      actor: clerkUserId,
      action: 'payout_method.change',
      target: partner.partner_id,
      reason: 'Partner updated their Payoneer payout email.',
      before: {
        payout_provider: partner.payout_provider,
        payout_email_masked: maskPayoutEmail(partner.payout_email),
      },
      after: {
        payout_provider: partner.payout_provider,
        payout_email_masked: maskPayoutEmail(validated.email),
        payout_method_verified_at: null,
      },
      ipHash: input.ipHash,
    });
  } catch (error) {
    console.error('Partner payout email audit failed:', error);
    throw new PartnerAccountError(
      'Your payout email was saved, but the audit record could not be written. Contact support before requesting a payout.',
      500
    );
  }

  return { partner: updated, changed: true };
}
