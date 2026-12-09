import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { auth, currentUser } from '@clerk/nextjs/server';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Check,
  Clock3,
  FileText,
  Globe,
  Mail,
  ShieldCheck,
  Wallet,
  XCircle,
} from 'lucide-react';

import { PartnerShell } from '@/components/partners/PartnerShell';
import {
  PartnerApplicationAside,
  PartnerApplicationForm,
} from '@/components/partners/PartnerApplicationForm';
import { PARTNER_TERMS_STATUS, PARTNER_TERMS_VERSION } from '@/lib/partner/constants';
import { listPartnerApplicationsForUser } from '@/lib/partner/applications';
import { isPartnerProgramEnabled } from '@/lib/partner/flags';
import { applicationReferenceFor } from '@/lib/partner/ids';
import type { PartnerApplicationDoc } from '@/lib/partner/types';

const IS_DRAFT = PARTNER_TERMS_STATUS !== 'approved';

export const metadata: Metadata = {
  title: IS_DRAFT
    ? 'Partner applications are not open yet | Next Call'
    : 'Apply to the NextCall Partner Program',
  description: IS_DRAFT
    ? 'The NextCall Partner Program Terms are drafted and waiting to be published, so applications are not open yet.'
    : 'Apply to refer businesses to NextCall. Every application is reviewed manually.',
  robots: { index: false, follow: false },
};

const BACK_LINK_CLASS =
  'inline-flex items-center gap-2 text-xs font-medium text-zinc-500 transition-colors hover:text-white';

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(date);
}

function ApplyHeader() {
  return (
    <>
      <Link href="/partners" className={BACK_LINK_CLASS}>
        <ArrowLeft className="size-3.5" aria-hidden />
        Back to the Partner Program
      </Link>

      <div className="mt-8 flex w-fit items-center gap-2 rounded-full border border-[#ff4b00]/25 bg-[#ff4b00]/[0.07] px-3 py-1.5 text-[11px] font-semibold text-[#ffb38f]">
        <BadgeCheck className="size-3.5" aria-hidden />
        Partner application · Manual review
      </div>
    </>
  );
}

const REQUIREMENTS = [
  {
    icon: BadgeCheck,
    title: 'Your business details',
    body: 'Business name, contact email, country, and a website or social profile.',
  },
  {
    icon: Clock3,
    title: 'Your audience and plan',
    body: 'Who you reach, how you will promote NextCall, and how you will disclose the relationship.',
  },
  {
    icon: Globe,
    title: 'Your country and audience',
    body: 'Any country can apply. NextCall sells to US customers only, so tell us how you reach US businesses.',
  },
  {
    icon: Wallet,
    title: 'Your Payoneer email',
    body: 'The email connected to your Payoneer account. Never send bank, card, or login details.',
  },
  {
    icon: FileText,
    title: 'Your tax form type',
    body: 'W-9, W-8BEN, or W-8BEN-E — pick the one that matches you. No single form is mandatory for every partner; we confirm the exact documents for your country before a payout.',
  },
] as const;

function OpeningSoon() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-16 sm:px-8 sm:py-24">
      <ApplyHeader />

      <h1 className="mt-5 text-4xl font-semibold tracking-[-0.045em] text-white sm:text-5xl">
        Applications are opening soon.
      </h1>
      <p className="mt-4 max-w-xl text-sm leading-relaxed text-zinc-400 sm:text-base">
        The program page is a preview, but the Partner Program Terms are still a
        draft and we are completing legal and payout checks before accepting
        applications. When the final terms are approved, you will be able to apply
        here with your Clerk account.
      </p>

      <div className="mt-8 rounded-2xl border border-amber-400/20 bg-amber-400/[0.05] p-4 sm:p-5">
        <p className="flex items-center gap-2 text-sm font-semibold text-amber-200">
          <ShieldCheck className="size-4" aria-hidden />
          Please do not send payout details.
        </p>
        <p className="mt-1.5 text-xs leading-relaxed text-amber-200/65">
          We do not need your bank account, card details, or Payoneer password.
          The application will collect only the email connected to your Payoneer
          account.
        </p>
      </div>

      <div className="mt-10">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#ff7a2e]">
          What you will need
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {REQUIREMENTS.map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4"
            >
              <item.icon className="size-4 text-[#ff7a2e]" aria-hidden />
              <h2 className="mt-3 text-sm font-semibold text-white">{item.title}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">{item.body}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-8 rounded-2xl border border-white/[0.08] bg-[#0b0b0d] p-5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-zinc-600">
          In the meantime
        </p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <Link
            href="/partners"
            className="group inline-flex items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-black transition-colors hover:bg-zinc-100"
          >
            Explore the program
            <ArrowRight
              className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
              aria-hidden
            />
          </Link>
          <Link
            href="/partners/terms"
            className="inline-flex items-center justify-center gap-2 rounded-full border border-white/[0.14] px-5 py-3 text-sm font-medium text-zinc-300 transition-colors hover:border-white/30 hover:text-white"
          >
            <FileText className="size-4" aria-hidden />
            Read the draft terms
          </Link>
        </div>
      </div>

      <p className="mt-8 flex items-center gap-2 text-xs text-zinc-600">
        <Mail className="size-3.5" aria-hidden />
        Questions?{' '}
        <a
          href="mailto:support@getnextcall.com"
          className="text-zinc-400 underline decoration-white/20 underline-offset-2 hover:text-white"
        >
          support@getnextcall.com
        </a>
      </p>
    </div>
  );
}

