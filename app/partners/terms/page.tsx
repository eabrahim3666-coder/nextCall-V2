import type { Metadata } from 'next';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, ArrowUpRight, FileText, ShieldCheck } from 'lucide-react';

import { PartnerShell } from '@/components/partners/PartnerShell';
import {
  PARTNER_ATTRIBUTION_WINDOW_DAYS,
  PARTNER_BASE_RATE_BPS,
  PARTNER_HOLD_DAYS,
  PARTNER_MIN_PAYOUT_CENTS,
  PARTNER_TERMS_STATUS,
  PARTNER_TERMS_VERSION,
} from '@/lib/partner/constants';
import { formatCents } from '@/lib/partner/money';

const RATE_LABEL = String(PARTNER_BASE_RATE_BPS / 100) + '%';
const MINIMUM_PAYOUT_LABEL = formatCents(PARTNER_MIN_PAYOUT_CENTS).replace('.00', '');
const IS_DRAFT = PARTNER_TERMS_STATUS === 'draft';

const SITE_URL = 'https://www.getnextcall.com';
const pageDescription =
  'The NextCall Partner Program Terms for V1: 20% commission on eligible net revenue, 90-day first-touch attribution, 30-day holds, and monthly Payoneer payouts.';

export const metadata: Metadata = {
  title: 'Partner Program Terms | Next Call',
  description: pageDescription,
  alternates: { canonical: SITE_URL + '/partners/terms' },
  openGraph: {
    title: 'NextCall Partner Program Terms',
    description: pageDescription,
    url: SITE_URL + '/partners/terms',
    siteName: 'NextCall',
    type: 'article',
  },
  twitter: {
    card: 'summary',
    title: 'NextCall Partner Program Terms',
    description: pageDescription,
  },
};

const SECTIONS = [
  ['scope', '1. Program scope and eligibility'],
  ['application', '2. Application and approval'],
  ['attribution', '3. Referral tracking and attribution'],
  ['commission', '4. Commission'],
  ['holds', '5. Holds, refunds, and chargebacks'],
  ['payouts', '6. Payouts'],
  ['taxes', '7. Taxes and currency'],
  ['marketing', '8. Marketing and disclosure'],
  ['prohibited', '9. Prohibited conduct'],
  ['termination', '10. Termination'],
  ['changes', '11. Changes to the program'],
  ['privacy', '12. Privacy and data'],
  ['disclaimers', '13. Disclaimers and liability'],
  ['contact', '14. Contact and governing law'],
] as const;

function TermSection({
  id,
  number,
  title,
  children,
}: {
  id: string;
  number: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-white/[0.08] pt-8">
      <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#ff7a2e]">
        {number}
      </p>
      <h2 className="mt-2 text-xl font-semibold tracking-[-0.02em] text-white sm:text-2xl">
        {title}
      </h2>
      <div className="mt-4 space-y-3 text-sm leading-relaxed text-zinc-400">
        {children}
      </div>
    </section>
  );
}

function List({ children }: { children: React.ReactNode }) {
  return <ul className="list-disc space-y-2 pl-5 marker:text-zinc-600">{children}</ul>;
}

