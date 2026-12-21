import Link from 'next/link';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  Clock3,
  Megaphone,
  MousePointerClick,
  ShieldCheck,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

import {
  PARTNER_ATTRIBUTION_WINDOW_DAYS,
  PARTNER_HOLD_DAYS,
} from '@/lib/partner/constants';
import {
  referralConversionPercent,
  type PartnerCommissionSummary,
  type PartnerDashboardActivity,
  type PartnerDashboardData,
  type PartnerPayoutSummary,
} from '@/lib/partner/dashboard';
import { formatCents } from '@/lib/partner/money';
import { payoutVerificationState } from '@/lib/partner/profile';
import {
  buildPartnerReferralLink,
  PARTNER_REFERRAL_FALLBACK_ORIGIN,
  partnerReferralPathFor,
} from '@/lib/partner/referral';
import type { PartnerDoc } from '@/lib/partner/types';
import { CopyPartnerCode } from './CopyPartnerCode';

type Tone = 'emerald' | 'sky' | 'amber' | 'violet';

const TONES: Record<Tone, { iconBox: string; icon: string }> = {
  emerald: {
    iconBox: 'border-emerald-400/20 bg-emerald-400/[0.08]',
    icon: 'text-emerald-300',
  },
  sky: { iconBox: 'border-sky-400/20 bg-sky-400/[0.08]', icon: 'text-sky-300' },
  amber: { iconBox: 'border-amber-400/20 bg-amber-400/[0.08]', icon: 'text-amber-300' },
  violet: { iconBox: 'border-violet-400/20 bg-violet-400/[0.08]', icon: 'text-violet-300' },
};

function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(date);
}

function formatCount(value: number | null): string {
  return value === null ? '—' : value.toLocaleString('en-US');
}

function formatMoney(cents: number | null, currencyCode = 'USD'): string {
  if (cents === null) return '—';
  return formatCents(cents, currencyCode);
}

function referralLinkFor(code: string): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    try {
      return buildPartnerReferralLink(configured, code);
    } catch {
      // A malformed deploy URL must not break the partner dashboard.
    }
  }
  return new URL(
    partnerReferralPathFor(code),
    PARTNER_REFERRAL_FALLBACK_ORIGIN
  ).toString();
}

function commissionStatusLabel(item: PartnerDashboardActivity): string {
  if (item.status === 'pending' && item.commissionCents === null) return 'Fee pending';
  if (item.status === 'available') return 'Available';
  if (item.status === 'reversed') return 'Reversed';
  return 'Pending';
}

function commissionStatusClass(item: PartnerDashboardActivity): string {
  if (item.status === 'available') return 'border-emerald-400/20 bg-emerald-400/[0.08] text-emerald-200';
  if (item.status === 'reversed') return 'border-rose-400/20 bg-rose-400/[0.08] text-rose-200';
  return 'border-amber-400/20 bg-amber-400/[0.08] text-amber-200';
}

function payoutStatusLabel(status: string): string {
  if (status === 'requested') return 'Requested';
  if (status === 'approved') return 'Approved';
  if (status === 'processing') return 'Processing';
  return status.replace(/_/g, ' ');
}

function MetricCard({
  label,
  value,
  hint,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  hint: React.ReactNode;
  icon: LucideIcon;
  tone: Tone;
}) {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-zinc-400">{label}</p>
        <span className={`inline-flex size-9 items-center justify-center rounded-xl border ${TONES[tone].iconBox}`}>
          <Icon className={`size-4 ${TONES[tone].icon}`} aria-hidden />
        </span>
      </div>
      <p className="mt-4 font-mono text-[26px] font-semibold tracking-[-0.04em] text-white">{value}</p>
      <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500">{hint}</p>
    </div>
  );
}

function PayoutRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className="text-right font-mono text-xs font-medium text-zinc-200">{value}</dd>
    </div>
  );
}

function CommissionRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-white/[0.06] py-3 first:pt-0 last:border-0 last:pb-0">
      <dt className="text-sm text-zinc-400">{label}</dt>
      <dd className="font-mono text-sm font-semibold text-white">{value}</dd>
    </div>
  );
}

