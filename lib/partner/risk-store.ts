import 'server-only';

import { withRetry } from '@/lib/astra';
import { PARTNER_ENTITIES, type PartnerAuditAction } from './constants';
import { netPartnerCommissionCents } from './ledger';
import { recordPartnerAudit } from './audit';
import {
  buildCommissionVoidUpdate,
  commissionIsVoided,
  commissionRiskSnapshot,
  isCommissionRiskState,
  isPartnerRiskState,
  normalizeRiskReason,
  partnerRiskSnapshot,
  type PartnerRiskSnapshot,
} from './risk';
import { getPartnerById, getPartnerCollection } from './store';
import type { PartnerCommissionDoc, PartnerDoc, PartnerPayoutItemDoc } from './types';

export class PartnerRiskError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'PartnerRiskError';
    this.status = status;
  }
}

export type PartnerRiskAdminAction =
  | 'review'
  | 'payout_hold'
  | 'clear'
  | 'suspend'
  | 'reinstate'
  | 'leave'
  | 'return';
export type CommissionRiskAdminAction = 'review' | 'clear' | 'void';

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function commissionIdOf(commission: PartnerCommissionDoc): string {
  return text(commission.commission_id) || text(commission._id);
}

function savedButAuditFailed(action: string): PartnerRiskError {
  return new PartnerRiskError(
    `The ${action} was saved, but the audit record could not be written. Do not repeat this action; contact engineering.`,
    500
  );
}

function riskUpdateError(check: string): PartnerRiskError {
  return new PartnerRiskError(`The partner changed while this ${check} was running. Reload before trying again.`, 409);
}

async function readPartner(partnerId: unknown): Promise<PartnerDoc> {
  const id = text(partnerId);
  if (!id) throw new PartnerRiskError('Partner is required.', 400);
  const partner = await getPartnerById(id);
  if (!partner) throw new PartnerRiskError('Partner not found.', 404);
  return partner;
}

async function readCommission(commissionId: unknown): Promise<PartnerCommissionDoc> {
  const id = text(commissionId);
  if (!id) throw new PartnerRiskError('Commission is required.', 400);
  const collection = getPartnerCollection('commissions');
  let commission = (await withRetry(() =>
    collection.findOne({ _id: id, entity: PARTNER_ENTITIES.commissions })
  )) as PartnerCommissionDoc | null;
  if (!commission) {
    commission = (await withRetry(() =>
      collection.findOne({ commission_id: id, entity: PARTNER_ENTITIES.commissions })
    )) as PartnerCommissionDoc | null;
  }
  if (!commission) throw new PartnerRiskError('Commission not found.', 404);
  return commission;
}

/**
 * Commissions reserved by an open payout are already committed money. Voiding or
 * reviewing them would leave a payout that can still be marked paid, so the admin
 * must close that payout first. Paid allocations are different: those are settled
 * and a later void creates negative carry instead of rewriting history.
 */
async function readCommissionAllocations(commission: PartnerCommissionDoc): Promise<{
  openPayoutId: string;
  paidCents: number;
}> {
  const items = (await withRetry(() =>
    getPartnerCollection('payoutItems')
      .find(
        { entity: PARTNER_ENTITIES.payoutItems, commission_id: commissionIdOf(commission) },
        { limit: 100 }
      )
      .toArray()
  )) as PartnerPayoutItemDoc[];

  let openPayoutId = '';
  let paidCents = 0;
  for (const item of items) {
    if (item.status === 'allocated' && !openPayoutId) {
      openPayoutId = text(item.payout_id) || 'an open payout';
    }
    if (
      item.status === 'paid' &&
      typeof item.amount_cents === 'number' &&
      Number.isSafeInteger(item.amount_cents) &&
      item.amount_cents > 0
    ) {
      paidCents += item.amount_cents;
    }
  }
  return { openPayoutId, paidCents };
}

function assertNoOpenPayout(allocations: { openPayoutId: string }): void {
  if (!allocations.openPayoutId) return;
  throw new PartnerRiskError(
    `This commission is reserved in ${allocations.openPayoutId}. Reject or fail that payout before changing the commission.`,
    409
  );
}

async function writePartnerAudit(input: {
  adminId: string;
  action: PartnerAuditAction;
  target: string;
  reason: string;
  before: Record<string, unknown>;
  after: Record<string, unknown>;
  ipHash?: string;
  actionLabel: string;
}): Promise<void> {
  try {
    await recordPartnerAudit({
      actor: input.adminId,
      action: input.action,
      target: input.target,
      reason: input.reason,
      before: input.before,
      after: input.after,
      ipHash: input.ipHash,
    });
  } catch (error) {
    console.error(`Partner risk audit failed (${input.action}):`, error);
    throw savedButAuditFailed(input.actionLabel);
  }
}

