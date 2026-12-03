import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import {
  approvePartnerApplication,
  PartnerReviewError,
  rejectPartnerApplication,
} from '@/lib/partner/admin-applications';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    const adminId = await requireAdmin();
    if (!adminId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as {
      action?: unknown;
      reason?: unknown;
    };
    const reason = typeof body.reason === 'string' ? body.reason : '';

    if (body.action === 'approve') {
      const result = await approvePartnerApplication({
        applicationId: id,
        adminId,
        reason,
      });
      return NextResponse.json({
        ok: true,
        application: result.application,
        partner: result.partner,
      });
    }

    if (body.action === 'reject') {
      const result = await rejectPartnerApplication({
        applicationId: id,
        adminId,
        reason,
      });
      return NextResponse.json({ ok: true, application: result.application });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    if (error instanceof PartnerReviewError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Admin partner application review error:', error);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
