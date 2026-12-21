import Link from 'next/link';
import { redirect } from 'next/navigation';
import { auth } from '@clerk/nextjs/server';
import { AlertCircle, ArrowLeft, ArrowRight, Clock3, Mail, Settings, Wallet } from 'lucide-react';

import {
  PARTNER_HOLD_DAYS,
  PARTNER_MIN_PAYOUT_CENTS,
} from '@/lib/partner/constants';
import { isPartnerPayoutsEnabled, isPartnerProgramEnabled } from '@/lib/partner/flags';
import { formatCents } from '@/lib/partner/money';
import { getPartnerPayoutPageData } from '@/lib/partner/payout-store';
import { partnerPayoutStatusLabel } from '@/lib/partner/payouts';
import { partnerCanEarnCommissions, partnerPayoutBlock, partnerPayoutBlockNotice } from '@/lib/partner/risk';
import { payoutVerificationState } from '@/lib/partner/profile';
import { getPartnerByClerkUserId } from '@/lib/partner/store';
import type { PartnerDoc, PayoutStatus } from '@/lib/partner/types';
import { PayoutRequestForm } from './_components/PayoutRequestForm';

export const dynamic = 'force-dynamic';

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-5xl">{children}</div>;
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(date);
}

function statusClass(status: PayoutStatus): string {
  if (status === 'paid') return 'border-emerald-400/20 bg-emerald-400/[0.08] text-emerald-200';
  if (status === 'rejected' || status === 'failed') {
    return 'border-rose-400/20 bg-rose-400/[0.08] text-rose-200';
  }
  if (status === 'processing') return 'border-sky-400/20 bg-sky-400/[0.08] text-sky-200';
  return 'border-amber-400/20 bg-amber-400/[0.08] text-amber-200';
}

function Paused() {
  return (
    <Shell>
      <div className="rounded-3xl border border-white/[0.08] bg-white/[0.02] p-6 sm:p-10">
        <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/25 bg-amber-400/[0.08] px-3 py-1.5 text-[11px] font-semibold text-amber-200">
          <Clock3 className="size-3.5" aria-hidden />
          Payouts paused
        </span>
        <h1 className="mt-5 text-3xl font-semibold tracking-[-0.04em] text-white sm:text-4xl">
          Payout requests are temporarily unavailable.
        </h1>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-zinc-400">
          Payout requests are available while the payout workflow is active. Your commission ledger
          and statements stay available.
        </p>
        <Link
          href="/partner/earnings"
          className="mt-7 inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-black transition-colors hover:bg-zinc-100"
        >
          View earnings
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </Shell>
  );
}

function Unavailable() {
  return (
    <Shell>
      <div className="rounded-3xl border border-rose-400/20 bg-rose-400/[0.05] p-6 sm:p-10">
        <AlertCircle className="size-6 text-rose-300" aria-hidden />
        <h1 className="mt-4 text-2xl font-semibold text-white sm:text-3xl">
          We could not load your payouts.
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-zinc-400">
          This is usually temporary. Try again in a moment. If it keeps happening, contact
          support and include your sign-in email.
        </p>
        <a
          href="mailto:support@getnextcall.com"
          className="mt-6 inline-flex items-center gap-2 rounded-full border border-white/[0.14] px-5 py-3 text-sm font-medium text-zinc-300 transition-colors hover:border-white/30 hover:text-white"
        >
          <Mail className="size-4" aria-hidden />
          support@getnextcall.com
        </a>
      </div>
    </Shell>
  );
}

function Metric({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 sm:p-5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">{label}</p>
      <p className="mt-3 font-mono text-xl font-semibold tracking-[-0.03em] text-white sm:text-2xl">{value}</p>
      <p className="mt-1.5 text-[10px] leading-relaxed text-zinc-500">{hint}</p>
    </div>
  );
}

