import Link from 'next/link';
import { redirect } from 'next/navigation';
import { auth } from '@clerk/nextjs/server';
import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  Clock3,
  Mail,
  Settings,
  ShieldCheck,
  Wallet,
  XCircle,
} from 'lucide-react';

import { listPartnerApplicationsForUser } from '@/lib/partner/applications';
import { isPartnerProgramEnabled } from '@/lib/partner/flags';
import { applicationReferenceFor } from '@/lib/partner/ids';
import { payoutVerificationState } from '@/lib/partner/profile';
import { getPartnerByClerkUserId } from '@/lib/partner/store';
import type { PartnerApplicationDoc, PartnerDoc } from '@/lib/partner/types';

export const dynamic = 'force-dynamic';

function formatDate(value: string | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(date);
}

function statusBadge(status: PartnerDoc['status']) {
  if (status === 'approved') {
    return {
      className: 'border-emerald-400/25 bg-emerald-400/[0.08] text-emerald-200',
      label: 'Approved',
      icon: BadgeCheck,
    };
  }
  if (status === 'suspended') {
    return {
      className: 'border-rose-400/25 bg-rose-400/[0.08] text-rose-200',
      label: 'Paused',
      icon: AlertCircle,
    };
  }
  return {
    className: 'border-amber-400/25 bg-amber-400/[0.08] text-amber-200',
    label: status,
    icon: Clock3,
  };
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-4xl">{children}</div>;
}

