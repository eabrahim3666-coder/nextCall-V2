import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowUpRight, Banknote, Clock3, Mail, Percent, ShieldCheck } from 'lucide-react';
import { requireAdmin } from '@/lib/admin-auth';
import { getAdminPartnerDetail } from '@/lib/partner/admin-partners';
import { formatAdminRatePercent } from '@/lib/partner/admin-ops';
import { formatCents } from '@/lib/partner/money';
import { payoutVerificationState } from '@/lib/partner/profile';
import { partnerPayoutStatusLabel } from '@/lib/partner/payouts';
import type { PartnerStatus } from '@/lib/partner/constants';
import type { CommissionStatus, PayoutStatus, TaxFormStatus } from '@/lib/partner/types';
import { PartnerRiskPanel } from './_components/PartnerRiskPanel';
import { TaxReminderPanel } from './_components/TaxReminderPanel';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ id: string }> };

const STATUS_BADGES: Record<PartnerStatus, string> = {
  pending: 'border-amber-500/20 bg-amber-500/10 text-amber-300',
  approved: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300',
  rejected: 'border-rose-500/20 bg-rose-500/10 text-rose-300',
  suspended: 'border-zinc-500/20 bg-zinc-500/10 text-zinc-300',
  left: 'border-sky-500/20 bg-sky-500/10 text-sky-300',
};

const COMMISSION_BADGES: Record<CommissionStatus, string> = {
  pending: 'border-amber-500/20 bg-amber-500/10 text-amber-300',
  available: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300',
  reversed: 'border-rose-500/20 bg-rose-500/10 text-rose-300',
};

const PAYOUT_BADGES: Record<PayoutStatus, string> = {
  requested: 'border-amber-500/20 bg-amber-500/10 text-amber-300',
  approved: 'border-indigo-500/20 bg-indigo-500/10 text-indigo-300',
  processing: 'border-sky-500/20 bg-sky-500/10 text-sky-300',
  paid: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300',
  rejected: 'border-rose-500/20 bg-rose-500/10 text-rose-300',
  failed: 'border-rose-500/20 bg-rose-500/10 text-rose-300',
};

const TAX_LABELS: Record<TaxFormStatus, string> = {
  missing: 'Missing',
  submitted: 'Submitted',
  verified: 'Verified',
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

function money(cents: number, currencyCode: string): string {
  return formatCents(cents, currencyCode);
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[140px_1fr] gap-3 py-2.5 border-b border-white/[0.04] last:border-b-0">
      <div className="text-[10px] uppercase tracking-wider text-neutral-500">{label}</div>
      <div className="text-xs text-neutral-300 break-words">{value || '—'}</div>
    </div>
  );
}

