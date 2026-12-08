import { describe, expect, it } from 'vitest';

import { PARTNER_AUDIT_ACTIONS } from '../lib/partner/constants';
import { buildPartnerLedgerRows, partnerLedgerStatusLabel } from '../lib/partner/earnings';
import {
  buildCommissionVoidUpdate,
  commissionReleaseBlocked,
  commissionRiskSnapshot,
  normalizeRiskReason,
  partnerCanEarnCommissions,
  partnerCanReceiveReferrals,
  partnerCanReleaseCommissions,
  partnerPayoutBlock,
  partnerPayoutBlockNotice,
  partnerRiskLabel,
  partnerRiskSnapshot,
} from '../lib/partner/risk';
import type { PartnerCommissionDoc, PartnerDoc } from '../lib/partner/types';

function partner(overrides: Partial<PartnerDoc> = {}): PartnerDoc {
  return {
    _id: 'ppartner:1',
    partner_id: 'partner:1',
    clerk_user_id: 'user_1',
    type: 'affiliate',
    business_name: 'Example Partner',
    email: 'partner@example.com',
    country: 'BD',
    status: 'approved',
    code: 'NEXT1234',
    payout_provider: 'payoneer_manual',
    payout_email: 'payee@example.com',
    terms_version: 'v1',
    terms_accepted_at: '2026-01-01T00:00:00.000Z',
    rate_bps: 2000,
    attribution_model: 'first_touch',
    attribution_window_days: 90,
    hold_days: 30,
    min_payout_cents: 5000,
    commission_policy_version: 'v1',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function commission(overrides: Partial<PartnerCommissionDoc> = {}): PartnerCommissionDoc {
  return {
    _id: 'pcomm:txn_1',
    entity: 'partner_commission',
    commission_id: 'pcomm:txn_1',
    partner_id: 'partner:1',
    business_id: 'user_2',
    transaction_id: 'txn_1',
    kind: 'subscription',
    gross_cents: 10000,
    tax_cents: 0,
    paddle_fee_cents: 100,
    eligible_cents: 9900,
    rate_bps: 2000,
    commission_cents: 1980,
    currency_code: 'USD',
    commission_policy_version: 'v1',
    fee_status: 'known',
    status: 'pending',
    earned_at: '2026-06-01T10:00:00.000Z',
    available_at: '2026-07-01T10:00:00.000Z',
    reversed_commission_cents: 0,
    reversed_gross_cents: 0,
    ...overrides,
  };
}

describe('partner risk policy', () => {
  it('blocks payouts for inactive, reviewed, and held partners', () => {
    expect(partnerPayoutBlock(partner())).toBeNull();
    expect(partnerPayoutBlock(partner({ risk_status: 'review' }))).toBe('review');
    expect(partnerPayoutBlock(partner({ risk_status: 'payout_hold' }))).toBe('payout_hold');
    expect(partnerPayoutBlock(partner({ status: 'suspended' }))).toBe('inactive');
    expect(partnerPayoutBlock(partner({ status: 'pending' }))).toBe('inactive');
    expect(partnerPayoutBlockNotice('review')).toContain('temporarily paused');
    expect(partnerPayoutBlockNotice('payout_hold')).toContain('commission history');
    expect(partnerPayoutBlockNotice(null)).toBeNull();
  });

  it('stops new commissions only for non-approved partners', () => {
    expect(partnerCanEarnCommissions(partner())).toBe(true);
    expect(partnerCanEarnCommissions(partner({ status: 'suspended' }))).toBe(false);
    expect(partnerCanEarnCommissions(partner({ status: 'pending' }))).toBe(false);
    expect(partnerCanEarnCommissions(partner({ status: 'rejected' }))).toBe(false);
  });

  it('freezes releases under review, payout hold, or suspension', () => {
    expect(partnerCanReleaseCommissions(partner())).toBe(true);
    expect(partnerCanReleaseCommissions(partner({ risk_status: 'review' }))).toBe(false);
    expect(partnerCanReleaseCommissions(partner({ risk_status: 'payout_hold' }))).toBe(false);
    expect(partnerCanReleaseCommissions(partner({ status: 'suspended' }))).toBe(false);
    expect(partnerCanReleaseCommissions(partner({ risk_status: 'unknown' as never }))).toBe(false);
    expect(partnerPayoutBlock(partner({ risk_status: 'unknown' as never }))).toBe('review');
  });

  it('keeps releasing already-earned commission to a partner who left', () => {
    // Partner Terms section 11: leaving keeps commission accruing on renewals.
    expect(partnerCanEarnCommissions(partner({ status: 'left' }))).toBe(true);
    expect(partnerCanReleaseCommissions(partner({ status: 'left' }))).toBe(true);
    expect(partnerCanReleaseCommissions(partner({ status: 'left', risk_status: 'review' }))).toBe(false);
    expect(partnerCanReceiveReferrals(partner({ status: 'left' }))).toBe(false);
  });

  it('normalizes risk snapshots and labels unknown stored values as clear', () => {
    expect(partnerRiskSnapshot(partner({ risk_status: 'review', risk_reason: '  evidence  ' }))).toMatchObject({
      state: 'review',
      reason: 'evidence',
    });
    expect(partnerRiskSnapshot(partner({ risk_status: 'nonsense' as never })).state).toBe('clear');
    expect(commissionRiskSnapshot(commission({ risk_status: 'review' })).state).toBe('review');
    expect(partnerRiskLabel('review')).toBe('Under review');
    expect(partnerRiskLabel('payout_hold')).toBe('Payout hold');
    expect(partnerRiskLabel('clear')).toBe('Clear');
  });

  it('requires a substantive normalized reason for every risk change', () => {
    expect(normalizeRiskReason('').ok).toBe(false);
    expect(normalizeRiskReason('short').ok).toBe(false);
    expect(normalizeRiskReason('x'.repeat(1001)).ok).toBe(false);
    const normalized = normalizeRiskReason('  suspicious   referral   pattern  ');
    expect(normalized).toEqual({ ok: true, reason: 'suspicious referral pattern' });
  });

  it('blocks release for commission review and manual void without altering status math', () => {
    expect(commissionReleaseBlocked(commission())).toBe(false);
    expect(commissionReleaseBlocked(commission({ risk_status: 'review' }))).toBe(true);
    expect(commissionReleaseBlocked(commission({ status: 'available', voided_at: '2026-07-01T00:00:00.000Z' }))).toBe(true);
    expect(commissionReleaseBlocked(commission({ risk_status: 'unknown' as never }))).toBe(true);
  });
});

describe('manual commission void', () => {
  const now = new Date('2026-07-10T12:00:00.000Z');

  it('moves remaining net into the reversal bucket and records a void marker', () => {
    const result = buildCommissionVoidUpdate(commission(), {
      adminId: 'admin_1',
      reason: 'Confirmed fraudulent referrals.',
      now,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.update).toEqual({
      status: 'reversed',
      reversed_commission_cents: 1980,
      voided_at: '2026-07-10T12:00:00.000Z',
      voided_by: 'admin_1',
      void_reason: 'Confirmed fraudulent referrals.',
      updated_at: '2026-07-10T12:00:00.000Z',
    });
    expect(Object.keys(result.update)).not.toContain('gross_cents');
    expect(Object.keys(result.update)).not.toContain('commission_cents');
  });

  it('reverses only unpaid net when part of the commission was already paid', () => {
    const result = buildCommissionVoidUpdate(commission(), {
      adminId: 'admin_1',
      reason: 'Fraud confirmed after a partial payout.',
      paidCents: 500,
      now,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.update.reversed_commission_cents).toBe(1480);
  });

  it('never reverses below zero when paid allocations exceed net', () => {
    const result = buildCommissionVoidUpdate(commission({ reversed_commission_cents: 200 }), {
      adminId: 'admin_1',
      reason: 'Paid allocation exceeds recorded net.',
      paidCents: 5000,
      now,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.update.reversed_commission_cents).toBe(200);
  });

  it('preserves prior partial reversals when voiding the remainder', () => {
    const result = buildCommissionVoidUpdate(commission({ reversed_commission_cents: 500 }), {
      adminId: 'admin_1',
      reason: 'Remaining commission is fraudulent.',
      now,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.update.reversed_commission_cents).toBe(1980);
  });

  it('voids a fee-pending row without inventing a commission amount', () => {
    const result = buildCommissionVoidUpdate(
      commission({ fee_status: 'fee_pending', commission_cents: null, eligible_cents: null }),
      { adminId: 'admin_1', reason: 'Fraud confirmed before fee import.', now }
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.update.reversed_commission_cents).toBe(0);
    expect(result.update.status).toBe('reversed');
  });

  it('refuses duplicate voids, Paddle-reversed rows, and missing reasons', () => {
    const alreadyVoided = buildCommissionVoidUpdate(
      commission({ voided_at: '2026-07-01T00:00:00.000Z' }),
      { adminId: 'admin_1', reason: 'A valid long reason.', now }
    );
    expect(alreadyVoided.ok).toBe(false);
    if (!alreadyVoided.ok) expect(alreadyVoided.code).toBe('already_voided');

    const refunded = buildCommissionVoidUpdate(commission({ status: 'reversed' }), {
      adminId: 'admin_1',
      reason: 'A valid long reason.',
      now,
    });
    expect(refunded.ok).toBe(false);
    if (!refunded.ok) expect(refunded.code).toBe('already_reversed');

    const noReason = buildCommissionVoidUpdate(commission(), {
      adminId: 'admin_1',
      reason: 'short',
      now,
    });
    expect(noReason.ok).toBe(false);
    if (!noReason.ok) expect(noReason.code).toBe('invalid_reason');
  });
});

describe('partner-visible void label', () => {
  it('distinguishes a manual void from a Paddle reversal', () => {
    const [voided] = buildPartnerLedgerRows([
      commission({ status: 'reversed', voided_at: '2026-07-10T12:00:00.000Z' }),
    ]);
    expect(partnerLedgerStatusLabel(voided)).toBe('Voided');
    expect(voided.voidedAt).toBe('2026-07-10T12:00:00.000Z');

    const [reversed] = buildPartnerLedgerRows([
      commission({ status: 'reversed', reversed_at: '2026-07-01T00:00:00.000Z' }),
    ]);
    expect(partnerLedgerStatusLabel(reversed)).toBe('Reversed');
    expect(reversed.voidedAt).toBeNull();
  });
});

describe('M14 audit actions', () => {
  it('includes explicit partner and commission risk actions', () => {
    expect(PARTNER_AUDIT_ACTIONS).toContain('partner.risk');
    expect(PARTNER_AUDIT_ACTIONS).toContain('commission.risk');
    expect(PARTNER_AUDIT_ACTIONS).toContain('commission.void');
  });
});
