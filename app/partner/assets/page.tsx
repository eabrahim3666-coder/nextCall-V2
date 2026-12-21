import Link from 'next/link';
import { redirect } from 'next/navigation';
import { auth } from '@clerk/nextjs/server';
import type { Metadata } from 'next';
import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  Clock3,
  Download,
  Link2,
  Mail,
  Phone,
  ShieldCheck,
} from 'lucide-react';

import { PARTNER_ATTRIBUTION_WINDOW_DAYS } from '@/lib/partner/constants';
import { isPartnerProgramEnabled } from '@/lib/partner/flags';
import {
  PARTNER_DISCLOSURE_LONG,
  PARTNER_DISCLOSURE_SHORT,
  PARTNER_MARKETING_ASSETS,
  PARTNER_MARKETING_CAPTIONS,
  PARTNER_MARK_PNG,
  PARTNER_UTM_EXAMPLE,
  PARTNER_UTM_FIELDS,
  buildPartnerMarketingLink,
  renderPartnerCaption,
} from '@/lib/partner/marketing';
import { PARTNER_REFERRAL_FALLBACK_ORIGIN } from '@/lib/partner/referral';
import { getPartnerByClerkUserId } from '@/lib/partner/store';
import type { PartnerDoc } from '@/lib/partner/types';
import { CopyPartnerCode } from '../_components/CopyPartnerCode';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Partner Assets — NextCall',
  description: 'Approved NextCall partner links, visuals, captions, and disclosure guidance.',
  robots: { index: false, follow: false },
};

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
          Partner assets are temporarily unavailable.
        </h1>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-zinc-400">
          The partner asset kit is temporarily unavailable while the program is paused. Your
          referrals and earnings remain recorded.
        </p>
        <Link
          href="/partner"
          className="mt-7 inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-black transition-colors hover:bg-zinc-100"
        >
          Back to overview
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
          We could not load your partner assets.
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

function SectionHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="max-w-2xl">
      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#ff9a66]">
        {eyebrow}
      </p>
      <h2 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-white">{title}</h2>
      {description ? (
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">{description}</p>
      ) : null}
    </div>
  );
}