export default async function AdminPartnerDetailPage({ params }: Params) {
  await requireAdmin();
  const { id } = await params;

  let data: Awaited<ReturnType<typeof getAdminPartnerDetail>> = null;
  let loadError = false;
  try {
    data = await getAdminPartnerDetail(id);
  } catch (error) {
    console.error('Admin partner detail load failed:', error);
    loadError = true;
  }

  if (!loadError && !data) notFound();

  if (loadError || !data) {
    return (
      <div className="max-w-3xl mx-auto space-y-4">
        <Link href="/admin/partners" className="text-xs text-neutral-400 hover:text-white transition-colors">
          ← Partners
        </Link>
        <div className="rounded-2xl border border-rose-500/20 bg-rose-500/[0.06] p-6">
          <h1 className="text-lg font-bold text-white">Partner unavailable</h1>
          <p className="mt-2 text-xs leading-relaxed text-neutral-400">
            This partner could not be loaded. The database is unavailable; retry before
            making a decision. No values on this page are current.
          </p>
        </div>
      </div>
    );
  }

  const { partner, row, commissions, payouts } = data;
  const verification = payoutVerificationState(partner.payout_method_verified_at);
  const payoutBadge = !partner.payout_email
    ? { label: 'Missing', className: 'border-rose-500/20 bg-rose-500/10 text-rose-300' }
    : verification === 'verified'
      ? { label: 'Verified', className: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300' }
      : { label: 'Verification pending', className: 'border-amber-500/20 bg-amber-500/10 text-amber-300' };

  const commissionHref = `/admin/partners/commissions?partner=${encodeURIComponent(row.partnerId)}`;

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <Link href="/admin/partners" className="text-xs text-neutral-400 hover:text-white transition-colors">
            ← Partners
          </Link>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <h1 className="truncate text-xl font-bold text-white">{partner.business_name}</h1>
            <span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-medium ${STATUS_BADGES[partner.status]}`}>
              {partner.status}
            </span>
          </div>
          <p className="mt-1 break-all text-xs text-neutral-500">{partner.email}</p>
          <p className="mt-1 font-mono text-[10px] tracking-[0.08em] text-indigo-300/80">{partner.code}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={commissionHref}
            className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-neutral-300 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            Commissions
          </Link>
          <Link
            href="/admin/partners/payouts"
            className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-neutral-300 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            Payout queue
          </Link>
          <Link
            href={`/admin/partners/applications?q=${encodeURIComponent(partner.business_name)}`}
            className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-neutral-300 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            Application
          </Link>
          <Link
            href={`/admin/partners/audit?q=${encodeURIComponent(partner.partner_id)}`}
            className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-neutral-300 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            Audit history
          </Link>
        </div>
      </div>

      {data.partial && (
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.06] px-4 py-3 text-xs leading-relaxed text-amber-100">
          Some partner data could not be loaded. Missing business names or payout scans
          may make these figures incomplete; retry before releasing money.
        </div>
      )}

      <PartnerRiskPanel
        partnerId={partner.partner_id}
        status={partner.status}
        riskStatus={row.riskStatus}
        riskReason={row.riskReason}
        riskUpdatedAt={row.riskUpdatedAt}
        suspendedAt={partner.suspended_at ?? null}
        suspensionReason={partner.suspension_reason ?? null}
        reinstatedAt={partner.reinstated_at ?? null}
      />

      {partner.status === 'approved' && partner.tax_form_status !== 'verified' ? (
        <TaxReminderPanel
          partnerId={partner.partner_id}
          recipient={partner.email}
          taxFormType={partner.tax_form_type ?? null}
        />
      ) : null}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Payable now', value: data.financialsAvailable ? money(row.payableCents, row.currencyCode) : '—', accent: 'text-emerald-300' },
          { label: 'Reserved', value: data.financialsAvailable ? money(row.reservedCents, row.currencyCode) : '—', accent: 'text-sky-300' },
          { label: 'Paid out', value: data.financialsAvailable ? money(row.paidCents, row.currencyCode) : '—', accent: 'text-indigo-300' },
          { label: 'Negative carry', value: data.financialsAvailable ? money(row.negativeCarryCents, row.currencyCode) : '—', accent: 'text-amber-300' },
        ].map((card) => (
          <div key={card.label} className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
            <p className="text-[10px] uppercase tracking-[0.14em] text-neutral-600">{card.label}</p>
            <p className={`mt-2 text-lg font-bold ${card.accent}`}>{card.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-3xl border border-white/[0.07] bg-white/[0.02] p-6">
          <div className="flex items-center gap-2.5">
            <Mail className="size-4 text-zinc-500" aria-hidden />
            <h2 className="text-sm font-semibold text-white">Partner profile</h2>
          </div>
          <div className="mt-4">
            <Field label="Partner ID" value={partner.partner_id} />
            <Field label="Clerk user" value={partner.clerk_user_id} />
            <Field label="Type" value={partner.type} />
            <Field label="Country" value={partner.country} />
            <Field label="Joined" value={formatDate(partner.created_at)} />
            <Field label="Approved" value={formatDate(partner.approved_at)} />
            {partner.suspended_at ? <Field label="Suspended" value={formatDateTime(partner.suspended_at)} /> : null}
            {partner.suspension_reason ? <Field label="Suspension note" value={partner.suspension_reason} /> : null}
            {partner.reinstated_at ? <Field label="Reinstated" value={formatDateTime(partner.reinstated_at)} /> : null}
          </div>
        </section>

        <section className="rounded-3xl border border-white/[0.07] bg-white/[0.02] p-6">
          <div className="flex items-center gap-2.5">
            <Banknote className="size-4 text-zinc-500" aria-hidden />
            <h2 className="text-sm font-semibold text-white">Payout destination</h2>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-medium ${payoutBadge.className}`}>
              {payoutBadge.label}
            </span>
            <span className="rounded-full border border-white/10 px-2.5 py-1 text-[10px] text-neutral-400">
              Payoneer manual
            </span>
          </div>
          <div className="mt-4">
            <Field label="Destination" value={row.payoutDestinationMasked} />
            <Field label="Payout email" value="Open the approved application for the protected full value" />
            <Field label="Verified" value={formatDateTime(partner.payout_method_verified_at)} />
            <Field label="Tax form" value={partner.tax_form_type ?? ''} />
            <Field label="Tax status" value={TAX_LABELS[partner.tax_form_status ?? 'missing']} />
          </div>
        </section>

        <section className="rounded-3xl border border-white/[0.07] bg-white/[0.02] p-6">
          <div className="flex items-center gap-2.5">
            <Percent className="size-4 text-zinc-500" aria-hidden />
            <h2 className="text-sm font-semibold text-white">Immutable policy snapshot</h2>
          </div>
          <div className="mt-4">
            <Field label="Base rate" value={`${formatAdminRatePercent(partner.rate_bps)}%`} />
            <Field label="Attribution" value={`${partner.attribution_model} · ${partner.attribution_window_days} days`} />
            <Field label="Hold days" value={`${partner.hold_days} days`} />
            <Field label="Minimum payout" value={money(partner.min_payout_cents, row.currencyCode)} />
            <Field label="Policy version" value={partner.commission_policy_version} />
            <Field label="Terms version" value={partner.terms_version} />
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-white/[0.07] bg-white/[0.02] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-emerald-300/80" aria-hidden />
            <h2 className="text-sm font-semibold text-white">Recent commissions</h2>
          </div>
          <Link href={commissionHref} className="text-[11px] text-indigo-300 hover:text-indigo-200">
            Open commission browser →
          </Link>
        </div>
        {commissions.length === 0 ? (
          <p className="p-6 text-xs text-neutral-500">No commissions recorded.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-black/20 text-[10px] uppercase tracking-wider text-neutral-600">
                <tr>
                  <th className="px-4 py-3 font-medium">Earned</th>
                  <th className="px-4 py-3 font-medium">Business</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Gross</th>
                  <th className="px-4 py-3 text-right font-medium">Tax</th>
                  <th className="px-4 py-3 text-right font-medium">Paddle fee</th>
                  <th className="px-4 py-3 text-right font-medium">Eligible</th>
                  <th className="px-4 py-3 text-right font-medium">Rate</th>
                  <th className="px-4 py-3 text-right font-medium">Net</th>
                  <th className="px-4 py-3 text-right font-medium">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {commissions.map((commission) => (
                  <tr key={commission.commissionId} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3.5 text-neutral-400 whitespace-nowrap">{formatDate(commission.earnedAt)}</td>
                    <td className="px-4 py-3.5 text-zinc-300">{commission.businessName}</td>
                    <td className="px-4 py-3.5">
                      <span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-medium ${COMMISSION_BADGES[commission.status]}`}>
                        {commission.statusLabel}
                      </span>
                      <p className="mt-1 text-[10px] text-neutral-600">{commission.kind}</p>
                    </td>
                    <td className="px-4 py-3.5 text-right text-zinc-300 whitespace-nowrap">{money(commission.grossCents, commission.currencyCode)}</td>
                    <td className="px-4 py-3.5 text-right text-neutral-400 whitespace-nowrap">{money(commission.taxCents, commission.currencyCode)}</td>
                    <td className="px-4 py-3.5 text-right text-neutral-400 whitespace-nowrap">
                      {commission.paddleFeeCents === null ? 'Pending' : money(commission.paddleFeeCents, commission.currencyCode)}
                    </td>
                    <td className="px-4 py-3.5 text-right text-neutral-400 whitespace-nowrap">
                      {commission.eligibleCents === null ? 'Pending' : money(commission.eligibleCents, commission.currencyCode)}
                    </td>
                    <td className="px-4 py-3.5 text-right text-neutral-400">{formatAdminRatePercent(commission.rateBps)}%</td>
                    <td className="px-4 py-3.5 text-right text-zinc-200 whitespace-nowrap">
                      {commission.netCommissionCents === null ? 'Pending' : money(commission.netCommissionCents, commission.currencyCode)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <Link
                        href={`/admin/partners/commissions/${encodeURIComponent(commission.commissionId)}`}
                        className="text-[11px] text-indigo-300 hover:text-indigo-200"
                      >
                        View →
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
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
          <div className="flex items-center gap-2">
            <Clock3 className="size-4 text-zinc-500" aria-hidden />
            <h2 className="text-sm font-semibold text-white">Payout history</h2>
          </div>
          <Link href="/admin/partners/payouts" className="text-[11px] text-indigo-300 hover:text-indigo-200">
            Open payout queue →
          </Link>
        </div>
        {payouts.length === 0 ? (
          <p className="p-6 text-xs text-neutral-500">No payout requests.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-black/20 text-[10px] uppercase tracking-wider text-neutral-600">
                <tr>
                  <th className="px-4 py-3 font-medium">Reference</th>
                  <th className="px-4 py-3 text-right font-medium">Amount</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Requested</th>
                  <th className="px-4 py-3 font-medium">Paid</th>
                  <th className="px-4 py-3 font-medium">Destination</th>
                  <th className="px-4 py-3 text-right font-medium">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {payouts.map((payout) => (
                  <tr key={payout.payoutId} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3.5 font-mono text-[11px] text-zinc-300">{payout.reference}</td>
                    <td className="px-4 py-3.5 text-right text-zinc-300 whitespace-nowrap">{money(payout.amountCents, payout.currencyCode)}</td>
                    <td className="px-4 py-3.5">
                      <span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-medium ${PAYOUT_BADGES[payout.status]}`}>
                        {partnerPayoutStatusLabel(payout.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-neutral-400 whitespace-nowrap">{formatDate(payout.requestedAt)}</td>
                    <td className="px-4 py-3.5 text-neutral-400 whitespace-nowrap">{formatDate(payout.paidAt)}</td>
                    <td className="px-4 py-3.5 text-neutral-500">{payout.destinationMasked}</td>
                    <td className="px-4 py-3.5 text-right">
                      <Link
                        href={`/admin/partners/payouts/${encodeURIComponent(payout.payoutId)}`}
                        className="inline-flex items-center gap-1 text-[11px] text-indigo-300 hover:text-indigo-200"
                      >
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
    </div>
  );
}