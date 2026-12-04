import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { PartnerPayoutAdminError, verifyPartnerPayoutMethod } from '@/lib/partner/admin-payouts';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    const adminId = await requireAdmin();
    if (!adminId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as { reason?: unknown };
    const partner = await verifyPartnerPayoutMethod({
      partnerId: id,
      adminId,
      reason: body.reason,
    });

    return NextResponse.json({
      ok: true,
      partner: {
        partner_id: partner.partner_id,
        business_name: partner.business_name,
        payout_destination_masked: partner.payout_destination_masked ?? null,
        payout_method_verified_at: partner.payout_method_verified_at ?? null,
      },
    });
  } catch (error) {
    if (error instanceof PartnerPayoutAdminError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Admin partner payout method verification failed:', error);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
