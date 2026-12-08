import type {
  PartnerAuditAction,
  PartnerNotificationStatus,
  PartnerNotificationType,
  PartnerStatus,
  PartnerType,
} from './constants';

export type PartnerFeatureFlags = {
  program_enabled: boolean;
  payouts_enabled: boolean;
  emails_enabled: boolean;
  manual_adjustment_reason_required: boolean;
};

export type PartnerAttributionModel = 'first_touch';
export type PartnerAttributionSource = 'referral_link' | 'partner_code' | 'admin_override';
export type FeeStatus = 'known' | 'fee_pending';
export type CommissionStatus = 'pending' | 'available' | 'reversed';
/** Manual fraud review is separate from the financial commission lifecycle. */
export type CommissionRiskState = 'clear' | 'review';
/** A payout hold does not stop referral tracking; suspension does. */
export type PartnerRiskState = 'clear' | 'review' | 'payout_hold';
export type PayoutStatus =
  | 'requested'
  | 'approved'
  | 'processing'
  | 'paid'
  | 'rejected'
  | 'failed';
export type PayoutItemStatus = 'allocated' | 'paid' | 'released';
export type TaxFormType = 'W-9' | 'W-8BEN' | 'W-8BEN-E';
export type TaxFormStatus = 'missing' | 'submitted' | 'verified';
export type PartnerApplicationStatus = 'pending' | 'approved' | 'rejected';

/** One application per submission; admins may allow a re-apply after rejection. */
export type PartnerApplicationDoc = {
  _id: string;
  entity: 'partner_application';
 application_id: string;
  clerk_user_id: string;
  type: PartnerType;
  business_name: string;
  /** Lowercase comparison key; never shown to the applicant. */
  business_name_key: string;
  email: string;
  /** Lowercase comparison key used for duplicate-contact checks. */
  email_key: string;
  country: string;
  website: string;
  social?: string;
  audience: string;
  promotion_plan: string;
  payout_email: string;
  /** Optional: Terms section 07 says no single tax form is mandatory. */
  tax_form_type?: TaxFormType;
  terms_version: string;
  terms_accepted_at: string;
  status: PartnerApplicationStatus;
  review_notes?: string;
  reviewed_by?: string;
  reviewed_at?: string;
  created_at: string;
  updated_at: string;
  [key: string]: unknown;
};

export type PartnerDoc = {
  _id: string;
  partner_id: string;
  clerk_user_id: string;
  type: PartnerType;
  business_name: string;
  email: string;
  country: string;
  status: PartnerStatus;
  code: string;
  payout_provider: 'payoneer_manual';
  payout_email: string;
payout_email_key?: string;
  payout_destination_masked?: string;
  payout_method_verified_at?: string | null;
  tax_form_type?: TaxFormType;
  tax_form_status?: TaxFormStatus;
  terms_version: string;
  terms_accepted_at: string;
  rate_bps: number;
  attribution_model: PartnerAttributionModel;
  attribution_window_days: number;
  hold_days: number;
  min_payout_cents: number;
  commission_policy_version: string;
  approved_at?: string;
  rejected_at?: string;
  rejected_reason?: string;
  suspended_at?: string;
  suspension_reason?: string;
  reinstated_at?: string;
  risk_status?: PartnerRiskState;
  risk_reason?: string;
  risk_updated_at?: string;
  risk_updated_by?: string;
  flags?: Partial<PartnerFeatureFlags>;
  created_at: string;
  updated_at: string;
  [key: string]: unknown;
};

export type PartnerClickDoc = {
  _id: string;
  entity: 'partner_click';
  click_id: string;
  partner_id: string;
  code: string;
  path: string;
  referrer?: string;
  country?: string;
  ip_hash?: string;
  ua_hash?: string;
  created_at: string;
  [key: string]: unknown;
};

export type PartnerAttributionDoc = {
  _id: string;
  entity: 'partner_attribution';
  attribution_id: string;
  business_id: string;
  partner_id: string;
  code: string;
  source: PartnerAttributionSource;
  model: PartnerAttributionModel;
  attributed_at: string;
  expires_at: string;
  status: 'active' | 'expired' | 'invalid';
  invalid_reason?: string;
  [key: string]: unknown;
};

export type PartnerSubscriptionDoc = {
  _id: string;
  entity: 'partner_subscription';
  subscription_id: string;
  partner_id: string;
  business_id: string;
  attribution_id: string;
  created_at: string;
  [key: string]: unknown;
};

