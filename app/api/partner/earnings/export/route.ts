import type { NextRequest } from 'next/server';
import { auth } from '@clerk/nextjs/server';

import {
  buildPartnerEarningsCsv,
  isPartnerStatementPeriod,
} from '@/lib/partner/earnings';
import { getPartnerEarnings } from '@/lib/partner/earnings-store';
import { isPartnerProgramEnabled } from '@/lib/partner/flags';
import { getPartnerByClerkUserId } from '@/lib/partner/store';

export const dynamic = 'force-dynamic';

function csvResponse(body: string, filename: string): Response {
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export async function GET(request: NextRequest): Promise<Response> {
  const { userId } = await auth();
  if (!userId) return new Response('Unauthorized', { status: 401 });
  if (!isPartnerProgramEnabled()) {
    return new Response('Partner program is not available.', { status: 403 });
  }

  let partner;
  try {
    partner = await getPartnerByClerkUserId(userId);
  } catch (error) {
    console.error('Partner earnings export partner lookup failed:', error);
    return new Response('Could not load earnings.', { status: 500 });
  }
  if (!partner || partner.status !== 'approved') {
    return new Response('Partner access required.', { status: 403 });
  }

  const requestedPeriod = request.nextUrl.searchParams.get('period')?.trim() ?? '';
  if (requestedPeriod && !isPartnerStatementPeriod(requestedPeriod)) {
    return new Response('Invalid statement period.', { status: 400 });
  }

  try {
    const data = await getPartnerEarnings(partner);
    if (requestedPeriod) {
      const statement = data.statements.find((item) => item.period === requestedPeriod);
      if (!statement) return new Response('Statement not found.', { status: 404 });
      const rows = data.rows.filter((row) => row.period === requestedPeriod);
      return csvResponse(
        buildPartnerEarningsCsv(rows),
        `nextcall-partner-statement-${requestedPeriod}.csv`
      );
    }

    const today = new Date().toISOString().slice(0, 10);
    return csvResponse(
      buildPartnerEarningsCsv(data.rows),
      `nextcall-partner-earnings-${today}.csv`
    );
  } catch (error) {
    console.error('Partner earnings export failed:', error);
    return new Response('Could not export earnings.', { status: 500 });
  }
}
