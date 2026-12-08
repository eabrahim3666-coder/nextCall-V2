import 'server-only';

import { withRetry } from '@/lib/astra';
import { recordPartnerAudit } from './audit';
import { queuePayoutStatusNotification } from './notification-store';
import { PARTNER_ENTITIES, PARTNER_DEFAULT_CURRENCY, type PartnerAuditAction } from './constants';
import { fetchPartnerCommissionRows } from './earnings-store';
import { payoutGuardIdFor } from './ids';
import { buildPartnerPayoutDisplayRows, payoutReferenceFor, validatePartnerPayoutAction, validatePartnerPayoutAllocationSet, type PartnerPayoutAdminAction, type PartnerPayoutDisplayRow } from './payouts';
import { payoutVerificationState, validatePartnerPayoutEmail } from './profile';
import { maskPayoutEmail, normalizeReviewReason } from './review';
import { partnerCanEarnCommissions, partnerPayoutBlock } from './risk';
import { getPartnerById, getPartnerCollection } from './store';
import type { PartnerCommissionDoc, PartnerDoc, PartnerPayoutDoc, PartnerPayoutItemDoc } from './types';

const PAGE_SIZE = 500;
const MAX_PAGES = 40;
const PARTNER_CHUNK = 100;

export type AdminPayoutRow = PartnerPayoutDisplayRow & {
  partnerName: string;
  partnerCode: string | null;
};

export type AdminPayoutStats = {
  openCount: number;
  requestedCount: number;
  approvedCount: number;
  processingCount: number;
  paidCount: number;
  paidCents: number;
  failedCount: number;
  currencyCode: string;
};

export type AdminPayoutListData = {
  rows: AdminPayoutRow[];
  stats: AdminPayoutStats;
};

export type AdminPayoutDetail = {
  payout: PartnerPayoutDoc;
  items: PartnerPayoutItemDoc[];
  commissions: PartnerCommissionDoc[];
  partner: PartnerDoc | null;
  display: PartnerPayoutDisplayRow;
};

export class PartnerPayoutAdminError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'PartnerPayoutAdminError';
    this.status = status;
  }
}

function payoutsCollection(): any {
  return getPartnerCollection('payouts');
}

function payoutItemsCollection(): any {
  return getPartnerCollection('payoutItems');
}

function partnersCollection(): any {
  return getPartnerCollection('partners');
}

function payoutGuardsCollection(): any {
  return getPartnerCollection('payoutGuards');
}

async function fetchAllPayouts(): Promise<PartnerPayoutDoc[]> {
  const byId = new Map<string, PartnerPayoutDoc>();
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const rows = (await withRetry(() =>
      payoutsCollection()
        .find(
          { entity: PARTNER_ENTITIES.payouts },
          { sort: { requested_at: -1 }, limit: PAGE_SIZE, skip: page * PAGE_SIZE }
        )
        .toArray()
    )) as PartnerPayoutDoc[];

    let added = 0;
    for (const row of rows) {
      const id = String(row._id ?? row.payout_id ?? '');
      if (id && !byId.has(id)) {
        byId.set(id, row);
        added += 1;
      }
    }
    if (rows.length < PAGE_SIZE || added === 0) break;
    if (page === MAX_PAGES - 1) console.warn('Admin payout scan hit the page cap');
  }
  return [...byId.values()];
}

async function fetchItemsForPayouts(payoutIds: readonly string[]): Promise<PartnerPayoutItemDoc[]> {
  const ids = [...new Set(payoutIds.filter(Boolean))];
  const byId = new Map<string, PartnerPayoutItemDoc>();
  for (let offset = 0; offset < ids.length; offset += PARTNER_CHUNK) {
    const chunk = ids.slice(offset, offset + PARTNER_CHUNK);
    const rows = (await withRetry(() =>
      payoutItemsCollection()
        .find(
          { entity: PARTNER_ENTITIES.payoutItems, payout_id: { $in: chunk } },
          { limit: 5000 }
        )
        .toArray()
    )) as PartnerPayoutItemDoc[];
    for (const row of rows) {
      const id = String(row._id ?? row.payout_item_id ?? '');
      if (id) byId.set(id, row);
    }
  }
  return [...byId.values()];
}

async function fetchPartnersByIds(ids: readonly string[]): Promise<Map<string, PartnerDoc>> {
  const unique = [...new Set(ids.filter(Boolean))];
  const byId = new Map<string, PartnerDoc>();
  for (let offset = 0; offset < unique.length; offset += PARTNER_CHUNK) {
    const chunk = unique.slice(offset, offset + PARTNER_CHUNK);
    const rows = (await withRetry(() =>
      partnersCollection()
        .find(
          { entity: PARTNER_ENTITIES.partners, partner_id: { $in: chunk } },
          { limit: chunk.length }
        )
        .toArray()
    )) as PartnerDoc[];
    for (const row of rows) {
      if (typeof row.partner_id === 'string' && row.partner_id) byId.set(row.partner_id, row);
    }
  }
  return byId;
}

