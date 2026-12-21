import Link from 'next/link';
import { redirect } from 'next/navigation';
import { auth } from '@clerk/nextjs/server';
import { AlertCircle, ArrowRight, Clock3, Mail } from 'lucide-react';

import { getPartnerEarnings } from '@/lib/partner/earnings-store';
import { isPartnerProgramEnabled } from '@/lib/partner/flags';
import { getPartnerByClerkUserId } from '@/lib/partner/store';
import { partnerCanEarnCommissions } from '@/lib/partner/risk';
import type { PartnerDoc } from '@/lib/partner/types';
import { PartnerEarnings } from './_components/PartnerEarnings';

export const dynamic = 'force-dynamic';

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-5xl">{children}</div>;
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
          Earnings are temporarily unavailable.
        </h1>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-zinc-400">
          The partner dashboard and statements are temporarily unavailable while the program is
          paused. Check the program page for the current status.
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
          We could not load your earnings.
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

export default async function PartnerEarningsPage() {
  const { userId } = await auth();
  if (!userId) {
    redirect(`/sign-in?redirect_url=${encodeURIComponent('/partner/earnings')}`);
  }
  if (!isPartnerProgramEnabled()) return <Paused />;

  let partner: PartnerDoc | null = null;
  try {
    partner = await getPartnerByClerkUserId(userId);
  } catch (error) {
    console.error('Partner earnings lookup failed:', error);
    return <Unavailable />;
  }
  // A partner who left can still read their ledger and statements.
  if (!partner || !partnerCanEarnCommissions(partner)) redirect('/partner');

  let data;
  try {
    data = await getPartnerEarnings(partner);
  } catch (error) {
    console.error('Partner earnings load failed:', error);
    return <Unavailable />;
  }

  return (
    <Shell>
      <PartnerEarnings partner={partner} data={data} />
    </Shell>
  );
}
