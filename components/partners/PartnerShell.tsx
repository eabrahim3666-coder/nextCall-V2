import Link from 'next/link';
import { ArrowUpRight, Sparkles } from 'lucide-react';
import { PARTNER_TERMS_STATUS } from '@/lib/partner/constants';
import { isPartnerProgramEnabled } from '@/lib/partner/flags';

const APPLICATIONS_OPEN =
  PARTNER_TERMS_STATUS === 'approved' && isPartnerProgramEnabled();

const NAV_LINKS = [
  { href: '/partners#how-it-works', label: 'How it works' },
  { href: '/partners#earnings', label: 'Earnings' },
  { href: '/partners#faq', label: 'FAQ' },
] as const;

export function PartnerShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative isolate min-h-screen bg-[#050507] text-[#E2E8F0]">
      <a
        href="#partner-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-black"
      >
        Skip to content
      </a>

      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px]"
        style={{
          background:
            'radial-gradient(65% 80% at 50% 0%, rgba(79,70,229,0.18) 0%, rgba(255,75,0,0.05) 48%, transparent 82%)',
        }}
      />

      <header className="sticky top-0 z-50 border-b border-white/[0.08] bg-[#050507]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <Link href="/" className="flex shrink-0 items-center gap-3" aria-label="Next Call home">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="Next Call" className="h-7 w-auto sm:h-8" />
            <span className="hidden items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-zinc-400 sm:inline-flex">
              <Sparkles className="size-3 text-[#ff4b00]" aria-hidden />
              Partner Program
            </span>
          </Link>

          <nav className="hidden items-center gap-7 md:flex" aria-label="Partner program">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="text-[13px] font-medium text-zinc-400 transition-colors hover:text-white"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            <Link
              href="/partners/terms"
              className="hidden text-[13px] font-medium text-zinc-400 transition-colors hover:text-white sm:block"
            >
              Program terms
            </Link>
            <Link
              href={APPLICATIONS_OPEN ? '/partners/apply' : '/partners/terms'}
              className={
                APPLICATIONS_OPEN
                  ? 'group inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#ff4b00] to-[#ff7a2e] px-4 py-2.5 text-[13px] font-semibold text-white shadow-[0_10px_26px_-12px_rgba(255,75,0,0.75)] transition-all duration-200 hover:shadow-[0_14px_32px_-12px_rgba(255,75,0,0.95)] active:scale-[0.98]'
                  : 'group inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2.5 text-[13px] font-semibold text-zinc-300 transition-colors hover:border-white/30 hover:text-white'
              }
            >
              {APPLICATIONS_OPEN ? 'Apply now' : 'Preview draft terms'}
              <ArrowUpRight className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
            </Link>
          </div>
        </div>
      </header>

      <main id="partner-main" className="relative">
        {children}
      </main>

      <footer className="border-t border-white/[0.08] bg-black/40">
        <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-14">
          <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr]">
            <div>
              <Link href="/" className="inline-flex items-center gap-3" aria-label="Next Call home">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/logo.png" alt="Next Call" className="h-8 w-auto" />
              </Link>
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-zinc-500">
                The AI receptionist that answers every call, captures every lead, and
                keeps your business open 24/7.
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-zinc-600">Program</p>
              <div className="mt-4 flex flex-col gap-3 text-sm text-zinc-400">
                <Link href="/partners#how-it-works" className="transition-colors hover:text-white">
                  How it works
                </Link>
                <Link href="/partners#earnings" className="transition-colors hover:text-white">
                  Commission
                </Link>
                <Link href="/partners/apply" className="transition-colors hover:text-white">
                  {APPLICATIONS_OPEN ? 'Apply' : 'Application status'}
                </Link>
                <Link href="/partners/terms" className="transition-colors hover:text-white">
                  Partner terms
                </Link>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-zinc-600">Questions</p>
              <div className="mt-4 flex flex-col gap-3 text-sm text-zinc-400">
                <a href="mailto:support@getnextcall.com" className="transition-colors hover:text-white">
                  support@getnextcall.com
                </a>
                <Link href="/privacy" className="transition-colors hover:text-white">
                  Privacy policy
                </Link>
                <Link href="/terms" className="transition-colors hover:text-white">
                  Terms of service
                </Link>
              </div>
            </div>
          </div>

          <div className="mt-10 space-y-3 border-t border-white/[0.08] pt-6 text-[11px] leading-relaxed text-zinc-600">
            <p>
              <span className="font-semibold text-zinc-400">Affiliate disclosure:</span> If
              you join the NextCall Partner Program, you must clearly disclose that you
              may earn a commission when someone subscribes through your referral link.
              Never present a referral link as an unbiased recommendation.
            </p>
            <p>
              Participation is subject to application approval and the Partner Program
              Terms. Commissions are not guaranteed and depend on eligible, completed
              payments. Payoneer is a third-party service with its own terms.
            </p>
            <p>&copy; 2026 NextCall. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