function emptyStats(): AdminPayoutStats {
  return {
    openCount: 0,
    requestedCount: 0,
    approvedCount: 0,
    processingCount: 0,
    paidCount: 0,
    paidCents: 0,
    failedCount: 0,
    currencyCode: PARTNER_DEFAULT_CURRENCY,
  };
}

export async function listPartnerPayoutsForAdmin(): Promise<AdminPayoutListData> {
  const payouts = await fetchAllPayouts();
  const partners = await fetchPartnersByIds(payouts.map((payout) => payout.partner_id)).catch(
    (error) => {
      console.error('Admin payout partner lookup failed:', error);
      return new Map<string, PartnerDoc>();
    }
  );
  const items = await fetchItemsForPayouts(payouts.map((payout) => payout.payout_id)).catch(
    (error) => {
      console.error('Admin payout item lookup failed:', error);
      return [] as PartnerPayoutItemDoc[];
    }
  );

  const display = buildPartnerPayoutDisplayRows(payouts, items);
  const rows: AdminPayoutRow[] = display.map((row) => {
    const payout = payouts.find((candidate) => candidate.payout_id === row.payoutId);
    const partner = payout ? partners.get(payout.partner_id) : undefined;
    return {
      ...row,
      partnerName: partner?.business_name?.trim() || 'Partner',
      partnerCode: partner?.code?.trim() || null,
    };
  });

  const stats = emptyStats();
  for (const payout of payouts) {
    if (payout.status === 'requested') stats.requestedCount += 1;
    if (payout.status === 'approved') stats.approvedCount += 1;
    if (payout.status === 'processing') stats.processingCount += 1;
    if (payout.status === 'failed') stats.failedCount += 1;
    if (payout.status === 'paid') {
      stats.paidCount += 1;
      stats.paidCents += Number.isSafeInteger(payout.amount_cents) ? payout.amount_cents : 0;
    }
    if (payout.status === 'requested' || payout.status === 'approved' || payout.status === 'processing') {
      stats.openCount += 1;
    }
  }
  return { rows, stats };
}

async function findPayout(payoutId: string): Promise<PartnerPayoutDoc | null> {
  const id = payoutId.trim();
  if (!id) return null;
  const byId = (await withRetry(() => payoutsCollection().findOne({ _id: id }))) as PartnerPayoutDoc | null;
  if (byId?.payout_id) return byId;
  return (await withRetry(() =>
    payoutsCollection().findOne({ entity: PARTNER_ENTITIES.payouts, payout_id: id })
  )) as PartnerPayoutDoc | null;
}

export async function getPartnerPayoutForAdmin(payoutId: string): Promise<AdminPayoutDetail | null> {
  const payout = await findPayout(payoutId);
  if (!payout) return null;

  const [items, partner, commissions] = await Promise.all([
    fetchItemsForPayouts([payout.payout_id]),
    getPartnerById(payout.partner_id),
    fetchPartnerCommissionRows(payout.partner_id),
  ]);
  const commissionIds = new Set(items.map((item) => item.commission_id));
  const display = buildPartnerPayoutDisplayRows([payout], items)[0];
  return {
    payout,
    items,
    commissions: commissions.filter((commission) => commissionIds.has(commission.commission_id)),
    partner,
    display,
  };
}

const ACTION_AUDIT: Record<PartnerPayoutAdminAction, PartnerAuditAction> = {
  approve: 'payout.approve',
  reject: 'payout.reject',
  processing: 'payout.approve',
  paid: 'payout.paid',
  fail: 'payout.fail',
};

const ACTION_TIMESTAMP = {
  approved: 'approved_at',
  processing: 'processing_at',
  paid: 'paid_at',
  rejected: 'rejected_at',
  failed: 'failed_at',
} as const;

async function rollbackTransition(input: {
  payout: PartnerPayoutDoc;
  nextStatus: PartnerPayoutDoc['status'];
  itemIds: readonly string[];
  previousItemStatus: PartnerPayoutItemDoc['status'];
  nextItemStatus: PartnerPayoutItemDoc['status'];
}) {
  if (input.itemIds.length > 0) {
    await Promise.allSettled(
      input.itemIds.map((id) =>
        withRetry(() =>
          payoutItemsCollection().updateOne(
            { _id: id, payout_id: input.payout.payout_id, status: input.nextItemStatus },
            { $set: { status: input.previousItemStatus } }
          )
        ).catch((error: unknown) => console.error('Admin payout item rollback failed:', error))
      )
    );
  }
  const timestamp = ACTION_TIMESTAMP[input.nextStatus as keyof typeof ACTION_TIMESTAMP];
  await withRetry(() =>
    payoutsCollection().updateOne(
      { _id: input.payout._id, entity: PARTNER_ENTITIES.payouts, status: input.nextStatus },
      {
        $set: { status: input.payout.status },
        ...(timestamp ? { $unset: { [timestamp]: '' } } : {}),
      }
    )
  ).catch((error: unknown) => console.error('Admin payout status rollback failed:', error));
}