export default function PartnerTermsPage() {
  return (
    <PartnerShell>
      <div className="mx-auto max-w-6xl px-5 pb-20 pt-12 sm:px-8 sm:pb-28 sm:pt-16">
        <Link
          href="/partners"
          className="inline-flex items-center gap-2 text-xs font-medium text-zinc-500 transition-colors hover:text-white"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          Back to the Partner Program
        </Link>

        <div className="mt-8 grid gap-10 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-16">
          <aside className="hidden lg:sticky lg:top-24 lg:block lg:self-start">
            <div className="rounded-2xl border border-white/[0.08] bg-[#0b0b0d] p-4">
              <div className="flex items-center gap-2 border-b border-white/[0.07] pb-3">
                <FileText className="size-4 text-[#ff7a2e]" aria-hidden />
                <p className="text-xs font-semibold text-zinc-300">Partner Terms</p>
              </div>
              <dl className="mt-3 space-y-2.5 text-[11px]">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-600">Version</dt>
                  <dd className="font-mono text-zinc-400">v{PARTNER_TERMS_VERSION}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-600">Status</dt>
                  <dd
                    className={
                      IS_DRAFT
                        ? 'rounded-full border border-amber-400/20 bg-amber-400/[0.06] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-amber-300'
                        : 'rounded-full border border-emerald-400/20 bg-emerald-400/[0.06] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-emerald-300'
                    }
                  >
                    {IS_DRAFT ? 'Draft' : 'Final'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-600">Payouts</dt>
                  <dd className="text-zinc-400">Payoneer · USD</dd>
                </div>
              </dl>

              <nav aria-label="On this page" className="mt-4 border-t border-white/[0.07] pt-3">
                <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-zinc-600">
                  On this page
                </p>
                <ul className="mt-2 space-y-1.5">
                  {SECTIONS.map(([id, label]) => (
                    <li key={id}>
                      <a
                        href={'#' + id}
                        className="block text-[11px] leading-snug text-zinc-500 transition-colors hover:text-zinc-200"
                      >
                        {label}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            </div>

            <div className="mt-3 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4">
              <ShieldCheck className="size-4 text-emerald-400" aria-hidden />
              <p className="mt-2 text-[11px] font-medium text-zinc-300">Questions?</p>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-600">
                Email{' '}
                <a
                  href="mailto:support@getnextcall.com"
                  className="text-zinc-400 underline decoration-white/20 underline-offset-2 hover:text-white"
                >
                  support@getnextcall.com
                </a>
                .
              </p>
            </div>
          </aside>

          <div className="min-w-0 max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#ff4b00]/25 bg-[#ff4b00]/[0.07] px-3 py-1.5 text-[11px] font-semibold text-[#ffb38f]">
              <FileText className="size-3.5" aria-hidden />
              NextCall Partner Program · V1
            </div>

            <h1 className="mt-5 text-4xl font-semibold tracking-[-0.045em] text-white sm:text-5xl">
              Partner Program Terms
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-zinc-400 sm:text-base">
              These terms describe the V1 referral partner program: a {RATE_LABEL}
              commission on eligible net revenue, first-touch attribution, and monthly
              Payoneer payouts.
            </p>

            {IS_DRAFT ? (
              <div className="mt-8 flex items-start gap-3 rounded-2xl border border-amber-400/20 bg-amber-400/[0.05] p-4 sm:p-5">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-300" aria-hidden />
                <div>
                  <p className="text-sm font-semibold text-amber-200">
                    Draft for legal review — not effective
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-amber-200/65">
                    This is the Version {PARTNER_TERMS_VERSION} draft of the Partner
                    Program Terms. It is under legal and tax review and does not create a
                    binding obligation until it is approved and published as final terms.
                    Program details may change before launch.
                  </p>
                </div>
              </div>
            ) : (
              <div className="mt-8 flex items-start gap-3 rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.05] p-4 sm:p-5">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-300" aria-hidden />
                <div>
                  <p className="text-sm font-semibold text-emerald-200">
                    Effective — Version {PARTNER_TERMS_VERSION}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-emerald-200/65">
                    These terms apply to the NextCall Partner Program from their effective
                    date. Continued participation means acceptance.
                  </p>
                </div>
              </div>
            )}

            <div className="mt-10 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4">
              <p className="text-xs leading-relaxed text-zinc-500">
                <strong className="font-medium text-zinc-300">In plain language:</strong>{' '}
                refer businesses that genuinely fit NextCall, disclose that you may earn a
                commission, and never use spam or misleading claims. We pay {RATE_LABEL} of
                eligible net revenue after a {PARTNER_HOLD_DAYS}-day hold, with a{' '}
                {MINIMUM_PAYOUT_LABEL} minimum, through Payoneer. Approval and payment are
                never guaranteed.
              </p>
            </div>

            <div className="mt-10 space-y-8">
              <TermSection id="scope" number="01" title="Program scope and eligibility">
                <p>
                  The NextCall Partner Program is a referral program. Partners are
                  independent contractors, not employees, agents, resellers, franchisees,
                  or legal representatives of NextCall.
                </p>
                <p>To participate, you must:</p>
                <List>
                  <li>be at least 18 years old and legally able to enter a contract;</li>
                  <li>
                    hold a valid partner account with accurate business and payout
                    information;
                  </li>
                  <li>be approved by NextCall and accept these terms;</li>
                  <li>
                    not be a NextCall employee, contractor, founder, or related entity;
                  </li>
                  <li>
                    not refer your own business, a business you own or control, an
                    existing NextCall customer, or a related party.
                  </li>
                </List>
                <p>
                  V1 is a referral-only program. It does not include reseller or
                  co-branded pages, tiered rates, coupons, a partner API, automated
                  payouts, multi-currency settlement, or white-label rights.
                </p>
              </TermSection>

              <TermSection id="application" number="02" title="Application and approval">
                <p>
                  You apply through the partner application with the information we
                  request, including your business details, promotion plan, Payoneer email,
                  tax form type, and acceptance of these terms.
                </p>
                <p>
                  Applications are reviewed manually. Approval is not automatic and is not
                  guaranteed. We may approve, reject, request more information, or close an
                  application. We may also decline applications that create fraud,
                  brand-safety, tax, or compliance risk.
                </p>
                <p>
                  One application per partner or business is permitted. Duplicate or
                  misleading applications may be rejected.
                </p>
              </TermSection>

              <TermSection
                id="attribution"
                number="03"
                title="Referral tracking and attribution"
              >
                <p>
                  Approved partners receive a unique referral link in the form
                  <span className="mx-1 rounded bg-white/[0.05] px-1.5 py-0.5 font-mono text-[11px] text-zinc-300">
                    /r/[code]
                  </span>
                  and a partner code starting with P. The backend attribution record is the
                  source of truth, not a browser cookie alone.
                </p>
                <List>
                  <li>
                    A valid first touch is captured when an eligible visitor clicks your
                    link. The signed referral cookie lasts {PARTNER_ATTRIBUTION_WINDOW_DAYS}{' '}
                    days.
                  </li>
                  <li>
                    <strong className="font-medium text-zinc-300">First touch wins.</strong>{' '}
                    A later partner click does not overwrite a valid attribution during the
                    window.
                  </li>
                  <li>
                    Once a business is validly attributed, the attribution persists for the
                    customer lifetime, including renewals, subject to these terms.
                  </li>
                  <li>
                    One customer or business can have only one partner. Existing customers,
                    self-referrals, related parties, and businesses sharing the same domain,
                    payment details, or payout details are not eligible.
                  </li>
                  <li>
                    A customer referral bonus and a partner commission are mutually
                    exclusive. If both would apply, the partner commission wins.
                  </li>
                  <li>
                    An admin override is allowed only with a documented reason and an audit
                    log.
                  </li>
                </List>
              </TermSection>

              <TermSection id="commission" number="04" title="Commission">
                <p>
                  The V1 base commission rate is <strong>{RATE_LABEL}</strong> of eligible
                  net revenue, or {PARTNER_BASE_RATE_BPS} basis points.
                </p>
                <p>Eligible net revenue is calculated from the finalized payment:</p>
                <div className="break-words rounded-xl border border-white/[0.07] bg-black/30 px-4 py-3 font-mono text-[11px] leading-relaxed text-zinc-400">
                  gross_cents = finalized payment total
                  <br />
                  eligible_cents = gross_cents − applicable_taxes − processing_fees
                  <br />
                  commission_cents = round(eligible_cents × {PARTNER_BASE_RATE_BPS} / 10000)
                </div>
                <p>
                  We use finalized payment totals. We do not calculate commission from a
                  frontend price, a plan price, or a locally estimated tax amount.
                </p>
                <List>
                  <li>
                    Commission is created only from a completed transaction. Trials,
                    top-ups, one-time fees, taxes, and processing fees are excluded from the
                    eligible base.
                  </li>
                  <li>
                    Renewals earn commission for the original attributed partner.
                  </li>
                  <li>
                    A commission record is an immutable snapshot of the rate, gross, tax,
                    fee, eligible amount, policy version, and currency.
                  </li>
                  <li>
                    Refunds and chargebacks reverse commission proportionally. If a
                    commission was already paid, the negative balance is carried forward
                    against future commissions.
                  </li>
                  <li>
                    There are no retroactive rate changes. A new policy version applies
                    only to future eligible transactions.
                  </li>
                </List>
              </TermSection>

              <TermSection id="holds" number="05" title="Holds, refunds, and chargebacks">
                <p>
                  Commissions are held for {PARTNER_HOLD_DAYS} days from the eligible
                  transaction before becoming available. The hold exists to account for
                  refunds, disputes, chargebacks, and fraud review.
                </p>
                <p>
                  If a payment is refunded, reversed, or charged back, the related
                  commission is reversed proportionally. Reversals may create a negative
                  balance. A negative balance is carried forward and offset against future
                  commissions.
                </p>
                <p>
                  We may delay or decline a payout while a transaction, refund, chargeback,
                  or fraud review is unresolved.
                </p>
              </TermSection>

              <TermSection id="payouts" number="06" title="Payouts">
                <p>
                  V1 payouts are manual, monthly, and sent through Payoneer in USD. The
                  minimum payout is {MINIMUM_PAYOUT_LABEL}, and only one payout request may
                  be open at a time.
                </p>
                <List>
                  <li>
                    Payout requests are due by the 5th of the month. We target payment by
                    the 20th, but timing is not guaranteed.
                  </li>
                  <li>
                    We may require a valid tax form and matching payout information before
                    releasing a payout.
                  </li>
                  <li>
                    NextCall only collects the email address associated with your Payoneer
                    account. We do not ask for your bank account number, card details, or
                    Payoneer password.
                  </li>
                  <li>
                    Payoneer is a third-party service. Its terms, limits, and fees apply.
                    NextCall is not responsible for Payoneer account restrictions or
                    delays.
                  </li>
                  <li>
                    We may adjust or withhold a payout to correct an error, comply with law,
                    or address suspected fraud, subject to applicable law.
                  </li>
                </List>
              </TermSection>

              <TermSection id="taxes" number="07" title="Taxes and currency">
                <p>
                  Partners are independent contractors and are responsible for their own
                  taxes, filings, and records. NextCall does not provide tax, legal, or
                  accounting advice.
                </p>
                <p>
                  We may request a tax form and valid payout information before paying
                  commission. We may withhold amounts where required by law.
                </p>
                <p>
                  V1 commissions and payouts are denominated in USD. Your bank or Payoneer
                  may apply currency conversion rates and fees. NextCall is not responsible
                  for those third-party charges.
                </p>
              </TermSection>

              <TermSection id="marketing" number="08" title="Marketing and disclosure">
                <p>
                  You must clearly and conspicuously disclose that you may earn a commission
                  whenever you promote NextCall with your referral link. The disclosure must
                  be placed near the recommendation, not hidden in a footer or behind a
                  link.
                </p>
                <List>
                  <li>
                    Never present a paid recommendation as an independent review or an
                    unbiased endorsement.
                  </li>
                  <li>
                    Do not promise guaranteed income, guaranteed savings, or specific
                    results. Do not make claims that NextCall cannot substantiate.
                  </li>
                  <li>
                    Do not use spam, unsolicited bulk messages, misleading subject lines, or
                    fake urgency.
                  </li>
                  <li>
                    Do not bid on NextCall trademarks or confusingly similar terms in paid
                    search or marketplaces without written permission.
                  </li>
                  <li>
                    Use NextCall names, logos, and marketing materials only as authorized.
                    Do not modify them to imply an endorsement, partnership, or reseller
                    relationship beyond this program.
                  </li>
                  <li>
                    Follow applicable advertising, consumer-protection, privacy, and tax
                    laws in your jurisdiction, including FTC disclosure guidance where it
                    applies.
                  </li>
                </List>
              </TermSection>

              <TermSection id="prohibited" number="09" title="Prohibited conduct">
                <p>The following conduct is prohibited and may result in immediate removal:</p>
                <List>
                  <li>
                    spam, misleading claims, guaranteed-income promises, or prohibited
                    incentive schemes;
                  </li>
                  <li>
                    fake, automated, incentivized, or fraudulent signups, clicks, or
                    transactions;
                  </li>
                  <li>cookie stuffing, cookie dropping, or attribution manipulation;</li>
                  <li>
                    self-referrals, duplicate accounts, related-party referrals, or
                    referring existing customers;
                  </li>
                  <li>
                    brand bidding, trademark misuse, impersonation, or confusingly similar
                    domains and social profiles;
                  </li>
                  <li>
                    scraping, reverse engineering, or attempting to access partner,
                    customer, billing, or admin data without authorization;
                  </li>
                  <li>
                    promoting NextCall to anyone who cannot lawfully use the service or in
                    violation of sanctions or export controls;
                  </li>
                  <li>any illegal, deceptive, or brand-damaging activity.</li>
                </List>
              </TermSection>

              <TermSection id="termination" number="10" title="Termination">
                <p>
                  Either party may terminate participation with 30 days written notice.
                  NextCall may terminate immediately for a material breach, fraud, legal
                  risk, or conduct that harms customers, partners, or the NextCall brand.
                </p>
                <p>
                  Approved but unpaid vested commissions remain payable after termination,
                  subject to holds, refunds, chargebacks, tax requirements, and fraud review.
                  Future commissions stop after termination.
                </p>
                <p>
                  After termination, you must stop using NextCall marks and remove your
                  referral links. Surviving clauses include payment, tax, confidentiality,
                  intellectual property, indemnity, limitation of liability, and dispute
                  resolution.
                </p>
              </TermSection>

              <TermSection id="changes" number="11" title="Changes to the program">
                <p>
                  We may update these terms, the commission rate, or program rules. Material
                  changes require at least 30 days notice. Changes are prospective.
                  Historical commission snapshots are not recalculated.
                </p>
                <p>
                  If you continue participating after the notice period, you accept the
                  updated terms. If you do not accept them, you may stop participating and
                  request payment of vested commissions.
                </p>
              </TermSection>

              <TermSection id="privacy" number="12" title="Privacy and data">
                <p>
                  We process partner account, application, payout, tax, and activity data to
                  operate the program, prevent fraud, comply with law, and communicate with
                  you. Our general{' '}
                  <Link
                    href="/privacy"
                    className="text-zinc-300 underline decoration-white/20 underline-offset-2 hover:text-white"
                  >
                    Privacy Policy
                  </Link>{' '}
                  also applies.
                </p>
                <p>
                  Partner-facing reports use business names only. We do not provide partners
                  with customer personal names, email addresses, phone numbers, call
                  recordings, transcripts, or other customer content. Do not attempt to
                  identify, contact, or profile referred customers.
                </p>
              </TermSection>

              <TermSection id="disclaimers" number="13" title="Disclaimers and liability">
                <p>
                  The program is provided on an as-is and as-available basis. NextCall does
                  not guarantee approval, traffic, conversions, revenue, or a specific
                  commission amount. Any example on the partner site is illustrative and is
                  not a projection.
                </p>
                <p>
                  To the maximum extent permitted by law, NextCall is not liable for
                  indirect, incidental, special, consequential, or punitive damages, or for
                  lost profits, arising from the program. Our aggregate liability for
                  commissions is limited to the eligible commission amount owed for the
                  relevant transaction. Nothing in these terms limits liability that cannot
                  be limited by law.
                </p>
              </TermSection>

              <TermSection id="contact" number="14" title="Contact and governing law">
                <p>
                  Questions about these terms or the program? Email{' '}
                  <a
                    href="mailto:support@getnextcall.com"
                    className="text-zinc-300 underline decoration-white/20 underline-offset-2 hover:text-white"
                  >
                    support@getnextcall.com
                  </a>
                  .
                </p>
                <p>
                  Governing law, dispute resolution, and the contracting entity will be
                  confirmed in the final approved terms. This draft does not select a
                  jurisdiction or create a binding agreement.
                </p>
              </TermSection>
            </div>

            <div className="mt-12 rounded-2xl border border-[#ff4b00]/20 bg-[#ff4b00]/[0.04] p-5 sm:p-6">
              <p className="text-sm font-semibold text-white">Ready to make the introduction?</p>
              <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-zinc-400">
                Applications are reviewed manually. We will contact you if there is a fit.
              </p>
              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                <Link
                  href="/partners/apply"
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-black transition-colors hover:bg-zinc-100"
                >
                  Start your application
                  <ArrowUpRight className="size-4" aria-hidden />
                </Link>
                <Link
                  href="/partners"
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-white/[0.14] px-5 py-3 text-sm font-medium text-zinc-300 transition-colors hover:border-white/30 hover:text-white"
                >
                  Back to program overview
                </Link>
              </div>
            </div>

            <p className="mt-6 text-[10px] leading-relaxed text-zinc-600">
              Version {PARTNER_TERMS_VERSION} · {IS_DRAFT ? 'Draft for legal review — not effective.' : 'Effective.'}{' '}
              This page is the current program terms draft and does not constitute legal
              advice. Program availability, commission, and payout terms remain subject to
              final legal and tax approval.
            </p>
          </div>
        </div>
      </div>
    </PartnerShell>
  );
}
