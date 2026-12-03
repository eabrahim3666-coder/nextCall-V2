import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { PartnerAccountError, updatePartnerPayoutEmail } from '@/lib/partner/account';
import { isPartnerProgramEnabled } from '@/lib/partner/flags';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!isPartnerProgramEnabled()) {
    return NextResponse.json({ error: 'Partner program is not available.' }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    payout_email?: unknown;
  };

  try {
    const result = await updatePartnerPayoutEmail({
      clerkUserId: userId,
      payoutEmail: body.payout_email,
    });
    return NextResponse.json({
      ok: true,
      changed: result.changed,
      payout_email: result.partner.payout_email,
      payout_destination_masked: result.partner.payout_destination_masked,
    });
  } catch (error) {
    if (error instanceof PartnerAccountError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Partner payout method update failed:', error);
    return NextResponse.json({ error: 'Could not save payout email.' }, { status: 500 });
  }
}
