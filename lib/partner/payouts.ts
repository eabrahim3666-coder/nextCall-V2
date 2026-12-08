import { PARTNER_DEFAULT_CURRENCY, PARTNER_MIN_PAYOUT_CENTS } from './constants';
import { netPartnerCommissionCents } from './ledger';
import { formatCents, parseAmountToCents } from './money';
import type { PartnerStatus } from './constants';
import type {
  CommissionStatus,
  PartnerCommissionDoc,
  PartnerPayoutDoc,
  PartnerPayoutItemDoc,
  PayoutItemStatus,
  PayoutStatus,
} from './types';

/** Open requests reserve commissions but have not been paid yet. */
export const PARTNER_PAYOUT_OPEN_STATUSES = ['requested', 'approved', 'processing'] as const;
export const PARTNER_PAYOUT_TERMINAL_STATUSES = ['paid', 'rejected', 'failed'] as const;

export const PARTNER_PAYOUT_REASON_LIMITS = { min: 5, max: 1000 } as const;
export const PARTNER_PAYOUT_REFERENCE_LIMITS = { min: 3, max: 120 } as const;

export type PartnerPayoutBalance = {
  pendingCents: number;
  /** Gross available commission before open allocations and paid items. */
  availableCommissionCents: number;
  /** Allocated items still held by an open or stuck request. */
  reservedCents: number;
  paidCents: number;
  negativeCarryCents: number;
  /** What the partner may actually request now. */
  payableCents: number;
  currencyCode: string;
  mixedCurrency: boolean;
};

export type PartnerPayoutBalanceRow = {
  commissionId: string;
  status: CommissionStatus;
  netCommissionCents: number | null;
  currencyCode: string;
};

export type PartnerPayoutAllocation = {
  commissionId: string;
  amountCents: number;
  currencyCode: string;
  earnedAt: string;
  availableAt: string;
};

export type PartnerPayoutDisplayRow = {
  payoutId: string;
  reference: string;
  amountCents: number;
  currencyCode: string;
  status: PayoutStatus;
  destinationMasked: string;
  requestedAt: string;
  approvedAt?: string;
  processingAt?: string;
  paidAt?: string;
  rejectedAt?: string;
  failedAt?: string;
  payoneerReference?: string;
  itemCount: number;
  allocatedCents: number;
};

export type PartnerPayoutAmountResult =
  | { ok: true; amountCents: number }
  | { ok: false; message: string };

export type PartnerPayoutValidationCode =
  | 'partner_not_approved'
  | 'payout_method_missing'
  | 'payout_method_unverified'
  | 'open_payout_exists'
  | 'invalid_amount'
  | 'mixed_currency'
  | 'below_minimum'
  | 'insufficient_balance';

export type PartnerPayoutValidation =
  | { ok: true }
  | { ok: false; code: PartnerPayoutValidationCode; message: string };

export type PartnerPayoutAllocationFailureCode =
  | 'invalid_amount'
  | 'mixed_currency'
  | 'insufficient_balance';

export type PartnerPayoutAllocationResult =
  | { ok: true; allocations: PartnerPayoutAllocation[]; currencyCode: string }
  | { ok: false; code: PartnerPayoutAllocationFailureCode; message: string };

export type PartnerPayoutAdminAction = 'approve' | 'reject' | 'processing' | 'paid' | 'fail';

export const PARTNER_PAYOUT_ACTION_TARGET: Record<PartnerPayoutAdminAction, PayoutStatus> = {
  approve: 'approved',
  reject: 'rejected',
  processing: 'processing',
  paid: 'paid',
  fail: 'failed',
};

const TRANSITIONS: Record<PayoutStatus, readonly PayoutStatus[]> = {
  requested: ['approved', 'rejected'],
  approved: ['processing', 'rejected'],
  processing: ['paid', 'failed'],
  paid: [],
  rejected: [],
  failed: [],
};

const PAYOUT_STATUS_LABELS: Record<PayoutStatus, string> = {
  requested: 'Requested',
  approved: 'Approved',
  processing: 'Processing',
  paid: 'Paid',
  rejected: 'Rejected',
  failed: 'Failed',
};

