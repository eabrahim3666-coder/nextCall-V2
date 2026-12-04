import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/admin-auth';
import { getPartnerPayoutForAdmin } from '@/lib/partner/admin-payouts';
import { formatCents } from '@/lib/partner/money';
import { partnerPayoutStatusLabel, payoutReferenceFor, payoutTimelineDates } from '@/lib/partner/payouts';
import { payoutVerificationState } from '@/lib/partner/profile';
import { maskPayoutEmail } from '@/lib/partner/review';
import { partnerPayoutBlock } from '@/lib/partner/risk';
import type { PayoutItemStatus, PayoutStatus } from '@/lib/partner/types';
import { PartnerPayoutActionPanel } from '../_components/PartnerPayoutActionPanel';

export const dynamic = 'force-dynamic';

const badge: Record<PayoutStatus, string> = {
  requested: 'border-amber-500/20 bg-amber-500/10 text-amber-300',
  approved: 'border-indigo-500/20 bg-indigo-500/10 text-indigo-300',
  processing: 'border-sky-500/20 bg-sky-500/10 text-sky-300',
  paid: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300',
  rejected: 'border-rose-500/20 bg-rose-500/10 text-rose-300',
  failed: 'border-rose-500/20 bg-rose-500/10 text-rose-300',
};

const itemBadge: Record<PayoutItemStatus, string> = {
  allocated: 'border-amber-500/20 bg-amber-500/10 text-amber-300',
  paid: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300',
  released: 'border-neutral-500/20 bg-neutral-500/10 text-neutral-300',
};

