import Link from 'next/link';
import { redirect } from 'next/navigation';
import { auth } from '@clerk/nextjs/server';
import { AlertCircle, ArrowLeft, FileText, ShieldCheck, UserRound } from 'lucide-react';

import { partnerCanEarnCommissions } from '@/lib/partner/risk';
import { payoutVerificationState } from '@/lib/partner/profile';
import { getPartnerByClerkUserId } from '@/lib/partner/store';
import { isPartnerProgramEnabled } from '@/lib/partner/flags';
import type { PartnerDoc } from '@/lib/partner/types';
import { PayoutMethodForm } from './_components/PayoutMethodForm';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Payout settings — NextCall Partner',
  robots: { index: false, follow: false },
};

function formatDate(value: string | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(date);
}

function taxFormLabel(status: PartnerDoc['tax_form_status']): string {
  if (status === 'verified') return 'Verified';
  if (status === 'submitted') return 'Submitted — under review';
 
  return 'Not collected yet';
}

function SettingsFrame({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-4xl space-y-5">{children}</div>;
}

export default async function PartnerSettingsPage() {
  const { userId } = await auth();
  if (!userId) {
    redirect(`/sign-in?redirect_url=${encodeURIComponent('/partner/settings')}`);
  }
  if (!isPartnerProgramEnabled()) {
    return (
      <SettingsFrame>
        <div className="rounded-3xl border border-white/[0.08] bg-white/[0.02] p-6 sm:p-8">
          <h1 className="text-2xl font-semibold text-white">Payout settings are paused.</h1>
          <p className="mt-3 text-sm text-zinc-400">
            The partner program is temporarily unavailable. Check the program page for the current status.
          </p>
          <Link href="/partners" className="mt-6 inline-flex text-sm font-medium text-[#ff7a2e] hover:text-[#ffb38f]">
            View program page
          </Link>
        </div>
      </SettingsFrame>
    );
  }

  let partner: PartnerDoc | null = null;
  let loadError = false;
  try {
    partner = await getPartnerByClerkUserId(userId);
  } catch (error) {
    console.error('Partner settings lookup failed:', error);
    loadError = true;
  }

  if (loadError) {
    return (
      <SettingsFrame>
        <div className="rounded-3xl border border-rose-400/20 bg-rose-400/[0.05] p-6 sm:p-8">
          <AlertCircle className="size-6 text-rose-300" aria-hidden />
          <h1 className="mt-4 text-2xl font-semibold text-white">We could not load your settings.</h1>
          <p className="mt-3 text-sm text-zinc-400">Try again in a moment. If this keeps happening, contact support.</p>
        </div>
      </SettingsFrame>
    );
  }

  // Payout details stay editable after leaving so earned commission can still be sent.
  if (!partner || !partnerCanEarnCommissions(partner)) {
    redirect('/partner');
  }

  return (
    <SettingsFrame>
      <div className="rounded-3xl border border-white/[0.08] bg-white/[0.02] p-6 sm:p-8">
        <Link
          href="/partner"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-300"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          Back to dashboard
        </Link>
        <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#ff7a2e]">
          Partner settings
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-white">
          Profile and payout details
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-zinc-400">
          Your approved business profile is read-only. The Payoneer email is the only payout
          detail you can change yourself.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-3xl border border-white/[0.07] bg-white/[0.02] p-6">
          <div className="flex items-center gap-2.5">
            <UserRound className="size-4 text-zinc-500" aria-hidden />
            <h2 className="text-sm font-semibold text-white">Business profile</h2>
          </div>
          <dl className="mt-5 divide-y divide-white/[0.06]">
            <div className="py-3 first:pt-0">
              <dt className="text-[10px] uppercase tracking-[0.14em] text-zinc-600">Business name</dt>
              <dd className="mt-1 break-words text-sm text-zinc-200">{partner.business_name}</dd>
            </div>
            <div className="py-3">
              <dt className="text-[10px] uppercase tracking-[0.14em] text-zinc-600">Contact email</dt>
              <dd className="mt-1 break-all text-sm text-zinc-200">{partner.email}</dd>
            </div>
            <div className="py-3">
              <dt className="text-[10px] uppercase tracking-[0.14em] text-zinc-600">Partner code</dt>
              <dd className="mt-1 font-mono text-sm tracking-[0.06em] text-zinc-200">{partner.code}</dd>
            </div>
            <div className="py-3">
              <dt className="text-[10px] uppercase tracking-[0.14em] text-zinc-600">Approved</dt>
              <dd className="mt-1 text-sm text-zinc-200">{formatDate(partner.approved_at)}</dd>
            </div>
          </dl>
          <p className="mt-4 rounded-xl border border-white/[0.06] bg-black/20 px-3 py-2.5 text-[11px] leading-relaxed text-zinc-500">
            Need to change the business name, contact email, or program type? Contact support;
            approved profile changes are handled by the partner team.
          </p>
        </section>

        <section className="rounded-3xl border border-white/[0.07] bg-white/[0.02] p-6">
          <div className="flex items-center gap-2.5">
            <FileText className="size-4 text-zinc-500" aria-hidden />
            <h2 className="text-sm font-semibold text-white">Tax form</h2>
          </div>
          <p className="mt-4 text-sm text-zinc-200">{partner.tax_form_type || 'Not provided'}</p>
          <p className="mt-1 text-xs text-zinc-500">Status: {taxFormLabel(partner.tax_form_status)}</p>
          <p className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-3 py-2.5 text-[11px] leading-relaxed text-amber-100/80">
            Tax forms are collected separately before a payout is released. Do not email tax
            IDs or banking details in this form.
          </p>
          <div className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-zinc-500">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-emerald-300/70" aria-hidden />
            NextCall never stores your bank or card details. Payouts use Payoneer only.
          </div>
        </section>
      </div>

      <PayoutMethodForm
        payoutEmail={partner.payout_email}
        payoutVerified={payoutVerificationState(partner.payout_method_verified_at) === 'verified'}
      />
    </SettingsFrame>
  );
}
