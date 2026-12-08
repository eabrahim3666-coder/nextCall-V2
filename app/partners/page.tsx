import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  BadgePercent,
  Ban,
  Check,
  ChevronDown,
  CircleDollarSign,
  Clock3,
  Fingerprint,
  Link2,
  LockKeyhole,
  Mail,
  Megaphone,
  Repeat2,
  ShieldCheck,
  Sparkles,
  TimerReset,
  Users,
  Wallet,
} from 'lucide-react';

import { PartnerShell } from '@/components/partners/PartnerShell';
import {
  PARTNER_ATTRIBUTION_WINDOW_DAYS,
  PARTNER_BASE_RATE_BPS,
  PARTNER_HOLD_DAYS,
  PARTNER_MIN_PAYOUT_CENTS,
  PARTNER_TERMS_STATUS,
} from '@/lib/partner/constants';
import { formatCents } from '@/lib/partner/money';

const IS_DRAFT = PARTNER_TERMS_STATUS !== 'approved';
const RATE_LABEL = String(PARTNER_BASE_RATE_BPS / 100) + '%';
const MINIMUM_PAYOUT_LABEL = formatCents(PARTNER_MIN_PAYOUT_CENTS).replace('.00', '');
const EXAMPLE_ELIGIBLE_CENTS = 10000;
const EXAMPLE_COMMISSION_CENTS = Math.round(
  (EXAMPLE_ELIGIBLE_CENTS * PARTNER_BASE_RATE_BPS) / 10000
);

const SITE_URL = 'https://www.getnextcall.com';
const pageDescription = IS_DRAFT
  ? 'Preview of the NextCall Partner Program. The legal terms are still under review, so applications and commission offers are not active yet.'
  : 'Refer businesses to NextCall and earn 20% of eligible net revenue, including renewals. 90-day first-touch attribution, monthly Payoneer payouts, and a $50 minimum.';

export const metadata: Metadata = {
  title: IS_DRAFT
    ? 'NextCall Partner Program — Preview, Terms in Review'
    : 'NextCall Partner Program — Earn 20% Recurring Commission',
  description: pageDescription,
  alternates: { canonical: SITE_URL + '/partners' },
  openGraph: {
    title: 'NextCall Partner Program',
    description: pageDescription,
    url: SITE_URL + '/partners',
    siteName: 'NextCall',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: 'NextCall Partner Program',
    description: pageDescription,
  },
};

const AUDIENCE_CARDS = [
  {
    icon: Users,
    title: 'Agencies & consultants',
    body: 'You already help local businesses grow. Give them a receptionist that answers every call and captures every lead, then earn when they subscribe.',
  },
  {
    icon: Megaphone,
    title: 'Creators & communities',
    body: 'Share tools you genuinely use with founders, operators, and US service businesses. Fit and honest promotion matter more than follower count.',
  },
  {
    icon: Sparkles,
    title: 'SaaS & workflow partners',
    body: 'If NextCall fits the way your customers already work, make the introduction and get rewarded for the customers you bring.',
  },
] as const;

const STEPS = [
  {
    icon: BadgeCheck,
    title: 'Apply',
    body: 'Tell us who you are, where you plan to promote NextCall, and how you will disclose the relationship. Every application is reviewed manually.',
  },
  {
    icon: Link2,
    title: 'Get your link',
    body: 'Once approved, you receive a unique partner code and referral link. Your click opens a 90-day first-touch attribution window.',
  },
  {
    icon: Megaphone,
    title: 'Make the intro',
    body: 'Share your link with businesses that would genuinely benefit. Always disclose that you may earn a commission.',
  },
  {
    icon: CircleDollarSign,
    title: 'Earn on payments',
    body: 'When a referred business pays, we calculate 20% of eligible net revenue. The commission becomes available after a 30-day hold.',
  },
] as const;

