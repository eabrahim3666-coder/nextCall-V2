'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Clock3,
  FileText,
  Link2,
  Loader2,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Wallet,
} from 'lucide-react';

import { submitPartnerApplication } from '@/app/partners/apply/actions';
import {
  emptyPartnerApplicationValues,
  initialPartnerApplicationState,
  PARTNER_APPLICATION_LIMITS,
  type PartnerApplicationFormState,
  type PartnerApplicationValues,
} from '@/lib/partner/application';
import {
  PARTNER_ATTRIBUTION_WINDOW_DAYS,
  PARTNER_MIN_PAYOUT_CENTS,
} from '@/lib/partner/constants';
import { formatCents } from '@/lib/partner/money';

const MINIMUM_PAYOUT_LABEL = formatCents(PARTNER_MIN_PAYOUT_CENTS).replace('.00', '');

type PartnerApplicationFormProps = {
  initialEmail: string;
  termsVersion: string;
};

const fieldBase =
  'mt-1.5 w-full rounded-xl border bg-black/30 px-3.5 py-3 text-sm text-white outline-none transition-colors placeholder:text-zinc-600 focus:ring-2 focus:ring-[#ff4b00]/15';
const fieldNormal = 'border-white/[0.12] focus:border-[#ff7a2e]/60';
const fieldInvalid = 'border-red-400/60 focus:border-red-300/70';

function inputClass(invalid: boolean): string {
  return `${fieldBase} ${invalid ? fieldInvalid : fieldNormal}`;
}

function describedBy(
  field: string,
  error: string | undefined,
  hasHelp = false
): string | undefined {
  const ids = [error ? `${field}-error` : null, hasHelp ? `${field}-help` : null].filter(Boolean);
  return ids.length > 0 ? ids.join(' ') : undefined;
}

function FieldError({ field, message }: { field: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={`${field}-error`} className="mt-1.5 text-xs leading-relaxed text-red-300">
      {message}
    </p>
  );
}

function SectionHeading({
  step,
  title,
  description,
}: {
  step: string;
  title: string;
  description: string;
}) {
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border border-[#ff4b00]/25 bg-[#ff4b00]/[0.08] text-[11px] font-semibold text-[#ffb38f]">
        {step}
      </span>
      <div>
        <h2 className="text-base font-semibold text-white">{title}</h2>
        <p className="mt-1 text-xs leading-relaxed text-zinc-500">{description}</p>
      </div>
    </div>
  );
}

function Label({
  htmlFor,
  children,
  optional = false,
}: {
  htmlFor: string;
  children: React.ReactNode;
  optional?: boolean;
}) {
  return (
    <label htmlFor={htmlFor} className="flex items-center justify-between gap-3 text-xs font-medium text-zinc-300">
      <span>
        {children}
        {!optional && (
          <span className="ml-1 text-[#ff7a2e]" aria-hidden>
            *
          </span>
        )}
      </span>
      {optional && <span className="text-[10px] font-normal text-zinc-600">Optional</span>}
    </label>
  );
}

