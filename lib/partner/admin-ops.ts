import {
  PARTNER_DEFAULT_CURRENCY,
  PARTNER_MIN_PAYOUT_CENTS,
  type PartnerStatus,
  type PartnerType,
} from './constants';
import type { AdminCommissionRow } from './admin-commissions';
import { netPartnerCommissionCents } from './ledger';
import { formatCents } from './money';
import {
  parsePartnerPayoutAmount,
  summarizePartnerPayoutBalance,
  type PartnerPayoutBalance,
} from './payouts';
import { payoutVerificationState } from './profile';
import { partnerPayoutBlock, partnerRiskSnapshot } from './risk';
import { maskPayoutEmail } from './review';
import type {
  PartnerAttributionModel,
  PartnerCommissionDoc,
  PartnerDoc,
  PartnerPayoutItemDoc,
  PartnerSettingsDoc,
  TaxFormStatus,
} from './types';

export const ADMIN_SEARCH_MAX = 100;

export type AdminPartnerPayoutMethodState = 'verified' | 'pending' | 'missing';

export type AdminPartnerDirectoryRow = {
  partnerId: string;
  clerkUserId: string;
  businessName: string;
  email: string;
  country: string;
  type: PartnerType;
  status: PartnerStatus;
  code: string;
  rateBps: number;
  attributionModel: PartnerAttributionModel;
  attributionWindowDays: number;
  holdDays: number;
  minPayoutCents: number;
  commissionPolicyVersion: string;
  termsVersion: string;
  taxFormStatus: TaxFormStatus;
  payoutMethodState: AdminPartnerPayoutMethodState;
  payoutDestinationMasked: string;
  commissionCount: number;
  netCommissionCents: number;
  pendingCents: number;
  availableCents: number;
  reservedCents: number;
  paidCents: number;
  negativeCarryCents: number;
  payableCents: number;
  currencyCode: string;
  mixedCurrency: boolean;
  lastEarnedAt: string | null;
  createdAt: string;
  approvedAt: string | null;
  suspendedAt: string | null;
  reinstatedAt: string | null;
  riskStatus: 'clear' | 'review' | 'payout_hold';
  riskReason: string;
  riskUpdatedAt: string | null;
  payoutBlocked: boolean;
  financialsAvailable: boolean;
};

export type AdminPartnerStats = {
  total: number;
  approved: number;
  pending: number;
  rejected: number;
  suspended: number;
  payableCents: number;
  paidCents: number;
  reservedCents: number;
  negativeCarryCents: number;
  currencyCode: string;
  mixedCurrency: boolean;
};