const TRUST_POINTS = [
  {
    icon: Fingerprint,
    title: 'First touch wins',
    body: 'Your 90-day link window establishes attribution. A later click never overwrites a valid first touch, and one business can have only one partner.',
  },
  {
    icon: Ban,
    title: 'No existing customers',
    body: 'Businesses that were already NextCall customers, plus self-referrals and related parties, are not eligible.',
  },
  {
    icon: BadgeCheck,
    title: 'Disclosure required',
    body: 'Tell your audience you may earn a commission. Never present a paid recommendation as an independent review.',
  },
  {
    icon: ShieldCheck,
    title: 'No spam or brand bidding',
    body: 'Fake signups, incentivized fraud, cookie stuffing, spam, unauthorized trademark use, and paid search brand bidding are prohibited.',
  },
  {
    icon: Repeat2,
    title: 'Renewals stay attributed',
    body: 'Once a business is validly attributed to you, the relationship persists across future payments, including renewals.',
  },
  {
    icon: TimerReset,
    title: 'Refunds reverse fairly',
    body: 'Refunds and chargebacks reduce commission proportionally. If a paid commission is later reversed, the difference carries forward.',
  },
] as const;

const FAQ_ITEMS = [
  {
    question: 'Who can join the NextCall Partner Program?',
    answer:
      'Partners are independent contractors who are 18 or older, can give accurate identity and payout information, and can promote NextCall honestly. You can join from any country if you can receive commission through a supported payment method, such as a Payoneer account in good standing. NextCall is sold to customers in the United States only, so referrals should be US businesses; that restriction does not limit where you live. You cannot refer your own business, a business you already own or control, or an existing NextCall customer.',
  },
  {
    question: 'How much is the commission?',
    answer:
      'The V1 base rate is 20% of eligible net revenue. Eligible net revenue is the finalized payment after applicable taxes and payment processing fees. We calculate the commission only from a completed, finalized transaction, never from an estimate or the advertised plan price.',
  },
  {
    question: 'How long does attribution last?',
    answer:
      'A valid first touch is captured when someone clicks your partner link. The attribution window is 90 days, and first touch wins. Once a business is validly attributed to you, the attribution persists across future payments, including renewals, subject to the program terms.',
  },
  {
    question: 'When and how do I get paid?',
    answer:
      'Commissions are held for ' +
      PARTNER_HOLD_DAYS +
      ' days and become available after that hold. Payouts are manual, monthly, and sent through Payoneer. You need at least ' +
      MINIMUM_PAYOUT_LABEL +
      ' in available commission to request a payout, and only one request can be open at a time.',
  },
  {
    question: 'Can I refer an existing NextCall customer?',
    answer:
      'No. Existing customers, self-referrals, related parties, and businesses that share the same domain, payment details, or payout details with you are not eligible. If a customer referral bonus and a partner commission could both apply, the partner commission wins.',
  },
  {
    question: 'Do I need to disclose that I am a partner?',
    answer:
      'Yes. Every recommendation, post, video, email, and page that includes your referral link must clearly disclose that you may earn a commission. Place the disclosure near the link or recommendation, not buried in a footer. Never present a paid recommendation as an independent review.',
  },
  {
    question: 'What is not allowed?',
    answer:
      'Spam, misleading claims, guaranteed-income promises, fake or incentivized signups, cookie stuffing, brand bidding on NextCall trademarks, unauthorized use of the NextCall name or logo, and promoting NextCall to people who cannot lawfully use it are all prohibited.',
  },
  {
    question: 'Do I need to share my bank details?',
    answer:
      'NextCall only collects the email address associated with your Payoneer account so a manual payout can be sent. We do not ask for your bank account number, card details, or Payoneer password. Payoneer is a third-party service with its own terms and fees.',
  },
  {
    question: 'Is approval automatic?',
    answer:
      'No. Applications are reviewed manually and approval is not guaranteed. We may reject an application, ask for more information, or suspend a partner account for policy violations or fraud risk.',
  },
  {
    question: 'How are taxes handled?',
    answer:
      'Partners are independent contractors and are responsible for their own taxes. We may require a tax form and valid payout information before releasing a payout. The program does not provide tax advice.',
  },
] as const;

const faqJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQ_ITEMS.map((item) => ({
    '@type': 'Question',
    name: item.question,
    acceptedAnswer: { '@type': 'Answer', text: item.answer },
  })),
};

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#ff7a2e]">
      {children}
    </p>
  );
}