function ActivityRow({
  item,
  currency,
}: {
  item: PartnerDashboardActivity;
  currency: string;
}) {
  return (
    <li className="flex items-start justify-between gap-3 py-3.5 first:pt-0 last:pb-0">
      <div className="flex min-w-0 items-start gap-3">
        <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.035] text-zinc-400">
          <CalendarDays className="size-3.5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-white">{item.businessName}</p>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            {item.kind === 'renewal' ? 'Renewal' : 'New subscription'} · {formatDate(item.earnedAt)}
          </p>
        </div>
      </div>
      <div className="shrink-0 text-right">
        {item.commissionCents === null ? (
          <p className="text-xs font-medium text-amber-200">Fee pending</p>
        ) : (
          <p className="font-mono text-sm font-semibold text-white">
            {formatMoney(item.commissionCents, currency)}
          </p>
        )}
        <span
          className={`mt-1 inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${commissionStatusClass(item)}`}
        >
          {commissionStatusLabel(item)}
        </span>
      </div>
    </li>
  );
}

function EarningsSummary({
  commissions,
  payouts,
}: {
  commissions: PartnerCommissionSummary | null;
  payouts: PartnerPayoutSummary | null;
}) {
  const currency = commissions?.currencyCode ?? 'USD';
  const payoutCurrency = payouts?.currencyCode ?? 'USD';
  const reversedCents = commissions?.reversedCents ?? 0;
  return (
    <section className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
            Earnings
          </p>
          <h2 className="mt-1.5 text-lg font-semibold tracking-[-0.02em] text-white">
            Commission overview
          </h2>
        </div>
        <span className="inline-flex size-9 items-center justify-center rounded-xl border border-emerald-400/20 bg-emerald-400/[0.08]">
          <Wallet className="size-4 text-emerald-300" aria-hidden />
        </span>
      </div>
      <dl className="mt-4">
        <CommissionRow label="Pending" value={formatMoney(commissions?.pendingCents ?? null, currency)} />
        <CommissionRow
          label="Available"
          value={formatMoney(commissions?.availableCents ?? null, currency)}
        />
        <CommissionRow
          label="Paid out"
          value={formatMoney(payouts?.paidCents ?? null, payoutCurrency)}
        />
        {reversedCents > 0 ? (
          <CommissionRow label="Reversed" value={formatMoney(reversedCents, currency)} />
        ) : null}
      </dl>
      <p className="mt-4 border-t border-white/[0.06] pt-4 text-[11px] leading-relaxed text-zinc-500">
        Commission is based on eligible revenue after refunds. Tax and processing fees are not
        shown in this view.
      </p>
      <Link
        href="/partner/earnings"
        className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium text-zinc-300 transition-colors hover:text-white"
      >
        Earnings & statements
        <ArrowRight className="size-3.5" aria-hidden />
      </Link>
    </section>
  );
}

