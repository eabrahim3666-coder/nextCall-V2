'use server';

import { auth } from '@clerk/nextjs/server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { rateLimit } from '@/lib/rate-limit';
import { PARTNER_TERMS_STATUS, PARTNER_TERMS_VERSION } from '@/lib/partner/constants';
import {
  validatePartnerApplication,
  type PartnerApplicationFormState,
} from '@/lib/partner/application';
import {
  createPartnerApplication,
  findPartnerApplicationByEmail,
  listPartnerApplicationsForUser,
} from '@/lib/partner/applications';
import { isPartnerProgramEnabled } from '@/lib/partner/flags';
import { queueApplicationReceivedNotification } from '@/lib/partner/notification-store';

const APPLY_PATH = '/partners/apply';
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;

function errorState(
  message: string,
  options: Partial<PartnerApplicationFormState> = {}
): PartnerApplicationFormState {
  return { status: 'error', message, ...options };
}

export async function submitPartnerApplication(
  _previousState: PartnerApplicationFormState,
  formData: FormData
): Promise<PartnerApplicationFormState> {
  if (!isPartnerProgramEnabled() || PARTNER_TERMS_STATUS !== 'approved') {
    return errorState(
      'Applications are not open yet. The partner terms are drafted and waiting to be published.'
    );
  }

  const { userId } = await auth();
  if (!userId) {
    return errorState('Your session expired. Sign in again to submit your application.', {
      authRequired: true,
    });
  }

  if (!rateLimit(`partner-application:${userId}`, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_MS)) {
    return errorState('Too many attempts. Please wait an hour and try again.');
  }

  const validation = validatePartnerApplication(
    {
      business_name: formData.get('business_name'),
      email: formData.get('email'),
      country: formData.get('country'),
      website: formData.get('website'),
      social: formData.get('social'),
      audience: formData.get('audience'),
      promotion_plan: formData.get('promotion_plan'),
      payout_email: formData.get('payout_email'),
      tax_form_type: formData.get('tax_form_type'),
      terms_accepted: formData.get('terms_accepted'),
      terms_version: formData.get('terms_version'),
    },
    PARTNER_TERMS_VERSION
  );

  if (!validation.ok) {
    return errorState(validation.message, {
      fieldErrors: validation.fieldErrors,
      values: validation.values,
    });
  }

  let existing;
  try {
    existing = await listPartnerApplicationsForUser(userId);
  } catch (error) {
    console.error('Partner application lookup failed:', error);
    return errorState('We could not check your application status. Please try again.');
  }

  if (existing.length > 0) {
    return errorState(
      'You already have an application on file. We will email you after the review.'
    );
  }

  try {
    const sameEmail = await findPartnerApplicationByEmail(validation.data.email_key);
    if (sameEmail) {
      return errorState(
        'An application with this contact email already exists. Sign in with the account that submitted it or email support@getnextcall.com for help.'
      );
    }
  } catch (error) {
    console.error('Partner application email check failed:', error);
    return errorState('We could not check your application status. Please try again.');
  }

  let created: Awaited<ReturnType<typeof createPartnerApplication>> = null;
  try {
    created = await createPartnerApplication({
      clerkUserId: userId,
      attempt: existing.length + 1,
      application: validation.data,
      termsVersion: PARTNER_TERMS_VERSION,
    });
  } catch (error) {
    console.error('Partner application insert failed:', error);
    return errorState('We could not save your application. Please try again.');
  }

  if (!created) {
    return errorState(
      'An application is already being submitted for this account. Refresh the page to check its status.'
    );
  }

  await queueApplicationReceivedNotification(created);

  revalidatePath(APPLY_PATH);
  redirect(APPLY_PATH);
}
