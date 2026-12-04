import type { NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { listAdminCommissionsForAdmin } from '@/lib/partner/admin-commissions-store';
import { buildAdminCommissionCsv, normalizeAdminSearch } from '@/lib/partner/admin-ops';
import type { CommissionStatus, FeeStatus } from '@/lib/partner/types';

export const dynamic = 'force-dynamic';

const STATUSES: CommissionStatus[] = ['pending', 'available', 'reversed'];
const FEE_STATUSES: FeeStatus[] = ['known', 'fee_pending'];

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

function asStatus(value: string | null): CommissionStatus | undefined {
  return STATUSES.find((status) => status === value);
}

function asFeeStatus(value: string | null): FeeStatus | undefined {
  return FEE_STATUSES.find((status) => status === value);
}

export async function GET(request: NextRequest): Promise<Response> {
  const adminId = await requireAdmin();
  if (!adminId) return new Response('Unauthorized', { status: 401 });

  const params = request.nextUrl.searchParams;
  const q = normalizeAdminSearch(params.get('q'));
  const status = asStatus(params.get('status'));
  const feeStatus = asFeeStatus(params.get('fee'));
  const partnerParam = params.get('partner')?.trim() ?? '';
  const partnerId = partnerParam || undefined;

  try {
    const data = await listAdminCommissionsForAdmin({ q, status, feeStatus, partnerId });
    if (!data.financialsAvailable || data.partial) {
      return new Response(
        'Commission or payout data is incomplete. Refusing to export a CSV that could hide allocated or paid money. Retry before exporting.',
        { status: 503 }
      );
    }

    const today = new Date().toISOString().slice(0, 10);
    return csvResponse(buildAdminCommissionCsv(data.rows), `nextcall-commissions-${today}.csv`);
  } catch (error) {
    console.error('Admin commission export failed:', error);
    return new Response('Could not export commissions.', { status: 500 });
  }
}