export function PartnerApplicationForm({
  initialEmail,
  termsVersion,
}: PartnerApplicationFormProps) {
  const initialValues = emptyPartnerApplicationValues({ email: initialEmail });
  const [state, formAction, pending] = useActionState<
    PartnerApplicationFormState,
    FormData
  >(submitPartnerApplication, initialPartnerApplicationState(initialValues));
  const values: PartnerApplicationValues = state.values ?? initialValues;
  const errors = state.fieldErrors ?? {};
  const formKey = state.status === 'error' ? 'error' : 'initial';

  if (state.authRequired) {
    return (
      <div className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.05] p-6 sm:p-8">
        <LockKeyhole className="size-6 text-amber-200" aria-hidden />
        <h2 className="mt-4 text-xl font-semibold text-white">Your session expired.</h2>
        <p className="mt-2 max-w-lg text-sm leading-relaxed text-zinc-400">
          Sign in again to submit your partner application. Your answers on this page
          have not been saved.
        </p>
        <Link
          href="/sign-in?redirect_url=%2Fpartners%2Fapply"
          className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-black transition-colors hover:bg-zinc-100"
        >
          Sign in to continue
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    );
  }

  return (
    <form key={formKey} action={formAction} className="space-y-8">
      <input type="hidden" name="terms_version" value={termsVersion} />

      {state.status === 'error' && state.message && (
        <div
          role="alert"
          className="flex gap-3 rounded-2xl border border-red-400/20 bg-red-400/[0.06] p-4 text-sm leading-relaxed text-red-200"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>{state.message}</p>
        </div>
      )}

      <section aria-labelledby="business-heading" className="space-y-5">
        <div id="business-heading">
          <SectionHeading
            step="1"
            title="Your business"
            description="The business that will promote NextCall. This is not shown publicly."
          />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label htmlFor="business_name">Business name</Label>
            <input
              id="business_name"
              name="business_name"
              type="text"
              required
              maxLength={PARTNER_APPLICATION_LIMITS.businessName.max}
              autoComplete="organization"
              placeholder="e.g. Northstar Growth Studio"
              defaultValue={values.business_name}
              aria-invalid={Boolean(errors.business_name)}
              aria-describedby={describedBy('business_name', errors.business_name)}
              className={inputClass(Boolean(errors.business_name))}
            />
            <FieldError field="business_name" message={errors.business_name} />
          </div>

          <div>
            <Label htmlFor="email">Contact email</Label>
            <input
              id="email"
              name="email"
              type="email"
              required
              maxLength={PARTNER_APPLICATION_LIMITS.email.max}
              autoComplete="email"
              placeholder="you@business.com"
              defaultValue={values.email}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={describedBy('email', errors.email, true)}
              className={inputClass(Boolean(errors.email))}
            />
            <p id="email-help" className="mt-1.5 text-[11px] leading-relaxed text-zinc-600">
              We use this for review updates. It can differ from your sign-in email.
            </p>
            <FieldError field="email" message={errors.email} />
          </div>

          <div>
            <Label htmlFor="country">Country</Label>
            <input
              id="country"
              name="country"
              type="text"
              required
              maxLength={PARTNER_APPLICATION_LIMITS.country.max}
              autoComplete="country-name"
              placeholder="e.g. Bangladesh"
              defaultValue={values.country}
              aria-invalid={Boolean(errors.country)}
              aria-describedby={describedBy('country', errors.country, true)}
              className={inputClass(Boolean(errors.country))}
            />
            <p id="country-help" className="mt-1.5 text-[11px] leading-relaxed text-zinc-600">
              Any country can apply. NextCall sells to US customers only, so tell us
              how you reach US businesses.
            </p>
            <FieldError field="country" message={errors.country} />
          </div>

          <div className="sm:col-span-2">
            <Label htmlFor="website">Website or primary social profile</Label>
            <input
              id="website"
              name="website"
              type="text"
              inputMode="url"
              required
              maxLength={PARTNER_APPLICATION_LIMITS.profileUrl.max}
              autoComplete="url"
              placeholder="https://yourbusiness.com or https://linkedin.com/in/you"
              defaultValue={values.website}
              aria-invalid={Boolean(errors.website)}
              aria-describedby={describedBy('website', errors.website, true)}
              className={inputClass(Boolean(errors.website))}
            />
            <p id="website-help" className="mt-1.5 text-[11px] leading-relaxed text-zinc-600">
              We review where you publish. A full URL is required.
            </p>
            <FieldError field="website" message={errors.website} />
          </div>

          <div className="sm:col-span-2">
            <Label htmlFor="social" optional>
              Another social profile
            </Label>
            <input
              id="social"
              name="social"
              type="text"
              inputMode="url"
              maxLength={PARTNER_APPLICATION_LIMITS.profileUrl.max}
              autoComplete="url"
              placeholder="https://x.com/yourhandle"
              defaultValue={values.social}
              aria-invalid={Boolean(errors.social)}
              aria-describedby={describedBy('social', errors.social)}
              className={inputClass(Boolean(errors.social))}
            />
            <FieldError field="social" message={errors.social} />
          </div>
        </div>
      </section>

      <section aria-labelledby="promotion-heading" className="space-y-5 border-t border-white/[0.07] pt-8">
        <div id="promotion-heading">
          <SectionHeading
            step="2"
            title="Your audience and plan"
            description="Tell us who trusts you and how you would introduce NextCall honestly."
          />
        </div>

        <div>
          <Label htmlFor="audience">Who is your audience?</Label>
          <textarea
            id="audience"
            name="audience"
            required
            rows={4}
            maxLength={PARTNER_APPLICATION_LIMITS.audience.max}
            placeholder="e.g. Local home-service businesses in the U.S. — mostly plumbers, HVAC, and cleaning companies with 2–20 employees."
            defaultValue={values.audience}
            aria-invalid={Boolean(errors.audience)}
            aria-describedby={describedBy('audience', errors.audience, true)}
            className={`${inputClass(Boolean(errors.audience))} resize-y leading-relaxed`}
          />
          <p id="audience-help" className="mt-1.5 text-[11px] text-zinc-600">
            Up to {PARTNER_APPLICATION_LIMITS.audience.max.toLocaleString()} characters.
          </p>
          <FieldError field="audience" message={errors.audience} />
        </div>

        <div>
          <Label htmlFor="promotion_plan">How will you promote NextCall?</Label>
          <textarea
            id="promotion_plan"
            name="promotion_plan"
            required
            rows={6}
            maxLength={PARTNER_APPLICATION_LIMITS.promotionPlan.max}
            placeholder="Describe the channels, format, and disclosure you will use. e.g. A monthly newsletter to 4,000 agency owners, plus a tutorial video. Every mention will say that I may earn a commission."
            defaultValue={values.promotion_plan}
            aria-invalid={Boolean(errors.promotion_plan)}
            aria-describedby={describedBy('promotion_plan', errors.promotion_plan, true)}
            className={`${inputClass(Boolean(errors.promotion_plan))} resize-y leading-relaxed`}
          />
          <p id="promotion_plan-help" className="mt-1.5 text-[11px] text-zinc-600">
            Spam, brand bidding, cookie stuffing, and misleading claims are not
            allowed. Up to {PARTNER_APPLICATION_LIMITS.promotionPlan.max.toLocaleString()}{' '}
            characters.
          </p>
          <FieldError field="promotion_plan" message={errors.promotion_plan} />
        </div>
      </section>

      <section aria-labelledby="payout-heading" className="space-y-5 border-t border-white/[0.07] pt-8">
        <div id="payout-heading">
          <SectionHeading
            step="3"
            title="Payout and tax details"
            description="V1 pays approved partners by manual Payoneer transfer in USD."
          />
        </div>

        <div className="rounded-xl border border-amber-400/15 bg-amber-400/[0.04] p-4">
          <p className="flex items-center gap-2 text-xs font-semibold text-amber-200">
            <ShieldCheck className="size-3.5" aria-hidden />
            We never ask for bank, card, or Payoneer credentials.
          </p>
          <p className="mt-1.5 text-[11px] leading-relaxed text-amber-200/60">
            Enter only the email connected to your Payoneer account. Never send a
            password, bank account number, or card number through this form.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <Label htmlFor="payout_email">Payoneer email</Label>
            <input
              id="payout_email"
              name="payout_email"
              type="email"
              required
              maxLength={PARTNER_APPLICATION_LIMITS.email.max}
              autoComplete="email"
              placeholder="you@business.com"
              defaultValue={values.payout_email}
              aria-invalid={Boolean(errors.payout_email)}
              aria-describedby={describedBy('payout_email', errors.payout_email, true)}
              className={inputClass(Boolean(errors.payout_email))}
            />
            <p id="payout_email-help" className="mt-1.5 text-[11px] leading-relaxed text-zinc-600">
              Must match the email on your Payoneer account.
            </p>
            <FieldError field="payout_email" message={errors.payout_email} />
          </div>

          <div>
            <Label htmlFor="tax_form_type">Tax form type</Label>
            <select
              id="tax_form_type"
              name="tax_form_type"
              defaultValue={values.tax_form_type}
              aria-invalid={Boolean(errors.tax_form_type)}
              aria-describedby={describedBy('tax_form_type', errors.tax_form_type, true)}
              className={inputClass(Boolean(errors.tax_form_type))}
            >
              <option value="">Not sure yet — confirm with NextCall</option>
              <option value="W-9">W-9 — U.S. taxpayer</option>
              <option value="W-8BEN">W-8BEN — individual outside the U.S.</option>
              <option value="W-8BEN-E">W-8BEN-E — entity outside the U.S.</option>
            </select>
            <p id="tax_form_type-help" className="mt-1.5 text-[11px] leading-relaxed text-zinc-600">
              Optional. Pick the form that matches you if you know it — this is a hint,
              not a requirement. No single form is mandatory for every partner; we
              confirm the exact documents for your country before a payout. Not tax
              advice.
            </p>
            <FieldError field="tax_form_type" message={errors.tax_form_type} />
          </div>
        </div>
      </section>

      <section aria-labelledby="terms-heading" className="space-y-4 border-t border-white/[0.07] pt-8">
        <div id="terms-heading">
          <SectionHeading
            step="4"
            title="Terms and submit"
            description="Review the program terms before you apply. Approval is manual."
          />
        </div>

        <div className="rounded-xl border border-white/[0.09] bg-white/[0.02] p-4">
          <div className="flex items-start gap-3">
            <input
              id="terms_accepted"
              name="terms_accepted"
              type="checkbox"
              required
              defaultChecked={values.terms_accepted}
              aria-invalid={Boolean(errors.terms_accepted)}
              aria-describedby={describedBy('terms_accepted', errors.terms_accepted)}
              className="mt-0.5 size-4 shrink-0 cursor-pointer accent-[#ff4b00]"
            />
            <div className="text-xs leading-relaxed text-zinc-400">
              <label htmlFor="terms_accepted" className="cursor-pointer">
                I am at least 18, the information I gave is accurate, and I have read and
                accept the
              </label>{' '}
              <Link
                href="/partners/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[#ffb38f] underline decoration-[#ff4b00]/40 underline-offset-2 hover:text-white"
              >
                Partner Program Terms ({termsVersion})
              </Link>{' '}
              <span>and acknowledge the</span>{' '}
              <Link
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[#ffb38f] underline decoration-[#ff4b00]/40 underline-offset-2 hover:text-white"
              >
                Privacy Policy
              </Link>
              .
            </div>
          </div>
          <FieldError field="terms_accepted" message={errors.terms_accepted} />
        </div>

        <button
          type="submit"
          disabled={pending}
          className="group inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#ff4b00] to-[#ff7a2e] px-6 py-3.5 text-sm font-semibold text-white shadow-[0_12px_30px_-12px_rgba(255,75,0,0.8)] transition-all duration-200 hover:shadow-[0_16px_36px_-12px_rgba(255,75,0,0.95)] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          {pending ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden />
              Submitting application
            </>
          ) : (
            <>
              Submit application
              <ArrowRight
                className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden
              />
            </>
          )}
        </button>
        <p className="text-[11px] leading-relaxed text-zinc-600">
          Submitting does not guarantee approval. We review every application
          manually and may ask for more information before making a decision.
        </p>
      </section>
    </form>
  );
}

