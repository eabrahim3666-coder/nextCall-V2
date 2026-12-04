import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowUpRight, Banknote, ReceiptText, ShieldCheck } from 'lucide-react';
import { requireAdmin } from '@/lib/admin-auth';
import { getAdminCommissionForAdmin } from '@/lib/partner/admin-commissions-store';
import { formatAdminRatePercent } from '@/lib/partner/admin-ops';
import { formatCents } from '@/lib/partner/money';
import { partnerPayoutStatusLabel } from '@/lib/partner/payouts';
import type {
  CommissionStatus,
  FeeStatus,
  PayoutItemStatus,
  PayoutStatus,
} from '@/lib/partner/types';
import { CommissionRiskPanel } from './_components/CommissionRiskPanel';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ commissionId: string }> };

const STATUS_BADGES: Record<CommissionStatus, string> = {
  pending: 'border-amber-500/20 bg-amber-500/10 text-amber-300',
  available: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300',
  reversed: 'border-rose-500/20 bg-rose-500/10 text-rose-300',
};

const PAYOUT_BADGES: Record<PayoutStatus | 'unknown', string> = {
  requested: 'border-amber-500/20 bg-amber-500/10 text-amber-300',
  approved: 'border-indigo-500/20 bg-indigo-500/10 text-indigo-300',
  processing: 'border-sky-500/20 bg-sky-500/10 text-sky-300',
  paid: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300',
  rejected: 'border-rose-500/20 bg-rose-500/10 text-rose-300',
  failed: 'border-rose-500/20 bg-rose-500/10 text-rose-300',
  unknown: 'border-zinc-500/20 bg-zinc-500/10 text-zinc-300',
};

const ITEM_LABELS: Record<PayoutItemStatus, string> = {
  allocated: 'Allocated',
  paid: 'Paid',
  released: 'Released',
};

const FEE_LABELS: Record<FeeStatus, string> = {
  known: 'Fee known',
  fee_pending: 'Fee pending',
};

function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function money(cents: number | null, currencyCode: string): string {
  return cents === null ? 'Pending' : formatCents(cents, currencyCode);
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[150px_1fr] gap-3 py-2.5 border-b border-white/[0.04] last:border-b-0">
      <div className="text-[10px] uppercase tracking-wider text-neutral-500">{label}</div>
      <div className="text-xs text-neutral-300 break-words">{value || '—'}</div>
    </div>
  );
}