export type PartnerCommissionDoc = {
  _id: string;
  entity: 'partner_commission';
  commission_id: string;
  partner_id: string;
  business_id: string;
  transaction_id: string;
  subscription_id?: string;
  kind: 'subscription' | 'renewal';
  gross_cents: number;
  tax_cents: number;
  paddle_fee_cents: number | null;
  eligible_cents: number | null;
  rate_bps: number;
  commission_cents: number | null;
  currency_code: string;
  fx_rate?: number;
  commission_policy_version: string;
  fee_status: FeeStatus;
  status: CommissionStatus;
  earned_at: string;
  available_at?: string;
  /** Cumulative reversed commission, never greater than commission_cents. */
  reversed_commission_cents?: number;
  /** Cumulative refunded gross, used when a fee arrives after a partial refund. */
  reversed_gross_cents?: number;
  reversed_at?: string;
  reversed_by?: string;
  reversal_reason?: string;
  /** A manual void uses the reversed financial state but keeps its own marker. */
  voided_at?: string;
  voided_by?: string;
  void_reason?: string;
  risk_status?: CommissionRiskState;
  risk_reason?: string;
  risk_updated_at?: string;
  risk_updated_by?: string;
  [key: string]: unknown;
};

/**
 * Append-only refund/chargeback ledger. One row per Paddle adjustment, so a
 * replayed webhook can never reverse the same money twice. Commission snapshot
 * fields (gross, tax, fee, rate, commission) are never edited by a reversal.
 */
export type PartnerCommissionReversalDoc = {
  _id: string;
  entity: 'partner_commission_reversal';
  reversal_id: string;
  commission_id: string;
  partner_id: string;
  business_id: string;
  transaction_id: string;
  subscription_id?: string;
  adjustment_id: string;
  action: 'refund' | 'chargeback';
  refunded_gross_cents: number;
  cumulative_refunded_gross_cents: number;
  amount_cents: number;
  currency_code: string;
  status: 'applied';
  created_at: string;
  [key: string]: unknown;
};

export type PartnerPayoutDoc = {
  _id: string;
  payout_id: string;
  partner_id: string;
  amount_cents: number;
  currency_code: string;
  provider: 'payoneer_manual';
  status: PayoutStatus;
  destination_masked: string;
  requested_at: string;
  approved_at?: string;
  processing_at?: string;
  paid_at?: string;
  rejected_at?: string;
  failed_at?: string;
  reference?: string;
  idempotency_key: string;
  notes?: string;
  [key: string]: unknown;
};

export type PartnerPayoutItemDoc = {
  _id: string;
  payout_item_id: string;
  payout_id: string;
  commission_id: string;
  amount_cents: number;
  currency_code: string;
  status: PayoutItemStatus;
  created_at: string;
  [key: string]: unknown;
};

/**
 * Single open-request lock. Inserting this deterministic _id is atomic in
 * Astra, so two concurrent requests can never create two open payouts.
 * It is deleted only when the request transaction is rolled back.
 */
export type PartnerPayoutGuardDoc = {
  _id: string;
  entity: 'partner_payout_guard';
  partner_id: string;
  payout_id: string;
  created_at: string;
  [key: string]: unknown;
};

/**
 * Rendered transactional email in the partner outbox. The content is stored at
 * enqueue time so a template deploy cannot change a message after an event.
 * One deterministic _id per event keeps retries and concurrent hooks idempotent.
 */
export type PartnerNotificationDoc = {
  _id: string;
  entity: 'partner_notification';
  notification_id: string;
  type: PartnerNotificationType;
  event_key: string;
  partner_id?: string;
  application_id?: string;
  recipient_email: string;
  recipient_masked: string;
  subject: string;
  html: string;
  text: string;
  status: PartnerNotificationStatus;
  attempts: number;
  next_attempt_at: string;
  expires_at: string;
  last_error?: string | null;
  provider_message_id?: string | null;
  sent_at?: string;
  claim_token?: string | null;
  created_at: string;
  updated_at: string;
  [key: string]: unknown;
};

export type PartnerStatementDoc = {
  _id: string;
  statement_id: string;
  partner_id: string;
  period: string;
  gross_cents: number;
  tax_cents: number;
  paddle_fee_cents: number;
  eligible_cents: number;
  commission_cents: number;
  paid_cents: number;
  currency_code: string;
  status: 'draft' | 'issued' | 'paid';
  url?: string;
  created_at: string;
  [key: string]: unknown;
};

export type PartnerSettingsDoc = {
  _id: 'settings';
 entity: 'partner_settings';
  base_rate_bps: number;
  attribution_model: PartnerAttributionModel;
  attribution_window_days: number;
  hold_days: number;
  min_payout_cents: number;
  payout_cadence: 'monthly';
  payout_provider: 'payoneer_manual';
  commission_policy_version: string;
  terms_version: string;
  default_currency: string;
  updated_by?: string;
  updated_at: string;
  [key: string]: unknown;
};

export type PartnerAuditLogDoc = {
  _id: string;
  entity: 'partner_audit';
audit_id: string;
  actor: string;
  action: PartnerAuditAction;
  target: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  reason: string;
  ip_hash?: string;
  created_at: string;
  [key: string]: unknown;
};

export type PartnerCodeReservationDoc = {
  _id: string;
  code: string;
  partner_id: string;
  created_at: string;
  [key: string]: unknown;
};
