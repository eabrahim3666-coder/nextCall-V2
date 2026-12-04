import Link from 'next/link';
import { redirect } from 'next/navigation';
import { auth } from '@clerk/nextjs/server';
import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  Clock3,
  Mail,
  XCircle,
} from 'lucide-react';

import { listPartnerApplicationsForUser } from '@/lib/partner/applications';
import { getPartnerDashboard } from '@/lib/partner/dashboard-store';
import { isPartnerPayoutsEnabled, isPartnerProgramEnabled } from '@/lib/partner/flags';
import { applicationReferenceFor } from '@/lib/partner/ids';
import { getPartnerByClerkUserId } from '@/lib/partner/store';
import { PartnerDashboard } from './_components/PartnerDashboard';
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

async function ApprovedDashboard({ partner }: { partner: PartnerDoc }) {
  const data = await getPartnerDashboard(partner);
  return (
    <PartnerDashboard
      partner={partner}
      data={data}
      payoutsEnabled={isPartnerPayoutsEnabled()}
    />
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
    if (partner.status === 'approved') return <ApprovedDashboard partner={partner} />;
    return <InactiveAccount status={partner.status} />;
  }

  const latest = applications[0];
  if (latest) return <ApplicationStatus application={latest} />;
  return <NoApplication />;
}