function partnerRiskAuditSnapshot(partner: PartnerDoc): Record<string, unknown> {
  const risk = partnerRiskSnapshot(partner);
  return {
    status: partner.status,
    risk_status: risk.state,
    risk_reason: risk.reason || null,
    risk_updated_by: risk.updatedBy || null,
  };
}

export async function setPartnerRiskState(input: {
  partnerId: unknown;
  state: unknown;
  reason: unknown;
  adminId: string;
  ipHash?: string;
}): Promise<{ partner: PartnerDoc; risk: PartnerRiskSnapshot }> {
  const adminId = text(input.adminId);
  if (!adminId) throw new PartnerRiskError('Unauthorized', 401);
  if (!isPartnerRiskState(input.state)) {
    throw new PartnerRiskError('Choose a valid risk state.', 400);
  }
  const reason = normalizeRiskReason(input.reason);
  if (!reason.ok) throw new PartnerRiskError(reason.message, 400);
  const state = input.state;
  const partner = await readPartner(input.partnerId);
  if (partner.status !== 'approved') {
    throw new PartnerRiskError('Risk holds can be changed only while the partner is approved.', 409);
  }
  const before = partnerRiskSnapshot(partner);
  if (before.state === state) {
    throw new PartnerRiskError(`The partner is already marked ${state}.`, 409);
  }

  const now = new Date().toISOString();
  const result = (await withRetry(() =>
    getPartnerCollection('partners').updateOne(
      { _id: partner._id, entity: PARTNER_ENTITIES.partners, status: 'approved' },
      {
        $set: {
          risk_status: state,
          risk_reason: reason.reason,
          risk_updated_at: now,
          risk_updated_by: adminId,
          updated_at: now,
        },
      }
    )
  )) as { matchedCount?: number };
  if (!result.matchedCount) throw riskUpdateError('risk change');

  const updated = await readPartner(partner.partner_id);
  await writePartnerAudit({
    adminId,
    action: 'partner.risk',
    target: partner.partner_id,
    reason: reason.reason,
    before: partnerRiskAuditSnapshot(partner),
    after: partnerRiskAuditSnapshot(updated),
    ipHash: input.ipHash,
    actionLabel: 'risk change',
  });
  return { partner: updated, risk: partnerRiskSnapshot(updated) };
}

export async function suspendPartner(input: {
  partnerId: unknown;
  reason: unknown;
  adminId: string;
  ipHash?: string;
}): Promise<PartnerDoc> {
  const adminId = text(input.adminId);
  if (!adminId) throw new PartnerRiskError('Unauthorized', 401);
  const reason = normalizeRiskReason(input.reason);
  if (!reason.ok) throw new PartnerRiskError(reason.message, 400);
  const partner = await readPartner(input.partnerId);
  if (partner.status === 'suspended') {
    throw new PartnerRiskError('This partner is already suspended.', 409);
  }
  if (partner.status !== 'approved') {
    throw new PartnerRiskError('Only an approved partner can be suspended.', 409);
  }

  const now = new Date().toISOString();
  const result = (await withRetry(() =>
    getPartnerCollection('partners').updateOne(
      { _id: partner._id, entity: PARTNER_ENTITIES.partners, status: 'approved' },
      {
        $set: {
          status: 'suspended',
          suspended_at: now,
          suspension_reason: reason.reason,
          // A previous reinstatement must not look current after a new suspension.
          reinstated_at: null,
          updated_at: now,
        },
      }
    )
  )) as { matchedCount?: number };
  if (!result.matchedCount) throw riskUpdateError('suspension');

  const updated = await readPartner(partner.partner_id);
  await writePartnerAudit({
    adminId,
    action: 'partner.suspend',
    target: partner.partner_id,
    reason: reason.reason,
    before: { status: partner.status, suspended_at: partner.suspended_at ?? null },
    after: { status: updated.status, suspended_at: updated.suspended_at ?? null },
    ipHash: input.ipHash,
    actionLabel: 'suspension',
  });
  return updated;
}

