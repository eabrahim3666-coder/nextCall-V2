import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import {
  PartnerNotificationError,
  queueTaxReminderNotification,
} from '@/lib/partner/notification-store';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    const adminId = await requireAdmin();
    if (!adminId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as { reason?: unknown };
    const result = await queueTaxReminderNotification({
      partnerId: id,
      reason: body.reason,
      adminId,
    });
    return NextResponse.json({
      ok: true,
      notification: {
        id: result.notificationId,
        created: result.created,
        recipient: result.partner.email,
      },
    });
  } catch (error) {
    if (error instanceof PartnerNotificationError) {
      return NextResponse.json(
        { error: error.message, saved: error.saved === true },
        { status: error.status }
      );
    }
    console.error('Admin tax reminder failed:', error);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
