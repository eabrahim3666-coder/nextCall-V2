import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, BadgeCheck, Clock3, FileText, Mail, Wallet } from 'lucide-react';

import { PartnerShell } from '@/components/partners/PartnerShell';

export const metadata: Metadata = {
  title: 'Partner Applications | Next Call',
  description: 'The NextCall Partner Program application will open after legal review.',
  robots: { index: false, follow: false },
};

const REQUIREMENTS = [
  {
    icon: BadgeCheck,
    title: 'Your business details',
    body: 'Your name, business name, email, country, and website or social profile.',
  },
  {
    icon: Clock3,
    title: 'Your promotion plan',
    body: 'Where you plan to promote NextCall and how your audience will benefit.',
  },
  {
    icon: Wallet,
    title: 'Your Payoneer email',
    body: 'The email connected to your Payoneer account. Do not send bank or card details.',
  },
  {
    icon: FileText,
    title: 'Your tax form type',
    body: 'The form type that applies to you. We may request the completed form before payout.',
  },
] as const;

export default function PartnerApplyPage() {
  return (
    <PartnerShell>
      <div className="mx-auto max-w-3xl px-5 py-16 sm:px-8 sm:py-24">
        <Link
          href="/partners"
          className="inline-flex items-center gap-2 text-xs font-medium text-zinc-500 transition-colors hover:text-white"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          Back to the Partner Program
        </Link>

        <div className="mt-8 flex w-fit items-center gap-2 rounded-full border border-[#ff4b00]/25 bg-[#ff4b00]/[0.07] px-3 py-1.5 text-[11px] font-semibold text-[#ffb38f]">
          <Clock3 className="size-3.5" aria-hidden />
          Applications · Opening soon
        </div>

        <h1 className="mt-5 text-4xl font-semibold tracking-[-0.045em] text-white sm:text-5xl">
          The application form is on its way.
        </h1>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-zinc-400 sm:text-base">
          We are finishing the partner application, the commission ledger, and the legal
          review. The program is not accepting applications yet. When it opens, you will
          be able to apply here.
        </p>

        <div className="mt-8 rounded-2xl border border-amber-400/20 bg-amber-400/[0.05] p-4 sm:p-5">
          <p className="text-sm font-semibold text-amber-200">Please do not send payout details.</p>
          <p className="mt-1 text-xs leading-relaxed text-amber-200/65">
            We do not need your bank account, card details, or Payoneer password. Once the
            application is live, the form will collect only the email connected to your
            Payoneer account.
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
    </PartnerShell>
  );
}
