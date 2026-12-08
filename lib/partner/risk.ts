import { netPartnerCommissionCents } from './ledger';
import type {
  CommissionRiskState,
  PartnerCommissionDoc,
  PartnerDoc,
  PartnerRiskState,
} from './types';

export const PARTNER_RISK_STATES = ['clear', 'review', 'payout_hold'] as const;
export const COMMISSION_RISK_STATES = ['clear', 'review'] as const;
export const RISK_REASON_MIN_LENGTH = 10;
export const RISK_REASON_MAX_LENGTH = 1000;

export type PartnerRiskSnapshot = {
  state: PartnerRiskState;
  reason: string;
  updatedAt: string | null;
  updatedBy: string;
};

export type CommissionRiskSnapshot = {
  state: CommissionRiskState;
  reason: string;
  updatedAt: string | null;
  updatedBy: string;
};

export type RiskReasonResult =
  | { ok: true; reason: string }
  | { ok: false; message: string };

export type CommissionVoidResult =
  | { ok: true; update: CommissionVoidUpdate }
  | { ok: false; code: CommissionVoidErrorCode; message: string };

export type CommissionVoidErrorCode =
  | 'already_voided'
  | 'already_reversed'
  | 'invalid_reason'
  | 'invalid_admin';

export type CommissionVoidUpdate = {
  status: 'reversed';
  reversed_commission_cents: number;
  voided_at: string;
  voided_by: string;
  void_reason: string;
  updated_at: string;
};

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function validIso(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : value;
}

export function isPartnerRiskState(value: unknown): value is PartnerRiskState {
  return (PARTNER_RISK_STATES as readonly unknown[]).includes(value);
}

export function isCommissionRiskState(value: unknown): value is CommissionRiskState {
  return (COMMISSION_RISK_STATES as readonly unknown[]).includes(value);
}

/** Every manual risk action needs a substantive reason for the audit trail. */
export function normalizeRiskReason(value: unknown): RiskReasonResult {
  const reason = text(value).replace(/\s+/g, ' ');
  if (!reason) return { ok: false, message: 'A reason is required.' };
  if (reason.length < RISK_REASON_MIN_LENGTH) {
    return { ok: false, message: `Use at least ${RISK_REASON_MIN_LENGTH} characters.` };
  }
  if (reason.length > RISK_REASON_MAX_LENGTH) {
    return { ok: false, message: `Use ${RISK_REASON_MAX_LENGTH} characters or fewer.` };
  }
  return { ok: true, reason };
}

export function partnerRiskSnapshot(
  partner: Pick<
    PartnerDoc,
    'risk_status' | 'risk_reason' | 'risk_updated_at' | 'risk_updated_by'
  >
): PartnerRiskSnapshot {
  return {
    state: isPartnerRiskState(partner.risk_status) ? partner.risk_status : 'clear',
    reason: text(partner.risk_reason),
    updatedAt: validIso(partner.risk_updated_at),
    updatedBy: text(partner.risk_updated_by),
  };
}

export function commissionRiskSnapshot(
  commission: Pick<
    PartnerCommissionDoc,
    'risk_status' | 'risk_reason' | 'risk_updated_at' | 'risk_updated_by'
  >
): CommissionRiskSnapshot {
  return {
    state: isCommissionRiskState(commission.risk_status) ? commission.risk_status : 'clear',
    reason: text(commission.risk_reason),
    updatedAt: validIso(commission.risk_updated_at),
    updatedBy: text(commission.risk_updated_by),
  };
}

export type PartnerPayoutBlock = 'inactive' | 'review' | 'payout_hold' | null;

/**
 * Payout money may move only for a partner who can still hold commission
 * (`approved`, or `left` with an open balance) and has no risk block.
 */
export function partnerPayoutBlock(
  partner: Pick<PartnerDoc, 'status' | 'risk_status'>
): PartnerPayoutBlock {
  if (!partnerCanEarnCommissions(partner)) return 'inactive';
  if (partner.risk_status === 'review') return 'review';
  if (partner.risk_status === 'payout_hold') return 'payout_hold';
  // Unknown non-empty values fail closed rather than enabling money movement.
  if (partner.risk_status && partner.risk_status !== 'clear') return 'review';
  return null;
}

/**
 * Whether a partner may earn commission on a *new* payment event.
 *
 * `left` is a partner who voluntarily ended participation but kept the account
 * active. Per the Partner Terms they keep earning on renewals of customers
 * already attributed to them; only NextCall termination (`suspended`) stops
 * earning. New referrals are blocked separately by `partnerCanReceiveReferrals`.
 */