function safeCents(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function validIso(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : value;
}

function latestIso(current: string | null, candidate: string | null): string | null {
  if (!candidate) return current;
  if (!current) return candidate;
  return Date.parse(candidate) > Date.parse(current) ? candidate : current;
}

export function buildAdminPartnerDirectoryRow(input: {
  partner: PartnerDoc;
  commissions: readonly PartnerCommissionDoc[];
  payoutItems: readonly PartnerPayoutItemDoc[];
  financialsAvailable: boolean;
}): AdminPartnerDirectoryRow {
  const { partner } = input;
  const commissions = input.commissions;
  const emptyBalance: PartnerPayoutBalance = {
    pendingCents: 0,
    availableCommissionCents: 0,
    paidCents: 0,
    reservedCents: 0,
    negativeCarryCents: 0,
    payableCents: 0,
    mixedCurrency: false,
    currencyCode: PARTNER_DEFAULT_CURRENCY,
  };
  const balance = input.financialsAvailable
    ? summarizePartnerPayoutBalance(
        commissions,
        input.payoutItems
      )
    : emptyBalance;

  let lastEarnedAt: string | null = null;
  let netCommissionCents = 0;
  for (const commission of commissions) {
    lastEarnedAt = latestIso(lastEarnedAt, validIso(commission.earned_at));
    if (commission.fee_status === 'known') {
      netCommissionCents += netPartnerCommissionCents(commission);
    }
  }

  const payoutEmail = typeof partner.payout_email === 'string' ? partner.payout_email.trim() : '';
  const payoutMethodState: AdminPartnerPayoutMethodState = !payoutEmail
    ? 'missing'
    : payoutVerificationState(partner.payout_method_verified_at);
  const storedMask =
    typeof partner.payout_destination_masked === 'string' && partner.payout_destination_masked.trim()
      ? partner.payout_destination_masked.trim()
      : '';
  const risk = partnerRiskSnapshot(partner);

  return {
    partnerId: typeof partner.partner_id === 'string' ? partner.partner_id.trim() : '',
    clerkUserId: typeof partner.clerk_user_id === 'string' ? partner.clerk_user_id.trim() : '',
    businessName: typeof partner.business_name === 'string' ? partner.business_name.trim() : '',
    email: typeof partner.email === 'string' ? partner.email.trim().toLowerCase() : '',
    country: typeof partner.country === 'string' ? partner.country.trim() : '',
    type: partner.type,
    status: partner.status,
    code: typeof partner.code === 'string' ? partner.code.trim().toUpperCase() : '',
    rateBps: safeCents(partner.rate_bps) ?? 0,
    attributionModel: partner.attribution_model,
    attributionWindowDays: safeCents(partner.attribution_window_days) ?? 0,
    holdDays: safeCents(partner.hold_days) ?? 0,
    minPayoutCents: safeCents(partner.min_payout_cents) ?? PARTNER_MIN_PAYOUT_CENTS,
    commissionPolicyVersion:
      typeof partner.commission_policy_version === 'string'
        ? partner.commission_policy_version.trim()
        : '',
    termsVersion: typeof partner.terms_version === 'string' ? partner.terms_version.trim() : '',
    taxFormStatus: partner.tax_form_status ?? 'missing',
    payoutMethodState,
    payoutDestinationMasked: storedMask || (payoutEmail ? maskPayoutEmail(payoutEmail) : '—'),
    commissionCount: commissions.length,
    netCommissionCents: safeCents(netCommissionCents) ?? 0,
    pendingCents: safeCents(balance.pendingCents) ?? 0,
    availableCents: safeCents(balance.availableCommissionCents) ?? 0,
    reservedCents: safeCents(balance.reservedCents) ?? 0,
    paidCents: safeCents(balance.paidCents) ?? 0,
    negativeCarryCents: safeCents(balance.negativeCarryCents) ?? 0,
    payableCents: safeCents(balance.payableCents) ?? 0,
    currencyCode: balance.currencyCode,
    mixedCurrency: balance.mixedCurrency,
    lastEarnedAt,
    createdAt: validIso(partner.created_at) ?? '',
    approvedAt: validIso(partner.approved_at),
    suspendedAt: validIso(partner.suspended_at),
    reinstatedAt: validIso(partner.reinstated_at),
    riskStatus: risk.state,
    riskReason: risk.reason,
    riskUpdatedAt: risk.updatedAt,
    payoutBlocked: partnerPayoutBlock(partner) !== null,
    financialsAvailable: input.financialsAvailable,
  };
}

export function summarizeAdminPartnerRows(
  rows: readonly AdminPartnerDirectoryRow[]
): AdminPartnerStats {
  const stats: AdminPartnerStats = {
    total: rows.length,
    approved: 0,
    pending: 0,
    rejected: 0,
    suspended: 0,
    payableCents: 0,
    paidCents: 0,
    reservedCents: 0,
    negativeCarryCents: 0,
    currencyCode: 'USD',
    mixedCurrency: false,
  };

  const currencies = new Set<string>();
  for (const row of rows) {
    stats[row.status] += 1;
    stats.payableCents += row.payableCents;
    stats.paidCents += row.paidCents;
    stats.reservedCents += row.reservedCents;
    stats.negativeCarryCents += row.negativeCarryCents;
    currencies.add(row.currencyCode);
    if (row.mixedCurrency) stats.mixedCurrency = true;
  }
  if (currencies.size === 1) {
    stats.currencyCode = [...currencies][0] ?? 'USD';
  } else if (currencies.size > 1) {
    stats.mixedCurrency = true;
  }
  return stats;
}

export function normalizeAdminSearch(value: unknown): string {
  const raw = typeof value === 'string' ? value : '';
  const normalized = raw.replace(/\s+/g, ' ').trim().toLowerCase();
  return normalized.length > ADMIN_SEARCH_MAX ? normalized.slice(0, ADMIN_SEARCH_MAX) : normalized;
}

export function adminSearchMatches(
  query: string,
  ...fields: readonly (string | null | undefined)[]
): boolean {
  const normalized = normalizeAdminSearch(query);
  if (!normalized) return true;
  return fields.some(
    (field) => typeof field === 'string' && field.toLowerCase().includes(normalized)
  );
}

export type AdminSettingsFieldErrors = Partial<
  Record<'baseRatePercent' | 'minPayoutAmount' | 'reason', string>
>;

export type AdminSettingsChangedField = 'base_rate_bps' | 'min_payout_cents';

export type AdminSettingsValidation =
  | {
      ok: true;
      baseRateBps: number;
      minPayoutCents: number;
      changed: AdminSettingsChangedField[];
      reason: string;
    }
  | { ok: false; errors: AdminSettingsFieldErrors };

export function parseAdminRatePercentBps(
  value: unknown
): { ok: true; bps: number } | { ok: false; message: string } {
  if (typeof value !== 'string' && typeof value !== 'number') {
    return { ok: false, message: 'Enter a commission rate as a percentage.' };
  }
  const raw = String(value).trim();
  if (!raw) return { ok: false, message: 'Enter a commission rate as a percentage.' };
  if (!/^\d{1,3}(?:\.\d{1,2})?$/.test(raw)) {
    return { ok: false, message: 'Use a percentage with up to two decimal places.' };
  }
  const [whole, fraction = ''] = raw.split('.');
  const bps = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(bps) || bps < 0 || bps > 10000) {
    return { ok: false, message: 'Commission rate must be between 0% and 100%.' };
  }
  return { ok: true, bps };
}

