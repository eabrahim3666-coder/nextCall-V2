import Link from 'next/link';
import { Download, Search } from 'lucide-react';
import { requireAdmin } from '@/lib/admin-auth';
import { listAdminCommissionsForAdmin } from '@/lib/partner/admin-commissions-store';
import { formatAdminRatePercent, normalizeAdminSearch } from '@/lib/partner/admin-ops';
import { formatCents } from '@/lib/partner/money';
import type { CommissionStatus, FeeStatus } from '@/lib/partner/types';

export const dynamic = 'force-dynamic';

const STATUSES: CommissionStatus[] = ['pending', 'available', 'reversed'];
const FEE_STATUSES: FeeStatus[] = ['known', 'fee_pending'];

const STATUS_BADGES: Record<CommissionStatus, string> = {
  pending: 'border-amber-500/20 bg-amber-500/10 text-amber-300',
  available: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300',
  reversed: 'border-rose-500/20 bg-rose-500/10 text-rose-300',
};

const FEE_LABELS: Record<FeeStatus, string> = {
  known: 'Fee known',
  fee_pending: 'Fee pending',
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function asStatus(value: string | undefined): CommissionStatus | undefined {
  return STATUSES.find((status) => status === value);
}

function asFeeStatus(value: string | undefined): FeeStatus | undefined {
  return FEE_STATUSES.find((status) => status === value);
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

export default async function AdminPartnerCommissionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const q = normalizeAdminSearch(first(sp.q));
  const partner = typeof first(sp.partner) === 'string' ? first(sp.partner)!.trim() : '';
  const status = asStatus(first(sp.status));
  const feeStatus = asFeeStatus(first(sp.fee));

  let data: Awaited<ReturnType<typeof listAdminCommissionsForAdmin>> = {
    rows: [],
    stats: {
      totalCount: 0,
      feePendingCount: 0,
      pendingCount: 0,
      availableCount: 0,
      reversedCount: 0,
      grossCents: 0,
      taxCents: 0,
      paddleFeeCents: 0,
      eligibleCents: 0,
      commissionCents: 0,
      reversedCommissionCents: 0,
      netCommissionCents: 0,
      reservedCents: 0,
      paidCents: 0,
      currencyCode: 'USD',
      mixedCurrency: false,
    },
    financialsAvailable: true,
    partial: false,
  };
  let loadError = false;

  try {
    data = await listAdminCommissionsForAdmin({ q, status, feeStatus, partnerId: partner || undefined });
  } catch (error) {
    console.error('Admin commission browser load failed:', error);
    loadError = true;
  }

  const exportParams = new URLSearchParams();
  if (q) exportParams.set('q', q);
  if (status) exportParams.set('status', status);
  if (feeStatus) exportParams.set('fee', feeStatus);
  if (partner) exportParams.set('partner', partner);
  const exportQuery = exportParams.toString();
  const exportHref = `/api/admin/partners/commissions/export${exportQuery ? `?${exportQuery}` : ''}`;

  const statCards = [
    { label: 'Commissions', value: String(data.stats.totalCount), accent: 'text-white' },
    { label: 'Fee pending', value: String(data.stats.feePendingCount), accent: 'text-amber-300' },
    {
      label: 'Net after reversals',
      value: money(data.stats.netCommissionCents, data.stats.currencyCode, data.stats.mixedCurrency),
      accent: 'text-emerald-300',
    },
    {
      label: 'Paid / reserved',
      value: data.financialsAvailable
        ? `${money(data.stats.paidCents, data.stats.currencyCode, data.stats.mixedCurrency)} / ${money(data.stats.reservedCents, data.stats.currencyCode, data.stats.mixedCurrency)}`
        : '—',
      accent: 'text-sky-300',
    },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Commissions</h1>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-neutral-500">
            Internal commission browser with gross, tax, Paddle fee, eligible revenue,
            reversals, and payout allocations. These fields are never exposed to partners.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={exportHref}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-xs text-neutral-300 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            <Download className="size-3.5" aria-hidden />
            Export CSV
          </Link>
          <Link
            href="/admin/partners"
            className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-neutral-300 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            ← Partners
          </Link>
        </div>
      </div>

      {loadError && (
        <div className="rounded-xl border border-rose-500/20 bg-rose-500/[0.06] px-4 py-3 text-xs leading-relaxed text-rose-300">
          Commissions could not be loaded. The database is unavailable; retry before
          using these figures. No values below are current.
        </div>
      )}

      {!loadError && !data.financialsAvailable && (
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.06] px-4 py-3 text-xs leading-relaxed text-amber-100">
          Partner or payout joins are incomplete. Payout allocation and paid/reserved
          columns are hidden rather than shown as zero; commission snapshots remain immutable.
        </div>
      )}

      {partner && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.06] px-4 py-3 text-xs text-indigo-200">
          <span className="break-all">Filtered to partner <span className="font-mono">{partner}</span>.</span>
          <Link href="/admin/partners/commissions" className="text-indigo-300 hover:text-indigo-100">
            Clear partner filter
          </Link>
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

      <form action="/admin/partners/commissions" method="get" className="flex flex-col gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4 sm:flex-row sm:items-end">
        {partner ? <input type="hidden" name="partner" value={partner} /> : null}
        <div className="min-w-0 flex-1">
          <label htmlFor="commission-search" className="block text-[10px] uppercase tracking-wider text-neutral-500">
            Search commissions
          </label>
          <div className="relative mt-2">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-3.5 -translate-y-1/2 text-neutral-600" aria-hidden />
            <input
              id="commission-search"
              name="q"
              type="search"
              defaultValue={q}
              maxLength={100}
              placeholder="Partner, business, commission ID, transaction ID, or payout reference"
              className="w-full rounded-xl border border-white/[0.1] bg-black/30 py-2.5 pl-10 pr-4 text-xs text-zinc-100 outline-none transition-colors placeholder:text-zinc-600 focus:border-[#ff7a2e]/60"
            />
          </div>
        </div>
        <div className="sm:w-40">
          <label htmlFor="commission-status" className="block text-[10px] uppercase tracking-wider text-neutral-500">Status</label>
          <select id="commission-status" name="status" defaultValue={status ?? ''} className="mt-2 w-full rounded-xl border border-white/[0.1] bg-black/30 px-3 py-2.5 text-xs text-zinc-100 outline-none focus:border-[#ff7a2e]/60">
            <option value="">All statuses</option>
            {STATUSES.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </div>
        <div className="sm:w-40">
          <label htmlFor="commission-fee" className="block text-[10px] uppercase tracking-wider text-neutral-500">Fee</label>
          <select id="commission-fee" name="fee" defaultValue={feeStatus ?? ''} className="mt-2 w-full rounded-xl border border-white/[0.1] bg-black/30 px-3 py-2.5 text-xs text-zinc-100 outline-none focus:border-[#ff7a2e]/60">
            <option value="">All fees</option>
            {FEE_STATUSES.map((value) => <option key={value} value={value}>{FEE_LABELS[value]}</option>)}
          </select>
        </div>
        <div className="flex gap-2">
          <button type="submit" className="rounded-full bg-white px-4 py-2.5 text-xs font-semibold text-black transition-colors hover:bg-zinc-100">Apply</button>
          {q || status || feeStatus ? (
            <Link href={partner ? `/admin/partners/commissions?partner=${encodeURIComponent(partner)}` : '/admin/partners/commissions'} className="rounded-full border border-white/10 px-4 py-2.5 text-xs text-neutral-300 transition-colors hover:bg-white/[0.06] hover:text-white">Clear</Link>
          ) : null}
        </div>
      </form>

      <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
          <p className="text-[10px] uppercase tracking-wider text-neutral-500">Commission ledger</p>
          <p className="text-[10px] text-neutral-600">{data.rows.length} matching row{data.rows.length === 1 ? '' : 's'}</p>
        </div>
        {data.rows.length === 0 ? (
          <p className="p-8 text-xs text-neutral-500">No commissions match these filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-black/20 text-[10px] uppercase tracking-wider text-neutral-600">
                <tr>
                  <th className="px-4 py-3 font-medium">Earned</th>
                  <th className="px-4 py-3 font-medium">Partner / business</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Gross</th>
                  <th className="px-4 py-3 text-right font-medium">Tax</th>
                  <th className="px-4 py-3 text-right font-medium">Paddle fee</th>
                  <th className="px-4 py-3 text-right font-medium">Eligible</th>
                  <th className="px-4 py-3 text-right font-medium">Rate</th>
                  <th className="px-4 py-3 text-right font-medium">Net</th>
                  <th className="px-4 py-3 text-right font-medium">Paid / held</th>
                  <th className="px-4 py-3 text-right font-medium">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {data.rows.map((row) => (
                  <tr key={row.commissionId} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3.5 text-neutral-400 whitespace-nowrap">{formatDate(row.earnedAt)}</td>
                    <td className="px-4 py-3.5">
                      <Link href={`/admin/partners/${encodeURIComponent(row.partnerId)}`} className="font-medium text-zinc-200 hover:text-white">{row.partnerName}</Link>
                      <p className="mt-0.5 font-mono text-[10px] text-indigo-300/80">{row.partnerCode || '—'}</p>
                      <p className="mt-0.5 text-[10px] text-neutral-500">{row.businessName}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-medium ${STATUS_BADGES[row.status]}`}>{row.statusLabel}</span>
                      <p className="mt-1 text-[10px] text-neutral-600">{row.kind} · {FEE_LABELS[row.feeStatus]}</p>
                      {row.riskStatus === 'review' ? (
                        <p className="mt-1 text-[10px] font-medium text-amber-300">Review hold</p>
                      ) : null}
                      {row.voidedAt ? (
                        <p className="mt-1 text-[10px] font-medium text-rose-300">Manual void</p>
                      ) : null}
                      {row.partnerStatus && row.partnerStatus !== 'approved' ? (
                        <p className="mt-1 text-[10px] text-neutral-500">Partner {row.partnerStatus}</p>
                      ) : row.partnerRiskStatus !== 'clear' ? (
                        <p className="mt-1 text-[10px] text-amber-300/80">Partner risk hold</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5 text-right text-zinc-300 whitespace-nowrap">{money(row.grossCents, row.currencyCode, false)}</td>
                    <td className="px-4 py-3.5 text-right text-neutral-400 whitespace-nowrap">{money(row.taxCents, row.currencyCode, false)}</td>
                    <td className="px-4 py-3.5 text-right text-neutral-400 whitespace-nowrap">{row.paddleFeeCents === null ? 'Pending' : money(row.paddleFeeCents, row.currencyCode, false)}</td>
                    <td className="px-4 py-3.5 text-right text-neutral-400 whitespace-nowrap">{row.eligibleCents === null ? 'Pending' : money(row.eligibleCents, row.currencyCode, false)}</td>
                    <td className="px-4 py-3.5 text-right text-neutral-400">{formatAdminRatePercent(row.rateBps)}%</td>
                    <td className="px-4 py-3.5 text-right text-zinc-200 whitespace-nowrap">{row.netCommissionCents === null ? 'Pending' : money(row.netCommissionCents, row.currencyCode, false)}</td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      {data.financialsAvailable ? (
                        <>
                          <p className="text-zinc-300">{money(row.paidCents, row.currencyCode, false)}</p>
                          <p className="mt-0.5 text-[10px] text-neutral-500">+{money(row.allocatedCents, row.currencyCode, false)} held</p>
                        </>
                      ) : '—'}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <Link href={`/admin/partners/commissions/${encodeURIComponent(row.commissionId)}`} className="text-[11px] text-indigo-300 hover:text-indigo-200 whitespace-nowrap">View →</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-[10px] leading-relaxed text-neutral-600">
        Admin-only internal view. Fee, tax, transaction IDs, and payout links must never
        be copied into partner-visible surfaces. Customer personal data and call content
        are not loaded here.
      </p>
    </div>
  );
}