function StatusBadge({ status }: { status: PartnerApplicationDoc['status'] }) {
  if (status === 'approved') {
    return (
      <span className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/[0.08] px-3 py-1.5 text-[11px] font-semibold text-emerald-200">
        <BadgeCheck className="size-3.5" aria-hidden />
        Application · Approved
      </span>
    );
  }
  if (status === 'rejected') {
    return (
      <span className="inline-flex w-fit items-center gap-2 rounded-full border border-zinc-400/20 bg-zinc-400/[0.06] px-3 py-1.5 text-[11px] font-semibold text-zinc-300">
        <XCircle className="size-3.5" aria-hidden />
        Application · Not approved
      </span>
    );
  }
  return (
    <span className="inline-flex w-fit items-center gap-2 rounded-full border border-amber-400/25 bg-amber-400/[0.08] px-3 py-1.5 text-[11px] font-semibold text-amber-200">
      <Clock3 className="size-3.5" aria-hidden />
      Application · Under review
    </span>
  );
}

function ApplicationStatus({ application }: { application: PartnerApplicationDoc }) {
  const reference = applicationReferenceFor(application.application_id);
  const approved = application.status === 'approved';
  const rejected = application.status === 'rejected';

  const title = approved
    ? "You're approved."
    : rejected
      ? 'Application not approved.'
      : 'Application received.';

  const summary = approved
    ? 'Your application has been approved. Open your partner dashboard to view your partner code and keep your payout details current.'
    : rejected
      ? 'We were not able to approve this application. If you have a question about the decision, contact us using the reference below.'
      : 'Your application is in the review queue. We review every application by hand, so there is no instant decision.';

  const nextSteps = approved
    ? [
        'Open your partner dashboard to view your partner code.',
        'Keep your Payoneer email and tax details up to date.',
        'Always disclose that you may earn a commission when you promote NextCall.',
      ]
    : rejected
      ? [
          'You can email support if you believe this decision was made in error.',
          'Do not create another account to submit the same application.',
          'Any future re-application will be handled by the partner team.',
        ]
      : [
          'A person reviews your business, audience, and promotion plan.',
          'We email a decision to your contact address. Most reviews take a few business days.',
          'If approved, you receive a partner code and referral link by email.',
        ];

  return (
    <div className="mx-auto max-w-4xl px-5 py-16 sm:px-8 sm:py-24">
      <ApplyHeader />

      <div className="mt-8">
        <StatusBadge status={application.status} />
      </div>
      <h1 className="mt-5 text-4xl font-semibold tracking-[-0.045em] text-white sm:text-5xl">
        {title}
      </h1>
      <p className="mt-4 max-w-2xl text-sm leading-relaxed text-zinc-400 sm:text-base">
        {summary}
      </p>

      <div className="mt-8 grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="rounded-2xl border border-white/[0.08] bg-[#0b0b0d] p-5 sm:p-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-600">
            Application details
          </p>
          <dl className="mt-4 divide-y divide-white/[0.06] text-sm">
            <div className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
              <dt className="text-zinc-500">Reference</dt>
              <dd className="font-mono text-xs text-zinc-200">{reference}</dd>
            </div>
            <div className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
              <dt className="text-zinc-500">Business</dt>
              <dd className="max-w-[65%] text-right text-zinc-200">{application.business_name}</dd>
            </div>
            <div className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
              <dt className="text-zinc-500">Contact email</dt>
              <dd className="max-w-[65%] break-all text-right text-zinc-200">{application.email}</dd>
            </div>
            <div className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
              <dt className="text-zinc-500">Submitted</dt>
              <dd className="text-right text-zinc-200">{formatDate(application.created_at)}</dd>
            </div>
            <div className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
              <dt className="text-zinc-500">Terms version</dt>
              <dd className="text-right text-zinc-200">{application.terms_version}</dd>
            </div>
          </dl>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5 sm:p-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-600">
            What happens next
          </p>
          <ul className="mt-4 space-y-3">
            {nextSteps.map((item) => (
              <li key={item} className="flex gap-2.5 text-xs leading-relaxed text-zinc-400">
                <Check className="mt-0.5 size-3.5 shrink-0 text-[#ff7a2e]" aria-hidden />
                <span>{item}</span>
              </li>
            ))}
          </ul>

 {approved && (
 <Link
 href="/partner"
 className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-black transition-colors hover:bg-zinc-100"
 >
 Open partner dashboard
 <ArrowRight className="size-3.5" aria-hidden />
 </Link>
 )}
          <p className="mt-5 border-t border-white/[0.07] pt-4 text-[11px] leading-relaxed text-zinc-600">
            Need to correct something? Email{' '}
            <a
              href={`mailto:support@getnextcall.com?subject=${encodeURIComponent(`Partner application ${reference}`)}`}
              className="text-zinc-300 underline decoration-white/20 underline-offset-2 hover:text-white"
            >
              support@getnextcall.com
            </a>{' '}
            with your reference.
          </p>
        </div>
      </div>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link
          href="/partners"
          className="group inline-flex items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-black transition-colors hover:bg-zinc-100"
        >
          Back to the program
          <ArrowRight
            className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
            aria-hidden
          />
        </Link>
        <Link
          href="/partners/terms"
          className="inline-flex items-center justify-center gap-2 rounded-full border border-white/[0.14] px-5 py-3 text-sm font-medium text-zinc-300 transition-colors hover:border-white/30 hover:text-white"
        >
          <FileText className="size-4" aria-hidden />
          Partner terms
        </Link>
      </div>
    </div>
  );
}

function StatusUnavailable() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-16 sm:px-8 sm:py-24">
      <ApplyHeader />
      <div className="mt-8 rounded-2xl border border-red-400/20 bg-red-400/[0.05] p-6 sm:p-8">
        <AlertCircle className="size-6 text-red-300" aria-hidden />
        <h1 className="mt-4 text-2xl font-semibold text-white sm:text-3xl">
          We could not load your application.
        </h1>
        <p className="mt-3 max-w-lg text-sm leading-relaxed text-zinc-400">
          This is usually temporary. Try again in a moment. If it keeps happening,
          email support and include your sign-in email.
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Link
            href="/partners/apply"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-black transition-colors hover:bg-zinc-100"
          >
            Try again
            <ArrowRight className="size-4" aria-hidden />
          </Link>
          <a
            href="mailto:support@getnextcall.com"
            className="inline-flex items-center justify-center gap-2 rounded-full border border-white/[0.14] px-5 py-3 text-sm font-medium text-zinc-300 transition-colors hover:border-white/30 hover:text-white"
          >
            <Mail className="size-4" aria-hidden />
            support@getnextcall.com
          </a>
        </div>
      </div>
    </div>
  );
}

