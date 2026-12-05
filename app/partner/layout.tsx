import { auth } from '@clerk/nextjs/server';
import { UserButton } from '@clerk/nextjs';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import type { Metadata } from 'next';
import { ArrowUpRight, BadgeCheck } from 'lucide-react';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Partner Dashboard — NextCall',
  description: 'Review your NextCall referral activity, commission earnings, and payout details.',
  robots: { index: false, follow: false },
};

export default async function PartnerLayout({ children }: { children: React.ReactNode }) {
  const { userId } = await auth();
  if (!userId) {
    redirect(`/sign-in?redirect_url=${encodeURIComponent('/partner')}`);
  }

  return (
    <div className="min-h-screen bg-[#050507] text-[#E2E8F0]">
      <header className="sticky top-0 z-50 border-b border-white/[0.08] bg-[#050507]/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-3 sm:gap-6">
            <Link href="/partner" className="flex shrink-0 items-center gap-2.5" aria-label="Partner dashboard home">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.png" alt="Next Call" className="h-7 w-auto" />
              <span className="hidden items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-zinc-400 sm:inline-flex">
                <BadgeCheck className="size-3 text-[#ff7a2e]" aria-hidden />
                Partner
              </span>
            </Link>
            <nav className="flex items-center gap-4 text-xs font-medium text-zinc-400 sm:gap-6" aria-label="Partner dashboard">
              <Link href="/partner" className="transition-colors hover:text-white">
                Overview
              </Link>
              <Link href="/partner/payouts" className="transition-colors hover:text-white">
                Payouts
              </Link>
              <Link
                href="/partner/assets"
                className="hidden transition-colors hover:text-white md:inline"
              >
                Assets
              </Link>
              <Link href="/partner/settings" className="transition-colors hover:text-white">
                Payout settings
              </Link>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <Link
              href="/partners"
              className="hidden items-center gap-1.5 text-xs font-medium text-zinc-400 transition-colors hover:text-white sm:inline-flex"
            >
              Program page
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
            <UserButton appearance={{ elements: { avatarBox: 'w-8 h-8' } }} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-8 sm:py-12">{children}</main>

      <footer className="mx-auto max-w-5xl border-t border-white/[0.06] px-4 py-6 text-[11px] text-zinc-600 sm:px-8">
        <p>
          Payouts are sent through Payoneer only. NextCall never asks for your bank, card, or Payoneer password.
        </p>
      </footer>
    </div>
  );
}
