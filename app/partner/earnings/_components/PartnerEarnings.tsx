import Link from 'next/link';
import { ArrowLeft, ArrowUpRight, CalendarDays, FileText, RotateCcw, Wallet } from 'lucide-react';

import { PARTNER_HOLD_DAYS } from '@/lib/partner/constants';
import { formatCents } from '@/lib/partner/money';
import {
  partnerLedgerStatusLabel,
  type PartnerLedgerRow,
  type PartnerStatementSummary,
} from '@/lib/partner/earnings';
import type { PartnerEarningsData } from '@/lib/partner/earnings-store';
import type { PartnerDoc } from '@/lib/partner/types';

const METRIC_DOTS = {
  amber: 'bg-amber-400',
  emerald: 'bg-emerald-400',
  sky: 'bg-sky-400',
  rose: 'bg-rose-400',
} as const;

function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(date);
}

function formatMoney(cents: number | null, currencyCode = 'USD'): string {
  return cents === null ? 'Pending' : formatCents(cents, currencyCode);
}

function MetricCard({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint: string;
  tone: keyof typeof METRIC_DOTS;
}) {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 sm:p-5">
      <div className="flex items-center gap-2">
        <span className={`size-1.5 rounded-full ${METRIC_DOTS[tone]}`} />
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">{label}</p>
      </div>
      <p className="mt-3 font-mono text-xl font-semibold tracking-[-0.03em] text-white sm:text-2xl">
        {value}
      </p>
      <p className="mt-1.5 text-[10px] leading-relaxed text-zinc-500">{hint}</p>
    </div>
  );
}

export function partnerStatusClass(row: PartnerLedgerRow): string {
  if (row.status === 'available') return 'border-emerald-400/20 bg-emerald-400/[0.08] text-emerald-200';
  if (row.status === 'reversed') return 'border-rose-400/20 bg-rose-400/[0.08] text-rose-200';
  return 'border-amber-400/20 bg-amber-400/[0.08] text-amber-200';
}