export function PartnerApplicationAside() {
  return (
    <aside className="space-y-4 lg:sticky lg:top-24 lg:h-fit">
      <div className="rounded-2xl border border-white/[0.1] bg-[#0b0b0d] p-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#ff7a2e]">
          What happens next
        </p>
        <ol className="mt-4 space-y-4">
          {[
            {
              icon: FileText,
              title: 'We review your application',
              body: 'A person checks your business, audience, and promotion plan. There is no instant approval.',
            },
            {
              icon: Mail,
              title: 'We email you a decision',
              body: 'If approved, we send your partner code and next steps. If not, we explain how to contact us.',
            },
            {
              icon: Link2,
              title: 'You get your referral link',
              body: `Approved partners receive a unique link with ${PARTNER_ATTRIBUTION_WINDOW_DAYS}-day first-touch attribution.`,
            },
          ].map((item, index) => (
            <li key={item.title} className="flex gap-3">
              <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border border-white/[0.1] bg-white/[0.03] text-[11px] font-semibold text-zinc-400">
                {index + 1}
              </span>
              <div>
                <p className="text-xs font-semibold text-white">{item.title}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">{item.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-600">
          Keep in mind
        </p>
        <ul className="mt-3 space-y-2.5">
          {[
            'You cannot refer your own business or an existing NextCall customer.',
            'Always disclose that you may earn a commission.',
            'Commissions are paid on eligible completed payments, not signups.',
            `The ${MINIMUM_PAYOUT_LABEL} minimum applies to each monthly payout.`,
          ].map((item) => (
            <li key={item} className="flex gap-2 text-[11px] leading-relaxed text-zinc-500">
              <Check className="mt-0.5 size-3 shrink-0 text-[#ff7a2e]" aria-hidden />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5">
        <p className="flex items-center gap-2 text-xs font-semibold text-white">
          <Clock3 className="size-3.5 text-[#ff7a2e]" aria-hidden />
          Need help?
        </p>
        <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
          Email{' '}
          <a
            href="mailto:support@getnextcall.com"
            className="text-zinc-300 underline decoration-white/20 underline-offset-2 hover:text-white"
          >
            support@getnextcall.com
          </a>{' '}
          if a question is not answered by the program page or terms.
        </p>
        <div className="mt-3 flex items-center gap-2 text-[11px] text-zinc-600">
          <Wallet className="size-3.5" aria-hidden />
          Payouts are manual Payoneer transfers in USD.
        </div>
      </div>
    </aside>
  );
}