export default async function AdminCommissionDetailPage({ params }: Params) {
  await requireAdmin();
  const { commissionId } = await params;

  let data: Awaited<ReturnType<typeof getAdminCommissionForAdmin>> = null;
  let loadError = false;
  try {
    data = await getAdminCommissionForAdmin(commissionId);
  } catch (error) {
    console.error('Admin commission detail load failed:', error);
    loadError = true;
  }

  if (!loadError && !data) notFound();

  if (loadError || !data) {
    return (
      <div className="max-w-3xl mx-auto space-y-4">
        <Link href="/admin/partners/commissions" className="text-xs text-neutral-400 hover:text-white transition-colors">
          ← Commissions
        </Link>
        <div className="rounded-2xl border border-rose-500/20 bg-rose-500/[0.06] p-6">
          <h1 className="text-lg font-bold text-white">Commission unavailable</h1>
          <p className="mt-2 text-xs leading-relaxed text-neutral-400">
            This commission could not be loaded. The database is unavailable; retry before
            using any figure. No values on this page are current.
          </p>
        </div>
      </div>
    );
  }

  const { row, reversals } = data;
  const partnerHref = `/admin/partners/${encodeURIComponent(row.partnerId)}`;
  const commissionHref = `/admin/partners/commissions?partner=${encodeURIComponent(row.partnerId)}`;

  const summaryCards = [
    { label: 'Gross', value: formatCents(row.grossCents, row.currencyCode), accent: 'text-white' },
    { label: 'Eligible', value: money(row.eligibleCents, row.currencyCode), accent: 'text-sky-300' },
    { label: 'Commission', value: money(row.commissionCents, row.currencyCode), accent: 'text-indigo-300' },
    { label: 'Net after reversals', value: money(row.netCommissionCents, row.currencyCode), accent: 'text-emerald-300' },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <Link href="/admin/partners/commissions" className="text-xs text-neutral-400 hover:text-white transition-colors">
            ← Commissions
          </Link>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <h1 className="truncate text-xl font-bold text-white">{row.businessName}</h1>
            <span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-medium ${STATUS_BADGES[row.status]}`}>
              {row.statusLabel}
            </span>
            <span className="rounded-full border border-white/10 px-2.5 py-1 text-[10px] text-neutral-400">
              {FEE_LABELS[row.feeStatus]}
            </span>
          </div>
          <p className="mt-1 break-all text-xs text-neutral-500">
            <Link href={partnerHref} className="text-indigo-300 hover:text-indigo-200">{row.partnerName}</Link>
            {' · '}
            <span className="font-mono text-[10px] tracking-[0.06em]">{row.partnerCode || '—'}</span>
          </p>
          <p className="mt-1 font-mono text-[10px] tracking-[0.06em] text-neutral-600">{row.commissionId}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={partnerHref} className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-neutral-300 transition-colors hover:bg-white/[0.06] hover:text-white">
            Partner detail →
          </Link>
          <Link href={commissionHref} className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-neutral-300 transition-colors hover:bg-white/[0.06] hover:text-white">
            More commissions →
          </Link>
          <Link href={`/admin/partners/audit?q=${encodeURIComponent(row.commissionId)}`} className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-neutral-300 transition-colors hover:bg-white/[0.06] hover:text-white">
            Audit history →
          </Link>
        </div>
      </div>

      {data.partial && (
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.06] px-4 py-3 text-xs leading-relaxed text-amber-100">
          Some related records could not be loaded. Missing payout or reversal data means
          this is not a complete settlement record; retry before using it to release money.
        </div>
      )}

      <CommissionRiskPanel
        commissionId={row.commissionId}
        status={row.status}
        riskStatus={row.riskStatus}
        riskReason={row.riskReason}
        riskUpdatedAt={row.riskUpdatedAt}
        voidedAt={row.voidedAt}
        voidedBy={row.voidedBy}
        voidReason={row.voidReason}
        hasPaidAllocations={row.paidCents > 0}
        hasOpenAllocation={row.allocatedCents > 0}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {summaryCards.map((card) => (
          <div key={card.label} className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
            <p className="text-[10px] uppercase tracking-[0.14em] text-neutral-600">{card.label}</p>
            <p className={`mt-2 text-lg font-bold ${card.accent}`}>{card.value}</p>
          </div>
        ))}
      </div>

      {row.feeStatus === 'fee_pending' && (
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.06] px-4 py-3 text-xs leading-relaxed text-amber-100">
          <span className="font-semibold">Fees are still pending.</span> The commission
          amount stays unknown until the Paddle fee is imported; no payout can allocate
          this row while unknown. Do not estimate or manually fill the fee from an email.
        </div>
      )}

      <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/[0.06] px-4 py-3 text-xs leading-relaxed text-indigo-200">
        <span className="font-semibold">Admin-only internals.</span> Gross, tax, Paddle fee,
        transaction IDs, and allocation links on this page must never be exposed to partners
        or copied into partner support messages. Partners see only their business name,
        reference, plan, date, status, customer payment, eligible revenue, and commission.
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-3xl border border-white/[0.07] bg-white/[0.02] p-6">
          <div className="flex items-center gap-2.5">
            <ReceiptText className="size-4 text-zinc-500" aria-hidden />
            <h2 className="text-sm font-semibold text-white">Commission snapshot</h2>
          </div>
          <div className="mt-4">
            <Field label="Commission ID" value={row.commissionId} />
            <Field label="Partner ID" value={row.partnerId} />
            <Field label="Business ID" value={row.businessId} />
            <Field label="Transaction ID" value={row.transactionId} />
            <Field label="Subscription ID" value={row.subscriptionId} />
            <Field label="Kind" value={row.kind} />
            <Field label="Period" value={row.period ?? ''} />
            <Field label="Earned" value={formatDate(row.earnedAt)} />
            <Field label="Available" value={formatDate(row.availableAt)} />
            <Field label="Reversed" value={formatDate(row.reversedAt)} />
          </div>
        </section>

        <section className="rounded-3xl border border-white/[0.07] bg-white/[0.02] p-6">
          <div className="flex items-center gap-2.5">
            <Banknote className="size-4 text-zinc-500" aria-hidden />
            <h2 className="text-sm font-semibold text-white">Money breakdown</h2>
          </div>
          <div className="mt-4">
            <Field label="Gross" value={formatCents(row.grossCents, row.currencyCode)} />
            <Field label="Tax withheld" value={formatCents(row.taxCents, row.currencyCode)} />
            <Field label="Paddle fee" value={money(row.paddleFeeCents, row.currencyCode)} />
            <Field label="Eligible revenue" value={money(row.eligibleCents, row.currencyCode)} />
            <Field label="Rate" value={`${formatAdminRatePercent(row.rateBps)}%`} />
            <Field label="Commission" value={money(row.commissionCents, row.currencyCode)} />
            <Field label="Reversed" value={formatCents(row.reversedCommissionCents, row.currencyCode)} />
            <Field label="Net commission" value={money(row.netCommissionCents, row.currencyCode)} />
          </div>
        </section>

        <section className="rounded-3xl border border-white/[0.07] bg-white/[0.02] p-6">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="size-4 text-emerald-300/80" aria-hidden />
            <h2 className="text-sm font-semibold text-white">Payout allocation</h2>
          </div>
          {data.financialsAvailable ? (
            <div className="mt-4">
              <Field label="Allocated (held)" value={formatCents(row.allocatedCents, row.currencyCode)} />
              <Field label="Paid" value={formatCents(row.paidCents, row.currencyCode)} />
              <Field label="Unallocated" value={formatCents(row.unallocatedCents, row.currencyCode)} />
              <Field label="Reversed gross" value={formatCents(row.reversedGrossCents, row.currencyCode)} />
            </div>
          ) : (
            <p className="mt-4 text-xs leading-relaxed text-neutral-500">
              Payout items could not be loaded. Allocation and paid totals are hidden rather
              than displayed as zero; retry before releasing this commission.
            </p>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-white/[0.07] bg-white/[0.02] overflow-hidden">
        <div className="border-b border-white/[0.06] px-4 py-3">
          <h2 className="text-sm font-semibold text-white">Payout references</h2>
          <p className="mt-0.5 text-[10px] text-neutral-600">A commission can be split across payout requests; terminal payout states remain part of the immutable history.</p>
        </div>
        {row.payoutLinks.length === 0 ? (
          <p className="p-6 text-xs text-neutral-500">No payout item references this commission.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-black/20 text-[10px] uppercase tracking-wider text-neutral-600">
                <tr>
                  <th className="px-4 py-3 font-medium">Payout</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Item</th>
                  <th className="px-4 py-3 text-right font-medium">Amount</th>
                  <th className="px-4 py-3 font-medium">Payoneer transaction</th>
                  <th className="px-4 py-3 text-right font-medium">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {row.payoutLinks.map((link) => (
                  <tr key={`${link.payoutId}:${link.itemStatus}:${link.amountCents}`} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3.5 font-mono text-[11px] text-zinc-300">{link.reference}</td>
                    <td className="px-4 py-3.5">
                      <span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-medium ${PAYOUT_BADGES[link.status]}`}>
                        {link.status === 'unknown' ? 'Unknown' : partnerPayoutStatusLabel(link.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-neutral-400">{ITEM_LABELS[link.itemStatus]}</td>
                    <td className="px-4 py-3.5 text-right text-zinc-300 whitespace-nowrap">{formatCents(link.amountCents, row.currencyCode)}</td>
                    <td className="px-4 py-3.5 font-mono text-[10px] text-neutral-500">{link.payoneerReference || '—'}</td>
                    <td className="px-4 py-3.5 text-right">
                      <Link href={`/admin/partners/payouts/${encodeURIComponent(link.payoutId)}`} className="inline-flex items-center gap-1 text-[11px] text-indigo-300 hover:text-indigo-200">
                        View
                        <ArrowUpRight className="size-3" aria-hidden />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-white/[0.07] bg-white/[0.02] overflow-hidden">
        <div className="border-b border-white/[0.06] px-4 py-3">
          <h2 className="text-sm font-semibold text-white">Reversal history</h2>
          <p className="mt-0.5 text-[10px] text-neutral-600">Append-only refunds and chargebacks. Commission snapshot fields are never edited.</p>
        </div>
        {reversals.length === 0 ? (
          <p className="p-6 text-xs text-neutral-500">No reversals recorded for this commission.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-black/20 text-[10px] uppercase tracking-wider text-neutral-600">
                <tr>
                  <th className="px-4 py-3 font-medium">Recorded</th>
                  <th className="px-4 py-3 font-medium">Action</th>
                  <th className="px-4 py-3 font-medium">Adjustment</th>
                  <th className="px-4 py-3 text-right font-medium">Reversed gross</th>
                  <th className="px-4 py-3 text-right font-medium">Commission</th>
                  <th className="px-4 py-3 text-right font-medium">Cumulative gross</th>
                  <th className="px-4 py-3 font-medium">Currency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {reversals.map((reversal) => (
                  <tr key={reversal.reversal_id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3.5 text-neutral-400 whitespace-nowrap">{formatDateTime(reversal.created_at)}</td>
                    <td className="px-4 py-3.5">
                      <span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-medium ${reversal.action === 'refund' ? 'border-amber-500/20 bg-amber-500/10 text-amber-300' : 'border-rose-500/20 bg-rose-500/10 text-rose-300'}`}>
                        {reversal.action}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[10px] text-neutral-500">{reversal.adjustment_id}</td>
                    <td className="px-4 py-3.5 text-right text-zinc-300 whitespace-nowrap">{formatCents(reversal.refunded_gross_cents, reversal.currency_code)}</td>
                    <td className="px-4 py-3.5 text-right text-zinc-300 whitespace-nowrap">{formatCents(reversal.amount_cents, reversal.currency_code)}</td>
                    <td className="px-4 py-3.5 text-right text-neutral-400 whitespace-nowrap">{formatCents(reversal.cumulative_refunded_gross_cents, reversal.currency_code)}</td>
                    <td className="px-4 py-3.5 text-neutral-500">{reversal.currency_code}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}