import { NextResponse } from 'next/server';
import { hasValidSecret } from '@/lib/security';
import { isPartnerProgramEnabled } from '@/lib/partner/flags';
import { releasePartnerCommissions } from '@/lib/partner/ledger-store';

export const dynamic = 'force-dynamic';

/**
 * Daily hold-release job. Only known-fee commissions whose 30-day hold has
 * elapsed become available. Cron authorization matches the other jobs.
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
    return NextResponse.json({ success: true, disabled: true, scanned: 0, released: 0 });
  }

  try {
    const result = await releasePartnerCommissions(new Date(), 500);
    return NextResponse.json({
      success: true,
      scanned: result.scanned,
      released: result.released,
      truncated: result.truncated,
    });
  } catch (error) {
    console.error('Partner commission hold release failed:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