export default function PartnersPage() {
  return (
    <PartnerShell>
      {!IS_DRAFT && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
        />
      )}

      <section className="relative overflow-hidden border-b border-white/[0.06]">
        <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 pb-20 pt-16 sm:px-8 sm:pb-28 sm:pt-24 lg:grid-cols-[1.08fr_0.92fr]">
          <div>
            {IS_DRAFT ? (
              <div className="mb-6 rounded-2xl border border-amber-400/20 bg-amber-400/[0.05] p-4">
                <p className="flex items-center gap-2 text-sm font-semibold text-amber-200">
                  <ShieldCheck className="size-4" aria-hidden />
                  Preview only — terms in legal review
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-amber-200/65">
                  Applications, referral tracking, and commission offers are not active
                  yet. The figures below are proposed and may change before launch.
                </p>
              </div>
            ) : null}

            <div className="inline-flex items-center gap-2 rounded-full border border-[#ff4b00]/25 bg-[#ff4b00]/[0.07] px-3 py-1.5 text-[11px] font-semibold text-[#ffb38f]">
              <Sparkles className="size-3.5 text-[#ff4b00]" aria-hidden />
              {IS_DRAFT ? 'NextCall Partner Program · Preview' : 'NextCall Partner Program · V1'}
            </div>

            <h1 className="mt-6 max-w-2xl text-[2.75rem] font-semibold leading-[1.04] tracking-[-0.045em] text-white sm:text-6xl lg:text-[4.15rem]">
              {IS_DRAFT ? 'A preview of the partner program.' : 'Recommend NextCall.'}
              <span className="ds-gradient-text mt-1 block">
                {IS_DRAFT ? 'Not open yet.' : 'Earn ' + RATE_LABEL + '.'}
              </span>
            </h1>

            <p className="mt-6 max-w-xl text-base leading-relaxed text-zinc-400 sm:text-lg">
              {IS_DRAFT
                ? 'We are finalizing the legal terms for a proposed ' + RATE_LABEL + ' lifetime commission on eligible net revenue, including renewals. You can review the proposed rules now; applications will open only after the final terms are approved.'
                : 'Turn your audience into recurring revenue. When a business you refer becomes a paying customer, you earn ' + RATE_LABEL + ' of eligible net revenue, including renewals.'}
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                href={IS_DRAFT ? '/partners/terms' : '/partners/apply'}
                className="group inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#ff4b00] to-[#ff7a2e] px-6 py-3.5 text-sm font-semibold text-white shadow-[0_16px_36px_-14px_rgba(255,75,0,0.85)] transition-all duration-200 hover:shadow-[0_20px_44px_-14px_rgba(255,75,0,1)] active:scale-[0.98]"
              >
                {IS_DRAFT ? 'Read the draft terms' : 'Apply to become a partner'}
                <ArrowRight
                  className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
                  aria-hidden
                />
              </Link>
              <Link
                href="#how-it-works"
                className="inline-flex items-center justify-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.02] px-6 py-3.5 text-sm font-medium text-zinc-300 transition-colors hover:border-white/25 hover:text-white"
              >
                See how it works
              </Link>
            </div>

            <div className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-[12px] text-zinc-500">
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-emerald-400" aria-hidden />
                {PARTNER_ATTRIBUTION_WINDOW_DAYS}-day first-touch window
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-emerald-400" aria-hidden />
                {MINIMUM_PAYOUT_LABEL} minimum payout
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-emerald-400" aria-hidden />
                Monthly Payoneer payouts
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-emerald-400" aria-hidden />
                Open to partners worldwide
              </span>
            </div>

            <p className="mt-6 max-w-lg text-[11px] leading-relaxed text-zinc-500">
              {IS_DRAFT
                ? 'This is not an offer, an open application, or a commission promise. The final Partner Program Terms must be approved before any partner is accepted or any commission is earned. '
                : 'Approval is required. Partners must clearly disclose that they may earn a commission. Commissions are not guaranteed and depend on eligible, completed payments. '}
              See the{' '}
              <Link
                href="/partners/terms"
                className="whitespace-nowrap text-zinc-400 underline decoration-white/20 underline-offset-2 hover:text-white"
              >
                {IS_DRAFT ? 'draft Partner Program Terms' : 'Partner Program Terms'}
              </Link>
              .
            </p>
          </div>

          <div className="relative mx-auto w-full max-w-md lg:mr-0">
            <div
              aria-hidden
              className="absolute -inset-8 -z-10 rounded-full bg-[#4F46E5]/20 blur-3xl"
            />
            <div className="relative overflow-hidden rounded-[28px] border border-white/[0.1] bg-[#0b0b0d] shadow-[0_32px_80px_-32px_rgba(0,0,0,0.9)]">
              <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-7 items-center justify-center rounded-lg bg-[#ff4b00]/10 text-[#ff7a2e]">
                    <BadgePercent className="size-4" aria-hidden />
                  </span>
                  <span className="text-xs font-semibold text-zinc-300">
                    {IS_DRAFT ? 'Proposed commission snapshot' : 'Commission snapshot'}
                  </span>
                </div>
                <span className="rounded-full border border-white/[0.08] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-zinc-600">
                  {IS_DRAFT ? 'Preview' : 'Illustration'}
                </span>
              </div>

              <div className="p-5 sm:p-6">
                <div className="flex items-end gap-2">
                  <span className="text-6xl font-semibold tracking-[-0.06em] text-white">
                    {RATE_LABEL}
                  </span>
                  <span className="mb-1.5 text-xs text-zinc-500">
                    of eligible net revenue
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-zinc-500">
                  Eligible net revenue is the finalized payment after applicable taxes
                  and processing fees.
                </p>

                <div className="mt-6 space-y-3 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-500">Example eligible net revenue</span>
                    <span className="font-mono text-zinc-300">
                      {formatCents(EXAMPLE_ELIGIBLE_CENTS)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-500">Commission rate</span>
                    <span className="font-mono text-zinc-300">{RATE_LABEL}</span>
                  </div>
                  <div className="border-t border-white/[0.07] pt-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-zinc-400">
                        {IS_DRAFT ? 'Example commission' : 'You earn'}
                      </span>
                      <span className="font-mono text-lg font-semibold text-[#ff9a66]">
                        {formatCents(EXAMPLE_COMMISSION_CENTS)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2">
                  <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
                    <Repeat2 className="size-3.5 text-zinc-500" aria-hidden />
                    <p className="mt-2 text-[11px] font-medium text-zinc-400">
                      Renewals included
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
                    <Wallet className="size-3.5 text-zinc-500" aria-hidden />
                    <p className="mt-2 text-[11px] font-medium text-zinc-400">
                      Monthly Payoneer
                    </p>
                  </div>
                </div>

                <p className="mt-3 flex items-center gap-1.5 text-[10px] font-medium text-emerald-300/80">
                  <Fingerprint className="size-3" aria-hidden />
                  First-touch protected · {PARTNER_ATTRIBUTION_WINDOW_DAYS}-day window
                </p>

                <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
                  Illustrative math only. Not a projection, promise, or guarantee of
                  income. Actual commissions depend on eligible payments and the
                  {IS_DRAFT ? ' final approved ' : ' '}
                  Partner Program Terms.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-white/[0.06] bg-white/[0.015]">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-px bg-white/[0.06] sm:grid-cols-4">
          {[
            [RATE_LABEL, IS_DRAFT ? 'proposed base rate' : 'base commission rate'],
            [PARTNER_ATTRIBUTION_WINDOW_DAYS + ' days', IS_DRAFT ? 'proposed first-touch window' : 'first-touch window'],
            [PARTNER_HOLD_DAYS + ' days', IS_DRAFT ? 'proposed commission hold' : 'commission hold'],
            [MINIMUM_PAYOUT_LABEL, IS_DRAFT ? 'proposed minimum payout' : 'minimum payout'],
          ].map(([value, label]) => (
            <div key={label} className="bg-[#050507] px-5 py-6 text-center sm:px-6">
              <p className="text-2xl font-semibold tracking-[-0.04em] text-white">
                {value}
              </p>
              <p className="mt-1 text-[11px] text-zinc-600">{label}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
        <div className="max-w-2xl">
          <SectionLabel>Who it is for</SectionLabel>
          <h2 className="mt-4 text-3xl font-semibold tracking-[-0.04em] text-white sm:text-4xl">
            Built for people who already have a reason to recommend NextCall.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-zinc-500 sm:text-base">
            You do not need a huge following. You need a relevant audience, an honest
            recommendation, and a clear disclosure.
          </p>
        </div>

        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {AUDIENCE_CARDS.map((card) => (
            <div
              key={card.title}
              className="group rounded-2xl border border-white/[0.08] bg-white/[0.02] p-6 transition-colors duration-300 hover:border-[#ff4b00]/30 hover:bg-[#ff4b00]/[0.03]"
            >
              <span className="flex size-10 items-center justify-center rounded-xl border border-white/[0.08] bg-black/40 text-[#ff7a2e]">
                <card.icon className="size-5" aria-hidden />
              </span>
              <h3 className="mt-5 text-base font-semibold text-white">{card.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-500">{card.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section
        id="how-it-works"
        className="scroll-mt-24 border-y border-white/[0.06] bg-white/[0.015]"
      >
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
            <div>
              <SectionLabel>{IS_DRAFT ? 'Proposed process' : 'How it works'}</SectionLabel>
              <h2 className="mt-4 text-3xl font-semibold tracking-[-0.04em] text-white sm:text-4xl">
                {IS_DRAFT
                  ? 'Four steps once the program opens.'
                  : 'Four steps from introduction to payout.'}
              </h2>
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-zinc-500">
                {IS_DRAFT
                  ? 'This is the proposed V1 flow. Nothing starts until the final legal terms are approved and applications open.'
                  : 'No tiers, no reseller commitments, and no confusing side deals. V1 is intentionally simple.'}
              </p>
              <Link
                href="/partners/terms"
                className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-[#ff9a66] transition-colors hover:text-[#ffb38f]"
              >
                {IS_DRAFT ? 'Read the draft terms' : 'Read the full program terms'}
                <ArrowUpRight className="size-4" aria-hidden />
              </Link>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {STEPS.map((step, index) => (
                <div
                  key={step.title}
                  className="relative rounded-2xl border border-white/[0.08] bg-[#0b0b0d] p-5 sm:p-6"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex size-9 items-center justify-center rounded-xl bg-[#ff4b00]/10 text-[#ff7a2e]">
                      <step.icon className="size-4" aria-hidden />
                    </span>
                    <span className="font-mono text-[10px] text-zinc-700">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                  </div>
                  <h3 className="mt-4 text-sm font-semibold text-white">{step.title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-500">
                    {step.body}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-[#ff4b00]/20 bg-[#ff4b00]/[0.04] px-5 py-4 text-xs leading-relaxed text-zinc-400 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-start gap-2.5">
              <Fingerprint className="mt-0.5 size-4 shrink-0 text-[#ff7a2e]" aria-hidden />
              <span>
                <strong className="font-medium text-zinc-200">First touch wins.</strong>{' '}
                A later click does not overwrite a valid attribution. Existing customers
                and self-referrals are excluded.
              </span>
            </p>
            <Link
              href="/partners/terms"
              className="shrink-0 font-medium text-[#ff9a66] hover:text-[#ffb38f]"
            >
              Attribution rules &rarr;
            </Link>
          </div>
        </div>
      </section>

      <section id="earnings" className="scroll-mt-24">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
          <div className="grid items-start gap-10 lg:grid-cols-2 lg:gap-16">
            <div>
              <SectionLabel>The economics</SectionLabel>
              <h2 className="mt-4 text-3xl font-semibold tracking-[-0.04em] text-white sm:text-4xl">
                A simple {RATE_LABEL}. Paid monthly.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-zinc-500 sm:text-base">
                We do not estimate commissions from the price on a checkout page. The
                number you see in your dashboard is based on the finalized payment.
              </p>

              <div className="mt-8 space-y-5">
                {[
                  {
                    icon: BadgePercent,
                    title: RATE_LABEL + ' of eligible net revenue',
                    body: 'Calculated as the finalized payment minus applicable taxes and payment processing fees.',
                  },
                  {
                    icon: Repeat2,
                    title: 'Renewals stay with the original partner',
                    body: 'Once a business is validly attributed, future eligible payments continue to support that attribution.',
                  },
                  {
                    icon: Clock3,
                    title: PARTNER_HOLD_DAYS + '-day commission hold',
                    body: 'Commissions become available after the hold window, giving refunds and disputes time to settle.',
                  },
                  {
                    icon: Wallet,
                    title: MINIMUM_PAYOUT_LABEL + ' minimum · monthly Payoneer',
                    body: 'Request a payout once your available balance clears the minimum. Payouts are reviewed and sent manually.',
                  },
                ].map((item) => (
                  <div key={item.title} className="flex gap-3.5">
                    <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.02] text-zinc-400">
                      <item.icon className="size-4" aria-hidden />
                    </span>
                    <div>
                      <h3 className="text-sm font-medium text-zinc-200">{item.title}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                        {item.body}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-3xl border border-white/[0.09] bg-[#0b0b0d] p-5 sm:p-7">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-600">
                    Commission formula
                  </p>
                  <h3 className="mt-1 text-lg font-semibold text-white">
                    How the number is built
                  </h3>
                </div>
                <span className="rounded-full border border-white/[0.08] px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.12em] text-zinc-600">
                  V1 policy
                </span>
              </div>

              <div className="mt-6 space-y-2 font-mono text-[11px] sm:text-xs">
                <div className="rounded-lg border border-white/[0.06] bg-black/30 px-3.5 py-3 text-zinc-400">
                  gross_payment
                  <span className="mt-1 block text-zinc-600">
                    finalized transaction total
                  </span>
                </div>
                <p className="text-center text-zinc-700">−</p>
                <div className="rounded-lg border border-white/[0.06] bg-black/30 px-3.5 py-3 text-zinc-400">
                  applicable_taxes + processing_fees
                  <span className="mt-1 block text-zinc-600">
                    not estimated from the frontend
                  </span>
                </div>
                <p className="text-center text-zinc-700">=</p>
                <div className="rounded-lg border border-emerald-400/15 bg-emerald-400/[0.04] px-3.5 py-3 text-emerald-300">
                  eligible_net_revenue
                  <span className="mt-1 block text-emerald-600">
                    the base for your commission
                  </span>
                </div>
                <p className="text-center text-zinc-700">×</p>
                <div className="rounded-lg border border-[#ff4b00]/20 bg-[#ff4b00]/[0.05] px-3.5 py-3 text-[#ffb38f]">
                  {RATE_LABEL} commission
                  <span className="mt-1 block text-[#a86f55]">
                    {formatCents(EXAMPLE_COMMISSION_CENTS)} on{' '}
                    {formatCents(EXAMPLE_ELIGIBLE_CENTS)} eligible
                  </span>
                </div>
              </div>

              <div className="mt-6 border-t border-white/[0.07] pt-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-600">
                  Payout path
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-1.5 text-[10px] text-zinc-500">
                  {['Payment', PARTNER_HOLD_DAYS + 'd hold', MINIMUM_PAYOUT_LABEL, 'Payoneer'].map(
                    (label, index) => (
                      <div key={label} className="flex items-center gap-1.5">
                        <span className="rounded-full border border-white/[0.08] bg-white/[0.02] px-2 py-1">
                          {label}
                        </span>
                        {index < 3 ? <span className="text-zinc-700">&rarr;</span> : null}
                      </div>
                    )
                  )}
                </div>
              </div>

              <Link
                href="/partners/terms"
                className="mt-6 inline-flex items-center gap-2 text-xs font-medium text-zinc-400 transition-colors hover:text-white"
              >
                Read the commission and payout terms
                <ArrowUpRight className="size-3.5" aria-hidden />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-white/[0.06] bg-white/[0.015]">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
          <div className="max-w-2xl">
            <SectionLabel>Program rules</SectionLabel>
            <h2 className="mt-4 text-3xl font-semibold tracking-[-0.04em] text-white sm:text-4xl">
              Designed for trust, not spam.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-zinc-500 sm:text-base">
              A referral only works when the recommendation is honest. These rules
              protect your audience, our customers, and the partners who follow them.
            </p>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {TRUST_POINTS.map((point) => (
              <div
                key={point.title}
                className="rounded-2xl border border-white/[0.08] bg-[#0b0b0d] p-5"
              >
                <point.icon className="size-4 text-[#ff7a2e]" aria-hidden />
                <h3 className="mt-3 text-sm font-semibold text-white">{point.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">
                  {point.body}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-6 flex flex-col gap-4 rounded-2xl border border-white/[0.08] bg-[#0b0b0d] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="flex items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-400/10 text-emerald-300">
                <LockKeyhole className="size-4" aria-hidden />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Your payout details stay minimal.
                </h3>
                <p className="mt-1 max-w-xl text-xs leading-relaxed text-zinc-500">
                  We collect a Payoneer email so a manual payout can be sent. NextCall
                  does not store your bank account, card details, or Payoneer password.
                </p>
              </div>
            </div>
            <Link
              href="/partners/terms"
              className="inline-flex shrink-0 items-center gap-2 text-xs font-medium text-zinc-400 hover:text-white"
            >
              See payout terms
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <div>
            <SectionLabel>Partner workspace</SectionLabel>
            <h2 className="mt-4 text-3xl font-semibold tracking-[-0.04em] text-white sm:text-4xl">
              One link. Clear numbers. No surprises.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-zinc-500 sm:text-base">
              Once approved, your partner dashboard shows what was clicked, what
              converted, what is pending, and what is ready for payout.
            </p>
            <div className="mt-7 grid gap-3 sm:grid-cols-2">
              {[
                'Clicks, signups, and conversion',
                'Pending vs. available commission',
                'A line-by-line commission ledger',
                'Monthly statements and payout status',
              ].map((item) => (
                <div
                  key={item}
                  className="flex items-start gap-2.5 text-xs text-zinc-400"
                >
                  <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-400" aria-hidden />
                  {item}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-3xl border border-white/[0.09] bg-[#0b0b0d] p-5 sm:p-6">
            <div className="flex items-center justify-between border-b border-white/[0.07] pb-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-600">
                  Partner dashboard
                </p>
                <p className="mt-1 text-sm font-semibold text-white">Overview</p>
              </div>
              <span className="rounded-full border border-white/[0.08] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-zinc-600">
                Preview
              </span>
            </div>

            <div className="mt-4 rounded-2xl border border-white/[0.07] bg-black/30 p-4">
              <p className="text-[10px] text-zinc-600">Your referral link</p>
              <div className="mt-2 flex items-center justify-between gap-3 rounded-lg border border-white/[0.07] bg-white/[0.02] px-3 py-2.5">
                <code className="truncate font-mono text-[11px] text-zinc-400">
                  getnextcall.com/r/PXXXXXXXX
                </code>
                <span className="shrink-0 rounded-full bg-white/[0.04] px-2 py-0.5 text-[9px] font-medium uppercase tracking-[0.1em] text-zinc-600">
                  Example
                </span>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2">
              {[
                ['Clicks', '—'],
                ['Signups', '—'],
                ['Available', '—'],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-3"
                >
                  <p className="text-[9px] uppercase tracking-[0.12em] text-zinc-600">
                    {label}
                  </p>
                  <p className="mt-1 font-mono text-base text-zinc-500">{value}</p>
                </div>
              ))}
            </div>

            <div className="mt-3 space-y-2">
              {[
                ['Commission ledger', 'Line-by-line snapshots'],
                ['Payout method', 'Payoneer · manual'],
                ['Next payout review', 'Monthly'],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="flex items-center justify-between rounded-lg border border-white/[0.06] px-3 py-2.5 text-[10px]"
                >
                  <span className="text-zinc-500">{label}</span>
                  <span className="text-zinc-400">{value}</span>
                </div>
              ))}
            </div>

            <p className="mt-4 text-[10px] leading-relaxed text-zinc-600">
              Preview only. Data appears after approval and once your first referral
              activity is tracked.
            </p>
          </div>
        </div>
      </section>

      <section
        id="faq"
        className="scroll-mt-24 border-t border-white/[0.06] bg-white/[0.015]"
      >
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
          <div className="grid gap-10 lg:grid-cols-[0.7fr_1.3fr] lg:gap-16">
            <div>
              <SectionLabel>FAQ</SectionLabel>
              <h2 className="mt-4 text-3xl font-semibold tracking-[-0.04em] text-white sm:text-4xl">
                Questions, answered plainly.
              </h2>
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-zinc-500">
                Still unsure? Email{' '}
                <a
                  href="mailto:support@getnextcall.com"
                  className="text-zinc-300 underline decoration-white/20 underline-offset-2 hover:text-white"
                >
                  support@getnextcall.com
                </a>{' '}
                {IS_DRAFT ? 'before applications open.' : 'before you apply.'}
              </p>
            </div>

            <div className="divide-y divide-white/[0.07] rounded-2xl border border-white/[0.08] bg-[#0b0b0d] px-5 sm:px-6">
              {FAQ_ITEMS.map((item) => (
                <details key={item.question} className="group py-1">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-left text-[13px] font-medium text-zinc-200 transition-colors hover:text-white [&::-webkit-details-marker]:hidden">
                    {item.question}
                    <ChevronDown
                      className="size-4 shrink-0 text-zinc-600 transition-transform duration-200 group-open:rotate-180"
                      aria-hidden
                    />
                  </summary>
                  <p className="pb-4 pr-8 text-xs leading-relaxed text-zinc-500">
                    {item.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
        <div className="relative overflow-hidden rounded-[28px] border border-[#ff4b00]/20 bg-[linear-gradient(135deg,rgba(255,75,0,0.12),rgba(79,70,229,0.10)_55%,rgba(0,0,0,0.2))] px-6 py-10 sm:px-10 sm:py-12">
          <div
            aria-hidden
            className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-[#ff4b00]/20 blur-3xl"
          />
          <div className="relative flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
            <div className="max-w-xl">
              <SectionLabel>{IS_DRAFT ? 'Program preview' : 'Make the introduction'}</SectionLabel>
              <h2 className="mt-3 text-3xl font-semibold tracking-[-0.04em] text-white sm:text-4xl">
                {IS_DRAFT ? 'Applications are not open yet.' : 'Ready to recommend NextCall?'}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-zinc-400">
                {IS_DRAFT
                  ? 'The Partner Program Terms are still under legal review. Read the proposed terms now; we will open applications only after the final version is approved.'
                  : 'Applications are reviewed manually. Tell us where you will promote NextCall and how you will disclose the partnership. We will contact you if there is a fit.'}
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-3 sm:flex-row md:flex-col">
              <Link
                href={IS_DRAFT ? '/partners/terms' : '/partners/apply'}
                className="group inline-flex items-center justify-center gap-2 rounded-full bg-white px-6 py-3.5 text-sm font-semibold text-black transition-all duration-200 hover:bg-zinc-100 active:scale-[0.98]"
              >
                {IS_DRAFT ? 'Read the draft terms' : 'Start your application'}
                <ArrowRight
                  className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
                  aria-hidden
                />
              </Link>
              <Link
                href="/partners/terms"
                className="inline-flex items-center justify-center gap-2 rounded-full border border-white/[0.14] px-6 py-3.5 text-sm font-medium text-zinc-300 transition-colors hover:border-white/30 hover:text-white"
              >
                <Mail className="size-4" aria-hidden />
                {IS_DRAFT ? 'Review program status' : 'Read program terms'}
              </Link>
            </div>
          </div>
          <p className="relative mt-6 text-[10px] leading-relaxed text-zinc-600">
            {IS_DRAFT
              ? 'This page is a preview, not an offer. No application is accepted and no commission is earned until the final Partner Program Terms are approved.'
              : 'Approval is not guaranteed. The program pays commission on eligible, completed payments only. This page is a summary; the Partner Program Terms control.'}
          </p>
        </div>
      </section>
    </PartnerShell>
  );
}