export default async function PartnerAssetsPage() {
  const { userId } = await auth();
  if (!userId) {
    redirect(`/sign-in?redirect_url=${encodeURIComponent('/partner/assets')}`);
  }
  if (!isPartnerProgramEnabled()) return <Paused />;

  let partner: PartnerDoc | null = null;
  try {
    partner = await getPartnerByClerkUserId(userId);
  } catch (error) {
    console.error('Partner assets partner lookup failed:', error);
    return <Unavailable />;
  }
  if (!partner || partner.status !== 'approved') redirect('/partner');

  const configuredBase = process.env.NEXT_PUBLIC_APP_URL?.trim();
  let baseUrl = configuredBase || PARTNER_REFERRAL_FALLBACK_ORIGIN;
  try {
    new URL(baseUrl);
  } catch {
    baseUrl = PARTNER_REFERRAL_FALLBACK_ORIGIN;
  }

  let referralLink: string;
  let exampleLink: string;
  try {
    referralLink = buildPartnerMarketingLink(baseUrl, partner.code);
    exampleLink = buildPartnerMarketingLink(baseUrl, partner.code, PARTNER_UTM_EXAMPLE);
  } catch (error) {
    console.error('Partner assets link build failed:', error);
    return <Unavailable />;
  }

  const demoRaw = process.env.PARTNER_DEMO_NUMBER?.trim() ?? '';
  const demoDigits = demoRaw.replace(/[^0-9]/g, '');
  const demoNumber = demoDigits.length >= 7 && demoRaw.length <= 40 ? demoRaw : null;
  const demoTel = demoNumber ? `tel:${demoRaw.replace(/[^+0-9]/g, '')}` : null;

  return (
    <Shell>
      <div className="space-y-8">
        <header className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-gradient-to-br from-white/[0.06] via-white/[0.025] to-transparent p-6 sm:p-8">
          <div
            className="pointer-events-none absolute -right-24 -top-24 size-64 rounded-full bg-[#ff4b00]/10 blur-3xl"
            aria-hidden
          />
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/[0.07] px-3 py-1.5 text-[11px] font-semibold text-emerald-200">
            <BadgeCheck className="size-3.5" aria-hidden />
            Approved partner
          </span>
          <h1 className="mt-5 max-w-2xl text-3xl font-semibold tracking-[-0.04em] text-white sm:text-4xl">
            Assets that make the intro easy.
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-zinc-400">
            Use the approved visuals, captions, and disclosure below. Keep the commission
            language intact, and never publish a dashboard screenshot with real customer data.
          </p>
          <div className="mt-6 flex flex-wrap gap-3 text-xs text-zinc-400">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.1] px-3 py-1.5">
              <Link2 className="size-3.5 text-[#ff9a66]" aria-hidden />
              {PARTNER_ATTRIBUTION_WINDOW_DAYS}-day first touch
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.1] px-3 py-1.5">
              <ShieldCheck className="size-3.5 text-emerald-300" aria-hidden />
              Disclosure required
            </span>
            {demoNumber ? (
              <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.1] px-3 py-1.5">
                <Phone className="size-3.5 text-[#ff9a66]" aria-hidden />
                Demo line ready
              </span>
            ) : null}
          </div>
        </header>

        <section className="rounded-3xl border border-white/[0.08] bg-white/[0.02] p-6 sm:p-8">
          <SectionHeading
            eyebrow="01 · Your link"
            title="One link, tracked from the first click."
            description={`Share this exact link. It opens the ${PARTNER_ATTRIBUTION_WINDOW_DAYS}-day first-touch window and keeps your code when you add campaign parameters.`}
          />
          <div className="mt-5 rounded-2xl border border-white/[0.08] bg-black/40 p-4 sm:p-5">
            <code className="break-all font-mono text-sm text-[#ffb38f]">{referralLink}</code>
            <div className="mt-4">
              <CopyPartnerCode code={referralLink} label="Copy referral link" />
            </div>
          </div>
          <div className="mt-5 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4 sm:p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
              Campaign example
            </p>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              Append the campaign fields the redirect actually forwards. Unknown parameters are
              dropped, and your partner code cannot be overwritten.
            </p>
            <code className="mt-3 block break-all font-mono text-xs text-zinc-300">{exampleLink}</code>
            <div className="mt-4">
              <CopyPartnerCode code={exampleLink} label="Copy campaign link" />
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-white/[0.08] bg-white/[0.02] p-6 sm:p-8">
          <SectionHeading
            eyebrow="02 · Visual kit"
            title="Download once. Resize without redrawing."
            description="PNG files are ready to post. SVG files stay sharp for print and design tools. Do not change the logo, the commission numbers, or the disclosure."
          />
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {PARTNER_MARKETING_ASSETS.map((asset) => (
              <article
                key={asset.id}
                className="overflow-hidden rounded-2xl border border-white/[0.08] bg-black/30"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={asset.png}
                  alt={`${asset.title} preview`}
                  loading="lazy"
                  className="h-44 w-full border-b border-white/[0.06] object-cover object-top"
                />
                <div className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-sm font-semibold text-white">{asset.title}</h3>
                    <span className="shrink-0 rounded-full border border-white/[0.08] px-2 py-1 font-mono text-[9px] text-zinc-500">
                      {asset.dimensions}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-500">{asset.use}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <a
                      href={asset.png}
                      download
                      className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-2 text-[11px] font-semibold text-black transition-colors hover:bg-zinc-200"
                    >
                      <Download className="size-3.5" aria-hidden />
                      PNG
                    </a>
                    <a
                      href={asset.svg}
                      download
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] px-3 py-2 text-[11px] font-medium text-zinc-300 transition-colors hover:border-white/30 hover:text-white"
                    >
                      <Download className="size-3.5" aria-hidden />
                      SVG
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-black/20 p-4">
            <div>
              <p className="text-sm font-medium text-white">Transparent logo mark</p>
              <p className="mt-1 text-xs text-zinc-500">For dark placements. Keep clear space around the mark and do not recolor it.</p>
            </div>
            <a
              href={PARTNER_MARK_PNG}
              download
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] px-3 py-2 text-[11px] font-medium text-zinc-300 transition-colors hover:border-white/30 hover:text-white"
            >
              <Download className="size-3.5" aria-hidden />
              PNG
            </a>
          </div>
        </section>

        <section className="rounded-3xl border border-white/[0.08] bg-white/[0.02] p-6 sm:p-8">
          <SectionHeading
            eyebrow="03 · Copy"
            title="Start with the approved words."
            description="Edit the personal details, not the economics. Every public post must make the commission relationship clear."
          />
          <div className="mt-6 space-y-4">
            {PARTNER_MARKETING_CAPTIONS.map((caption) => {
              const rendered = renderPartnerCaption(caption.template, referralLink);
              return (
                <article key={caption.id} className="rounded-2xl border border-white/[0.07] bg-black/20 p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-white">{caption.label}</h3>
                      <p className="mt-1 text-[11px] text-zinc-500">{caption.hint}</p>
                    </div>
                    <CopyPartnerCode code={rendered} label="Copy caption" />
                  </div>
                  <pre className="mt-4 whitespace-pre-wrap break-words font-sans text-[13px] leading-relaxed text-zinc-300">
                    {rendered}
                  </pre>
                </article>
              );
            })}
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
          <section className="rounded-3xl border border-white/[0.08] bg-white/[0.02] p-6 sm:p-8">
            <SectionHeading
              eyebrow="04 · UTM guide"
              title="Measure the channel, not the person."
              description="Campaign parameters belong after /r/your-code. Never add a name, email, phone number, or customer detail."
            />
            <div className="mt-5 overflow-hidden rounded-2xl border border-white/[0.07]">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/[0.04] text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Field</th>
                    <th className="px-4 py-3 font-semibold">Example</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {PARTNER_UTM_FIELDS.map((field) => (
                    <tr key={field.key}>
                      <td className="px-4 py-3 align-top">
                        <code className="font-mono text-[11px] text-[#ffb38f]">{field.key}</code>
                        {field.required ? (
                          <span className="ml-2 text-[9px] uppercase tracking-wide text-zinc-600">required</span>
                        ) : null}
                        <p className="mt-1 text-[10px] leading-relaxed text-zinc-500">{field.note}</p>
                      </td>
                      <td className="px-4 py-3 align-top font-mono text-[11px] text-zinc-300">{field.example}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-4 text-[11px] leading-relaxed text-zinc-500">
              UTM values are capped at 200 characters. Tracking parameters never change commission,
              attribution, or the customer’s price.
            </p>
          </section>

          <section className="rounded-3xl border border-emerald-400/15 bg-emerald-400/[0.035] p-6 sm:p-8">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/[0.07] px-3 py-1.5 text-[11px] font-semibold text-emerald-200">
              <ShieldCheck className="size-3.5" aria-hidden />
              Required disclosure
            </span>
            <h2 className="mt-4 text-xl font-semibold tracking-[-0.02em] text-white">
              Make the relationship obvious.
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">
              Put the disclosure next to the link or above the fold. A footnote after a wall of
              text is not enough.
            </p>
            <div className="mt-5 space-y-4">
              <div className="rounded-2xl border border-white/[0.08] bg-black/25 p-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">Short</p>
                <p className="mt-2 text-xs leading-relaxed text-zinc-300">{PARTNER_DISCLOSURE_SHORT}</p>
                <div className="mt-3"><CopyPartnerCode code={PARTNER_DISCLOSURE_SHORT} label="Copy short disclosure" /></div>
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-black/25 p-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">Full</p>
                <p className="mt-2 text-xs leading-relaxed text-zinc-300">{PARTNER_DISCLOSURE_LONG}</p>
                <div className="mt-3"><CopyPartnerCode code={PARTNER_DISCLOSURE_LONG} label="Copy full disclosure" /></div>
              </div>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-white/[0.07] bg-black/20 p-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-300/80">
                  FTC check
                </p>
                <p className="mt-2 text-[11px] leading-relaxed text-zinc-400">
                  Put the disclosure before or at the recommendation, in the same place as
                  the claim. “#ad” buried in hashtags, or a platform label alone, may not
                  be enough. Never call a paid recommendation an independent review.
                </p>
              </div>
              <div className="rounded-2xl border border-white/[0.07] bg-black/20 p-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-300/80">
                  Email check
                </p>
                <p className="mt-2 text-[11px] leading-relaxed text-zinc-400">
                  If you email, you are the sender: use accurate headers, identify the ad,
                  include a postal address and a working unsubscribe, and honour opt-outs
                  within 10 business days. For SMS, get consent and honour STOP.
                </p>
              </div>
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-zinc-500">
              <a href="/partners/terms#marketing" className="text-zinc-300 underline decoration-white/20 underline-offset-2 hover:text-white">
                Read the full marketing and disclosure rules
              </a>
              . The marketing kit has the detailed FTC and CAN-SPAM checklist.
            </p>
          </section>
        </div>

        <section className="rounded-3xl border border-white/[0.08] bg-white/[0.02] p-6 sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#ff4b00]/20 bg-[#ff4b00]/[0.08]">
                <Phone className="size-4 text-[#ff9a66]" aria-hidden />
              </span>
              <div>
                <h2 className="text-lg font-semibold text-white">Demo line</h2>
                {demoNumber && demoTel ? (
                  <>
                    <p className="mt-1 text-sm text-zinc-400">Let a prospect hear the product before they apply.</p>
                    <a href={demoTel} className="mt-2 inline-flex text-lg font-semibold text-[#ffb38f] hover:text-white">
                      {demoNumber}
                    </a>
                  </>
                ) : (
                  <p className="mt-1 max-w-xl text-sm leading-relaxed text-zinc-400">
                    A public demo line has not been published yet. Use the program page or email
                    support to arrange a walkthrough; do not invent a number in your posts.
                  </p>
                )}
              </div>
            </div>
            <a
              href="mailto:support@getnextcall.com?subject=NextCall%20partner%20demo"
              className="inline-flex shrink-0 items-center gap-2 rounded-full border border-white/[0.12] px-4 py-2.5 text-xs font-medium text-zinc-300 transition-colors hover:border-white/30 hover:text-white"
            >
              <Mail className="size-3.5" aria-hidden />
              Ask support
            </a>
          </div>
        </section>

        <section className="rounded-3xl border border-white/[0.08] bg-white/[0.02] p-6 sm:p-8">
          <SectionHeading
            eyebrow="05 · Screenshots"
            title="Show the product, not a fake dashboard."
            description="Use only current screenshots supplied by the NextCall team. Capture them in a clean demo workspace with sample names, no real customer data, and no browser bookmarks."
          />
          <div className="mt-5 flex flex-wrap items-center gap-4">
            <a
              href="mailto:support@getnextcall.com?subject=NextCall%20partner%20screenshot%20pack"
              className="inline-flex items-center gap-2 rounded-full border border-white/[0.12] px-4 py-2.5 text-xs font-medium text-zinc-300 transition-colors hover:border-white/30 hover:text-white"
            >
              <Mail className="size-3.5" aria-hidden />
              Request the current screenshot pack
            </a>
            <p className="text-[11px] text-zinc-500">Never add fake numbers, reviews, or customer logos.</p>
          </div>
        </section>
      </div>
    </Shell>
  );
}
