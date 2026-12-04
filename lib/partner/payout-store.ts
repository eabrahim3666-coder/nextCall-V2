import 'server-only';

import { withRetry } from '@/lib/astra';
import { recordPartnerAudit } from './audit';
import {
  PARTNER_MIN_PAYOUT_CENTS,
  PARTNER_PAYOUT_PROVIDER,
  type PartnerStatus,
} from './constants';
import {
  fetchPartnerCommissionRows,
  fetchPartnerPayoutItems,
  fetchPartnerPayoutRows,
} from './earnings-store';
import { payoutGuardIdFor, payoutItemIdFor, newPayoutId } from './ids';
import { formatCents } from './money';
import { queuePayoutStatusNotification } from './notification-store';
import {
  allocatePartnerPayout,
  buildPartnerPayoutDisplayRows,
  isOpenPartnerPayoutStatus,
  parsePartnerPayoutAmount,
  payoutReferenceFor,
  selectOpenPartnerPayout,
  summarizePartnerPayoutBalance,
  validatePartnerPayoutRequest,
  type PartnerPayoutBalance,
  type PartnerPayoutDisplayRow,
} from './payouts';
import { maskPayoutEmail } from './review';
import { partnerPayoutBlock, partnerPayoutBlockNotice } from './risk';
import { getPartnerByClerkUserId, getPartnerCollection } from './store';
import type {
  PartnerDoc,
  PartnerPayoutDoc,
  PartnerPayoutGuardDoc,
  PartnerPayoutItemDoc,
} from './types';

export type PartnerPayoutPageData = {
  balance: PartnerPayoutBalance;
  rows: PartnerPayoutDisplayRow[];
  openPayout: PartnerPayoutDisplayRow | null;
  payoutItemsAvailable: boolean;
  partial: boolean;
};

export class PartnerPayoutRequestError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'PartnerPayoutRequestError';
    this.status = status;
  }
}

function payoutsCollection(): any {
  return getPartnerCollection('payouts');
}

function payoutItemsCollection(): any {
  return getPartnerCollection('payoutItems');
}

function payoutGuardsCollection(): any {
  return getPartnerCollection('payoutGuards');
}

function destinationFor(partner: PartnerDoc): string {
  if (partner.payout_destination_masked && partner.payout_destination_masked.trim()) {
    return partner.payout_destination_masked.trim();
  }
  return maskPayoutEmail(partner.payout_email);
}

function minimumFor(partner: PartnerDoc): number {
  const value = partner.min_payout_cents;
  return Number.isSafeInteger(value) && value >= 0 ? value : PARTNER_MIN_PAYOUT_CENTS;
}

async function deleteByIds(key: 'payouts' | 'payoutItems' | 'payoutGuards', ids: readonly string[]) {
  if (ids.length === 0) return;
  const collection =
    key === 'payouts'
      ? payoutsCollection()
      : key === 'payoutItems'
        ? payoutItemsCollection()
        : payoutGuardsCollection();
  await Promise.allSettled(
    ids.map((id) =>
      withRetry(() => collection.deleteOne({ _id: id })).catch((error: unknown) => {
        console.error(`Partner payout rollback failed for ${key} ${id}:`, error);
      })
    )
  );
}

export async function getPartnerPayoutPageData(
  partner: PartnerDoc
): Promise<PartnerPayoutPageData> {
  const [commissions, payouts] = await Promise.all([
    fetchPartnerCommissionRows(partner.partner_id),
    fetchPartnerPayoutRows(partner.partner_id),
  ]);

  let payoutItems: PartnerPayoutItemDoc[] = [];
  let payoutItemsAvailable = true;
  try {
    payoutItems = await fetchPartnerPayoutItems(payouts);
  } catch (error) {
    console.error('Partner payout item lookup failed:', error);
    payoutItemsAvailable = false;
  }

  const balance = summarizePartnerPayoutBalance(commissions, payoutItems);
  if (!payoutItemsAvailable) {
    balance.payableCents = 0;
    balance.reservedCents = 0;
    balance.negativeCarryCents = 0;
  }

  const rows = buildPartnerPayoutDisplayRows(payouts, payoutItems);
  return {
    balance,
    rows,
    openPayout: selectOpenPartnerPayout(rows),
    payoutItemsAvailable,
    partial: !payoutItemsAvailable,
  };
}