function safeCents(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function normalizedCurrency(value: unknown): string {
  return typeof value === 'string' && value.trim()
    ? value.trim().toUpperCase()
    : PARTNER_DEFAULT_CURRENCY;
}

function validIso(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : value;
}

export function isOpenPartnerPayoutStatus(status: PayoutStatus): boolean {
  return (PARTNER_PAYOUT_OPEN_STATUSES as readonly string[]).includes(status);
}

export function partnerPayoutStatusLabel(status: PayoutStatus): string {
  return PAYOUT_STATUS_LABELS[status] ?? status;
}

/** Human reference used in the Payoneer memo, not the Payoneer transaction id. */
export function payoutReferenceFor(payoutId: string): string {
  const raw = payoutId.trim();
  if (!raw) return 'NC-PAYOUT';
  const suffix = raw.split(':').pop() ?? raw;
  const clean = suffix.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return `NC-${(clean || 'PAYOUT').slice(-16)}`;
}

/** Accepts a dollars string or number and returns integer cents, never floats. */
export function parsePartnerPayoutAmount(value: unknown): PartnerPayoutAmountResult {
  if (typeof value !== 'string' && typeof value !== 'number') {
    return { ok: false, message: 'Enter a payout amount.' };
  }
  const raw = String(value).trim();
  if (!raw) return { ok: false, message: 'Enter a payout amount.' };

  const cleaned = raw.replace(/^\$/, '').replace(/,/g, '').trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) {
    return { ok: false, message: 'Enter a dollar amount with up to two decimal places.' };
  }

  let amountCents: number;
  try {
    amountCents = parseAmountToCents(cleaned);
  } catch {
    return { ok: false, message: 'Enter a valid payout amount.' };
  }
  if (amountCents <= 0) {
    return { ok: false, message: 'Payout amount must be greater than zero.' };
  }
  return { ok: true, amountCents };
}

function balanceFromRows(
  rows: readonly PartnerPayoutBalanceRow[],
  items: readonly PartnerPayoutItemDoc[]
): PartnerPayoutBalance {
  const byCommission = new Map<string, PartnerPayoutBalanceRow>();
  for (const row of rows) {
    const id = typeof row.commissionId === 'string' ? row.commissionId.trim() : '';
    if (id && !byCommission.has(id)) byCommission.set(id, row);
  }

  const heldByCommission = new Map<string, number>();
  let reservedCents = 0;
  let paidCents = 0;
  for (const item of items) {
    const status = item.status as PayoutItemStatus;
    if (status !== 'allocated' && status !== 'paid') continue;
    const amount = safeCents(item.amount_cents);
    if (amount === null) continue;
    if (status === 'allocated') reservedCents += amount;
    else paidCents += amount;
    const commissionId = typeof item.commission_id === 'string' ? item.commission_id.trim() : '';
    if (commissionId) heldByCommission.set(commissionId, (heldByCommission.get(commissionId) ?? 0) + amount);
  }

  let pendingCents = 0;
  let availableCommissionCents = 0;
  let positiveResidualCents = 0;
  let negativeCarryCents = 0;
  const currencies = new Set<string>();

  for (const [commissionId, row] of byCommission) {
    currencies.add(normalizedCurrency(row.currencyCode));
    const net = row.status === 'reversed' ? 0 : Math.max(0, row.netCommissionCents ?? 0);
    if (row.status === 'pending') pendingCents += net;
    if (row.status === 'available') availableCommissionCents += net;

    const held = heldByCommission.get(commissionId) ?? 0;
    if (row.status === 'available') positiveResidualCents += Math.max(0, net - held);
    negativeCarryCents += Math.max(0, held - net);
  }

  // An orphaned item is a data-integrity problem. Fail closed by carrying it
  // against future commission instead of pretending the balance is payable.
  for (const [commissionId, held] of heldByCommission) {
    if (!byCommission.has(commissionId)) negativeCarryCents += held;
  }

  const currencyCode = currencies.size === 1 ? [...currencies][0] : PARTNER_DEFAULT_CURRENCY;
  return {
    pendingCents,
    availableCommissionCents,
    reservedCents,
    paidCents,
    negativeCarryCents,
    payableCents: Math.max(0, positiveResidualCents - negativeCarryCents),
    currencyCode,
    mixedCurrency: currencies.size > 1,
  };
}