export async function transitionPartnerPayout(input: {
  payoutId: string;
  action: unknown;
  reason: unknown;
  reference?: unknown;
  adminId: string;
  ipHash?: string;
  now?: Date;
}): Promise<{ payout: PartnerPayoutDoc; items: PartnerPayoutItemDoc[] }> {
  const adminId = input.adminId.trim();
  if (!adminId) throw new PartnerPayoutAdminError('Unauthorized', 401);
  const payout = await findPayout(input.payoutId);
  if (!payout) throw new PartnerPayoutAdminError('Payout request not found.', 404);

  const validation = validatePartnerPayoutAction({
    action: input.action,
    status: payout.status,
    reason: input.reason,
    reference: input.reference,
  });
  if (!validation.ok) throw new PartnerPayoutAdminError(validation.message, 400);

  const items = await fetchItemsForPayouts([payout.payout_id]);
  if (items.length === 0) {
    throw new PartnerPayoutAdminError('This payout has no allocated commissions.', 409);
  }
  const commissions = await fetchPartnerCommissionRows(payout.partner_id);
  const allocationCheck = validatePartnerPayoutAllocationSet({ payout, items, commissions });
  if (!allocationCheck.ok) throw new PartnerPayoutAdminError(allocationCheck.message, 409);

  if (validation.targetStatus !== 'rejected' && validation.targetStatus !== 'failed') {
    const partner = await getPartnerById(payout.partner_id);
    // A partner who left still owns the commission already earned on attributed
    // customers, so their payout must clear (Partner Terms section 11).
    if (!partner || !partnerCanEarnCommissions(partner)) {
      throw new PartnerPayoutAdminError('The partner account is not active.', 409);
    }
    const riskBlock = partnerPayoutBlock(partner);
    if (riskBlock) {
      throw new PartnerPayoutAdminError(
        'The partner has a risk hold. Reject or fail the payout, or clear the hold before paying.',
        409
      );
    }
    if (
      !partner.payout_email ||
      payoutVerificationState(partner.payout_method_verified_at) !== 'verified'
    ) {
      throw new PartnerPayoutAdminError(
        'The partner Payoneer payout method is no longer verified. Ask the partner to update it before paying.',
        409
      );
    }
  }

  const now = (input.now ?? new Date()).toISOString();
  const timestamp = ACTION_TIMESTAMP[validation.targetStatus];
  const update: Record<string, unknown> = { status: validation.targetStatus, [timestamp]: now };
  if (validation.reference) update.reference = validation.reference;

  const result = (await withRetry(() =>
    payoutsCollection().updateOne(
      { _id: payout._id, entity: PARTNER_ENTITIES.payouts, status: payout.status },
      { $set: update }
    )
  )) as { matchedCount?: number };
  if (!result.matchedCount) {
    throw new PartnerPayoutAdminError('This payout changed. Reload before trying again.', 409);
  }

  const nextItemStatus: PartnerPayoutItemDoc['status'] | null =
    validation.targetStatus === 'paid'
      ? 'paid'
      : validation.targetStatus === 'rejected' || validation.targetStatus === 'failed'
        ? 'released'
        : null;

  const updatedItemIds: string[] = [];
  if (nextItemStatus) {
    try {
      for (const item of items) {
        const itemResult = (await withRetry(() =>
          payoutItemsCollection().updateOne(
            { _id: item._id, payout_id: payout.payout_id, status: 'allocated' },
            { $set: { status: nextItemStatus } }
          )
        )) as { matchedCount?: number };
        if (!itemResult.matchedCount) {
          throw new PartnerPayoutAdminError(
            'A payout item changed while this action was running. Reload the payout.',
            409
          );
        }
        updatedItemIds.push(item._id);
      }

      // Terminal payouts must release the one-open-request guard; otherwise the
      // partner could never request another payout. Treat a failed release as a
      // failed transition and roll the payout and items back so admin can retry.
      const guardResult = (await withRetry(() =>
        payoutGuardsCollection().deleteOne({ _id: payoutGuardIdFor(payout.partner_id) })
      )) as { deletedCount?: number };
      if (!guardResult.deletedCount) {
        console.warn('Partner payout guard was already missing for', payout.payout_id);
      }
    } catch (error) {
      await rollbackTransition({
        payout,
        nextStatus: validation.targetStatus,
        itemIds: updatedItemIds,
        previousItemStatus: 'allocated',
        nextItemStatus,
      });
      if (error instanceof PartnerPayoutAdminError) throw error;
      console.error('Admin payout item transition failed:', error);
      throw new PartnerPayoutAdminError('Could not update the payout items.', 500);
    }
  }

  try {
    await recordPartnerAudit({
      actor: adminId,
      action: ACTION_AUDIT[validation.action],
      target: payout.payout_id,
      reason: validation.reason,
      before: { status: payout.status, reference: payout.reference ?? null },
      after: {
        status: validation.targetStatus,
        reference: validation.reference ?? payout.reference ?? null,
        reference_label: payoutReferenceFor(payout.payout_id),
        item_count: items.length,
      },
      ipHash: input.ipHash,
    });
  } catch (error) {
    console.error('Admin payout audit failed:', error);
    throw new PartnerPayoutAdminError(
      'The payout was updated, but the audit record could not be written. Do not repeat the action; contact engineering.',
      500
    );
  }

  const updated = await findPayout(payout.payout_id);
  const updatedItems = await fetchItemsForPayouts([payout.payout_id]);
  const finalPayout =
    updated ?? ({ ...payout, ...update, status: validation.targetStatus } as PartnerPayoutDoc);

  const status = validation.targetStatus;
  if (status === 'paid' || status === 'rejected' || status === 'failed') {
    const notificationType =
      status === 'paid'
        ? 'payout.paid'
        : status === 'rejected'
          ? 'payout.rejected'
          : 'payout.failed';
    try {
      const partner = await getPartnerById(payout.partner_id);
      if (partner) {
        await queuePayoutStatusNotification({
          partner,
          payout: finalPayout,
          type: notificationType,
          now: new Date(now),
        });
      } else {
        console.error('Payout status notification skipped: partner not found.', payout.partner_id);
      }
    } catch (error) {
      console.error('Payout status notification failed:', error);
    }
  }

  return { payout: finalPayout, items: updatedItems };
}