export default async function PartnerApplyPage() {
  const { userId } = await auth();

  if (!isPartnerProgramEnabled() || PARTNER_TERMS_STATUS !== 'approved') {
    return (
      <PartnerShell>
        <OpeningSoon />
      </PartnerShell>
    );
  }

  if (!userId) {
    redirect(`/sign-in?redirect_url=${encodeURIComponent('/partners/apply')}`);
  }

  let applications: PartnerApplicationDoc[];
  try {
    applications = await listPartnerApplicationsForUser(userId);
  } catch (error) {
    console.error('Partner application status lookup failed:', error);
    return (
      <PartnerShell>
        <StatusUnavailable />
      </PartnerShell>
    );
  }

  const latest = applications[0];
  if (latest) {
    return (
      <PartnerShell>
        <ApplicationStatus application={latest} />
      </PartnerShell>
    );
  }

  let initialEmail = '';
  try {
    const user = await currentUser();
    const primary = user?.emailAddresses.find(
      (address) => address.id === user?.primaryEmailAddressId
    );
    initialEmail = primary?.emailAddress ?? user?.emailAddresses[0]?.emailAddress ?? '';
  } catch {
    // The field stays editable, so a Clerk profile lookup failure is not fatal.
  }

  return (
    <PartnerShell>
      <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-20">
        <ApplyHeader />

        <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div>
            <h1 className="text-4xl font-semibold tracking-[-0.045em] text-white sm:text-5xl">
              Apply to the NextCall Partner Program.
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-zinc-400 sm:text-base">
              Tell us about your business and how you would promote NextCall. It
              takes about five minutes. We review every application by hand, and
              approval is never automatic.
            </p>

            <div className="mt-8 rounded-3xl border border-white/[0.1] bg-[#0b0b0d]/80 p-5 sm:p-7">
              <PartnerApplicationForm
                initialEmail={initialEmail}
                termsVersion={PARTNER_TERMS_VERSION}
              />
            </div>
          </div>

          <PartnerApplicationAside />
        </div>
      </div>
    </PartnerShell>
  );
}
