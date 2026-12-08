import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { partnerRiskSnapshot } from '@/lib/partner/risk';
import {
  PartnerRiskError,
  markPartnerLeft,
  reinstatePartner,
  returnPartner,
  setPartnerRiskState,
  suspendPartner,
} from '@/lib/partner/risk-store';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    const adminId = await requireAdmin();
    if (!adminId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as { action?: unknown; reason?: unknown };
    const action = typeof body.action === 'string' ? body.action.trim() : '';

    if (action === 'suspend') {
      const partner = await suspendPartner({ partnerId: id, reason: body.reason, adminId });
      return NextResponse.json({
        ok: true,
        partner: { status: partner.status, risk: partnerRiskSnapshot(partner) },
      });
    }
    if (action === 'reinstate') {
      const partner = await reinstatePartner({ partnerId: id, reason: body.reason, adminId });
      return NextResponse.json({
        ok: true,
        partner: { status: partner.status, risk: partnerRiskSnapshot(partner) },
      });
    }
    if (action === 'leave') {
      const partner = await markPartnerLeft({ partnerId: id, reason: body.reason, adminId });
      return NextResponse.json({
        ok: true,
        partner: { status: partner.status, risk: partnerRiskSnapshot(partner) },
      });
    }
    if (action === 'return') {
      const partner = await returnPartner({ partnerId: id, reason: body.reason, adminId });
      return NextResponse.json({
        ok: true,
        partner: { status: partner.status, risk: partnerRiskSnapshot(partner) },
      });
    }
    if (action === 'review' || action === 'payout_hold' || action === 'clear') {
      const result = await setPartnerRiskState({
        partnerId: id,
        state: action,
        reason: body.reason,
        adminId,
      });
      return NextResponse.json({
        ok: true,
        partner: { status: result.partner.status, risk: result.risk },
      });
    }
    return NextResponse.json({ error: 'Unknown risk action.' }, { status: 400 });
  } catch (error) {
    if (error instanceof PartnerRiskError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Admin partner risk action failed:', error);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
