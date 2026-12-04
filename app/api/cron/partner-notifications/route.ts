import { NextResponse } from 'next/server';
import { hasValidSecret } from '@/lib/security';
import {
  PartnerNotificationError,
  processPartnerNotifications,
} from '@/lib/partner/notification-store';

export const dynamic = 'force-dynamic';

/**
 * Claims and sends due partner notifications. Safe to run frequently: a row
 * that is already leased is skipped by the atomic claim.
 */
export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  if (
    !hasValidSecret(
      authHeader,
      process.env.CRON_SECRET ? `Bearer ${process.env.CRON_SECRET}` : undefined
    )
  ) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const limit = Number(new URL(request.url).searchParams.get('limit') ?? '');
    const result = await processPartnerNotifications({
      limit: Number.isFinite(limit) && limit > 0 ? limit : undefined,
    });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    if (error instanceof PartnerNotificationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Partner notification sender failed:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
