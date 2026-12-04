import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import {
  PartnerNotificationError,
  queueTermsUpdateNotifications,
} from '@/lib/partner/notification-store';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const adminId = await requireAdmin();
    if (!adminId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const body = (await request.json().catch(() => ({}))) as {
      termsVersion?: unknown;
      reason?: unknown;
    };
    const result = await queueTermsUpdateNotifications({
      termsVersion: body.termsVersion,
      reason: body.reason,
      adminId,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof PartnerNotificationError) {
      return NextResponse.json(
        { error: error.message, saved: error.saved === true },
        { status: error.status }
      );
    }
    console.error('Admin terms broadcast failed:', error);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
