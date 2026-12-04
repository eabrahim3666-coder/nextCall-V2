import type { NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { listAdminPartnersForAdmin } from '@/lib/partner/admin-partners';
import { buildAdminPartnerCsv, normalizeAdminSearch } from '@/lib/partner/admin-ops';
import { PARTNER_STATUSES, type PartnerStatus } from '@/lib/partner/constants';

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

function asStatus(value: string | null): PartnerStatus | undefined {
  return PARTNER_STATUSES.find((status) => status === value);
}

export async function GET(request: NextRequest): Promise<Response> {
  const adminId = await requireAdmin();
  if (!adminId) return new Response('Unauthorized', { status: 401 });

  const q = normalizeAdminSearch(request.nextUrl.searchParams.get('q'));
  const status = asStatus(request.nextUrl.searchParams.get('status'));

  try {
    const data = await listAdminPartnersForAdmin({ q, status });
    if (!data.financialsAvailable || data.partial) {
      return new Response(
        'Partner finances are incomplete. Refusing to export a CSV that could understate or hide money. Retry before exporting.',
        { status: 503 }
      );
    }

    const today = new Date().toISOString().slice(0, 10);
    return csvResponse(buildAdminPartnerCsv(data.rows), `nextcall-partners-${today}.csv`);
  } catch (error) {
    console.error('Admin partner export failed:', error);
    return new Response('Could not export partners.', { status: 500 });
  }
}