export function PartnerDashboard({
  partner,
  data,
  payoutsEnabled,
}: {
  partner: PartnerDoc;
  data: PartnerDashboardData;
  payoutsEnabled: boolean;
}) {
  const commissionCurrency = data.commissions?.currencyCode ?? 'USD';
  const payoutCurrency = data.payouts?.currencyCode ?? 'USD';
  const conversion = referralConversionPercent(data.referrals.total, data.clicks.total);
  const verification = payoutVerificationState(partner.payout_method_verified_at);
  const openPayout = data.payouts?.openPayout ?? null;
  const availableCents = data.commissions?.availableCents ?? null;
  const payableCents = data.payoutBalance?.payableCents ?? null;
  const reservedCents = data.payoutBalance?.reservedCents ?? 0;
  const negativeCarryCents = data.payoutBalance?.negativeCarryCents ?? 0;
  const minPayoutCents = partner.min_payout_cents;
  const referralLink = referralLinkFor(partner.code);

  let payoutHeadline: string;
  let payoutAmount: string;
  let payoutDetail: string;

  if (!payoutsEnabled) {
    payoutHeadline = 'Payout requests are temporarily unavailable';
    payoutAmount = formatMoney(availableCents, commissionCurrency);
    payoutDetail =
      'Your balance stays visible here. Payout requests will be available again once payouts resume.';
  } else if (openPayout) {
    payoutHeadline = `${payoutStatusLabel(openPayout.status)} payout`;
    payoutAmount = formatMoney(openPayout.amountCents, payoutCurrency);
    payoutDetail = `Requested ${formatDate(openPayout.requestedAt)}. Payouts are reviewed before payment.`;
  } else {
    payoutHeadline = 'Payable now';
    payoutAmount = formatMoney(payableCents, commissionCurrency);
    payoutDetail =
      negativeCarryCents > 0
        ? `Future commission offsets a ${formatMoney(negativeCarryCents, commissionCurrency)} reversal before it becomes payable.`
        : payableCents !== null && payableCents < minPayoutCents
          ? `Below the ${formatMoney(minPayoutCents, commissionCurrency)} minimum payout.`
          : `Minimum ${formatMoney(minPayoutCents, commissionCurrency)} · paid manually through Payoneer.`;
  }

  return (
    <div className="space-y-6">
      <header className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-gradient-to-br from-white/[0.06] via-white/[0.025] to-transparent p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-24 -top-24 size-64 rounded-full bg-emerald-400/[0.08] blur-3xl" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-emerald-300">
              Partner dashboard
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-white sm:text-4xl">
              {partner.business_name}
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-zinc-400">
              A clear view of your referral activity, clicks, and commission earnings. Customer
              identities stay private.
            </p>
          </div>
          <span className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/[0.08] px-3 py-1.5 text-[11px] font-semibold text-emerald-200">
            <BadgeCheck className="size-3.5" aria-hidden />
            Approved partner
          </span>
        </div>
      </header>

      {data.partial ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-amber-400/20 bg-amber-400/[0.06] px-4 py-3 text-xs leading-relaxed text-amber-100"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-300" aria-hidden />
          <p>
            Some dashboard figures could not load. Your partner profile is unaffected. Refresh in a
            moment to try again.
          </p>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard
          label="Link clicks"
          value={formatCount(data.clicks.total)}
          hint={`${formatCount(data.clicks.last30Days)} in the last 30 days`}
          icon={MousePointerClick}
          tone="sky"
        />
        <MetricCard
          label="Referred businesses"
          value={formatCount(data.referrals.total)}
          hint={`${formatCount(data.referrals.active)} active`}
          icon={Users}
          tone="violet"
        />
        <MetricCard
          label="Pending earnings"
          value={formatMoney(data.commissions?.pendingCents ?? null, commissionCurrency)}
          hint={`Released after the ${PARTNER_HOLD_DAYS}-day hold.`}
          icon={Clock3}
          tone="amber"
        />
        <MetricCard
          label="Available earnings"
          value={formatMoney(availableCents, commissionCurrency)}
          hint={`${formatMoney(minPayoutCents, commissionCurrency)} minimum payout.`}
          icon={Wallet}
          tone="emerald"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-6 lg:col-span-2">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
                Referral summary
              </p>
              <h2 className="mt-1.5 text-lg font-semibold tracking-[-0.02em] text-white">
                Your partner code
              </h2>
            </div>
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-[10px] font-medium text-zinc-400">
              <Users className="size-3" aria-hidden />
              Partner referral
            </span>
          </div>

          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1 rounded-2xl border border-white/[0.08] bg-black/20 px-5 py-4">
              <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-zinc-500">
                Referral link
              </p>
              <p className="mt-1 break-all font-mono text-[13px] font-medium leading-relaxed text-white">
                {referralLink}
              </p>
              <p className="mt-2 text-[10px] text-zinc-500">
                Partner code <span className="font-mono tracking-[0.12em] text-zinc-300">{partner.code}</span>
              </p>
            </div>
            <CopyPartnerCode code={partner.code} value={referralLink} label="Copy link" />
          </div>

          <dl className="mt-5 grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-3">
              <dt className="text-[10px] text-zinc-500">Clicks</dt>
              <dd className="mt-1 font-mono text-sm font-semibold text-white">
                {formatCount(data.clicks.total)}
              </dd>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-3">
              <dt className="text-[10px] text-zinc-500">Referred</dt>
              <dd className="mt-1 font-mono text-sm font-semibold text-white">
                {formatCount(data.referrals.total)}
              </dd>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-3">
              <dt className="text-[10px] text-zinc-500">Signup rate</dt>
              <dd className="mt-1 font-mono text-sm font-semibold text-white">
                {conversion === null ? '—' : `${conversion}%`}
              </dd>
            </div>
          </dl>

          <p className="mt-5 text-[11px] leading-relaxed text-zinc-500">
            Share your referral link with new businesses. The first click starts a{' '}
            {PARTNER_ATTRIBUTION_WINDOW_DAYS}-day first-touch window, and later clicks do not replace it. Always disclose that you may
            earn a commission when you share the link.
          </p>
        </section>

        <section className="flex flex-col rounded-2xl border border-white/[0.08] bg-white/[0.025] p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
                Next payout
              </p>
              <h2 className="mt-1.5 text-lg font-semibold tracking-[-0.02em] text-white">
                {payoutHeadline}
              </h2>
            </div>
            <span className="inline-flex size-9 items-center justify-center rounded-xl border border-sky-400/20 bg-sky-400/[0.08]">
              <Wallet className="size-4 text-sky-300" aria-hidden />
            </span>
          </div>
          <p className="mt-5 font-mono text-2xl font-semibold tracking-[-0.03em] text-white">
            {payoutAmount}
          </p>
          <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">{payoutDetail}</p>

          <dl className="mt-5 border-t border-white/[0.06] pt-3">
            {reservedCents > 0 ? (
              <PayoutRow label="Reserved" value={formatMoney(reservedCents, commissionCurrency)} />
            ) : null}
            <PayoutRow
              label="Paid to date"
              value={formatMoney(data.payouts?.paidCents ?? null, payoutCurrency)}
            />
            <PayoutRow label="Last paid" value={formatDate(data.payouts?.lastPaidAt)} />
            <PayoutRow label="Schedule" value="Monthly · Payoneer" />
          </dl>

          <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
            <span
              className={`inline-flex items-center gap-1.5 text-[10px] font-medium ${
                verification === 'verified' ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              <span
                className={`size-1.5 rounded-full ${
                  verification === 'verified' ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              {verification === 'verified' ? 'Payout method verified' : 'Verification pending'}
            </span>
            <div className="flex items-center gap-4">
              <Link
                href="/partner/payouts"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-300 transition-colors hover:text-white"
              >
                Payouts
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
              <Link
                href="/partner/settings"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 transition-colors hover:text-white"
              >
                Settings
              </Link>
            </div>
          </div>
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <EarningsSummary commissions={data.commissions} payouts={data.payouts} />

        <section className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
                Recent activity
              </p>
              <h2 className="mt-1.5 text-lg font-semibold tracking-[-0.02em] text-white">
                Latest commissions
              </h2>
            </div>
            <span className="inline-flex size-9 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03]">
              <Activity className="size-4 text-zinc-300" aria-hidden />
            </span>
          </div>

          {!data.recentActivityAvailable ? (
            <p className="mt-5 rounded-xl border border-amber-400/15 bg-amber-400/[0.04] px-3 py-3 text-xs text-amber-100">
              Activity could not load. Refresh in a moment to try again.
            </p>
          ) : data.recentActivity.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-white/[0.1] px-4 py-8 text-center">
              <p className="text-sm font-medium text-zinc-300">No activity yet</p>
              <p className="mx-auto mt-1.5 max-w-xs text-[11px] leading-relaxed text-zinc-500">
                When a referred business makes a qualifying payment, the commission appears here.
              </p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-white/[0.06]">
              {data.recentActivity.map((item) => (
                <ActivityRow key={item.commissionId} item={item} currency={commissionCurrency} />
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="mt-6 flex flex-col gap-4 rounded-2xl border border-[#ff4b00]/15 bg-[#ff4b00]/[0.035] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-[#ff4b00]/20 bg-[#ff4b00]/[0.08]">
            <Megaphone className="size-4 text-[#ff9a66]" aria-hidden />
          </span>
          <div>
            <p className="text-sm font-medium text-white">Ready to make the intro?</p>
            <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">
              Use the approved visuals, captions, and disclosure in the partner asset kit.
            </p>
          </div>
        </div>
        <Link
          href="/partner/assets"
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-xs font-semibold text-black transition-colors hover:bg-zinc-100"
        >
          Open asset kit
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>

      <div className="mt-4 flex items-start gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.02] px-5 py-4">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-300" aria-hidden />
        <p className="text-[11px] leading-relaxed text-zinc-500">
          <span className="font-medium text-zinc-300">Business-level reporting only.</span> Customer
          names, emails, phone numbers, calls, recordings, and transcripts are never shown in your
          partner dashboard.
        </p>
      </div>
    </div>
  );
}