export default async function PartnerPayoutsPage() {
  const { userId } = await auth();
  if (!userId) {
    redirect(`/sign-in?redirect_url=${encodeURIComponent('/partner/payouts')}`);
  }
  if (!isPartnerProgramEnabled() || !isPartnerPayoutsEnabled()) return <Paused />;

  let partner: PartnerDoc | null = null;
  try {
    partner = await getPartnerByClerkUserId(userId);
  } catch (error) {
    console.error('Partner payout partner lookup failed:', error);
    return <Unavailable />;
  }
  // A partner who left still withdraws what they already earned.
  if (!partner || !partnerCanEarnCommissions(partner)) redirect('/partner');

  let data;
  try {
    data = await getPartnerPayoutPageData(partner);
  } catch (error) {
    console.error('Partner payout page load failed:', error);
    return <Unavailable />;
  }

  const { balance, openPayout, rows } = data;
  const verified = payoutVerificationState(partner.payout_method_verified_at) === 'verified';
  const hasEmail = Boolean(partner.payout_email?.trim());
  const block = partnerPayoutBlock(partner);
  const blockNotice = partnerPayoutBlockNotice(block);
  const canRequest =
    !block &&
    !openPayout &&
    !data.partial &&
    data.payoutItemsAvailable &&
    verified &&
    hasEmail &&
    balance.payableCents >= (partner.min_payout_cents ?? PARTNER_MIN_PAYOUT_CENTS);

  return (
    <Shell>
      <div className="space-y-6">
        <header className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-gradient-to-br from-white/[0.06] via-white/[0.025] to-transparent p-6 sm:p-8">
          <div className="pointer-events-none absolute -right-24 -top-24 size-64 rounded-full bg-emerald-400/[0.08] blur-3xl" />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <Link href="/partner" className="inline-flex items-center gap-2 text-xs font-medium text-zinc-500 transition-colors hover:text-white">
                <ArrowLeft className="size-3.5" aria-hidden />
                Back to dashboard
              </Link>
              <p className="mt-6 text-[10px] font-semibold uppercase tracking-[0.22em] text-emerald-300">Payouts</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-white sm:text-4xl">
                Payout requests
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-zinc-400">
                Request a Payoneer payout from available commission. The partner team reviews
                every request manually.
              </p>
            </div>
            <Link
              href="/partner/settings"
              className="inline-flex w-fit items-center gap-2 rounded-full border border-white/[0.14] px-4 py-2.5 text-[12px] font-medium text-zinc-300 transition-colors hover:border-white/30 hover:text-white"
            >
              <Settings className="size-3.5" aria-hidden />
              Payout settings
            </Link>
          </div>
        </header>

        {data.partial ? (
          <div className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.06] px-4 py-3 text-xs leading-relaxed text-amber-100">
            Payout balances could not be fully verified, so new requests are paused. Refresh in
            a moment or contact support if this continues.
          </div>
        ) : null}

        {blockNotice ? (
          <div className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.06] px-4 py-3 text-xs leading-relaxed text-amber-100">
            {blockNotice}
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Metric label="Pending" value={formatCents(balance.pendingCents, balance.currencyCode)} hint={`Released after the ${PARTNER_HOLD_DAYS}-day hold.`} />
          <Metric label="Payable now" value={formatCents(balance.payableCents, balance.currencyCode)} hint="Available after reservations." />
          <Metric label="Reserved" value={formatCents(balance.reservedCents, balance.currencyCode)} hint="Held by an open request." />
          <Metric label="Paid to date" value={formatCents(balance.paidCents, balance.currencyCode)} hint="Sent through Payoneer." />
        </div>

        {balance.negativeCarryCents > 0 ? (
          <div className="rounded-2xl border border-rose-400/20 bg-rose-400/[0.05] px-4 py-3 text-xs leading-relaxed text-rose-100">
            <span className="font-semibold">Negative adjustment {formatCents(balance.negativeCarryCents, balance.currencyCode)}.</span>{' '}
            A paid commission was reversed. Future commission offsets this before it becomes
            payable, and new requests stay paused until the balance is positive.
          </div>
        ) : null}

        {openPayout ? (
          <section className="rounded-3xl border border-white/[0.08] bg-white/[0.025] p-6 sm:p-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500">Open request</p>
                <h2 className="mt-1.5 text-lg font-semibold text-white">{openPayout.reference}</h2>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                  {formatCents(openPayout.amountCents, openPayout.currencyCode)} to{' '}
                  {openPayout.destinationMasked}. Requested {formatDate(openPayout.requestedAt)}.
                </p>
              </div>
              <span className={`inline-flex w-fit rounded-full border px-3 py-1.5 text-[10px] font-semibold ${statusClass(openPayout.status)}`}>
                {partnerPayoutStatusLabel(openPayout.status)}
              </span>
            </div>
            <p className="mt-4 text-[11px] leading-relaxed text-zinc-500">
              Only one payout can be open at a time. The allocated commissions stay reserved
              until the request is paid, rejected, or marked failed.
            </p>
          </section>
        ) : null}

        {!openPayout && !verified ? (
          <div className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.06] px-4 py-3 text-xs leading-relaxed text-amber-100">
            Your Payoneer email is not verified yet. <Link href="/partner/settings" className="font-semibold underline underline-offset-2">Add or update it</Link>, then wait for the partner team to verify it before requesting a payout.
          </div>
        ) : null}

        {!openPayout && verified && !hasEmail ? (
          <div className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.06] px-4 py-3 text-xs leading-relaxed text-amber-100">
            Add the email connected to your Payoneer account in <Link href="/partner/settings" className="font-semibold underline underline-offset-2">payout settings</Link> before requesting a payout.
          </div>
        ) : null}

        {!openPayout && verified && hasEmail && balance.payableCents < (partner.min_payout_cents ?? PARTNER_MIN_PAYOUT_CENTS) ? (
          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] px-4 py-3 text-xs leading-relaxed text-zinc-500">
            Your payable balance is below the {formatCents(partner.min_payout_cents ?? PARTNER_MIN_PAYOUT_CENTS, balance.currencyCode)} minimum. It carries forward until the next available commission.
          </div>
        ) : null}

        {canRequest ? (
          <PayoutRequestForm
            payableCents={balance.payableCents}
            currencyCode={balance.currencyCode}
            minPayoutCents={partner.min_payout_cents ?? PARTNER_MIN_PAYOUT_CENTS}
          />
        ) : null}

        <section className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500">History</p>
              <h2 className="mt-1.5 text-lg font-semibold text-white">Payout requests</h2>
            </div>
            <span className="text-[10px] text-zinc-500">{rows.length.toLocaleString('en-US')} request{rows.length === 1 ? '' : 's'}</span>
          </div>

          {rows.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-white/[0.1] px-4 py-8 text-center">
              <p className="text-sm font-medium text-zinc-300">No payout requests yet</p>
              <p className="mx-auto mt-1.5 max-w-sm text-[11px] leading-relaxed text-zinc-500">
                Request a payout once your verified Payoneer email and payable balance meet the minimum.
              </p>
            </div>
          ) : (
            <div className="mt-5 overflow-x-auto rounded-xl border border-white/[0.07]">
              <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-white/[0.07] bg-white/[0.02] text-[10px] uppercase tracking-[0.12em] text-zinc-500">
                    <th scope="col" className="px-4 py-3 font-semibold">Request</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Requested</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Destination</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                    <th scope="col" className="px-4 py-3 text-right font-semibold">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {rows.map((row) => (
                    <tr key={row.payoutId} className="align-top transition-colors hover:bg-white/[0.015]">
                      <td className="whitespace-nowrap px-4 py-4 font-mono text-[11px] text-zinc-300">{row.reference}</td>
                      <td className="whitespace-nowrap px-4 py-4 font-mono text-[11px] text-zinc-400">{formatDate(row.requestedAt)}</td>
                      <td className="whitespace-nowrap px-4 py-4 font-mono text-[11px] text-zinc-400">{row.destinationMasked}</td>
                      <td className="px-4 py-4">
                        <span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-semibold ${statusClass(row.status)}`}>{partnerPayoutStatusLabel(row.status)}</span>
                        {row.paidAt ? <p className="mt-1.5 text-[10px] text-zinc-500">Paid {formatDate(row.paidAt)}</p> : null}
                        {row.rejectedAt ? <p className="mt-1.5 text-[10px] text-zinc-500">Rejected {formatDate(row.rejectedAt)}</p> : null}
                        {row.failedAt ? <p className="mt-1.5 text-[10px] text-zinc-500">Failed {formatDate(row.failedAt)}</p> : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-right font-mono text-xs font-semibold text-white">{formatCents(row.amountCents, row.currencyCode)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div className="flex items-start gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.02] px-5 py-4">
          <Wallet className="mt-0.5 size-4 shrink-0 text-zinc-500" aria-hidden />
          <p className="text-[11px] leading-relaxed text-zinc-500">
            Payouts are sent manually through Payoneer, usually after the monthly close. Payoneer
            fees are absorbed by NextCall. We never ask for your bank, card, or Payoneer password.
          </p>
        </div>
      </div>
    </Shell>
  );
}
