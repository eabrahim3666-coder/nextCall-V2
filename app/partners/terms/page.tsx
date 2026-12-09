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
import { LEGAL_ENTITY } from '@/lib/legal';

const RATE_LABEL = String(PARTNER_BASE_RATE_BPS / 100) + '%';
const MINIMUM_PAYOUT_LABEL = formatCents(PARTNER_MIN_PAYOUT_CENTS).replace('.00', '');
const IS_DRAFT = PARTNER_TERMS_STATUS === 'draft';

const SITE_URL = 'https://www.getnextcall.com';
const pageDescription = IS_DRAFT
  ? 'Draft NextCall Partner Program Terms reflecting owner-approved V1 decisions. Applications, referrals, and commission offers are not active until the owner publishes the final terms.'
  : `The NextCall Partner Program Terms for V1: ${RATE_LABEL} commission on eligible net revenue, ${PARTNER_ATTRIBUTION_WINDOW_DAYS}-day first-touch attribution, ${PARTNER_HOLD_DAYS}-day holds, and monthly Payoneer payouts.`;

export const metadata: Metadata = {
  title: IS_DRAFT ? 'Draft Partner Program Terms | Next Call' : 'Partner Program Terms | Next Call',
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
  ['suspension', '10. Suspension and fraud review'],
  ['termination', '11. Termination and unpaid commissions'],
  ['changes', '12. Changes to these terms'],
  ['ip', '13. Intellectual property and brand licence'],
  ['disclaimers', '14. Indemnity and limitation of liability'],
  ['authority', '15. No authority to bind NextCall'],
  ['privacy', '16. Privacy and data'],
  ['contact', '17. Governing law, disputes, and contact'],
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

            <div className="mt-6 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4 sm:p-5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
                Contracting entity and notices
              </p>
              <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                These Terms are between <strong className="font-medium text-zinc-200">NextCall</strong>,
                a sole proprietorship owned and operated from Bangladesh and registered
                under Trade Licence No. TRAD/BCC/30653/2026, with its business address for
                notices at Holding No 0042, Bhuyian Mansion, Fakirbari Road, Barishal Sadar,
                Barishal - 8200, Bangladesh (“NextCall”, “we”, “us”), and the approved
                partner (“Partner”, “you”). NextCall is not a US company, LLC, or
                corporation.
              </p>
              <dl className="mt-3 grid gap-1.5 text-xs text-zinc-500 sm:grid-cols-[150px_minmax(0,1fr)]">
                <dt>Legal form</dt>
                <dd className="text-zinc-400">{LEGAL_ENTITY.legalForm}</dd>
                <dt>Trade name</dt>
                <dd className="text-zinc-400">{LEGAL_ENTITY.tradeName}</dd>
                <dt>Proprietor</dt>
                <dd className="text-zinc-400">{LEGAL_ENTITY.proprietor}</dd>
                <dt>Trade Licence</dt>
                <dd className="text-zinc-400">
                  {LEGAL_ENTITY.licenceNumber}, issued by {LEGAL_ENTITY.licenceAuthority} on{' '}
                  {LEGAL_ENTITY.licenceIssuedOn} and valid until {LEGAL_ENTITY.licenceValidUntil}
                </dd>
                <dt>Business address</dt>
                <dd className="text-zinc-400">{LEGAL_ENTITY.address}</dd>
                <dt>Support</dt>
                <dd className="text-zinc-400">{LEGAL_ENTITY.supportEmail}</dd>
              </dl>
              <p className="mt-2 text-[11px] leading-relaxed text-zinc-600">
                These details are taken from NextCall&rsquo;s E-Trade Licence (online copy)
                issued by {LEGAL_ENTITY.licenceAuthority}. Trade licences in Bangladesh are
                renewed annually, and the current one is valid until{' '}
                {LEGAL_ENTITY.licenceValidUntil}. Website: {LEGAL_ENTITY.website}
              </p>
            </div>

            {IS_DRAFT ? (
              <div className="mt-8 flex items-start gap-3 rounded-2xl border border-amber-400/20 bg-amber-400/[0.05] p-4 sm:p-5">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-300" aria-hidden />
                <div>
                  <p className="text-sm font-semibold text-amber-200">
                    Draft — owner-approved V1 wording, not yet effective
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-amber-200/65">
                    This is the Version {PARTNER_TERMS_VERSION} draft of the Partner
                    Program Terms. The wording reflects owner-approved V1 business
                    decisions and does not create a binding obligation until the owner
                    publishes it as final. No application, referral, or commission is
                    active under this draft.
                    The effective date will be published here when the final terms are
                    approved. Program details may change before launch.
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
                {IS_DRAFT
                  ? 'this is a preview of the proposed program. The legal terms are still under review, so applications, referral tracking, and commission offers are not active yet. When approved, the final terms will explain the rate, hold, payout, and disclosure rules.'
                  : 'refer businesses that genuinely fit NextCall, disclose that you may earn a commission, and never use spam or misleading claims. We pay ' + RATE_LABEL + ' of eligible net revenue after a ' + PARTNER_HOLD_DAYS + '-day hold, with a ' + MINIMUM_PAYOUT_LABEL + ' minimum, through Payoneer. Approval and payment are never guaranteed.'}
              </p>
            </div>

            <div className="mt-10 space-y-8">
              <TermSection id="scope" number="01" title="Program scope and eligibility">
                <p>
                  The NextCall Partner Program is a referral program. Partners are
                  independent contractors, not employees, agents, resellers, franchisees,
                  or legal representatives of NextCall.
                </p>
                <p>
                  <strong className="font-medium text-zinc-300">Where partners can join.</strong>{' '}
                  You may apply from any country if you can promote NextCall legitimately
                  and receive commission through a supported payment method. Your country is
                  separate from where NextCall sells: the NextCall service is currently
                  offered to customers in the United States only, with US (+1) phone
                  numbers, so referrals should be US businesses. That customer restriction
                  does not limit where a partner may live or work from.
                </p>
                <p>To participate, you must:</p>
                <List>
                  <li>be at least 18 years old and legally able to enter a contract;</li>
                  <li>
                    give accurate identity, business, and payout information; fake or
                    impersonated applications are rejected;
                  </li>
                  <li>
                    be a valid Payoneer customer in good standing, able to receive USD
                    payments at the Payoneer email you give us; if a payment method is not
                    supported or the payment provider blocks the payment, a payout cannot be
                    promised;
                  </li>
                  <li>
                    not be subject to applicable sanctions or payment restrictions, and not
                    refer anything in breach of them;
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
                  Referrals must be businesses that can lawfully use the service in the
                  supported market. If you are unsure whether your country or payment method
                  is supported, ask us before promoting.
                </p>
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
                  brand-safety, sanctions, tax, or compliance risk, or where we cannot pay
                  commission to the payout method offered.
                </p>
                <p>
                  One application per partner or business is permitted. Duplicate or
                  misleading applications may be rejected.
                </p>

                <p><strong className="font-medium text-zinc-200">What you agree to when you apply.</strong></p>
                <p>
                  When you apply, you confirm that the information you give is accurate and
                  that you accept these Partner Program Terms, the NextCall Privacy Policy,
                  and the disclosure rules in Section 08. You also agree to receive service
                  and program emails about your application, your referral link, and your
                  payouts at the email address you provide.
                </p>
                <p>
                  Marketing consent is separate. We do not add you to product or promotional
                  mailing lists because you applied, and you can withdraw any optional
                  marketing consent at any time without affecting your application.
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
                <p>
                  <strong className="font-medium text-zinc-300">Lifetime commission.</strong>{' '}
                  Subject to this section and Section 11, your {RATE_LABEL} rate stays
                  attached to every validly attributed customer for as long as that
                  customer keeps paying for NextCall. “Lifetime” means the duration of
                  that customer relationship under these Terms. It ends only if NextCall
                  terminates your account for fraud, a material breach, legal or
                  sanctions risk, or if the program is discontinued. Choosing to leave
                  the program yourself does not end it (see Section 11). The rate is
                  never paid twice on one payment, and a refund, chargeback, or reversed
                  payment removes the commission for that payment.
                </p>
                <p>
                  Your rate is recorded in your partner account when you are approved. A
                  later program-wide rate change applies only to partners approved after its
                  effective date and does not reduce the rate recorded for your existing
                  attributions, unless you agree in writing.
                </p>
                <p>Eligible net revenue is calculated from the finalized payment:</p>
                <div className="break-words rounded-xl border border-white/[0.07] bg-black/30 px-4 py-3 font-mono text-[11px] leading-relaxed text-zinc-400">
                  finalized_gross_cents = finalized payment total
                  <br />
                  eligible_cents = finalized_gross_cents − applicable_taxes − processing_fees
                  <br />
                  commission_cents = round(eligible_cents × {PARTNER_BASE_RATE_BPS} / 10000)
                </div>
                <p>
                  We use finalized payment totals. We do not calculate commission from a
                  frontend price, a plan price, or a locally estimated tax amount.
                </p>
                <p>
                  <strong className="font-medium text-zinc-300">applicable_taxes</strong> is
                  the transaction tax Paddle collected from the customer and records on the
                  finalized transaction. <strong className="font-medium text-zinc-300">processing_fees</strong>{' '}
                  is Paddle&apos;s own payment processing fee on that same transaction. They
                  are separate amounts, each deducted once — one is never taken out of the
                  other. If Paddle has not recorded one of them, the commission stays
                  pending until it does instead of being estimated.
                </p>
                <p>
                  Client-facing fees charged by Paddle, our Merchant of Record, are handled
                  on NextCall’s side and are never shown to you as a line item. Your
                  dashboard shows the eligible amount and the commission that follows from
                  it, so you can check the result yourself.
                </p>
                <List>
                  <li>
                    Commission is created only from a completed transaction. Trials,
                    top-ups, one-time fees, taxes, and processing fees are excluded from the
                    eligible base.
                  </li>
                  <li>
                    Renewals of the same attributed customer subscription earn commission
                    for the original partner, including after an upgrade or downgrade.
                  </li>
                  <li>
                    <strong className="font-medium text-zinc-300">Upgrades and downgrades:</strong>{' '}
                    commission follows the amount actually paid for each finalized billing
                    period. An upgrade increases the base only from the date the higher
                    amount is charged; a downgrade reduces it from the next billing period.
                    We do not add a retroactive true-up, bonus, or clawback for a plan change.
                  </li>
                  <li>
                    <strong className="font-medium text-zinc-300">Discounts and credits:</strong>{' '}
                    commission is calculated on the amount actually paid after coupons,
                    discounts, credits, and prorations. Free, complimentary, or fully
                    discounted periods have no eligible base.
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
                    Historical commission snapshots are not recalculated. A new policy
                    version applies prospectively; it does not reduce a rate already
                    recorded for an existing attribution.
                  </li>
                  <li>
                    When your participation ends, only commissions earned from transactions
                    completed before the effective termination time remain payable under
                    Section 11. Renewals and other transactions completed afterwards do
                    not earn commission.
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
                    Payoneer is a third-party service. Its terms, country availability,
                    limits, and fees apply. We can pay only to a partner who is a valid
                    Payoneer customer in good standing; if Payoneer does not support your
                    country or blocks the payment, we cannot promise or complete a payout
                    through it.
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
                  taxes, filings, and records, including any tax that applies in your own
                  country. NextCall does not provide tax, legal, or accounting advice.
                </p>
                <p>
                  To meet our own tax obligations, we may ask for tax information or
                  documentation before paying commission. The documents we ask for depend on
                  your country and status, and we may withhold amounts where required by law.
                </p>
                <p>
                  <strong className="font-medium text-zinc-300">
                    [OWNER-APPROVED V1 — not a legal opinion] US withholding and
                    information returns.
                  </strong>{' '}
                  NextCall is a sole proprietorship operated from Bangladesh and is not a US
                  company. Whether NextCall must collect a US tax form or file a US
                  information return depends on the partner’s country and status, so no
                  single form is mandatory for every partner and no commission is held back
                  only because a form has not been filed. We ask for what a specific payout
                  requires under applicable law and nothing more.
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
                <p>
                  <strong className="font-medium text-zinc-300">FTC affiliate disclosure.</strong>{' '}
                  Where the US Federal Trade Commission rules apply, a clear and conspicuous
                  disclosure must appear before or at the point of the recommendation, in the
                  same language and format as the claim. Use plain wording such as “I may earn
                  a commission if you sign up through my link” or “Paid partner.” A buried
                  hashtag, a link to a disclosure page, or a disclosure only in a video
                  description may not be enough. Platform-branded paid-partnership tools do
                  not replace your own clear disclosure. Do not describe a paid promotion as
                  an independent review.
                </p>
                <p>
                  <strong className="font-medium text-zinc-300">Email and CAN-SPAM.</strong>{' '}
                  You are the sender of your own emails, not NextCall. If you email US
                  recipients, comply with the CAN-SPAM Act: use accurate From, subject, and
                  routing information; identify the message as an advertisement where
                  required; include your valid physical postal address; provide a working
                  opt-out; honour opt-outs within 10 business days; and do not send to an
                  address after the recipient has opted out. Do not use deceptive subject
                  lines or purchased lists that were obtained unlawfully. Every partner email
                  must include a clear commission disclosure and an unsubscribe link that
                  works without requiring a password or payment.
                </p>
                <p>
                  For SMS, WhatsApp, or other messaging, obtain the consent required by
                  applicable law, identify yourself, and honour opt-outs immediately. If you
                  are unsure whether a channel or list is permitted, ask us before sending.
                </p>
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

              <TermSection id="suspension" number="10" title="Suspension and fraud review">
                <p>
                  We may suspend a partner account, referral tracking, dashboard access, or
                  payouts while we investigate suspected fraud, a chargeback pattern, a
                  material policy breach, a legal or sanctions risk, or conduct that may harm
                  customers or the NextCall brand. Where lawful and practical, we will tell
                  you the reason and give you a chance to respond.
                </p>
                <p>
                  Suspension is temporary and is not termination. During a fraud review, we
                  may hold commission connected to the transactions under review. Valid
                  commissions that are not connected to the review continue to mature and be
                  paid under these Terms.
                </p>
                <p>
                  If the review clears the activity, we will reinstate the account and
                  release valid held commission. If it confirms fraud or a material breach,
                  we may terminate participation and void only the affected commission, to
                  the extent permitted by law. We will not use a review as a pretext to keep
                  commission that is validly owed.
                </p>

                <p><strong className="font-medium text-zinc-200">When your partner account can be restricted.</strong></p>
                <p>
                  NextCall is operated by its proprietor, and partner accounts are reviewed
                  by a small team. A partner account can be restricted in these cases:
                </p>
                <List>
                  <li>
                    <strong className="font-medium text-zinc-300">Unverified identity or payout data.</strong>{' '}
                    The account, business, Payoneer email, or tax details cannot be verified
                    or do not match.
                  </li>
                  <li>
                    <strong className="font-medium text-zinc-300">Fraud or self-referral.</strong>{' '}
                    Fake signups, paid reviews, cookie manipulation, referring your own
                    business or a related business, or any attempt to influence attribution.
                  </li>
                  <li>
                    <strong className="font-medium text-zinc-300">Prohibited conduct.</strong>{' '}
                    Spam, misleading claims, undisclosed commission, brand misuse, or a
                    breach of these terms.
                  </li>
                  <li>
                    <strong className="font-medium text-zinc-300">Legal, sanctions, or payment limits.</strong>{' '}
                    A legal obligation, a sanctions check, or a Payoneer restriction that
                    prevents payment.
                  </li>
                  <li>
                    <strong className="font-medium text-zinc-300">Inactivity or repeated errors.</strong>{' '}
                    A partner account with no referral activity for twelve months, or
                    repeated payment-error returns, may be paused until you confirm you
                    still want to participate.
                  </li>
                </List>
                <p>
                  A restriction does not take away commission that was already earned and
                  valid, except where the restriction is caused by fraud or a breach that
                  affects that commission. You can contact us at{' '}
                  {LEGAL_ENTITY.supportEmail} to ask about a restriction, and you may close
                  your own partner account at any time by writing to that address. Closing
                  an account is handled by the partner team; there is no self-service
                  closing control in the dashboard.
                </p>
              </TermSection>

              <TermSection id="termination" number="11" title="Termination and unpaid commissions">
                <p>
                  Either party may terminate participation with 30 days’ written notice.
                  NextCall may terminate immediately for fraud, a material uncured breach,
                  legal or sanctions risk, or conduct that harms customers, partners, or the
                  NextCall brand.
                </p>
                <p>
                  <strong className="font-medium text-zinc-300">Earned and valid unpaid commission.</strong>{' '}
                  A commission is earned when an eligible transaction of an attributed
                  customer is completed while this Section 11 permits it, and the payment is
                  not refunded, reversed, charged back, or tainted by fraud. A commission
                  is valid when it has passed the hold, is not subject to a good-faith
                  dispute, and any required tax and payout verification is complete.
                  Valid unpaid commission remains payable after termination in the normal
                  monthly cycle, even if the partner account is closed.
                </p>
                <p>
                  <strong className="font-medium text-zinc-300">Leaving the program yourself.</strong>{' '}
                  You can end your participation by writing to{' '}
                  {LEGAL_ENTITY.supportEmail} with 30 days’ notice. The partner team
                  records your account as left; there is no self-service leaving control in
                  the dashboard. After you leave, commission keeps accruing on renewals of
                  customers already attributed to you while their subscriptions stay
                  active, and the dashboard stays open for your ledger, statements, payout
                  details, and payout requests so that balance can be withdrawn. Referral
                  links stop working, you stop receiving new customers, and new customer
                  relationships do not earn commission after you leave.
                </p>
                <p>
                  <strong className="font-medium text-zinc-300">Termination by NextCall.</strong>{' '}
                  If we terminate your participation, we will give you written reasons, and
                  you may ask for a human review. No commission is earned on a renewal or
                  other transaction completed after the effective termination time, except
                  commission already earned or valid at that time, which stays payable. If
                  we terminate for fraud or an uncured material breach, we may withhold or
                  void commission connected to the affected conduct and set off amounts
                  caused by that conduct; commission unrelated to the cause and otherwise
                  valid remains payable.
                </p>
                <p>
                  <strong className="font-medium text-zinc-300">Program discontinuation.</strong>{' '}
                  If NextCall discontinues the program generally, we will give at least 30
                  days’ notice and pay valid commission earned before the effective date.
                  No commission is earned from transactions completed after that date.
                </p>
                <p>
                  After termination, you must stop using NextCall marks and remove referral
                  links and partner-only assets. Payment, tax, confidentiality, intellectual
                  property, indemnity, limitation of liability, and dispute clauses survive.
                </p>
              </TermSection>

              <TermSection id="changes" number="12" title="Changes to these terms">
                <p>
                  We may update these Terms, the program rules, or the base commission rate.
                  For a material change, we will give at least 30 days’ notice by email to the
                  address on your partner account and by a dashboard or website notice. The
                  notice will state the change and its effective date. We may make a shorter
                  change where required by law, to address security or fraud, or to correct a
                  clear error, but we will explain why.
                </p>
                <p>
                  Changes are prospective. The rate, hold period, attribution window, and
                  minimum payout recorded in your partner account when you were approved are
                  not reduced for customers validly attributed before the effective date.
                  Historical commission snapshots are not recalculated. A program-wide rate
                  change applies to partners approved after its effective date and does not
                  reduce your recorded rate unless you agree in writing.
                </p>
                <p>
                  If you do not accept a material change, you may stop participating before
                  its effective date and request payment of valid earned commission. If you
                  continue participating after the effective date, you accept the updated
                  Terms. Nothing in this section removes a right that mandatory law says
                  cannot be removed.
                </p>
              </TermSection>

              <TermSection id="ip" number="13" title="Intellectual property and brand licence">
                <p>
                  NextCall owns the NextCall name, logo, marks, product screenshots, copy,
                  and all related goodwill. We grant you a limited, revocable, non-exclusive,
                  non-transferable, royalty-free licence to use only the approved partner
                  assets, only during your participation, and only to promote NextCall in the
                  manner described in the partner marketing guide.
                </p>
                <p>You may not:</p>
                <List>
                  <li>alter, crop, recolour, or combine an approved mark in a misleading way;</li>
                  <li>
                    register or use a domain, social handle, ad keyword, or business name
                    that is confusingly similar to NextCall;
                  </li>
                  <li>
                    bid on NextCall brand terms, impersonate NextCall staff, or suggest that
                    you are NextCall;
                  </li>
                  <li>
                    use the marks after suspension or termination, or in a way that damages
                    the marks or implies an endorsement you do not have.
                  </li>
                </List>
                <p>
                  All goodwill from your use of the marks belongs to NextCall. We may revoke
                  the licence at any time if we reasonably believe your use is misleading,
                  unlawful, or harmful. You retain ownership of your own original content,
                  and you are responsible for having the rights needed to use it.
                </p>
              </TermSection>

              <TermSection id="disclaimers" number="14" title="Indemnity and limitation of liability">
                <p>
                  <strong className="font-medium text-zinc-300">Indemnity.</strong> You will
                  defend, indemnify, and hold harmless NextCall, its proprietor, employees,
                  and contractors from third-party claims, losses, liabilities, damages,
                  costs, and reasonable legal fees arising from: your marketing, content,
                  audience, or website; your breach of these Terms or applicable law; your
                  tax or payout representations; or your infringement or misuse of
                  intellectual property or personal data.
                </p>
                <p>
                  We will notify you of a covered claim and may control its defence. You will
                  cooperate, and you may not settle a claim in a way that admits NextCall’s
                  fault or imposes a non-monetary obligation on NextCall without our written
                  consent.
                </p>
                <p>
                  <strong className="font-medium text-zinc-300">Disclaimer.</strong> The
                  program is provided on an as-is and as-available basis. NextCall does not
                  guarantee approval, traffic, conversions, revenue, or a specific commission
                  amount. Examples on the partner site are illustrative, not projections.
                </p>
                <p>
                  <strong className="font-medium text-zinc-300">Liability cap.</strong> To the
                  maximum extent permitted by law, NextCall is not liable for indirect,
                  incidental, special, consequential, or punitive damages, or for lost
                  profits, arising from the program. Our aggregate liability arising from the
                  program will not exceed the greater of (a) the total commission we paid or
                  owed you in the three months before the event giving rise to the claim, or
                  (b) US$100. This cap does not apply to fraud or wilful misconduct, death or
                  personal injury, or liability that cannot be limited by law, and it does not
                  reduce valid earned commission that we owe you.
                </p>
              </TermSection>

              <TermSection id="authority" number="15" title="No authority to bind NextCall">
                <p>
                  You are an independent contractor. Nothing in these Terms creates an
                  employment, agency, partnership, joint venture, franchise, or fiduciary
                  relationship. You have no authority to bind NextCall, sign a contract for
                  us, collect payment from a customer, quote a price, promise a feature,
                  offer a discount, or make a representation about NextCall that we have not
                  approved in writing.
                </p>
                <p>
                  All customer purchases are made directly with NextCall through Paddle as
                  Merchant of Record. You must direct pricing, billing, refund, and product
                  questions to NextCall and may not hold yourself out as authorised to
                  resolve them. You are responsible for your own taxes, insurance, and
                  business expenses.
                </p>
              </TermSection>

              <TermSection id="privacy" number="16" title="Privacy and data">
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
                  also applies. Referral links use a signed first-touch cookie, and the
                  Privacy Policy explains the {PARTNER_ATTRIBUTION_WINDOW_DAYS}-day tracking
                  window.
                </p>
                <p>
                  Partner-facing reports use business names only. We do not provide partners
                  with customer personal names, email addresses, phone numbers, call
                  recordings, transcripts, or other customer content. Do not attempt to
                  identify, contact, or profile referred customers.
                </p>
              </TermSection>

              <TermSection id="contact" number="17" title="Governing law, disputes, and contact">
                <p>
                  These Terms and any dispute arising from them or the program are governed
                  by the laws of Bangladesh, without regard to conflict-of-law rules.
                </p>
                <p>
                  <strong className="font-medium text-zinc-300">Dispute process.</strong>{' '}
                  Before starting court proceedings, send a written notice describing the
                  dispute and the remedy you seek to{' '}
                  <a
                    href="mailto:support@getnextcall.com"
                    className="text-zinc-300 underline decoration-white/20 underline-offset-2 hover:text-white"
                  >
                    support@getnextcall.com
                  </a>
                  . The parties will try in good faith for 30 days to resolve it. Either party
                  may seek urgent injunctive relief or enforce intellectual-property rights
                  without waiting for that period.
                </p>
                <p>
                  Subject to mandatory law, the courts located in Barishal, Bangladesh have
                  exclusive jurisdiction over a dispute that is not resolved through the
                  process above.
                </p>
                <p>
                  <strong className="font-medium text-zinc-300">Notices.</strong> We may
                  notify you at the email address on your partner account or through the
                  partner dashboard. Legal notices to NextCall must be sent to
                  support@getnextcall.com and to NextCall, Holding No 0042, Bhuyian Mansion,
                  Fakirbari Road, Barishal Sadar, Barishal - 8200, Bangladesh.
                </p>
                <p>
                  <strong className="font-medium text-zinc-300">
                    [OWNER-APPROVED V1 — not a legal opinion] Governing law and
                    jurisdiction.
                  </strong>{' '}
                  Bangladesh law and the courts of Barishal apply because NextCall is operated
                  from there as a sole proprietorship and is not a US company. A partner may
                  live in any country, so a court where you live may apply a mandatory law
                  that this clause cannot override; that possibility is not excluded by the
                  paragraph above.
                </p>
                <p>
                  If a provision is unenforceable, the rest remains in effect. A failure to
                  enforce a provision is not a waiver. You may not assign these Terms without
                  our written consent; we may assign them to a successor or in connection with
                  a reorganisation. These Terms and the documents they reference are the
                  entire agreement about the program. The English version controls.
                </p>
              </TermSection>
            </div>

            <div className="mt-12 rounded-2xl border border-[#ff4b00]/20 bg-[#ff4b00]/[0.04] p-5 sm:p-6">
              <p className="text-sm font-semibold text-white">
                {IS_DRAFT ? 'This program is not open yet.' : 'Ready to make the introduction?'}
              </p>
              <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-zinc-400">
                {IS_DRAFT
                  ? 'The terms are drafted and waiting for the owner to publish them. Applications and commission offers are not active. You can review the proposed program and return when the final terms are published.'
                  : 'Applications are reviewed manually. We will contact you if there is a fit.'}
              </p>
              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                <Link
                  href={IS_DRAFT ? '/partners' : '/partners/apply'}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-black transition-colors hover:bg-zinc-100"
                >
                  {IS_DRAFT ? 'See program preview' : 'Start your application'}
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
              Version {PARTNER_TERMS_VERSION} ·{' '}
              {IS_DRAFT
                ? 'Draft — not effective. This page records the owner-approved V1 program terms and is not legal advice. Program availability, commission, and payout terms take effect only when the owner publishes these Terms.'
                : 'Effective. These Terms govern participation in the program from their effective date.'}
            </p>
          </div>
        </div>
      </div>
    </PartnerShell>
  );
}
