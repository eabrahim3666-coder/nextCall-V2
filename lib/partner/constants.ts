/** Single physical Astra collection shared by the partner program.
 *  scripts and future admin tooling import the same map. */
export const PARTNER_COLLECTION = 'partner_program';

export const PARTNER_COLLECTIONS = {
  partners: PARTNER_COLLECTION,
  applications: PARTNER_COLLECTION,
  clicks: PARTNER_COLLECTION,
  attributions: PARTNER_COLLECTION,
  subscriptions: PARTNER_COLLECTION,
  commissions: PARTNER_COLLECTION,
  commissionReversals: PARTNER_COLLECTION,
  payouts: PARTNER_COLLECTION,
  payoutItems: PARTNER_COLLECTION,
  payoutGuards: PARTNER_COLLECTION,
  statements: PARTNER_COLLECTION,
  notifications: PARTNER_COLLECTION,
  settings: PARTNER_COLLECTION,
  auditLogs: PARTNER_COLLECTION,
  codeReservations: PARTNER_COLLECTION,
} as const;

export const PARTNER_ENTITIES = {
 partners: 'partner',
 applications: 'partner_application',
 clicks: 'partner_click',
 attributions: 'partner_attribution',
 subscriptions: 'partner_subscription',
 commissions: 'partner_commission',
  commissionReversals: 'partner_commission_reversal',
 payouts: 'partner_payout',
 payoutItems: 'partner_payout_item',
 payoutGuards: 'partner_payout_guard',
 statements: 'partner_statement',
 notifications: 'partner_notification',
 settings: 'partner_settings',
 auditLogs: 'partner_audit',
 codeReservations: 'partner_code_reservation',
} as const;

export type PartnerCollectionKey = keyof typeof PARTNER_COLLECTIONS;
export type PartnerEntity = (typeof PARTNER_ENTITIES)[PartnerCollectionKey];

export const PARTNER_PROGRAM_FLAG = 'PARTNER_PROGRAM_ENABLED';
export const PARTNER_PAYOUTS_FLAG = 'PARTNER_PAYOUTS_ENABLED';
export const PARTNER_EMAILS_FLAG = 'PARTNER_EMAILS_ENABLED';

export const PARTNER_POLICY_VERSION = 'v1';
export const PARTNER_TERMS_VERSION = 'v1';
/** Final terms status. Only a deliberate legal decision may change this value. */
export type PartnerTermsStatus = 'draft' | 'approved';
export const PARTNER_TERMS_STATUS: PartnerTermsStatus = 'approved';
export const PARTNER_ATTRIBUTION_MODEL = 'first_touch';
export const PARTNER_ATTRIBUTION_WINDOW_DAYS = 90;
export const PARTNER_HOLD_DAYS = 30;
export const PARTNER_BASE_RATE_BPS = 2000;
export const PARTNER_MIN_PAYOUT_CENTS = 5000;
export const PARTNER_PAYOUT_PROVIDER = 'payoneer_manual';
export const PARTNER_PAYOUT_CADENCE = 'monthly';
export const PARTNER_DEFAULT_CURRENCY = 'USD';
export const PARTNER_DEFAULT_SETTINGS_ID = 'settings';

export const PARTNER_NOTIFICATION_TYPES = [
  'application.received',
  'application.approved',
  'application.rejected',
  'payout.requested',
  'payout.paid',
  'payout.rejected',
  'payout.failed',
  'statement.ready',
  'terms.updated',
  'tax.reminder',
] as const;

export const PARTNER_NOTIFICATION_STATUSES = [
  'queued',
  'sending',
  'sent',
  'sent_unknown',
  'failed',
  'skipped',
] as const;

// `left`: voluntarily ended participation, account kept open, so renewals of
// already-attributed customers keep earning (see docs/partner/FOUNDER-RISK-ACCEPTANCE.md).
export const PARTNER_STATUSES = ['pending', 'approved', 'rejected', 'suspended', 'left'] as const;
export const PARTNER_TYPES = ['affiliate'] as const;

export const PARTNER_AUDIT_ACTIONS = [
  'application.approve',
  'application.reject',
  'attribution.override',
  'commission.adjust',
  'commission.risk',
  'commission.void',
  'payout.request',
  'payout.approve',
  'payout.reject',
  'payout.paid',
  'payout.fail',
  'partner.suspend',
  'partner.reinstate',
  'partner.left',
  'partner.return',
  'partner.risk',
  'settings.update',
  'code.change',
  'payout_method.change',
  'notification.retry',
  'notification.terms_broadcast',
  'notification.tax_reminder',
] as const;

/** Statuses whose partners may still earn commission (renewals for `left`). */
export const PARTNER_EARNING_STATUSES = ['approved', 'left'] as const;

export type PartnerStatus = (typeof PARTNER_STATUSES)[number];
export type PartnerType = (typeof PARTNER_TYPES)[number];
export type PartnerNotificationType = (typeof PARTNER_NOTIFICATION_TYPES)[number];
export type PartnerNotificationStatus = (typeof PARTNER_NOTIFICATION_STATUSES)[number];
export type PartnerAuditAction = (typeof PARTNER_AUDIT_ACTIONS)[number];
