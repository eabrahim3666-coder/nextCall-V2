import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import {
  PartnerNotificationError,
  retryPartnerNotification,
} from '@/lib/partner/notification-store';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ notificationId: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    const adminId = await requireAdmin();
    if (!adminId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { notificationId } = await params;
    const body = (await request.json().catch(() => ({}))) as { reason?: unknown };
    const notification = await retryPartnerNotification({
      notificationId,
      reason: body.reason,
      adminId,
    });
    return NextResponse.json({
      ok: true,
      notification: { status: notification.status, attempts: notification.attempts },
    });
  } catch (error) {
    if (error instanceof PartnerNotificationError) {
      return NextResponse.json(
        { error: error.message, saved: error.saved === true },
        { status: error.status }
      );
    }
    console.error('Admin notification retry failed:', error);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