export function summarizePartnerPayoutBalanceFromRows(
  rows: readonly PartnerPayoutBalanceRow[],
  items: readonly PartnerPayoutItemDoc[] = []
): PartnerPayoutBalance {
  return balanceFromRows(rows, items);
}

export function summarizePartnerPayoutBalance(
  commissions: readonly PartnerCommissionDoc[],
  payoutItems: readonly PartnerPayoutItemDoc[] = []
): PartnerPayoutBalance {
  return balanceFromRows(
    commissions.map((commission) => ({
      commissionId: commission.commission_id,
      status: commission.status,
      netCommissionCents: netPartnerCommissionCents(commission),
      currencyCode: normalizedCurrency(commission.currency_code),
    })),
    payoutItems
  );
}

export function validatePartnerPayoutRequest(input: {
  partnerStatus: PartnerStatus;
  payoutEmail?: string | null;
  payoutMethodVerifiedAt?: string | null;
  amountCents: number;
  payableCents: number;
  minPayoutCents?: number;
  hasOpenPayout: boolean;
  mixedCurrency?: boolean;
  currencyCode?: string;
}): PartnerPayoutValidation {
  // `left` partners keep the commission they already earned on attributed
  // customers (Partner Terms section 11), so they must still be able to draw it.
  // A suspended or otherwise inactive partner cannot.
  if (input.partnerStatus !== 'approved' && input.partnerStatus !== 'left') {
    return { ok: false, code: 'partner_not_approved', message: 'Only active partners can request a payout.' };
  }
  if (typeof input.payoutEmail !== 'string' || !input.payoutEmail.trim()) {
    return { ok: false, code: 'payout_method_missing', message: 'Add the email connected to your Payoneer account.' };
  }
  const verifiedAt = input.payoutMethodVerifiedAt;
  const verified = typeof verifiedAt === 'string' && verifiedAt.trim() && !Number.isNaN(Date.parse(verifiedAt));
  if (!verified) {
    return {
      ok: false,
      code: 'payout_method_unverified',
      message: 'Your Payoneer email is awaiting partner-team verification.',
    };
  }
  if (input.hasOpenPayout) {
    return {
      ok: false,
      code: 'open_payout_exists',
      message: 'You already have an open payout request. Wait for the partner team to review it.',
    };
  }
  if (!Number.isSafeInteger(input.amountCents) || input.amountCents <= 0) {
    return { ok: false, code: 'invalid_amount', message: 'Enter a valid payout amount.' };
  }
  if (input.mixedCurrency) {
    return {
      ok: false,
      code: 'mixed_currency',
      message: 'Your commissions use more than one currency. Contact support before requesting a payout.',
    };
  }

  const minPayoutCents = input.minPayoutCents ?? PARTNER_MIN_PAYOUT_CENTS;
  if (!Number.isSafeInteger(minPayoutCents) || minPayoutCents < 0) {
    return { ok: false, code: 'invalid_amount', message: 'Payout minimum is not configured correctly.' };
  }
  const currency = normalizedCurrency(input.currencyCode);
  const minimum = formatCents(minPayoutCents, currency);
  const payable = Number.isSafeInteger(input.payableCents) && input.payableCents > 0 ? input.payableCents : 0;

  if (payable < minPayoutCents) {
    return {
      ok: false,
      code: 'below_minimum',
      message: `Your available balance is below the ${minimum} minimum payout.`,
    };
  }
  if (input.amountCents < minPayoutCents) {
    return { ok: false, code: 'below_minimum', message: `The minimum payout is ${minimum}.` };
  }
  if (input.amountCents > payable) {
    return {
      ok: false,
      code: 'insufficient_balance',
      message: `Your requested amount is higher than the ${formatCents(payable, currency)} available balance.`,
    };
  }
  return { ok: true };
}

