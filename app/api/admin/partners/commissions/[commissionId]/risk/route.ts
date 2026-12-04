import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import {
  PartnerRiskError,
  setCommissionRiskState,
  voidPartnerCommission,
} from '@/lib/partner/risk-store';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ commissionId: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    const adminId = await requireAdmin();
    if (!adminId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { commissionId } = await params;
    const body = (await request.json().catch(() => ({}))) as { action?: unknown; reason?: unknown };
    const action = typeof body.action === 'string' ? body.action.trim() : '';

    if (action === 'review' || action === 'clear') {
      const result = await setCommissionRiskState({
        commissionId,
        state: action,
        reason: body.reason,
        adminId,
      });
      return NextResponse.json({
        ok: true,
        commission: {
          commission_id: result.commission.commission_id,
          status: result.commission.status,
          risk: result.risk,
        },
      });
    }
    if (action === 'void') {
      const result = await voidPartnerCommission({
        commissionId,
        reason: body.reason,
        adminId,
      });
      return NextResponse.json({
        ok: true,
        commission: {
          commission_id: result.commission.commission_id,
          status: result.commission.status,
          voidedAt: result.voidedAt,
        },
      });
    }
    return NextResponse.json({ error: 'Unknown commission risk action.' }, { status: 400 });
  } catch (error) {
    if (error instanceof PartnerRiskError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Admin commission risk action failed:', error);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
