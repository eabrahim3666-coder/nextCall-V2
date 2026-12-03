/** Collection names owned by the partner program. Keep these in one place —
 *  scripts and future admin tooling import the same map. */
export const PARTNER_COLLECTIONS = {
  partners: 'partners',
  applications: 'partner_applications',
  clicks: 'partner_clicks',
  attributions: 'partner_attributions',
  subscriptions: 'partner_subscriptions',
  commissions: 'partner_commissions',
  payouts: 'partner_payouts',
  payoutItems: 'partner_payout_items',
  statements: 'partner_statements',
  settings: 'partner_settings',
  auditLogs: 'partner_audit_logs',
  codeReservations: 'partner_code_reservations',
} as const;

export type PartnerCollectionKey = keyof typeof PARTNER_COLLECTIONS;

export const PARTNER_PROGRAM_FLAG = 'PARTNER_PROGRAM_ENABLED';
export const PARTNER_PAYOUTS_FLAG = 'PARTNER_PAYOUTS_ENABLED';

export const PARTNER_POLICY_VERSION = 'v1';
export const PARTNER_TERMS_VERSION = 'v1';
export const PARTNER_TERMS_STATUS = 'draft' as const;
export const PARTNER_ATTRIBUTION_MODEL = 'first_touch';
export const PARTNER_ATTRIBUTION_WINDOW_DAYS = 90;
export const PARTNER_HOLD_DAYS = 30;
export const PARTNER_BASE_RATE_BPS = 2000;
export const PARTNER_MIN_PAYOUT_CENTS = 5000;
export const PARTNER_PAYOUT_PROVIDER = 'payoneer_manual';
export const PARTNER_PAYOUT_CADENCE = 'monthly';
export const PARTNER_DEFAULT_CURRENCY = 'USD';
export const PARTNER_DEFAULT_SETTINGS_ID = 'settings';

export const PARTNER_STATUSES = ['pending', 'approved', 'rejected', 'suspended'] as const;
export const PARTNER_TYPES = ['affiliate'] as const;

export const PARTNER_AUDIT_ACTIONS = [
  'application.approve',
  'application.reject',
  'attribution.override',
  'commission.adjust',
  'commission.void',
  'payout.request',
  'payout.approve',
  'payout.reject',
  'payout.paid',
  'payout.fail',
  'partner.suspend',
  'partner.reinstate',
  'settings.update',
  'code.change',
  'payout_method.change',
] as const;

export type PartnerStatus = (typeof PARTNER_STATUSES)[number];
export type PartnerType = (typeof PARTNER_TYPES)[number];
export type PartnerAuditAction = (typeof PARTNER_AUDIT_ACTIONS)[number];
