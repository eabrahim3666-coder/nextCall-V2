import Link from 'next/link';
import { ArrowLeft, AlertCircle, Download, FileText } from 'lucide-react';

import { PARTNER_BASE_RATE_BPS } from '@/lib/partner/constants';
import { formatCents } from '@/lib/partner/money';
import type { PartnerLedgerRow, PartnerStatementSummary } from '@/lib/partner/earnings';
import type { PartnerDoc } from '@/lib/partner/types';
import { PartnerLedgerTable } from './PartnerEarnings';

function Metric({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3">
      <p className="text-[10px] text-zinc-500">{label}</p>
      <p className="mt-1.5 font-mono text-sm font-semibold text-white">{value}</p>
      <p className="mt-1 text-[10px] text-zinc-600">{hint}</p>
    </div>
  );
}

export function PartnerStatement({
  partner,
  statement,
  rows,
}: {
  partner: PartnerDoc;
  statement: PartnerStatementSummary;
  rows: readonly PartnerLedgerRow[];
}) {
  const downloadHref = `/api/partner/earnings/export?period=${encodeURIComponent(statement.period)}`;
  const eligibleValue =
    statement.feePendingCount > 0
      ? 'Pending'
      : formatCents(statement.eligibleCents, statement.currencyCode);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link
        href="/partner/earnings"
        className="inline-flex items-center gap-2 text-xs font-medium text-zinc-500 transition-colors hover:text-white"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        Back to earnings
      </Link>

      <header className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-gradient-to-br from-white/[0.06] via-white/[0.025] to-transparent p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-24 -top-24 size-64 rounded-full bg-violet-400/[0.06] blur-3xl" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-emerald-300">
              Monthly statement
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-white sm:text-4xl">
              {statement.periodLabel}
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-zinc-400">
              {partner.business_name} · closed UTC month · net of refunds and chargebacks.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-[10px] font-medium text-zinc-400">
                <FileText className="size-3" aria-hidden />
                {statement.count.toLocaleString('en-US')} transaction{statement.count === 1 ? '' : 's'}
              </span>
              {statement.feePendingCount > 0 ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/20 bg-amber-400/[0.08] px-3 py-1.5 text-[10px] font-semibold text-amber-200">
                  <AlertCircle className="size-3" aria-hidden />
                  Fee pending
                </span>
              ) : null}
            </div>
          </div>
          <a
            href={downloadHref}
            className="inline-flex w-fit items-center gap-2 rounded-full bg-white px-4 py-2.5 text-[12px] font-semibold text-black transition-colors hover:bg-zinc-100"
          >
            <Download className="size-3.5" aria-hidden />
            Download CSV
          </a>
        </div>
      </header>

      <section className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-6">
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Metric
            label="Customer payments"
            value={formatCents(statement.grossCents, statement.currencyCode)}
            hint="Finalized Paddle total"
          />
          <Metric
            label="Eligible revenue"
            value={eligibleValue}
            hint="After tax and Paddle fee"
          />
          <Metric
            label="Commission"
            value={formatCents(statement.commissionCents, statement.currencyCode)}
            hint={`${PARTNER_BASE_RATE_BPS / 100}% base rate`}
          />
          <Metric
            label="Paid"
            value={formatCents(statement.paidCents, statement.currencyCode)}
            hint="Settled through Payoneer"
          />
        </dl>
        {statement.reversedCents > 0 ? (
          <p className="mt-4 rounded-xl border border-rose-400/15 bg-rose-400/[0.04] px-3 py-2.5 text-[11px] leading-relaxed text-rose-100/80">
            This statement includes {formatCents(statement.reversedCents, statement.currencyCode)} of
            refunded or charged-back commission. The commission figure above is net.
          </p>
        ) : null}
      </section>

      <section className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-6">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
          Transactions
        </p>
        <h2 className="mt-1.5 text-lg font-semibold tracking-[-0.02em] text-white">
          Statement lines
        </h2>
        <div className="mt-5">
          <PartnerLedgerTable rows={rows} />
        </div>
      </section>

      <p className="text-[11px] leading-relaxed text-zinc-600">
        This statement is generated from immutable commission snapshots and refund records.
        Paddle tax, Paddle fees, customer personal details, calls, recordings, and transcripts
        are never included. Payoneer fees are absorbed by NextCall.
      </p>
    </div>
  );
}
