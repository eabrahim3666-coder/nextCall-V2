import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { isPartnerPayoutsEnabled, isPartnerProgramEnabled } from '@/lib/partner/flags';
import { PartnerPayoutRequestError, requestPartnerPayout } from '@/lib/partner/payout-store';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!isPartnerProgramEnabled() || !isPartnerPayoutsEnabled()) {
    return NextResponse.json({ error: 'Payout requests are not available.' }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as { amount?: unknown };

  try {
    const result = await requestPartnerPayout({
      clerkUserId: userId,
      amount: body.amount,
    });
    return NextResponse.json(
      {
        ok: true,
        payout: {
          payout_id: result.payout.payout_id,
          amount_cents: result.payout.amount_cents,
          currency_code: result.payout.currency_code,
          status: result.payout.status,
        },
        item_count: result.items.length,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof PartnerPayoutRequestError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Partner payout request failed:', error);
    return NextResponse.json({ error: 'Could not request a payout.' }, { status: 500 });
  }
}