export async function reinstatePartner(input: {
  partnerId: unknown;
  reason: unknown;
  adminId: string;
  ipHash?: string;
}): Promise<PartnerDoc> {
  const adminId = text(input.adminId);
  if (!adminId) throw new PartnerRiskError('Unauthorized', 401);
  const reason = normalizeRiskReason(input.reason);
  if (!reason.ok) throw new PartnerRiskError(reason.message, 400);
  const partner = await readPartner(input.partnerId);
  if (partner.status !== 'suspended') {
    throw new PartnerRiskError('Only a suspended partner can be reinstated.', 409);
  }

  const now = new Date().toISOString();
  const result = (await withRetry(() =>
    getPartnerCollection('partners').updateOne(
      { _id: partner._id, entity: PARTNER_ENTITIES.partners, status: 'suspended' },
      { $set: { status: 'approved', reinstated_at: now, updated_at: now } }
    )
  )) as { matchedCount?: number };
  if (!result.matchedCount) throw riskUpdateError('reinstatement');

  const updated = await readPartner(partner.partner_id);
  await writePartnerAudit({
    adminId,
    action: 'partner.reinstate',
    target: partner.partner_id,
    reason: reason.reason,
    before: { status: partner.status, suspension_reason: partner.suspension_reason ?? null },
    after: { status: updated.status, reinstated_at: updated.reinstated_at ?? null },
    ipHash: input.ipHash,
    actionLabel: 'reinstatement',
  });
  return updated;
}

/**
 * A partner ends participation voluntarily but keeps the account open. Terms:
 * renewals of already-attributed customers keep earning, the monthly statement
 * continues, and the dashboard stays open so the balance can be requested and
 * paid out; no new referrals are attributed.
 */
export async function markPartnerLeft(input: {
  partnerId: unknown;
  reason: unknown;
  adminId: string;
  ipHash?: string;
}): Promise<PartnerDoc> {
  const adminId = text(input.adminId);
  if (!adminId) throw new PartnerRiskError('Unauthorized', 401);
  const reason = normalizeRiskReason(input.reason);
  if (!reason.ok) throw new PartnerRiskError(reason.message, 400);
  const partner = await readPartner(input.partnerId);
  if (partner.status === 'left') {
    throw new PartnerRiskError('This partner has already left the program.', 409);
  }
  if (partner.status !== 'approved') {
    throw new PartnerRiskError('Only an approved partner can be marked as left.', 409);
  }

  const now = new Date().toISOString();
  const result = (await withRetry(() =>
    getPartnerCollection('partners').updateOne(
      { _id: partner._id, entity: PARTNER_ENTITIES.partners, status: 'approved' },
      {
        $set: {
          status: 'left',
          left_at: now,
          left_reason: reason.reason,
          updated_at: now,
        },
      }
    )
  )) as { matchedCount?: number };
  if (!result.matchedCount) throw riskUpdateError('exit');

  const updated = await readPartner(partner.partner_id);
  await writePartnerAudit({
    adminId,
    action: 'partner.left',
    target: partner.partner_id,
    reason: reason.reason,
    before: { status: partner.status, left_at: (partner as Record<string, unknown>).left_at ?? null },
    after: { status: updated.status, left_at: (updated as Record<string, unknown>).left_at ?? null },
    ipHash: input.ipHash,
    actionLabel: 'partner exit',
  });
  return updated;
}