export function PartnerLedgerTable({ rows }: { rows: readonly PartnerLedgerRow[] }) {
  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-white/[0.1] px-4 py-10 text-center">
        <p className="text-sm font-medium text-zinc-300">No commission activity yet</p>
        <p className="mx-auto mt-1.5 max-w-sm text-[11px] leading-relaxed text-zinc-500">
          When a referred business makes a qualifying payment, you will see the transaction here.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-white/[0.07]">
      <table className="w-full min-w-[760px] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-white/[0.07] bg-white/[0.02] text-[10px] uppercase tracking-[0.12em] text-zinc-500">
            <th scope="col" className="px-4 py-3 font-semibold">Date</th>
            <th scope="col" className="px-4 py-3 font-semibold">Business</th>
            <th scope="col" className="px-4 py-3 font-semibold">Type</th>
            <th scope="col" className="px-4 py-3 font-semibold">Status</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Customer payment</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Eligible revenue</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Commission</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.06]">
          {rows.map((row) => (
            <tr key={row.commissionId} className="align-top transition-colors hover:bg-white/[0.015]">
              <td className="whitespace-nowrap px-4 py-4 font-mono text-[11px] text-zinc-400">
                <div>{formatDate(row.earnedAt)}</div>
                {row.status === 'pending' && row.availableAt ? (
                  <div className="mt-1 text-[10px] font-sans text-zinc-600">
                    Hold until {formatDate(row.availableAt)}
                  </div>
                ) : null}
              </td>
              <td className="px-4 py-4">
                <p className="font-medium text-zinc-200">{row.businessName}</p>
              </td>
              <td className="px-4 py-4 text-xs text-zinc-400">
                {row.kind === 'renewal' ? 'Renewal' : 'Subscription'}
              </td>
              <td className="px-4 py-4">
                <span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-semibold ${partnerStatusClass(row)}`}>
                  {partnerLedgerStatusLabel(row)}
                </span>
                {row.feeStatus === 'fee_pending' ? (
                  <p className="mt-1.5 text-[10px] text-zinc-500">Fee is being confirmed</p>
                ) : null}
              </td>
              <td className="whitespace-nowrap px-4 py-4 text-right font-mono text-xs text-zinc-300">
                {formatCents(row.grossCents, row.currencyCode)}
              </td>
              <td className="whitespace-nowrap px-4 py-4 text-right font-mono text-xs text-zinc-300">
                {formatMoney(row.eligibleCents, row.currencyCode)}
              </td>
              <td className="whitespace-nowrap px-4 py-4 text-right">
                <p className="font-mono text-xs font-semibold text-white">
                  {formatMoney(row.netCommissionCents, row.currencyCode)}
                </p>
                {row.reversedCents > 0 ? (
                  <p className="mt-1 text-[10px] text-rose-300/80">
                    −{formatCents(row.reversedCents, row.currencyCode)} reversed
                  </p>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StatementCard({ statement }: { statement: PartnerStatementSummary }) {
  const downloadHref = `/api/partner/earnings/export?period=${encodeURIComponent(statement.period)}`;
  return (
    <li className="flex flex-col gap-4 py-5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03]">
          <CalendarDays className="size-4 text-zinc-300" aria-hidden />
        </span>
        <div>
          <p className="font-medium text-zinc-100">{statement.periodLabel}</p>
          <p className="mt-1 text-[11px] text-zinc-500">
            {statement.count.toLocaleString('en-US')} commission{statement.count === 1 ? '' : 's'}
            {statement.feePendingCount > 0 ? ' · fee pending' : ''}
          </p>
          <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[11px]">
            <div className="flex gap-1.5">
              <dt className="text-zinc-600">Commission</dt>
              <dd className="font-mono font-medium text-zinc-300">
                {formatCents(statement.commissionCents, statement.currencyCode)}
              </dd>
            </div>
            <div className="flex gap-1.5">
              <dt className="text-zinc-600">Paid</dt>
              <dd className="font-mono font-medium text-zinc-300">
                {formatCents(statement.paidCents, statement.currencyCode)}
              </dd>
            </div>
          </dl>
        </div>
      </div>
      <div className="flex items-center gap-3 pl-12 sm:pl-0">
        <Link
          href={`/partner/earnings/statements/${statement.period}`}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] px-3.5 py-2 text-[11px] font-semibold text-zinc-300 transition-colors hover:border-white/25 hover:text-white"
        >
          <FileText className="size-3.5" aria-hidden />
          View
        </Link>
        <a
          href={downloadHref}
          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-500 transition-colors hover:text-white"
        >
          CSV
          <ArrowUpRight className="size-3.5" aria-hidden />
        </a>
      </div>
    </li>
  );
}

export function PartnerEarnings({ partner, data }: { partner: PartnerDoc; data: PartnerEarningsData }) {
  const { summary } = data;
  const visibleRows = data.rows.slice(0, 100);
  const hiddenCount = Math.max(0, data.rows.length - visibleRows.length);

  return (
    <div className="space-y-6">
      <header className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-gradient-to-br from-white/[0.06] via-white/[0.025] to-transparent p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-24 -top-24 size-64 rounded-full bg-emerald-400/[0.08] blur-3xl" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <Link
              href="/partner"
              className="inline-flex items-center gap-2 text-xs font-medium text-zinc-500 transition-colors hover:text-white"
            >
              <ArrowLeft className="size-3.5" aria-hidden />
              Back to dashboard
            </Link>
            <p className="mt-6 text-[10px] font-semibold uppercase tracking-[0.22em] text-emerald-300">
              Earnings
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-white sm:text-4xl">
              Earnings & statements
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-zinc-400">
              {partner.business_name} · your commission ledger, held balances, and monthly statements.
              Customer identities are never shown.
            </p>
          </div>
          <a
            href="/api/partner/earnings/export"
            className="inline-flex w-fit items-center gap-2 rounded-full bg-white px-4 py-2.5 text-[12px] font-semibold text-black transition-colors hover:bg-zinc-100"
          >
            Download CSV
            <ArrowUpRight className="size-3.5" aria-hidden />
          </a>
        </div>
      </header>

      {data.partial ? (
        <div className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.06] px-4 py-3 text-xs leading-relaxed text-amber-100">
          Some business names or statement payments could not load. Download the CSV for the
          complete ledger, or refresh in a moment.
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard
          label="Pending"
          value={formatCents(summary.pendingCents, summary.currencyCode)}
          hint={`Released after the ${PARTNER_HOLD_DAYS}-day hold.`}
          tone="amber"
        />
        <MetricCard
          label="Available now"
          value={formatCents(summary.availableCents, summary.currencyCode)}
          hint="Ready for a future payout request."
          tone="emerald"
        />
        <MetricCard
          label="Paid to date"
          value={formatCents(summary.paidCents, summary.currencyCode)}
          hint="Paid manually through Payoneer."
          tone="sky"
        />
        <MetricCard
          label="Reversed"
          value={formatCents(summary.reversedCents, summary.currencyCode)}
          hint="Refunds and chargebacks, cumulative."
          tone="rose"
        />
      </div>

      <section className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
              Ledger
            </p>
            <h2 className="mt-1.5 text-lg font-semibold tracking-[-0.02em] text-white">
              Commission transactions
            </h2>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-zinc-500 sm:text-right">
            <span>
              {data.rows.length.toLocaleString('en-US')} transaction{data.rows.length === 1 ? '' : 's'}
            </span>
            <span>
              Customer payments {formatCents(summary.customerPaymentsCents, summary.currencyCode)}
            </span>
          </div>
        </div>

        <div className="mt-5">
          <PartnerLedgerTable rows={visibleRows} />
        </div>
        {hiddenCount > 0 ? (
          <p className="mt-3 text-[11px] text-zinc-500">
            Showing the latest 100 of {data.rows.length.toLocaleString('en-US')} transactions.
            Use Download CSV for the full ledger.
          </p>
        ) : null}
      </section>

      <section className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
              Statements
            </p>
            <h2 className="mt-1.5 text-lg font-semibold tracking-[-0.02em] text-white">
              Monthly statements
            </h2>
            <p className="mt-2 max-w-lg text-[11px] leading-relaxed text-zinc-500">
              A statement closes after each UTC month. It uses net commission after refunds and
              does not expose Paddle fees or tax.
            </p>
          </div>
          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-violet-400/20 bg-violet-400/[0.08]">
            <Wallet className="size-4 text-violet-300" aria-hidden />
          </span>
        </div>

        {data.statements.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-white/[0.1] px-4 py-8 text-center">
            <p className="text-sm font-medium text-zinc-300">No closed statements yet</p>
            <p className="mx-auto mt-1.5 max-w-sm text-[11px] leading-relaxed text-zinc-500">
              Your first monthly statement appears after a commission month closes.
            </p>
          </div>
        ) : (
          <ul className="mt-5 divide-y divide-white/[0.06]">
            {data.statements.map((statement) => (
              <StatementCard key={statement.period} statement={statement} />
            ))}
          </ul>
        )}
      </section>

      <div className="flex items-start gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.02] px-5 py-4">
        <RotateCcw className="mt-0.5 size-4 shrink-0 text-zinc-500" aria-hidden />
        <p className="text-[11px] leading-relaxed text-zinc-500">
          <span className="font-medium text-zinc-300">Partner-safe accounting.</span> You see
          business-level payments and commission only. Paddle tax, Paddle fees, customer
          personal details, calls, recordings, and transcripts stay private. Payoneer fees are
          absorbed by NextCall.
        </p>
      </div>
    </div>
  );
}
