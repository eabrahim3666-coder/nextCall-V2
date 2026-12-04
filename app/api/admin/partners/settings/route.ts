import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { PartnerSettingsError, updateAdminPartnerSettings } from '@/lib/partner/admin-settings';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const adminId = await requireAdmin();
    if (!adminId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = (await request.json().catch(() => ({}))) as {
      base_rate_percent?: unknown;
      min_payout_amount?: unknown;
      reason?: unknown;
    };

    const result = await updateAdminPartnerSettings({
      actor: adminId,
      baseRatePercent: body.base_rate_percent,
      minPayoutAmount: body.min_payout_amount,
      reason: body.reason,
    });

    return NextResponse.json(
      {
        ok: true,
        changed: result.changed,
        settings: {
          base_rate_bps: result.settings.base_rate_bps,
          min_payout_cents: result.settings.min_payout_cents,
          updated_at: result.settings.updated_at,
          updated_by: result.settings.updated_by,
        },
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error) {
    if (error instanceof PartnerSettingsError) {
      return NextResponse.json(
        {
          error: error.message,
          errors: error.errors,
          saved: error.saved === true,
        },
        { status: error.status, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }
    console.error('Admin partner settings update failed:', error);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}