export async function requestPartnerPayout(input: {
  clerkUserId: string;
  amount: unknown;
  ipHash?: string;
  now?: Date;
}): Promise<{ payout: PartnerPayoutDoc; items: PartnerPayoutItemDoc[] }> {
  const clerkUserId = input.clerkUserId.trim();
  if (!clerkUserId) throw new PartnerPayoutRequestError('Sign in to continue.', 401);

  const now = input.now ?? new Date();
  if (Number.isNaN(now.getTime())) {
    throw new PartnerPayoutRequestError('Could not prepare the payout request.', 400);
  }

  const parsedAmount = parsePartnerPayoutAmount(input.amount);
  if (!parsedAmount.ok) throw new PartnerPayoutRequestError(parsedAmount.message, 400);

  const partner = await getPartnerByClerkUserId(clerkUserId);
  if (!partner) throw new PartnerPayoutRequestError('Partner account not found.', 404);

  const blocked = partnerPayoutBlock(partner);
  if (blocked) {
    throw new PartnerPayoutRequestError(
      partnerPayoutBlockNotice(blocked) ?? 'Payout requests are not available right now.',
      403
    );
  }

  const [commissions, payouts] = await Promise.all([
    fetchPartnerCommissionRows(partner.partner_id),
    fetchPartnerPayoutRows(partner.partner_id),
  ]);

  let payoutItems: PartnerPayoutItemDoc[];
  try {
    payoutItems = await fetchPartnerPayoutItems(payouts);
  } catch (error) {
    console.error('Partner payout request item lookup failed:', error);
    throw new PartnerPayoutRequestError(
      'Payout balances could not be verified. Try again in a moment.',
      500
    );
  }

  const balance = summarizePartnerPayoutBalance(commissions, payoutItems);
  const validation = validatePartnerPayoutRequest({
    partnerStatus: partner.status as PartnerStatus,
    payoutEmail: partner.payout_email,
    payoutMethodVerifiedAt: partner.payout_method_verified_at,
    amountCents: parsedAmount.amountCents,
    payableCents: balance.payableCents,
    minPayoutCents: minimumFor(partner),
    hasOpenPayout: payouts.some((payout) => isOpenPartnerPayoutStatus(payout.status)),
    mixedCurrency: balance.mixedCurrency,
    currencyCode: balance.currencyCode,
  });
  if (!validation.ok) throw new PartnerPayoutRequestError(validation.message, 400);

  const allocation = allocatePartnerPayout({
    commissions,
    payoutItems,
    amountCents: parsedAmount.amountCents,
    now,
  });
  if (!allocation.ok) throw new PartnerPayoutRequestError(allocation.message, 409);

  const payoutId = newPayoutId();
  const guardId = payoutGuardIdFor(partner.partner_id);
  const requestedAt = now.toISOString();
  const currencyCode = allocation.currencyCode;
  const payout: PartnerPayoutDoc = {
    _id: payoutId,
    payout_id: payoutId,
    partner_id: partner.partner_id,
    amount_cents: parsedAmount.amountCents,
    currency_code: currencyCode,
    provider: PARTNER_PAYOUT_PROVIDER,
    status: 'requested',
    destination_masked: destinationFor(partner),
    requested_at: requestedAt,
    reference: undefined,
    idempotency_key: `${payoutId}:request`,
  };

  const guard: PartnerPayoutGuardDoc = {
    _id: guardId,
    entity: 'partner_payout_guard',
    partner_id: partner.partner_id,
    payout_id: payoutId,
    created_at: requestedAt,
  };

  try {
    await withRetry(() => payoutGuardsCollection().insertOne(guard));
  } catch (error) {
    console.error('Partner payout guard insert failed:', error);
    throw new PartnerPayoutRequestError(
      'You already have an open payout request. Wait for the partner team to review it.',
      409
    );
  }

  try {
    await withRetry(() => payoutsCollection().insertOne(payout));
  } catch (error) {
    await deleteByIds('payoutGuards', [guardId]);
    console.error('Partner payout insert failed:', error);
    throw new PartnerPayoutRequestError('Could not create the payout request.', 500);
  }

  const items: PartnerPayoutItemDoc[] = allocation.allocations.map((entry) => {
    const payoutItemId = payoutItemIdFor(payoutId, entry.commissionId);
    return {
      _id: payoutItemId,
      payout_item_id: payoutItemId,
      payout_id: payoutId,
      commission_id: entry.commissionId,
      amount_cents: entry.amountCents,
      currency_code: entry.currencyCode,
      status: 'allocated',
      created_at: requestedAt,
    };
  });

  const insertedItems: string[] = [];
  try {
    for (const item of items) {
      await withRetry(() => payoutItemsCollection().insertOne(item));
      insertedItems.push(item._id);
    }
  } catch (error) {
    await deleteByIds('payoutItems', insertedItems);
    await deleteByIds('payouts', [payoutId]);
    await deleteByIds('payoutGuards', [guardId]);
    console.error('Partner payout allocation insert failed:', error);
    throw new PartnerPayoutRequestError('Could not reserve commissions for this payout.', 500);
  }

  try {
    await recordPartnerAudit({
      actor: clerkUserId,
      action: 'payout.request',
      target: payoutId,
      reason: `Partner requested a ${formatCents(payout.amount_cents, currencyCode)} payout via Payoneer.`,
      before: null,
      after: {
        reference: payoutReferenceFor(payoutId),
        status: 'requested',
        amount_cents: payout.amount_cents,
        currency_code: currencyCode,
        commission_count: items.length,
      },
      ipHash: input.ipHash,
    });
  } catch (error) {
    console.error('Partner payout request audit failed:', error);
    throw new PartnerPayoutRequestError(
      'Your payout request was saved, but the audit record could not be written. Contact support before retrying.',
      500
    );
  }

  await queuePayoutStatusNotification({
    partner,
    payout,
    type: 'payout.requested',
    now: new Date(requestedAt),
  });

  return { payout, items };
}