export function parseAdminMinPayoutCents(
  value: unknown
): { ok: true; cents: number } | { ok: false; message: string } {
  const parsed = parsePartnerPayoutAmount(value);
  if (!parsed.ok) return { ok: false, message: parsed.message };
  if (parsed.amountCents < PARTNER_MIN_PAYOUT_CENTS) {
    return {
      ok: false,
      message: `Minimum payout cannot be below ${formatCents(PARTNER_MIN_PAYOUT_CENTS, 'USD')}.`,
    };
  }
  return { ok: true, cents: parsed.amountCents };
}

function normalizeSettingsReason(
  value: unknown
): { ok: true; reason: string } | { ok: false; message: string } {
  const raw = typeof value === 'string' ? value : '';
  const reason = raw.replace(/\s+/g, ' ').trim();
  if (!reason) return { ok: false, message: 'Add a note explaining this settings change.' };
  if (reason.length < 5) return { ok: false, message: 'Settings note must be at least 5 characters.' };
  if (reason.length > 1000) return { ok: false, message: 'Settings note must be under 1001 characters.' };
  return { ok: true, reason };
}

export function validateAdminPartnerSettings(input: {
  baseRatePercent: unknown;
  minPayoutAmount: unknown;
  reason: unknown;
  current: Pick<PartnerSettingsDoc, 'base_rate_bps' | 'min_payout_cents'>;
}): AdminSettingsValidation {
  const errors: AdminSettingsFieldErrors = {};
  const rate = parseAdminRatePercentBps(input.baseRatePercent);
  if (!rate.ok) errors.baseRatePercent = rate.message;
  const minimum = parseAdminMinPayoutCents(input.minPayoutAmount);
  if (!minimum.ok) errors.minPayoutAmount = minimum.message;
  const reason = normalizeSettingsReason(input.reason);
  if (!reason.ok) errors.reason = reason.message;

  if (!rate.ok || !minimum.ok || !reason.ok) return { ok: false, errors };

  const changed: AdminSettingsChangedField[] = [];
  if (rate.bps !== input.current.base_rate_bps) changed.push('base_rate_bps');
  if (minimum.cents !== input.current.min_payout_cents) changed.push('min_payout_cents');

  return {
    ok: true,
    baseRateBps: rate.bps,
    minPayoutCents: minimum.cents,
    changed,
    reason: reason.reason,
  };
}

