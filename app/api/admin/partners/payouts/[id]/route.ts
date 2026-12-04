import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { PartnerPayoutAdminError, transitionPartnerPayout } from '@/lib/partner/admin-payouts';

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
      reference?: unknown;
    };

    const result = await transitionPartnerPayout({
      payoutId: id,
      action: body.action,
      reason: body.reason,
      reference: body.reference,
      adminId,
    });

    return NextResponse.json({
      ok: true,
      payout: {
        payout_id: result.payout.payout_id,
        status: result.payout.status,
        amount_cents: result.payout.amount_cents,
        currency_code: result.payout.currency_code,
        reference: result.payout.reference ?? null,
      },
      item_count: result.items.length,
    });
  } catch (error) {
    if (error instanceof PartnerPayoutAdminError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Admin partner payout action failed:', error);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
