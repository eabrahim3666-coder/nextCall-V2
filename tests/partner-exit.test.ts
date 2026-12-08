import { describe, expect, it } from 'vitest';
import {
  partnerCanEarnCommissions,
  partnerCanReceiveReferrals,
} from '@/lib/partner/risk';

// Partner Terms section 11, decision "voluntary exit keeps earning":
// leaving the program yourself must not stop commission on renewals of
// customers that were already attributed to you.
describe('partner eligibility after leaving the program', () => {
  it('keeps earning on renewals for a partner who left voluntarily', () => {
    expect(partnerCanEarnCommissions({ status: 'left' })).toBe(true);
  });

  it('stops earning when NextCall suspends or rejects the partner', () => {
    expect(partnerCanEarnCommissions({ status: 'suspended' })).toBe(false);
    expect(partnerCanEarnCommissions({ status: 'rejected' })).toBe(false);
    expect(partnerCanEarnCommissions({ status: 'pending' })).toBe(false);
  });

  it('never attributes a new customer to a partner who left', () => {
    expect(partnerCanReceiveReferrals({ status: 'left' })).toBe(false);
    expect(partnerCanReceiveReferrals({ status: 'suspended' })).toBe(false);
    expect(partnerCanReceiveReferrals({ status: 'approved' })).toBe(true);
  });
});