export function formatAdminRatePercent(bps: number): string {
  const safe = Number.isSafeInteger(bps) && bps >= 0 ? bps : 0;
  const percent = safe / 100;
  return Number.isInteger(percent) ? String(percent) : percent.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

export function formatAdminMinPayoutInput(cents: number): string {
  const safe = Number.isSafeInteger(cents) && cents >= 0 ? cents : PARTNER_MIN_PAYOUT_CENTS;
  return (safe / 100).toFixed(2);
}

export function adminCsvDate(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

export function adminCsvDateTime(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
}

type AdminCsvValue = string | number | boolean | null | undefined;

function adminCsvCell(value: AdminCsvValue): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const guarded = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${guarded.replace(/"/g, '""')}"`;
}

export function buildAdminCsv(
  header: readonly string[],
  rows: readonly (readonly AdminCsvValue[])[]
): string {
  const lines = [header.map(adminCsvCell).join(',')];
  for (const row of rows) lines.push(row.map(adminCsvCell).join(','));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function adminCompanyName(value: string | null | undefined): string {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  return name || 'Referred business';
}

export function safeAdminCents(value: unknown): number {
  return safeCents(value) ?? 0;
}

export function buildAdminPartnerCsv(rows: readonly AdminPartnerDirectoryRow[]): string {
  return buildAdminCsv(
    [
      'partner_id',
      'business_name',
      'email',
      'country',
      'type',
      'status',
      'risk_status',
      'payout_blocked',
      'code',
      'rate_percent',
      'attribution_model',
      'attribution_window_days',
      'hold_days',
      'min_payout_cents',
      'commission_policy_version',
      'terms_version',
      'tax_form_status',
      'payout_method_state',
      'payout_destination_masked',
      'commission_count',
      'net_commission_cents',
      'pending_cents',
      'available_cents',
      'reserved_cents',
      'paid_cents',
      'negative_carry_cents',
      'payable_cents',
      'currency_code',
      'mixed_currency',
      'financials_available',
      'last_earned_at',
      'approved_at',
      'reinstated_at',
      'created_at',
    ],
    rows.map((row) => {
      const moneyCell = (value: number) => (row.mixedCurrency ? '' : value);
      return [
        row.partnerId,
        row.businessName,
        row.email,
        row.country,
        row.type,
        row.status,
        row.riskStatus,
        row.payoutBlocked,
        row.code,
        formatAdminRatePercent(row.rateBps),
        row.attributionModel,
        row.attributionWindowDays,
        row.holdDays,
        row.minPayoutCents,
        row.commissionPolicyVersion,
        row.termsVersion,
        row.taxFormStatus,
        row.payoutMethodState,
        row.payoutDestinationMasked,
        row.commissionCount,
        moneyCell(row.netCommissionCents),
        moneyCell(row.pendingCents),
        row.financialsAvailable ? moneyCell(row.availableCents) : '',
        row.financialsAvailable ? moneyCell(row.reservedCents) : '',
        row.financialsAvailable ? moneyCell(row.paidCents) : '',
        row.financialsAvailable ? moneyCell(row.negativeCarryCents) : '',
        row.financialsAvailable ? moneyCell(row.payableCents) : '',
        row.currencyCode,
        row.mixedCurrency,
        row.financialsAvailable,
        adminCsvDateTime(row.lastEarnedAt),
        adminCsvDateTime(row.approvedAt),
        adminCsvDateTime(row.reinstatedAt),
        adminCsvDateTime(row.createdAt),
      ];
    })
  );
}

export function buildAdminCommissionCsv(rows: readonly AdminCommissionRow[]): string {
  return buildAdminCsv(
    [
      'commission_id',
      'partner_id',
      'partner_name',
      'partner_code',
      'business_id',
      'business_name',
      'transaction_id',
      'subscription_id',
      'kind',
      'status',
      'status_label',
      'risk_status',
      'partner_status',
      'partner_risk_status',
      'fee_status',
      'gross_cents',
      'tax_cents',
      'paddle_fee_cents',
      'eligible_cents',
      'rate_percent',
      'commission_cents',
      'reversed_commission_cents',
      'net_commission_cents',
      'reversed_gross_cents',
      'allocated_cents',
      'paid_cents',
      'unallocated_cents',
      'currency_code',
      'period',
      'earned_at',
      'available_at',
      'reversed_at',
      'voided_at',
      'voided_by',
      'void_reason',
      'payout_references',
      'payoneer_references',
    ],
    rows.map((row) => [
      row.commissionId,
      row.partnerId,
      row.partnerName,
      row.partnerCode,
      row.businessId,
      row.businessName,
      row.transactionId,
      row.subscriptionId,
      row.kind,
      row.status,
      row.statusLabel,
      row.riskStatus,
      row.partnerStatus ?? '',
      row.partnerRiskStatus,
      row.feeStatus,
      row.grossCents,
      row.taxCents,
      row.paddleFeeCents,
      row.eligibleCents,
      formatAdminRatePercent(row.rateBps),
      row.commissionCents,
      row.reversedCommissionCents,
      row.netCommissionCents,
      row.reversedGrossCents,
      row.allocatedCents,
      row.paidCents,
      row.unallocatedCents,
      row.currencyCode,
      row.period,
      adminCsvDateTime(row.earnedAt),
      adminCsvDateTime(row.availableAt),
      adminCsvDateTime(row.reversedAt),
      adminCsvDateTime(row.voidedAt),
      row.voidedBy,
      row.voidReason,
      row.payoutLinks.map((link) => link.reference).join('; '),
      row.payoutLinks
        .map((link) => link.payoneerReference)
        .filter((value): value is string => Boolean(value))
        .join('; '),
    ])
  );
}