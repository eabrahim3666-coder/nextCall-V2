import Link from 'next/link';
import { requireAdmin } from '@/lib/admin-auth';
import { listPartnerPayoutsForAdmin } from '@/lib/partner/admin-payouts';
import { formatCents } from '@/lib/partner/money';
import { partnerPayoutStatusLabel } from '@/lib/partner/payouts';
import type { PayoutStatus } from '@/lib/partner/types';

export const dynamic = 'force-dynamic';

const STATUSES: PayoutStatus[] = ['requested', 'approved', 'processing', 'paid', 'rejected', 'failed'];

const badge: Record<PayoutStatus, string> = {
  requested: 'border-amber-500/20 bg-amber-500/10 text-amber-300',
  approved: 'border-indigo-500/20 bg-indigo-500/10 text-indigo-300',
  processing: 'border-sky-500/20 bg-sky-500/10 text-sky-300',
  paid: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300',
  rejected: 'border-rose-500/20 bg-rose-500/10 text-rose-300',
  failed: 'border-rose-500/20 bg-rose-500/10 text-rose-300',
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function asStatus(value: string | undefined): PayoutStatus | undefined {
  return STATUSES.find((status) => status === value);
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default async function AdminPartnerPayoutsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const status = asStatus(first(sp.status));

  let data: Awaited<ReturnType<typeof listPartnerPayoutsForAdmin>> = {
    rows: [],
    stats: {
      openCount: 0,
      requestedCount: 0,
      approvedCount: 0,
      processingCount: 0,
      paidCount: 0,
      paidCents: 0,
      failedCount: 0,
      currencyCode: 'USD',
    },
  };
  let loadError = false;

  try {
    data = await listPartnerPayoutsForAdmin();
  } catch (error) {
    console.error('Admin partner payouts list failed:', error);
    loadError = true;
  }

  const rows = status ? data.rows.filter((row) => row.status === status) : data.rows;
  const statCards = [
    { label: 'Open requests', value: data.stats.openCount, accent: 'text-amber-300' },
    { label: 'Awaiting decision', value: data.stats.requestedCount, accent: 'text-amber-300' },
    { label: 'Paid payouts', value: data.stats.paidCount, accent: 'text-emerald-300' },
    { label: 'Paid to partners', value: formatCents(data.stats.paidCents, data.stats.currencyCode), accent: 'text-sky-300' },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Partner payouts</h1>
          <p className="mt-1 text-xs text-neutral-500 max-w-2xl">
            Every request reserves the oldest available commissions. Approve, mark processing,
            record the manual Payoneer payment, or release the reservation with a reason.
          </p>
        </div>
        <Link href="/admin" className="text-xs text-neutral-400 hover:text-white transition-colors border border-white/10 rounded-lg px-3 py-1.5 w-fit">
          ← Admin home
        </Link>
      </div>

      {loadError && (
        <div className="rounded-xl border border-rose-500/20 bg-rose-500/[0.06] px-4 py-3 text-xs text-rose-300">
          Payouts could not be loaded. The database is unavailable; retry before making a decision.
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {statCards.map((card) => (
          <div key={card.label} className="bg-white/[0.02] border border-white/[0.06] rounded-2xl p-4">
            <div className={`text-2xl font-bold ${card.accent}`}>{card.value}</div>
            <div className="text-[11px] text-neutral-500 mt-1">{card.label}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <Link
          href="/admin/partners/payouts"
          className={`rounded-lg border px-3 py-1.5 text-[11px] font-medium transition-colors ${status ? 'border-white/10 text-neutral-400 hover:text-white' : 'border-indigo-500/30 bg-indigo-500/10 text-indigo-200'}`}
        >
          All
        </Link>
        {STATUSES.map((option) => (
          <Link
            key={option}
            href={`/admin/partners/payouts?status=${option}`}
            className={`rounded-lg border px-3 py-1.5 text-[11px] font-medium capitalize transition-colors ${status === option ? 'border-indigo-500/30 bg-indigo-500/10 text-indigo-200' : 'border-white/10 text-neutral-400 hover:text-white'}`}
          >
            {option}
          </Link>
        ))}
      </div>

      <div className="bg-white/[0.02] border border-white/[0.06] rounded-2xl overflow-hidden">
        {rows.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm text-neutral-300">No payout requests match this view.</p>
            <p className="mt-1 text-xs text-neutral-500">Try another status filter.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left min-w-[820px]">
              <thead>
                <tr className="border-b border-white/[0.06] text-[10px] uppercase tracking-wider text-neutral-500">
                  <th className="px-4 py-3 font-medium">Request</th>
                  <th className="px-4 py-3 font-medium">Partner</th>
                  <th className="px-4 py-3 font-medium">Destination</th>
                  <th className="px-4 py-3 font-medium">Requested</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Amount</th>
                  <th className="px-4 py-3 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.payoutId} className="border-b border-white/[0.04] last:border-b-0 hover:bg-white/[0.02] transition-colors">
                    <td className="px-4 py-3.5 font-mono text-[11px] text-neutral-300 whitespace-nowrap">{row.reference}</td>
                    <td className="px-4 py-3.5">
                      <div className="text-xs font-medium text-neutral-200">{row.partnerName}</div>
                      <div className="text-[10px] text-neutral-500 mt-0.5">{row.partnerCode ?? row.payoutId.slice(0, 12)}</div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[10px] text-neutral-400 break-all max-w-[220px]">{row.destinationMasked}</td>
                    <td className="px-4 py-3.5 text-xs text-neutral-500 whitespace-nowrap">{formatDate(row.requestedAt)}</td>
                    <td className="px-4 py-3.5">
                      <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${badge[row.status]}`}>
                        {partnerPayoutStatusLabel(row.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs font-semibold text-white text-right whitespace-nowrap">{formatCents(row.amountCents, row.currencyCode)}</td>
                    <td className="px-4 py-3.5 text-right">
                      <Link href={`/admin/partners/payouts/${encodeURIComponent(row.payoutId)}`} className="text-xs text-indigo-300 hover:text-indigo-200 transition-colors whitespace-nowrap">
                        Open →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-[10px] text-neutral-600">
        Showing {rows.length} payout request{rows.length === 1 ? '' : 's'}. Tax and Paddle fees
        never appear in this queue.
      </p>
    </div>
  );
}
