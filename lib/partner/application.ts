import type { TaxFormType } from './types';

export const PARTNER_APPLICATION_LIMITS = {
  businessName: { min: 2, max: 120 },
  email: { max: 254 },
  country: { min: 2, max: 80 },
  profileUrl: { max: 300 },
  audience: { min: 10, max: 1000 },
  promotionPlan: { min: 30, max: 4000 },
} as const;

export const PARTNER_TAX_FORM_TYPES = ['W-9', 'W-8BEN', 'W-8BEN-E'] as const satisfies readonly TaxFormType[];

export type PartnerApplicationValues = {
  business_name: string;
  email: string;
  country: string;
  website: string;
  social: string;
  audience: string;
  promotion_plan: string;
  payout_email: string;
  tax_form_type: TaxFormType | '';
  terms_accepted: boolean;
};

export type PartnerApplicationField = keyof PartnerApplicationValues;

export type PartnerApplicationRawInput = {
  business_name?: unknown;
  email?: unknown;
  country?: unknown;
  website?: unknown;
  social?: unknown;
  audience?: unknown;
  promotion_plan?: unknown;
  payout_email?: unknown;
  tax_form_type?: unknown;
  terms_accepted?: unknown;
  terms_version?: unknown;
};

export type ValidatedPartnerApplication = {
  business_name: string;
  business_name_key: string;
  email: string;
  email_key: string;
  country: string;
  website: string;
  social: string | null;
  audience: string;
  promotion_plan: string;
  payout_email: string;
  payout_email_key: string;
  /** Optional: Terms section 07 says no single tax form is mandatory. */
  tax_form_type?: TaxFormType;
};

export type PartnerApplicationValidationResult =
  | { ok: true; data: ValidatedPartnerApplication }
  | {
      ok: false;
      message: string;
      fieldErrors: Partial<Record<PartnerApplicationField, string>>;
      values: PartnerApplicationValues;
    };