export function allocatePartnerPayout(input: {
  commissions: readonly PartnerCommissionDoc[];
  payoutItems: readonly PartnerPayoutItemDoc[];
  amountCents: number;
  now?: Date;
}): PartnerPayoutAllocationResult {
  if (!Number.isSafeInteger(input.amountCents) || input.amountCents <= 0) {
    return { ok: false, code: 'invalid_amount', message: 'Enter a valid payout amount.' };
  }
  const now = input.now ?? new Date();
  if (Number.isNaN(now.getTime())) return { ok: false, code: 'invalid_amount', message: 'Invalid request time.' };

  const heldByCommission = new Map<string, number>();
  for (const item of input.payoutItems) {
    if (item.status !== 'allocated' && item.status !== 'paid') continue;
    const amount = safeCents(item.amount_cents);
    if (amount === null) continue;
    const commissionId = typeof item.commission_id === 'string' ? item.commission_id.trim() : '';
    if (commissionId) heldByCommission.set(commissionId, (heldByCommission.get(commissionId) ?? 0) + amount);
  }

  const eligible: {
    commissionId: string;
    netCents: number;
    remainingCents: number;
    currencyCode: string;
    earnedAt: string;
    availableAt: string;
    availableMs: number;
    earnedMs: number;
  }[] = [];
  const currencies = new Set<string>();

  for (const commission of input.commissions) {
    if (commission.status !== 'available') continue;
    if (commission.fee_status !== 'known') continue;
    if (commission.commission_cents === null || commission.commission_cents === undefined) continue;

    const commissionId = typeof commission.commission_id === 'string' ? commission.commission_id.trim() : '';
    if (!commissionId) continue;
    const availableAt = validIso(commission.available_at);
    if (!availableAt) continue;
    const availableMs = Date.parse(availableAt);
    if (!Number.isFinite(availableMs) || availableMs > now.getTime()) continue;

    const netCents = netPartnerCommissionCents(commission);
    if (netCents <= 0) continue;
    const remainingCents = Math.max(0, netCents - (heldByCommission.get(commissionId) ?? 0));
    if (remainingCents <= 0) continue;

    const currencyCode = normalizedCurrency(commission.currency_code);
    currencies.add(currencyCode);
    eligible.push({
      commissionId,
      netCents,
      remainingCents,
      currencyCode,
      earnedAt: validIso(commission.earned_at) ?? availableAt,
      availableAt,
      availableMs,
      earnedMs: Date.parse(validIso(commission.earned_at) ?? availableAt),
    });
  }

  if (currencies.size > 1) {
    return {
      ok: false,
      code: 'mixed_currency',
      message: 'Available commissions use more than one currency. Contact support before requesting a payout.',
    };
  }

  eligible.sort((a, b) => {
    if (a.availableMs !== b.availableMs) return a.availableMs - b.availableMs;
    if (a.earnedMs !== b.earnedMs) return a.earnedMs - b.earnedMs;
    return a.commissionId.localeCompare(b.commissionId);
  });

  let remaining = input.amountCents;
  const allocations: PartnerPayoutAllocation[] = [];
  for (const commission of eligible) {
    if (remaining <= 0) break;
    const amountCents = Math.min(commission.remainingCents, remaining);
    if (amountCents <= 0) continue;
    allocations.push({
      commissionId: commission.commissionId,
      amountCents,
      currencyCode: commission.currencyCode,
      earnedAt: commission.earnedAt,
      availableAt: commission.availableAt,
    });
    remaining -= amountCents;
  }

  if (remaining > 0) {
    return {
      ok: false,
      code: 'insufficient_balance',
      message: 'Your available balance is not enough for this payout request.',
    };
  }

  const currencyCode = currencies.size === 1 ? [...currencies][0] : PARTNER_DEFAULT_CURRENCY;
  return { ok: true, allocations, currencyCode };
}

export type PartnerPayoutAllocationCheck = { ok: true } | { ok: false; message: string };