export function partnerCanEarnCommissions(
  partner: Pick<PartnerDoc, 'status'>
): boolean {
  return partner.status === 'approved' || partner.status === 'left';
}

/** New attributed customers may only be created while active in the program. */
export function partnerCanReceiveReferrals(
  partner: Pick<PartnerDoc, 'status'>
): boolean {
  return partner.status === 'approved';
}

/**
 * A review freezes releases; a mere payout hold does not stop the 30-day clock.
 *
 * `left` is included because the Partner Terms promise that a partner who ends
 * participation keeps the commission already earned on attributed customers.
 * Their risk_status must still be clear: leaving the program does not lift an
 * open review, and a suspension still blocks every release.
 */
export function partnerCanReleaseCommissions(
  partner: Pick<PartnerDoc, 'status' | 'risk_status'>
): boolean {
  return (
    partnerCanEarnCommissions(partner) &&
    (!partner.risk_status || partner.risk_status === 'clear')
  );
}

export function commissionIsVoided(
  commission: Pick<PartnerCommissionDoc, 'voided_at'>
): boolean {
  return Boolean(validIso(commission.voided_at));
}

/** A commission-level review or void prevents release even after 30 days. */
export function commissionReleaseBlocked(
  commission: Pick<PartnerCommissionDoc, 'voided_at' | 'risk_status'>
): boolean {
  return (
    commissionIsVoided(commission) ||
    Boolean(commission.risk_status && commission.risk_status !== 'clear')
  );
}

export function partnerRiskLabel(state: PartnerRiskState): string {
  if (state === 'review') return 'Under review';
  if (state === 'payout_hold') return 'Payout hold';
  return 'Clear';
}

export function commissionRiskLabel(state: CommissionRiskState): string {
  return state === 'review' ? 'Under review' : 'Clear';
}

/** Partner-safe copy: never include the internal reason or admin identity. */
export function partnerPayoutBlockNotice(block: PartnerPayoutBlock): string | null {
  if (block === 'review') {
    return 'Payout requests are temporarily paused while our team reviews your account.';
  }
  if (block === 'payout_hold') {
    return 'Payout requests are temporarily paused. Your commission history is still available.';
  }
  if (block === 'inactive') {
    return 'Payout requests are available only while your partner account is active.';
  }
  return null;
}

/**
 * A manual void is not a Paddle refund: gross and fee snapshots stay untouched,
 * the remaining net is moved into the reversal bucket, and the void marker keeps
 * the two reasons distinguishable. Paid allocations remain and become negative
 * carry, which is the correct clawback position.
 */
export function buildCommissionVoidUpdate(
  commission: PartnerCommissionDoc,
  input: { adminId: unknown; reason: unknown; paidCents?: unknown; now?: Date }
): CommissionVoidResult {
  const adminId = text(input.adminId);
  if (!adminId) return { ok: false, code: 'invalid_admin', message: 'Admin session is required.' };
  if (commissionIsVoided(commission)) {
    return { ok: false, code: 'already_voided', message: 'This commission was already voided.' };
  }
  if (commission.status === 'reversed') {
    return {
      ok: false,
      code: 'already_reversed',
      message: 'This commission is already reversed by a refund or chargeback.',
    };
  }
  const reason = normalizeRiskReason(input.reason);
  if (!reason.ok) return { ok: false, code: 'invalid_reason', message: reason.message };

  const now = input.now ?? new Date();
  const priorReversed =
    typeof commission.reversed_commission_cents === 'number' &&
    Number.isSafeInteger(commission.reversed_commission_cents) &&
    commission.reversed_commission_cents > 0
      ? commission.reversed_commission_cents
      : 0;
  const paidCents =
    typeof input.paidCents === 'number' && Number.isSafeInteger(input.paidCents) && input.paidCents > 0
      ? input.paidCents
      : 0;
  // Only unpaid net is reversed. Money already paid stays settled and surfaces as
  // negative carry, so a void after a partial payout is not counted twice.
  const remaining = Math.max(0, netPartnerCommissionCents(commission) - paidCents);
  const cap =
    typeof commission.commission_cents === 'number' &&
    Number.isSafeInteger(commission.commission_cents) &&
    commission.commission_cents >= 0
      ? commission.commission_cents
      : priorReversed;

  return {
    ok: true,
    update: {
      status: 'reversed',
      reversed_commission_cents: Math.min(cap, priorReversed + remaining),
      voided_at: now.toISOString(),
      voided_by: adminId,
      void_reason: reason.reason,
      updated_at: now.toISOString(),
    },
  };
}