export type PartnerApplicationFormState = {
  status: 'idle' | 'error';
  message?: string;
  fieldErrors?: Partial<Record<PartnerApplicationField, string>>;
  values?: PartnerApplicationValues;
  authRequired?: boolean;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PROFILE_PROTOCOL_PATTERN = /^[a-z][a-z0-9+.-]*:\/\//i;

export function emptyPartnerApplicationValues(
  overrides: Partial<PartnerApplicationValues> = {}
): PartnerApplicationValues {
  return {
    business_name: '',
    email: '',
    country: '',
    website: '',
    social: '',
    audience: '',
    promotion_plan: '',
    payout_email: '',
    tax_form_type: '',
    terms_accepted: false,
    ...overrides,
  };
}

export function initialPartnerApplicationState(
  values: PartnerApplicationValues
): PartnerApplicationFormState {
  return { status: 'idle', values };
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function singleLine(value: unknown): string {
  return text(value).replace(/\s+/g, ' ').trim();
}

function multiline(value: unknown): string {
  return text(value).replace(/\r\n?/g, '\n').trim();
}

function comparisonKey(value: string): string {
  return value.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidEmail(value: string): boolean {
  const normalized = normalizeEmail(value);
  return normalized.length <= PARTNER_APPLICATION_LIMITS.email.max && EMAIL_PATTERN.test(normalized);
}

export function normalizeProfileUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const candidate = PROFILE_PROTOCOL_PATTERN.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(candidate);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (url.username || url.password) return null;
    if (!url.hostname || !url.hostname.includes('.') || url.hostname.includes('..')) return null;
    if (url.href.length > PARTNER_APPLICATION_LIMITS.profileUrl.max) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function checked(value: unknown): boolean {
  return value === 'on' || value === 'true' || value === '1';
}

export function validatePartnerApplication(
  input: PartnerApplicationRawInput,
  expectedTermsVersion: string
): PartnerApplicationValidationResult {
  const businessName = singleLine(input.business_name);
  const email = normalizeEmail(text(input.email));
  const country = singleLine(input.country);
  const website = singleLine(input.website);
  const social = singleLine(input.social);
  const audience = multiline(input.audience);
  const promotionPlan = multiline(input.promotion_plan);
  const payoutEmail = normalizeEmail(text(input.payout_email));
  const taxFormType = singleLine(input.tax_form_type);
  const termsAccepted = checked(input.terms_accepted);
  const termsVersion = singleLine(input.terms_version);

  const values: PartnerApplicationValues = {
    business_name: businessName,
    email,
    country,
    website,
    social,
    audience,
    promotion_plan: promotionPlan,
    payout_email: payoutEmail,
    tax_form_type: PARTNER_TAX_FORM_TYPES.includes(taxFormType as TaxFormType)
      ? (taxFormType as TaxFormType)
      : '',
    terms_accepted: termsAccepted,
  };

  const fieldErrors: Partial<Record<PartnerApplicationField, string>> = {};

  if (businessName.length < PARTNER_APPLICATION_LIMITS.businessName.min) {
    fieldErrors.business_name = 'Enter your business name.';
  } else if (businessName.length > PARTNER_APPLICATION_LIMITS.businessName.max) {
    fieldErrors.business_name = `Keep the business name under ${PARTNER_APPLICATION_LIMITS.businessName.max} characters.`;
  }

  if (!isValidEmail(email)) {
    fieldErrors.email = 'Enter a valid contact email.';
  }

  if (country.length < PARTNER_APPLICATION_LIMITS.country.min) {
    fieldErrors.country = 'Enter the country where your business operates.';
  } else if (country.length > PARTNER_APPLICATION_LIMITS.country.max) {
    fieldErrors.country = `Keep the country under ${PARTNER_APPLICATION_LIMITS.country.max} characters.`;
  }

  const normalizedWebsite = normalizeProfileUrl(website);
  if (!normalizedWebsite) {
    fieldErrors.website = 'Add a full website or social profile URL, for example https://yourbusiness.com.';
  }

  const normalizedSocial = social ? normalizeProfileUrl(social) : null;
  if (social && !normalizedSocial) {
    fieldErrors.social = 'Add a full URL, for example https://linkedin.com/in/yourname.';
  }

  if (audience.length < PARTNER_APPLICATION_LIMITS.audience.min) {
    fieldErrors.audience = 'Describe your audience in a little more detail.';
  } else if (audience.length > PARTNER_APPLICATION_LIMITS.audience.max) {
    fieldErrors.audience = `Keep this under ${PARTNER_APPLICATION_LIMITS.audience.max} characters.`;
  }

  if (promotionPlan.length < PARTNER_APPLICATION_LIMITS.promotionPlan.min) {
    fieldErrors.promotion_plan = 'Tell us how you plan to promote NextCall in at least a sentence.';
  } else if (promotionPlan.length > PARTNER_APPLICATION_LIMITS.promotionPlan.max) {
    fieldErrors.promotion_plan = `Keep this under ${PARTNER_APPLICATION_LIMITS.promotionPlan.max} characters.`;
  }

  if (!isValidEmail(payoutEmail)) {
    fieldErrors.payout_email = 'Enter the email connected to your Payoneer account.';
  }

  if (!termsAccepted) {
    fieldErrors.terms_accepted = 'You must accept the Partner Program Terms to apply.';
  }

  const termsChanged = termsVersion !== expectedTermsVersion;
  if (termsChanged) {
    fieldErrors.terms_accepted =
      'The Partner Program Terms changed while this form was open. Reload the page and review the current version.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      message: termsChanged
        ? 'Review the updated terms before submitting.'
        : 'Please fix the highlighted fields and try again.',
      fieldErrors,
      values,
    };
  }

  return {
    ok: true,
    data: {
      business_name: businessName,
      business_name_key: comparisonKey(businessName),
      email,
      email_key: email,
      country,
      website: normalizedWebsite as string,
      social: normalizedSocial,
      audience,
      promotion_plan: promotionPlan,
      payout_email: payoutEmail,
      payout_email_key: payoutEmail,
      tax_form_type: (PARTNER_TAX_FORM_TYPES as readonly string[]).includes(taxFormType)
        ? (taxFormType as TaxFormType)
        : undefined,
    },
  };
}
