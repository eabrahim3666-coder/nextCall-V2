import 'server-only';

import { withRetry } from '@/lib/astra';
import { PARTNER_ENTITIES } from './constants';
import { getPartnerCommissionByTransaction } from './commission-store';
import { commissionReversalIdFor } from './ids';
import {
  buildPartnerCommissionReleaseUpdate,
  buildPartnerCommissionReversalRecord,
  buildPartnerCommissionReversalUpdate,
  isApprovedPaddleAdjustment,
  readPaddleAdjustmentAction,
  readPaddleAdjustmentGrossCents,
  sumPartnerReversalRefundedGrossCents,
  type PaddleAdjustmentEventTotals,
} from './ledger';
import { addCents } from './money';
import { commissionReleaseBlocked, partnerCanReleaseCommissions } from './risk';
import { getPartnerById, getPartnerCollection, isDuplicateKeyError } from './store';
import type { PartnerCommissionDoc, PartnerCommissionReversalDoc, PartnerDoc } from './types';

export const PARTNER_COMMISSION_RELEASE_BATCH = 200;
export const PARTNER_COMMISSION_RELEASE_MAX_BATCH = 500;
/** A blocked partner can leave many due rows at the front of the sorted queue. */
export const PARTNER_COMMISSION_RELEASE_SCAN_MAX = 5000;

export type PartnerCommissionReleaseOutcome = {
  scanned: number;
  released: number;
  truncated: boolean;
};

export type PaddlePartnerAdjustmentEvent = PaddleAdjustmentEventTotals & {
  id?: string;
  action?: string;
  status?: string;
  transaction_id?: string;
  subscription_id?: string | null;
  currency_code?: string | null;
  reason?: string | null;
};

export type PartnerCommissionReversalSkipReason =
  | 'missing_adjustment'
  | 'missing_transaction'
  | 'not_approved'
  | 'unsupported_action'
  | 'missing_amount'
  | 'commission_missing'
  | 'already_applied';

export type PartnerCommissionReversalOutcome =
  | {
      status: 'applied';
      commission: PartnerCommissionDoc;
      reversal: PartnerCommissionReversalDoc;
    }
  | {
      status: 'existing';
      commission: PartnerCommissionDoc;
      reversal: PartnerCommissionReversalDoc;
    }
  | { status: 'skipped'; reason: PartnerCommissionReversalSkipReason };

function readText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function safeCents(value: unknown): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : 0;
}

function nextCommissionUpdatedAt(current: unknown, now: Date): string {
  const currentMs = typeof current === 'string' ? Date.parse(current) : Number.NaN;
  if (Number.isFinite(currentMs) && now.getTime() <= currentMs) {
    return new Date(currentMs + 1).toISOString();
  }
  return now.toISOString();
}

export async function getPartnerCommissionReversalById(
  adjustmentId: string
): Promise<PartnerCommissionReversalDoc | null> {
  const id = readText(adjustmentId);
  if (!id) throw new Error('Paddle adjustment id is required');
  return (await withRetry(() =>
    getPartnerCollection('commissionReversals').findOne({
      _id: commissionReversalIdFor(id),
      entity: PARTNER_ENTITIES.commissionReversals,
    })
  )) as PartnerCommissionReversalDoc | null;
}

export async function getPartnerCommissionReversals(
  commissionId: string
): Promise<PartnerCommissionReversalDoc[]> {
  const id = readText(commissionId);
  if (!id) throw new Error('Commission id is required');
  return (await withRetry(() =>
    getPartnerCollection('commissionReversals')
      .find(
        {
          entity: PARTNER_ENTITIES.commissionReversals,
          commission_id: id,
        },
        { sort: { created_at: 1 }, limit: 500 }
      )
      .toArray()
  )) as PartnerCommissionReversalDoc[];
}

/**
 * Move only fully verified commissions out of the 30-day hold. A missing fee
 * never becomes payout money, and the compare-and-swap keeps two cron runs from
 * counting or updating the same row twice.
 */
export async function releasePartnerCommissions(
  now: Date = new Date(),
  limit: number = PARTNER_COMMISSION_RELEASE_BATCH
): Promise<PartnerCommissionReleaseOutcome> {
  if (!Number.isInteger(limit) || limit < 1 || limit > PARTNER_COMMISSION_RELEASE_MAX_BATCH) {
    throw new Error('Release batch size is invalid');
  }
  const nowIso = now.toISOString();
  const scanMax = Math.max(limit, PARTNER_COMMISSION_RELEASE_SCAN_MAX);
  const partnerCache = new Map<string, PartnerDoc | null>();

  let scanned = 0;
  let released = 0;
  let truncated = false;
  // Blocked rows stay pending, so a plain LIMIT could let a held partner consume
  // the whole batch forever. Walk the sorted queue and page past rows that remain.
  let skip = 0;
  while (released < limit) {
    const remainingBudget = scanMax - scanned;
    if (remainingBudget <= 0) {
      truncated = true;
      break;
    }
    const pageLimit = Math.min(limit, remainingBudget);
    const rows = (await withRetry(() =>
      getPartnerCollection('commissions')
        .find(
          {
            entity: PARTNER_ENTITIES.commissions,
            status: 'pending',
            fee_status: 'known',
            available_at: { $lte: nowIso },
          },
          { sort: { available_at: 1 }, limit: pageLimit, skip }
        )
        .toArray()
    )) as PartnerCommissionDoc[];
    if (rows.length === 0) break;
    scanned += rows.length;

    let skipped = 0;
    for (const commission of rows) {
      let didRelease = false;
      if (!commissionReleaseBlocked(commission)) {
        const partnerId =
          typeof commission.partner_id === 'string' ? commission.partner_id.trim() : '';
        if (partnerId) {
          let partner = partnerCache.get(partnerId);
          if (partner === undefined) {
            partner = await getPartnerById(partnerId);
            partnerCache.set(partnerId, partner);
          }
          // Fail closed: a missing or suspended partner never releases money.
          if (partner && partnerCanReleaseCommissions(partner)) {
            const update = buildPartnerCommissionReleaseUpdate(commission, now);
            if (update) {
              const result = await withRetry(() =>
                getPartnerCollection('commissions').updateOne(
                  { _id: commission._id, status: 'pending', fee_status: 'known' },
                  { $set: update }
                )
              );
              didRelease =
                ((result as { matchedCount?: number } | null)?.matchedCount ?? 0) === 1;
            }
          }
        }
      }
      if (didRelease) released += 1;
      else skipped += 1;
    }

    if (released >= limit || rows.length < pageLimit) break;
    // Rows that did release leave the filter; only still-pending rows need skipping.
    skip += skipped;
  }

  return { scanned, released, truncated };
}