/** A partner who left rejoins, so new referrals can be attributed again. */
export async function returnPartner(input: {
  partnerId: unknown;
  reason: unknown;
  adminId: string;
  ipHash?: string;
}): Promise<PartnerDoc> {
  const adminId = text(input.adminId);
  if (!adminId) throw new PartnerRiskError('Unauthorized', 401);
  const reason = normalizeRiskReason(input.reason);
  if (!reason.ok) throw new PartnerRiskError(reason.message, 400);
  const partner = await readPartner(input.partnerId);
  if (partner.status !== 'left') {
    throw new PartnerRiskError('Only a partner who left can return.', 409);
  }

  const now = new Date().toISOString();
  const result = (await withRetry(() =>
    getPartnerCollection('partners').updateOne(
      { _id: partner._id, entity: PARTNER_ENTITIES.partners, status: 'left' },
      { $set: { status: 'approved', returned_at: now, updated_at: now } }
    )
  )) as { matchedCount?: number };
  if (!result.matchedCount) throw riskUpdateError('return');

  const updated = await readPartner(partner.partner_id);
  await writePartnerAudit({
    adminId,
    action: 'partner.return',
    target: partner.partner_id,
    reason: reason.reason,
    before: { status: partner.status },
    after: { status: updated.status },
    ipHash: input.ipHash,
    actionLabel: 'partner return',
  });
  return updated;
}
export async function setCommissionRiskState(input: {
  commissionId: unknown;
  state: unknown;
  reason: unknown;
  adminId: string;
  ipHash?: string;
}): Promise<{ commission: PartnerCommissionDoc; risk: ReturnType<typeof commissionRiskSnapshot> }> {
  const adminId = text(input.adminId);
  if (!adminId) throw new PartnerRiskError('Unauthorized', 401);
  if (!isCommissionRiskState(input.state)) {
    throw new PartnerRiskError('Choose a valid commission risk state.', 400);
  }
  const reason = normalizeRiskReason(input.reason);
  if (!reason.ok) throw new PartnerRiskError(reason.message, 400);
  const commission = await readCommission(input.commissionId);
  if (commissionIsVoided(commission) || commission.status === 'reversed') {
    throw new PartnerRiskError('A reversed or voided commission cannot be reviewed.', 409);
  }
  const allocations = await readCommissionAllocations(commission);
  assertNoOpenPayout(allocations);
  const before = commissionRiskSnapshot(commission);
  if (before.state === input.state) {
    throw new PartnerRiskError(`This commission is already marked ${input.state}.`, 409);
  }

  const now = new Date().toISOString();
  const set: Record<string, unknown> = {
    risk_status: input.state,
    risk_reason: reason.reason,
    risk_updated_at: now,
    risk_updated_by: adminId,
    updated_at: now,
  };
  // Reviewing an already-available commission must remove it from payable money
  // immediately. Clearing review leaves it pending; the release cron re-checks it.
  if (input.state === 'review' && commission.status === 'available') set.status = 'pending';
  const result = (await withRetry(() =>
    getPartnerCollection('commissions').updateOne(
      { _id: commission._id, entity: PARTNER_ENTITIES.commissions, status: commission.status },
      { $set: set }
    )
  )) as { matchedCount?: number };
  if (!result.matchedCount) throw new PartnerRiskError('This commission changed. Reload before trying again.', 409);

  const updated = await readCommission(commissionIdOf(commission));
  await writePartnerAudit({
    adminId,
    action: 'commission.risk',
    target: commissionIdOf(commission),
    reason: reason.reason,
    before: { status: commission.status, ...before },
    after: { status: updated.status, ...commissionRiskSnapshot(updated) },
    ipHash: input.ipHash,
    actionLabel: 'commission risk change',
  });
  return { commission: updated, risk: commissionRiskSnapshot(updated) };
}

export async function voidPartnerCommission(input: {
  commissionId: unknown;
  reason: unknown;
  adminId: string;
  ipHash?: string;
}): Promise<{ commission: PartnerCommissionDoc; voidedAt: string }> {
  const adminId = text(input.adminId);
  if (!adminId) throw new PartnerRiskError('Unauthorized', 401);
  const commission = await readCommission(input.commissionId);
  const allocations = await readCommissionAllocations(commission);
  assertNoOpenPayout(allocations);
  const voided = buildCommissionVoidUpdate(commission, {
    adminId,
    reason: input.reason,
    paidCents: allocations.paidCents,
  });
  if (!voided.ok) {
    throw new PartnerRiskError(
      voided.message,
      voided.code === 'invalid_reason' || voided.code === 'invalid_admin' ? 400 : 409
    );
  }

  const result = (await withRetry(() =>
    getPartnerCollection('commissions').updateOne(
      { _id: commission._id, entity: PARTNER_ENTITIES.commissions, status: commission.status },
      { $set: voided.update }
    )
  )) as { matchedCount?: number };
  if (!result.matchedCount) {
    throw new PartnerRiskError('This commission changed. Reload before trying again.', 409);
  }

  const updated = await readCommission(commissionIdOf(commission));
  await writePartnerAudit({
    adminId,
    action: 'commission.void',
    target: commissionIdOf(commission),
    reason: voided.update.void_reason,
    before: {
      status: commission.status,
      fee_status: commission.fee_status,
      net_commission_cents: commission.commission_cents === null ? null : netPartnerCommissionCents(commission),
      paid_cents: allocations.paidCents,
      unpaid_net_cents:
        commission.commission_cents === null
          ? null
          : Math.max(0, netPartnerCommissionCents(commission) - allocations.paidCents),
      reversed_commission_cents: commission.reversed_commission_cents ?? 0,
    },
    after: {
      status: updated.status,
      voided_at: updated.voided_at ?? null,
      reversed_commission_cents: updated.reversed_commission_cents ?? 0,
      voided_by: updated.voided_by ?? null,
    },
    ipHash: input.ipHash,
    actionLabel: 'void',
  });
  return { commission: updated, voidedAt: voided.update.voided_at };
}