/** Admin approval must still match the live commission snapshots. */
export function validatePartnerPayoutAllocationSet(input: {
  payout: Pick<PartnerPayoutDoc, 'payout_id' | 'partner_id' | 'amount_cents' | 'currency_code'>;
  items: readonly PartnerPayoutItemDoc[];
  commissions: readonly PartnerCommissionDoc[];
}): PartnerPayoutAllocationCheck {
  const amount = safeCents(input.payout.amount_cents);
  if (amount === null || amount <= 0) return { ok: false, message: 'Payout amount is invalid.' };
  if (input.items.length === 0) return { ok: false, message: 'This payout has no allocated commissions.' };

  const byCommission = new Map<string, PartnerCommissionDoc>();
  for (const commission of input.commissions) {
    const id = typeof commission.commission_id === 'string' ? commission.commission_id.trim() : '';
    if (id) byCommission.set(id, commission);
  }

  const currency = normalizedCurrency(input.payout.currency_code);
  let total = 0;
  for (const item of input.items) {
    if (item.status !== 'allocated') {
      return { ok: false, message: 'One or more payout items are no longer held.' };
    }
    if (item.payout_id !== input.payout.payout_id) {
      return { ok: false, message: 'A payout item belongs to another request.' };
    }
    const itemAmount = safeCents(item.amount_cents);
    if (itemAmount === null || itemAmount <= 0) {
      return { ok: false, message: 'A payout item amount is invalid.' };
    }
    if (normalizedCurrency(item.currency_code) !== currency) {
      return { ok: false, message: 'Payout items and payout currency do not match.' };
    }

    const commissionId = typeof item.commission_id === 'string' ? item.commission_id.trim() : '';
    const commission = byCommission.get(commissionId);
    if (!commission) return { ok: false, message: 'An allocated commission is missing.' };
    if (commission.partner_id !== input.payout.partner_id) {
      return { ok: false, message: 'An allocated commission belongs to another partner.' };
    }
    if (commission.status !== 'available' || commission.fee_status !== 'known') {
      return { ok: false, message: 'An allocated commission is no longer available.' };
    }
    if (netPartnerCommissionCents(commission) < itemAmount) {
      return { ok: false, message: 'A refund changed the allocated commission. Reject the request.' };
    }
    total += itemAmount;
  }

  if (total !== amount) return { ok: false, message: 'Payout total does not match its allocations.' };
  return { ok: true };
}

export function buildPartnerPayoutDisplayRows(
  payouts: readonly PartnerPayoutDoc[],
  payoutItems: readonly PartnerPayoutItemDoc[] = []
): PartnerPayoutDisplayRow[] {
  const byPayout = new Map<string, PartnerPayoutItemDoc[]>();
  for (const item of payoutItems) {
    const payoutId = typeof item.payout_id === 'string' ? item.payout_id.trim() : '';
    if (!payoutId) continue;
    const list = byPayout.get(payoutId) ?? [];
    list.push(item);
    byPayout.set(payoutId, list);
  }

  const rows: PartnerPayoutDisplayRow[] = [];
  for (const payout of payouts) {
    const payoutId = typeof payout.payout_id === 'string' ? payout.payout_id.trim() : '';
    if (!payoutId) continue;
    const items = byPayout.get(payoutId) ?? [];
    let allocatedCents = 0;
    for (const item of items) {
      const amount = safeCents(item.amount_cents);
      if (amount !== null) allocatedCents += amount;
    }
    const payoneerReference = typeof payout.reference === 'string' ? payout.reference.trim() : '';
    rows.push({
      payoutId,
      reference: payoutReferenceFor(payoutId),
      amountCents: safeCents(payout.amount_cents) ?? 0,
      currencyCode: normalizedCurrency(payout.currency_code),
      status: payout.status,
      destinationMasked: typeof payout.destination_masked === 'string' && payout.destination_masked.trim()
        ? payout.destination_masked.trim()
        : '—',
      requestedAt: validIso(payout.requested_at) ?? '',
      approvedAt: validIso(payout.approved_at) ?? undefined,
      processingAt: validIso(payout.processing_at) ?? undefined,
      paidAt: validIso(payout.paid_at) ?? undefined,
      rejectedAt: validIso(payout.rejected_at) ?? undefined,
      failedAt: validIso(payout.failed_at) ?? undefined,
      payoneerReference: payoneerReference || undefined,
      itemCount: items.length,
      allocatedCents,
    });
  }

  return rows.sort((a, b) => {
    const aMs = Date.parse(a.requestedAt);
    const bMs = Date.parse(b.requestedAt);
    return (Number.isFinite(bMs) ? bMs : 0) - (Number.isFinite(aMs) ? aMs : 0);
  });
}

export function selectOpenPartnerPayout(
  rows: readonly PartnerPayoutDisplayRow[]
): PartnerPayoutDisplayRow | null {
  for (const row of rows) {
    if (isOpenPartnerPayoutStatus(row.status)) return row;
  }
  return null;
}