function Paused() {
  return (
    <Shell>
      <div className="rounded-3xl border border-white/[0.08] bg-white/[0.02] p-6 sm:p-10">
        <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/25 bg-amber-400/[0.08] px-3 py-1.5 text-[11px] font-semibold text-amber-200">
          <Clock3 className="size-3.5" aria-hidden />
          Partner program paused
        </span>
        <h1 className="mt-5 text-3xl font-semibold tracking-[-0.04em] text-white sm:text-4xl">
          Partner access is not open right now.
        </h1>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-zinc-400">
          The partner dashboard is available only while the program is accepting and supporting
          partners. Check the program page for the current status.
        </p>
        <Link
          href="/partners"
          className="mt-7 inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-black transition-colors hover:bg-zinc-100"
        >
          View the partner program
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
          We could not load your partner account.
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-zinc-400">
          This is usually temporary. Try again in a moment. If it keeps happening, email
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

function NoApplication() {
  return (
    <Shell>
      <div className="rounded-3xl border border-white/[0.08] bg-white/[0.02] p-6 sm:p-10">
        <span className="inline-flex items-center gap-2 rounded-full border border-[#ff4b00]/25 bg-[#ff4b00]/[0.08] px-3 py-1.5 text-[11px] font-semibold text-[#ffb38f]">
          <BadgeCheck className="size-3.5" aria-hidden />
          Partner program
        </span>
        <h1 className="mt-5 text-3xl font-semibold tracking-[-0.04em] text-white sm:text-4xl">
          You do not have a partner application yet.
        </h1>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-zinc-400">
          Apply to refer businesses to NextCall. Every application is reviewed by a person
          before a partner code is issued.
        </p>
        <Link
          href="/partners/apply"
          className="mt-7 inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-black transition-colors hover:bg-zinc-100"
        >
          Start an application
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </Shell>
  );
}

function ApplicationStatus({ application }: { application: PartnerApplicationDoc }) {
  const reference = applicationReferenceFor(application.application_id);
  const pending = application.status === 'pending';

  return (
    <Shell>
      <div className="rounded-3xl border border-white/[0.08] bg-white/[0.02] p-6 sm:p-10">
        <span
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-semibold ${
            pending
              ? 'border-amber-400/25 bg-amber-400/[0.08] text-amber-200'
              : 'border-zinc-400/20 bg-zinc-400/[0.06] text-zinc-300'
          }`}
        >
          {pending ? <Clock3 className="size-3.5" aria-hidden /> : <XCircle className="size-3.5" aria-hidden />}
          {pending ? 'Application under review' : 'Application not approved'}
        </span>
        <h1 className="mt-5 text-3xl font-semibold tracking-[-0.04em] text-white sm:text-4xl">
          {pending ? 'Your application is being reviewed.' : 'Your application was not approved.'}
        </h1>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-zinc-400">
          {pending
            ? 'We review every application by hand. You will get access to the partner dashboard after a decision.'
            : 'The partner dashboard stays locked until an application is approved. Contact support if you have a question about this decision.'}
        </p>

        <dl className="mt-8 divide-y divide-white/[0.06] rounded-2xl border border-white/[0.07] bg-black/20 px-4">
          <div className="flex items-start justify-between gap-4 py-3">
            <dt className="text-xs text-zinc-500">Reference</dt>
            <dd className="font-mono text-xs text-zinc-200">{reference}</dd>
          </div>
          <div className="flex items-start justify-between gap-4 py-3">
            <dt className="text-xs text-zinc-500">Business</dt>
            <dd className="max-w-[65%] text-right text-xs text-zinc-200">{application.business_name}</dd>
          </div>
          <div className="flex items-start justify-between gap-4 py-3">
            <dt className="text-xs text-zinc-500">Submitted</dt>
            <dd className="text-xs text-zinc-200">{formatDate(application.created_at)}</dd>
          </div>
        </dl>

        <a
          href={`mailto:support@getnextcall.com?subject=${encodeURIComponent(`Partner application ${reference}`)}`}
          className="mt-7 inline-flex items-center gap-2 rounded-full border border-white/[0.14] px-5 py-3 text-sm font-medium text-zinc-300 transition-colors hover:border-white/30 hover:text-white"
        >
          <Mail className="size-4" aria-hidden />
          Contact support
        </a>
      </div>
    </Shell>
  );
}

function InactiveAccount({ status }: { status: PartnerDoc['status'] }) {
  return (
    <Shell>
      <div className="rounded-3xl border border-rose-400/20 bg-rose-400/[0.05] p-6 sm:p-10">
        <span className="inline-flex items-center gap-2 rounded-full border border-rose-400/25 bg-rose-400/[0.08] px-3 py-1.5 text-[11px] font-semibold text-rose-200">
          <AlertCircle className="size-3.5" aria-hidden />
          Account {status}
        </span>
        <h1 className="mt-5 text-3xl font-semibold tracking-[-0.04em] text-white sm:text-4xl">
          Partner access is paused.
        </h1>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-zinc-400">
          Your partner account is not active, so the dashboard and payout settings are locked.
          Contact support if you need help with this account.
        </p>
        <a
          href="mailto:support@getnextcall.com"
          className="mt-7 inline-flex items-center gap-2 rounded-full border border-white/[0.14] px-5 py-3 text-sm font-medium text-zinc-300 transition-colors hover:border-white/30 hover:text-white"
        >
          <Mail className="size-4" aria-hidden />
          Contact support
        </a>
      </div>
    </Shell>
  );
}

function Overview({ partner }: { partner: PartnerDoc }) {
  const badge = statusBadge(partner.status);
  const BadgeIcon = badge.icon;
  const payoutVerified = payoutVerificationState(partner.payout_method_verified_at) === 'verified';

  return (
    <div className="space-y-5">
      <div className="rounded-3xl border border-white/[0.08] bg-white/[0.02] p-6 sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#ff7a2e]">
              Partner dashboard
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-[-0.04em] text-white sm:text-4xl">
              {partner.business_name}
            </h1>
            <p className="mt-2 text-sm text-zinc-500">
              {payoutVerified
              ? 'Your partner account is approved and verified for payouts.'
              : 'Your partner account is approved. Payout details are awaiting partner-team verification.'}
            </p>
          </div>
          <span className={`inline-flex w-fit items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-semibold ${badge.className}`}>
            <BadgeIcon className="size-3.5" aria-hidden />
            {badge.label}
          </span>
        </div>

        <div className="mt-7 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-[#ff4b00]/20 bg-[#ff4b00]/[0.06] p-5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#ff9a68]">
              Partner code
            </p>
            <p className="mt-2 font-mono text-2xl font-semibold tracking-[0.08em] text-white">
              {partner.code}
            </p>
            <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
              Use this code for partner program references. Sharing it must always include a
              clear commission disclosure.
            </p>
          </div>
          <div className="rounded-2xl border border-white/[0.07] bg-black/20 p-5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-600">
              Payout method
            </p>
            <div className="mt-3 flex items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-emerald-400/20 bg-emerald-400/10">
                <Wallet className="size-4 text-emerald-300" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">Payoneer</p>
                <p className="mt-1 break-all text-xs text-zinc-400">{partner.payout_email}</p>
                <p
                  className={`mt-1.5 text-[11px] font-medium ${
                    payoutVerified ? 'text-emerald-300' : 'text-amber-300'
                  }`}
                >
                  {payoutVerified ? 'Verified for payout' : 'Awaiting partner-team verification'}
                </p>
                <p className="mt-2 text-[11px] text-zinc-600">
                  Manual monthly payout · ${(partner.min_payout_cents / 100).toFixed(0)} minimum
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-[1.15fr_0.85fr]">
        <div className="rounded-3xl border border-white/[0.07] bg-white/[0.02] p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">Partner profile</h2>
              <p className="mt-1 text-xs text-zinc-500">The details attached to your approved application.</p>
            </div>
            <Settings className="size-4 text-zinc-600" aria-hidden />
          </div>

          <dl className="mt-5 divide-y divide-white/[0.06]">
            <div className="flex items-start justify-between gap-4 py-3">
              <dt className="text-xs text-zinc-500">Business name</dt>
              <dd className="max-w-[65%] text-right text-xs text-zinc-200">{partner.business_name}</dd>
            </div>
            <div className="flex items-start justify-between gap-4 py-3">
              <dt className="text-xs text-zinc-500">Contact email</dt>
              <dd className="max-w-[65%] break-all text-right text-xs text-zinc-200">{partner.email}</dd>
            </div>
            <div className="flex items-start justify-between gap-4 py-3">
              <dt className="text-xs text-zinc-500">Program</dt>
              <dd className="text-right text-xs capitalize text-zinc-200">{partner.type}</dd>
            </div>
            <div className="flex items-start justify-between gap-4 py-3">
              <dt className="text-xs text-zinc-500">Approved</dt>
              <dd className="text-right text-xs text-zinc-200">{formatDate(partner.approved_at)}</dd>
            </div>
          </dl>
        </div>

        <div className="rounded-3xl border border-white/[0.07] bg-white/[0.02] p-6">
          <h2 className="text-base font-semibold text-white">Payout details</h2>
          <p className="mt-1 text-xs leading-relaxed text-zinc-500">
            Keep your Payoneer email current so manual payouts reach the right account.
          </p>

          <div className="mt-5 rounded-2xl border border-white/[0.06] bg-black/20 p-4">
            <p className="text-[10px] uppercase tracking-[0.16em] text-zinc-600">Payoneer email</p>
            <p className="mt-1.5 break-all text-sm text-zinc-200">{partner.payout_email}</p>
            <p className="mt-2 text-[11px] text-zinc-600">
              A payout change is recorded in the partner audit log.
            </p>
          </div>

          <Link
            href="/partner/settings"
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full border border-white/[0.14] px-4 py-2.5 text-xs font-semibold text-zinc-200 transition-colors hover:border-white/30 hover:text-white"
          >
            <Wallet className="size-3.5" aria-hidden />
            Update payout email
          </Link>
        </div>
      </div>

      <div className="rounded-3xl border border-[#ff4b00]/15 bg-[#ff4b00]/[0.04] p-6">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-[#ff9a68]" aria-hidden />
          <div>
            <h2 className="text-sm font-semibold text-white">A payout method must stay in your name</h2>
            <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-zinc-500">
              Use the email connected to your Payoneer account. Never send bank, card, or password
              details. NextCall verifies payout details before the first manual payout.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default async function PartnerPage() {
  const { userId } = await auth();
  if (!userId) {
    redirect(`/sign-in?redirect_url=${encodeURIComponent('/partner')}`);
  }
  if (!isPartnerProgramEnabled()) return <Paused />;

  let partner: PartnerDoc | null = null;
  let applications: PartnerApplicationDoc[] = [];
  let loadError = false;

  try {
    partner = await getPartnerByClerkUserId(userId);
    if (!partner) {
      applications = await listPartnerApplicationsForUser(userId);
    }
  } catch (error) {
    console.error('Partner dashboard lookup failed:', error);
    loadError = true;
  }

  if (loadError) return <Unavailable />;
  if (partner) {
    if (partner.status === 'approved') return <Overview partner={partner} />;
    return <InactiveAccount status={partner.status} />;
  }

  const latest = applications[0];
  if (latest) return <ApplicationStatus application={latest} />;
  return <NoApplication />;
}