function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default async function AdminPartnerPayoutDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id } = await params;

  let data: Awaited<ReturnType<typeof getPartnerPayoutForAdmin>> = null;
  try {
    data = await getPartnerPayoutForAdmin(id);
  } catch (error) {
    console.error('Admin partner payout detail failed:', error);
    return (
      <div className="max-w-4xl mx-auto rounded-2xl border border-rose-500/20 bg-rose-500/[0.06] px-5 py-6 text-sm text-rose-200">
        This payout could not be loaded. Retry before making a decision.
      </div>
    );
  }
  if (!data) notFound();

  const { payout, items, commissions, partner, display } = data;
  const commissionById = new Map(commissions.map((commission) => [commission.commission_id, commission]));
  const currentDestination =
    partner?.payout_destination_masked?.trim() || maskPayoutEmail(partner?.payout_email || '');
  const destinationChanged = currentDestination !== payout.destination_masked;
  const payoutMethodVerified = payoutVerificationState(partner?.payout_method_verified_at) === 'verified';
  const riskBlock = partner ? partnerPayoutBlock(partner) : 'inactive';
  const openForAction =
    payout.status === 'requested' ||
    payout.status === 'approved' ||
    payout.status === 'processing';
  const timeline = payoutTimelineDates(display);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Link href="/admin/partners/payouts" className="text-xs text-neutral-400 hover:text-white transition-colors w-fit">
          ← All payouts
        </Link>
        <span className={`inline-flex w-fit rounded-full border px-2.5 py-1 text-[10px] font-semibold ${badge[payout.status]}`}>
          {partnerPayoutStatusLabel(payout.status)}
        </span>
      </div>

      <header className="rounded-3xl border border-white/[0.08] bg-gradient-to-br from-white/[0.06] via-white/[0.025] to-transparent p-6 sm:p-8">
        <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-neutral-500">Payout request</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-white">
          {formatCents(payout.amount_cents, payout.currency_code)}
        </h1>
        <p className="mt-2 font-mono text-xs text-neutral-400">{payoutReferenceFor(payout.payout_id)}</p>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-neutral-400">
          {partner?.business_name?.trim() || 'Partner'} requested this payout to a verified
          Payoneer destination. Review the allocated commissions and destination before moving
          the request to processing or paid.
        </p>
      </header>

      {destinationChanged || !payoutMethodVerified ? (
        <div className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.06] px-4 py-3 text-xs leading-relaxed text-amber-100">
          {destinationChanged ? (
            <p>The partner&apos;s current Payoneer destination differs from this request snapshot. Verify the current destination before sending money.</p>
          ) : null}
          {!payoutMethodVerified ? <p>The partner&apos;s current payout method is not verified. Do not send money.</p> : null}
        </div>
      ) : null}

      {riskBlock && openForAction ? (
        <div className="rounded-2xl border border-rose-400/25 bg-rose-400/[0.06] px-4 py-3 text-xs leading-relaxed text-rose-100">
          <p className="font-semibold">This partner cannot move money right now.</p>
          <p className="mt-1">
            The partner is {riskBlock === 'inactive' ? 'not approved' : riskBlock === 'review' ? 'under risk review' : 'on payout hold'}. Approve, process, and paid actions are blocked. Reject or fail this request to release the allocated commissions, or clear the hold first.
          </p>
          <Link href={`/admin/partners/audit?q=${encodeURIComponent(payout.partner_id)}`} className="mt-2 inline-flex text-[11px] text-rose-200 underline underline-offset-2">
            Review risk audit history →
          </Link>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <section className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-500">Partner</p>
          <p className="mt-2 text-sm font-medium text-neutral-200">{partner?.business_name?.trim() || 'Partner'}</p>
          <p className="mt-1 font-mono text-[11px] text-neutral-500">{partner?.code ?? payout.partner_id}</p>
          <p className="mt-3 text-[11px] text-neutral-500">Status: {partner?.status ?? 'unknown'}</p>
          {partner ? (
            <Link href={`/admin/partners/applications?q=${encodeURIComponent(partner.business_name)}`} className="mt-3 inline-flex text-[11px] text-indigo-300 hover:text-indigo-200 transition-colors">
              Find partner application →
            </Link>
          ) : null}
        </section>
        <section className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-500">Payout destination</p>
          <p className="mt-2 font-mono text-xs text-neutral-200 break-all">{payout.destination_masked}</p>
          <p className="mt-3 text-[11px] text-neutral-500">Request snapshot. The current destination is {currentDestination || 'not set'}.</p>
          {payout.reference ? (
            <p className="mt-3 text-[11px] text-neutral-500">Payoneer transaction ID: <span className="font-mono text-neutral-300 break-all">{payout.reference}</span></p>
          ) : (
            <p className="mt-3 text-[11px] text-neutral-600">No Payoneer transaction ID recorded yet.</p>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <section className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-500">Allocation</p>
          <p className="mt-2 text-sm text-neutral-300">{display.itemCount} commission item{display.itemCount === 1 ? '' : 's'}</p>
          <p className="mt-1 font-mono text-xs text-neutral-400">{formatCents(display.allocatedCents, payout.currency_code)} allocated</p>
          <p className="mt-3 text-[11px] leading-relaxed text-neutral-500">The allocation is frozen while the request is open so the same commission cannot be reserved twice.</p>
        </section>
        <section className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-500">Timeline</p>
          <dl className="mt-3 space-y-1.5">
            {timeline.map((entry) => (
              <div key={entry.label} className="flex items-center justify-between gap-3 text-[11px]">
                <dt className="text-neutral-500">{entry.label}</dt>
                <dd className="font-mono text-neutral-300">{formatDate(entry.value)}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <section className="rounded-2xl border border-white/[0.08] bg-white/[0.025] overflow-hidden">
        <div className="px-5 pt-5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-500">Commission items</p>
          <h2 className="mt-1.5 text-sm font-semibold text-neutral-200">Allocated transactions</h2>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[620px] text-left">
            <thead>
              <tr className="border-y border-white/[0.06] text-[10px] uppercase tracking-wider text-neutral-500">
                <th className="px-5 py-2.5 font-medium">Commission</th>
                <th className="px-5 py-2.5 font-medium">Earned</th>
                <th className="px-5 py-2.5 font-medium">Item status</th>
                <th className="px-5 py-2.5 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const commission = commissionById.get(item.commission_id);
                return (
                  <tr key={item._id} className="border-b border-white/[0.04] last:border-b-0">
                    <td className="px-5 py-3">
                      <p className="font-mono text-[10px] text-neutral-400 break-all">{item.commission_id}</p>
                      {commission ? <p className="mt-1 text-[10px] text-neutral-500">{commission.kind === 'renewal' ? 'Renewal' : 'Subscription'}</p> : null}
                    </td>
                    <td className="px-5 py-3 font-mono text-[11px] text-neutral-500 whitespace-nowrap">{formatDate(commission?.earned_at)}</td>
                    <td className="px-5 py-3">
                      <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${itemBadge[item.status]}`}>{item.status}</span>
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-xs text-neutral-200 whitespace-nowrap">{formatCents(item.amount_cents, item.currency_code)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <PartnerPayoutActionPanel payoutId={payout.payout_id} status={payout.status} reference={payout.reference ?? null} />
    </div>
  );
}