export function normalizePartnerPayoutReason(
  value: unknown
): { ok: true; reason: string } | { ok: false; message: string } {
  const raw = typeof value === 'string' ? value : '';
  const reason = raw.replace(/\s+/g, ' ').trim();
  if (!reason) return { ok: false, message: 'Add an admin note before changing this payout.' };
  if (reason.length < PARTNER_PAYOUT_REASON_LIMITS.min) {
    return { ok: false, message: `Admin note must be at least ${PARTNER_PAYOUT_REASON_LIMITS.min} characters.` };
  }
  if (reason.length > PARTNER_PAYOUT_REASON_LIMITS.max) {
    return { ok: false, message: `Admin note must be under ${PARTNER_PAYOUT_REASON_LIMITS.max + 1} characters.` };
  }
  return { ok: true, reason };
}

export function normalizePartnerPayoutReference(
  value: unknown
): { ok: true; reference: string } | { ok: false; message: string } {
  const raw = typeof value === 'string' ? value : '';
  const reference = raw.replace(/\s+/g, ' ').trim();
  if (!reference) return { ok: false, message: 'Enter the Payoneer transaction id before marking paid.' };
  if (reference.length < PARTNER_PAYOUT_REFERENCE_LIMITS.min) {
    return { ok: false, message: `Payoneer reference must be at least ${PARTNER_PAYOUT_REFERENCE_LIMITS.min} characters.` };
  }
  if (reference.length > PARTNER_PAYOUT_REFERENCE_LIMITS.max) {
    return { ok: false, message: `Payoneer reference must be under ${PARTNER_PAYOUT_REFERENCE_LIMITS.max + 1} characters.` };
  }
  if (/[\u0000-\u001f\u007f<>]/.test(reference)) {
    return { ok: false, message: 'Payoneer reference contains unsupported characters.' };
  }
  return { ok: true, reference };
}

export function isPartnerPayoutAdminAction(value: unknown): value is PartnerPayoutAdminAction {
  return typeof value === 'string' && value in PARTNER_PAYOUT_ACTION_TARGET;
}

export function canTransitionPartnerPayout(from: PayoutStatus, to: PayoutStatus): boolean {
  return (TRANSITIONS[from] ?? []).includes(to);
}

export type PartnerPayoutTransitionCheck =
  | { ok: true; action: PartnerPayoutAdminAction; targetStatus: PayoutStatus; reason: string; reference?: string }
  | { ok: false; message: string };

export function validatePartnerPayoutAction(input: {
  action: unknown;
  status: PayoutStatus;
  reason: unknown;
  reference?: unknown;
}): PartnerPayoutTransitionCheck {
  if (!isPartnerPayoutAdminAction(input.action)) {
    return { ok: false, message: 'Unknown payout action.' };
  }
  const targetStatus = PARTNER_PAYOUT_ACTION_TARGET[input.action];
  if (!canTransitionPartnerPayout(input.status, targetStatus)) {
    return {
      ok: false,
      message: `A ${partnerPayoutStatusLabel(input.status).toLowerCase()} payout cannot move to ${partnerPayoutStatusLabel(targetStatus).toLowerCase()}.`,
    };
  }
  const reason = normalizePartnerPayoutReason(input.reason);
  if (!reason.ok) return reason;

  let reference: string | undefined;
  if (input.action === 'paid' || (input.action === 'processing' && input.reference !== undefined)) {
    const normalized = normalizePartnerPayoutReference(input.reference);
    if (!normalized.ok) return normalized;
    reference = normalized.reference;
  }
  return { ok: true, action: input.action, targetStatus, reason: reason.reason, reference };
}

export function payoutTimelineDates(row: PartnerPayoutDisplayRow): { label: string; value: string }[] {
  const dates: { label: string; value: string }[] = [];
  const pairs: [string, string | undefined][] = [
    ['Requested', row.requestedAt],
    ['Approved', row.approvedAt],
    ['Processing', row.processingAt],
    ['Paid', row.paidAt],
    ['Rejected', row.rejectedAt],
    ['Failed', row.failedAt],
  ];
  for (const [label, value] of pairs) {
    const iso = validIso(value);
    if (iso) dates.push({ label, value: iso });
  }
  return dates;
}