export async function verifyPartnerPayoutMethod(input: {
  partnerId: string;
  adminId: string;
  reason: unknown;
  ipHash?: string;
  now?: Date;
}): Promise<PartnerDoc> {
  const adminId = input.adminId.trim();
  if (!adminId) throw new PartnerPayoutAdminError('Unauthorized', 401);
  const validatedReason = normalizeReviewReason(input.reason);
  if (!validatedReason.ok) throw new PartnerPayoutAdminError(validatedReason.message, 400);

  const partner = await getPartnerById(input.partnerId);
  if (!partner) throw new PartnerPayoutAdminError('Partner not found.', 404);
  // A partner who left the program keeps drawing earned commission, so their
  // payout email must still be verifiable (Partner Terms section 11).
  if (partnerCanEarnCommissions(partner) === false) {
    throw new PartnerPayoutAdminError('Only active partners can be verified.', 409);
  }
  const email = validatePartnerPayoutEmail(partner.payout_email);
  if (!email.ok) throw new PartnerPayoutAdminError(email.message, 400);

  const now = (input.now ?? new Date()).toISOString();
  const result = (await withRetry(() =>
    partnersCollection().updateOne(
      { _id: partner._id, entity: PARTNER_ENTITIES.partners, status: partner.status },
      {
        $set: {
          payout_method_verified_at: now,
          payout_destination_masked: maskPayoutEmail(email.email),
          updated_at: now,
        },
      }
    )
  )) as { matchedCount?: number };
  if (!result.matchedCount) {
    throw new PartnerPayoutAdminError('Partner account changed. Reload before trying again.', 409);
  }

  try {
    await recordPartnerAudit({
      actor: adminId,
      action: 'payout_method.change',
      target: partner.partner_id,
      reason: validatedReason.reason,
      before: {
        payout_method_verified_at: partner.payout_method_verified_at ?? null,
        payout_email_masked: maskPayoutEmail(partner.payout_email),
      },
      after: {
        payout_method_verified_at: now,
        payout_email_masked: maskPayoutEmail(email.email),
      },
      ipHash: input.ipHash,
    });
  } catch (error) {
    console.error('Admin payout method verification audit failed:', error);
    throw new PartnerPayoutAdminError(
      'The payout method was verified, but the audit record could not be written. Do not repeat the action.',
      500
    );
  }

  const updated = (await withRetry(() =>
    partnersCollection().findOne({ _id: partner._id, entity: PARTNER_ENTITIES.partners })
  )) as PartnerDoc | null;
  if (!updated) throw new PartnerPayoutAdminError('Partner not found after verification.', 404);
  return updated;
}
