import { NextResponse } from 'next/server';
import { hasValidSecret } from '@/lib/security';
import { isPartnerEmailsEnabled, isPartnerProgramEnabled } from '@/lib/partner/flags';
import {
  PartnerNotificationError,
  queuePartnerStatementNotifications,
  readPartnerEmailConfig,
} from '@/lib/partner/notification-store';

export const dynamic = 'force-dynamic';

/**
 * Queues the previous UTC month's statement email for approved partners that
 * have statement rows. The sender route performs delivery separately.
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

  if (!isPartnerProgramEnabled()) {
    return NextResponse.json({ success: true, disabled: true, reason: 'program_disabled' });
  }
  if (!isPartnerEmailsEnabled()) {
    return NextResponse.json({ success: true, disabled: true, reason: 'emails_disabled' });
  }
  if (!readPartnerEmailConfig().configured) {
    return NextResponse.json(
      { error: 'Email delivery is not configured. Set RESEND_API_KEY.' },
      { status: 503 }
    );
  }

  try {
    const result = await queuePartnerStatementNotifications();
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    if (error instanceof PartnerNotificationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Partner statement notification batch failed:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