async function insertReversal(
  reversal: PartnerCommissionReversalDoc
): Promise<PartnerCommissionReversalDoc> {
  try {
    await withRetry(() => getPartnerCollection('commissionReversals').insertOne(reversal));
    return reversal;
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    const existing = await getPartnerCommissionReversalById(reversal.adjustment_id);
    if (!existing) throw error;
    return existing;
  }
}

/**
 * A refund or chargeback is applied once per Paddle adjustment id. Commission
 * snapshot fields stay immutable; the cumulative reversal is stored separately,
 * and a fully reversed commission leaves pending/available balances.
 */
export async function applyPartnerAdjustmentFromPaddle(
  data: PaddlePartnerAdjustmentEvent,
  now: Date = new Date()
): Promise<PartnerCommissionReversalOutcome> {
  const adjustmentId = readText(data.id);
  if (!adjustmentId) return { status: 'skipped', reason: 'missing_adjustment' };
  const action = readPaddleAdjustmentAction(data.action);
  if (!action) return { status: 'skipped', reason: 'unsupported_action' };
  if (!isApprovedPaddleAdjustment(data.status)) {
    return { status: 'skipped', reason: 'not_approved' };
  }
  const transactionId = readText(data.transaction_id);
  if (!transactionId) return { status: 'skipped', reason: 'missing_transaction' };

  const commission = await getPartnerCommissionByTransaction(transactionId);
  if (!commission) return { status: 'skipped', reason: 'commission_missing' };

  const refundedGrossCents = readPaddleAdjustmentGrossCents(data);
  if (refundedGrossCents === null) return { status: 'skipped', reason: 'missing_amount' };

  let reversal = await getPartnerCommissionReversalById(adjustmentId);
  const currentReversed = safeCents(commission.reversed_commission_cents);

  if (!reversal) {
    const prior = await getPartnerCommissionReversals(commission.commission_id);
    const priorRefunded = sumPartnerReversalRefundedGrossCents(prior);
    const initialCumulative = Math.min(
      Math.max(0, commission.gross_cents),
      addCents(priorRefunded, refundedGrossCents)
    );
    const initialUpdate = buildPartnerCommissionReversalUpdate({
      commission,
      adjustmentId,
      action,
      cumulativeRefundedGrossCents: initialCumulative,
      currentReversedCents: currentReversed,
      now,
    });
    const record = buildPartnerCommissionReversalRecord({
      commission,
      adjustmentId,
      action,
      refundedGrossCents,
      cumulativeRefundedGrossCents: initialCumulative,
      amountCents: initialUpdate
        ? Math.max(0, initialUpdate.reversed_commission_cents - currentReversed)
        : 0,
      now,
    });
    reversal = await insertReversal(record);
  }

  // Re-read the ledger after the insert: a replayed adjustment must count once,
  // not once per Paddle delivery. The deterministic reversal _id is the guard.
  const allReversals = await getPartnerCommissionReversals(commission.commission_id);
  const cumulativeRefunded = Math.min(
    Math.max(0, commission.gross_cents),
    sumPartnerReversalRefundedGrossCents(allReversals)
  );
  const update = buildPartnerCommissionReversalUpdate({
    commission,
    adjustmentId,
    action,
    cumulativeRefundedGrossCents: cumulativeRefunded,
    currentReversedCents: currentReversed,
    now,
  });
  if (!update) {
    return { status: 'existing', commission, reversal };
  }

  // updated_at is already in the shared index allow-list. Using it as the
  // compare-and-swap token serializes refunds without adding another index;
  // legacy rows without the field are claimed by an $exists:false swap.
  const expectedUpdatedAt = readText(commission.updated_at);
  update.updated_at = nextCommissionUpdatedAt(expectedUpdatedAt, now);
  const updateFilter = expectedUpdatedAt
    ? {
        _id: commission._id,
        entity: PARTNER_ENTITIES.commissions,
        updated_at: expectedUpdatedAt,
      }
    : {
        _id: commission._id,
        entity: PARTNER_ENTITIES.commissions,
        updated_at: { $exists: false },
      };

  const result = await withRetry(() =>
    getPartnerCollection('commissions').updateOne(updateFilter, { $set: update })
  );
  const matched = (result as { matchedCount?: number } | null)?.matchedCount;
  if (matched !== 1) {
    throw new Error('Concurrent commission update; retry the Paddle event');
  }

  const fresh = await getPartnerCommissionByTransaction(transactionId);
  if (!fresh) throw new Error('Commission disappeared after reversal');
  return { status: 'applied', commission: fresh, reversal };
}
