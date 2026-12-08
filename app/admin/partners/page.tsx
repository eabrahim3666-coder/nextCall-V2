import Link from 'next/link';
import { Download, Search, Users } from 'lucide-react';
import { requireAdmin } from '@/lib/admin-auth';
import { listAdminPartnersForAdmin } from '@/lib/partner/admin-partners';
import {
  formatAdminRatePercent,
  normalizeAdminSearch,
} from '@/lib/partner/admin-ops';
import { PARTNER_STATUSES, type PartnerStatus } from '@/lib/partner/constants';
import { formatCents } from '@/lib/partner/money';

export const dynamic = 'force-dynamic';

const STATUS_LABELS: Record<PartnerStatus, string> = {
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  suspended: 'Suspended',
  left: 'Left (renewals only)',
};

const STATUS_BADGES: Record<PartnerStatus, string> = {
  pending: 'border-amber-500/20 bg-amber-500/10 text-amber-300',
  approved: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300',
  rejected: 'border-rose-500/20 bg-rose-500/10 text-rose-300',
  suspended: 'border-zinc-500/20 bg-zinc-500/10 text-zinc-300',
  left: 'border-sky-500/20 bg-sky-500/10 text-sky-300',
};

const PAYOUT_BADGES = {
  verified: { label: 'Verified', className: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300' },
  pending: { label: 'Verification pending', className: 'border-amber-500/20 bg-amber-500/10 text-amber-300' },
  missing: { label: 'Missing', className: 'border-rose-500/20 bg-rose-500/10 text-rose-300' },
} as const;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function asStatus(value: string | undefined): PartnerStatus | undefined {
  return PARTNER_STATUSES.find((status) => status === value);
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function money(cents: number, currencyCode: string, mixed: boolean): string {
  return mixed ? 'Mixed' : formatCents(cents, currencyCode);
}

export default async function AdminPartnersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const q = normalizeAdminSearch(first(sp.q));
  const status = asStatus(first(sp.status));

  let data: Awaited<ReturnType<typeof listAdminPartnersForAdmin>> = {
    rows: [],
    stats: {
      total: 0,
      approved: 0,
      pending: 0,
      rejected: 0,
      suspended: 0,
      payableCents: 0,
      paidCents: 0,
      reservedCents: 0,
      negativeCarryCents: 0,
      currencyCode: 'USD',
      mixedCurrency: false,
    },
    financialsAvailable: true,
    partial: false,
  };
  let loadError = false;

  try {
    data = await listAdminPartnersForAdmin({ q, status });
  } catch (error) {
    console.error('Admin partner directory load failed:', error);
    loadError = true;
  }

  const exportParams = new URLSearchParams();
  if (q) exportParams.set('q', q);
  if (status) exportParams.set('status', status);
  const exportHref = `/api/admin/partners/export${exportParams.size ? `?${exportParams.toString()}` : ''}`;

  const statCards = [
    { label: 'Total partners', value: data.stats.total, accent: 'text-white' },
    { label: 'Approved', value: data.stats.approved, accent: 'text-emerald-300' },
    { label: 'Suspended', value: data.stats.suspended, accent: 'text-zinc-300' },
    {
      label: 'Payable now',
      value: data.financialsAvailable
        ? money(data.stats.payableCents, data.stats.currencyCode, data.stats.mixedCurrency)
        : '—',
      accent: 'text-sky-300',
    },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Partners</h1>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-neutral-500">
            Search the partner directory, inspect immutable earnings snapshots,
            and jump into payouts, commissions, or program settings.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={exportHref}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-xs text-neutral-300 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            <Download className="size-3.5" aria-hidden />
            Export CSV
          </Link>
          <Link
            href="/admin/partners/settings"
            className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/20 bg-indigo-500/10 px-3 py-1.5 text-xs font-medium text-indigo-300 transition-colors hover:bg-indigo-500/20"
          >
            Settings
          </Link>
        </div>
      </div>

      {loadError && (
        <div className="rounded-xl border border-rose-500/20 bg-rose-500/[0.06] px-4 py-3 text-xs leading-relaxed text-rose-300">
          Partners could not be loaded. The database is unavailable; retry before
          making a decision. No values below are current.
        </div>
      )}

      {!loadError && !data.financialsAvailable && (
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.06] px-4 py-3 text-xs leading-relaxed text-amber-100">
          Financial scans are incomplete. Payable, paid, reserved, and carry totals are
          hidden instead of showing an over-optimistic zero. Retry before trusting money
          figures or asking a partner to request a payout.
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {statCards.map((card) => (
          <div key={card.label} className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
            <p className="text-[10px] uppercase tracking-[0.14em] text-neutral-600">{card.label}</p>
            <p className={`mt-2 text-lg font-bold ${card.accent}`}>{card.value}</p>
          </div>
        ))}
      </div>

      <form action="/admin/partners" method="get" className="flex flex-col gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <label htmlFor="partner-search" className="block text-[10px] uppercase tracking-wider text-neutral-500">
            Search partners
          </label>
          <div className="relative mt-2">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-3.5 -translate-y-1/2 text-neutral-600" aria-hidden />
            <input
              id="partner-search"
              name="q"
              type="search"
              defaultValue={q}
              maxLength={100}
              placeholder="Business name, email, code, country, or partner ID"
              className="w-full rounded-xl border border-white/[0.1] bg-black/30 py-2.5 pl-10 pr-4 text-xs text-zinc-100 outline-none transition-colors placeholder:text-zinc-600 focus:border-[#ff7a2e]/60"
            />
          </div>
        </div>
        <div className="sm:w-44">
          <label htmlFor="partner-status" className="block text-[10px] uppercase tracking-wider text-neutral-500">
            Status
          </label>
          <select
            id="partner-status"
            name="status"
            defaultValue={status ?? ''}
            className="mt-2 w-full rounded-xl border border-white/[0.1] bg-black/30 px-3 py-2.5 text-xs text-zinc-100 outline-none transition-colors focus:border-[#ff7a2e]/60"
          >
            <option value="">All statuses</option>
            {PARTNER_STATUSES.map((value) => (
              <option key={value} value={value}>{STATUS_LABELS[value]}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="submit"
            className="rounded-full bg-white px-4 py-2.5 text-xs font-semibold text-black transition-colors hover:bg-zinc-100"
          >
            Apply
          </button>
          {q || status ? (
            <Link href="/admin/partners" className="rounded-full border border-white/10 px-4 py-2.5 text-xs text-neutral-300 transition-colors hover:bg-white/[0.06] hover:text-white">
              Clear
            </Link>
          ) : null}
        </div>
      </form>

      <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
          <p className="text-[10px] uppercase tracking-wider text-neutral-500">Directory</p>
          <p className="text-[10px] text-neutral-600">
            {data.rows.length} matching partner{data.rows.length === 1 ? '' : 's'}
          </p>
        </div>

        {data.rows.length === 0 ? (
          <div className="p-10 text-center">
            <Users className="mx-auto size-6 text-neutral-700" aria-hidden />
            <p className="mt-3 text-sm font-medium text-neutral-300">No partners match</p>
            <p className="mt-1 text-xs text-neutral-600">
              {q || status ? 'Adjust the search or status filter.' : 'Approved partners will appear here.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-black/20 text-[10px] uppercase tracking-wider text-neutral-600">
                <tr>
                  <th className="px-4 py-3 font-medium">Partner</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Payout method</th>
                  <th className="px-4 py-3 text-right font-medium">Rate</th>
                  <th className="px-4 py-3 text-right font-medium">Payable</th>
                  <th className="px-4 py-3 text-right font-medium">Commissions</th>
                  <th className="px-4 py-3 font-medium">Joined</th>
                  <th className="px-4 py-3 text-right font-medium">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {data.rows.map((row) => {
                  const payoutBadge = PAYOUT_BADGES[row.payoutMethodState];
                  return (
                    <tr key={row.partnerId} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-zinc-200">{row.businessName || 'Unnamed partner'}</p>
                        <p className="mt-0.5 break-all text-[10px] text-neutral-500">{row.email}</p>
                        <p className="mt-0.5 font-mono text-[10px] tracking-[0.06em] text-indigo-300/80">{row.code || '—'}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-medium ${STATUS_BADGES[row.status]}`}>
                          {STATUS_LABELS[row.status]}
                        </span>
                        {row.riskStatus === 'review' ? (
                          <p className="mt-1 text-[10px] font-medium text-amber-300">Risk review</p>
                        ) : row.riskStatus === 'payout_hold' ? (
                          <p className="mt-1 text-[10px] font-medium text-rose-300">Payout hold</p>
                        ) : null}
                        {row.reinstatedAt && row.status === 'approved' ? (
                          <p className="mt-1 text-[10px] text-neutral-500">Reinstated</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-medium ${payoutBadge.className}`}>
                          {payoutBadge.label}
                        </span>
                        <p className="mt-1 text-[10px] text-neutral-600">{row.payoutDestinationMasked}</p>
                      </td>
                      <td className="px-4 py-3.5 text-right text-zinc-300 whitespace-nowrap">
                        {formatAdminRatePercent(row.rateBps)}%
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        {row.financialsAvailable
                          ? money(row.payableCents, row.currencyCode, row.mixedCurrency)
                          : '—'}
                      </td>
                      <td className="px-4 py-3.5 text-right text-zinc-300">
                        {row.financialsAvailable ? row.commissionCount : '—'}
                      </td>
                      <td className="px-4 py-3.5 text-neutral-500 whitespace-nowrap">
                        {formatDate(row.approvedAt || row.createdAt)}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <Link
                          href={`/admin/partners/${encodeURIComponent(row.partnerId)}`}
                          className="text-[11px] text-indigo-300 transition-colors hover:text-indigo-200 whitespace-nowrap"
                        >
                          View →
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-[10px] leading-relaxed text-neutral-600">
        The directory contains partner contact and internal payout-destination metadata only.
        Customer personal data, calls, recordings, and transcripts never appear here.
      </p>
    </div>
  );
}