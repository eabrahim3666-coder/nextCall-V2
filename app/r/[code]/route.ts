import { NextResponse, type NextRequest } from 'next/server';

import { recordPartnerClick } from '@/lib/partner/click-store';
import { isPartnerProgramEnabled } from '@/lib/partner/flags';
import { isValidPartnerCode, normalizePartnerCode } from '@/lib/partner/ids';
import { getPartnerByCode } from '@/lib/partner/store';
import {
  buildPartnerReferralDestination,
  createPartnerReferralCookiePayload,
  PARTNER_REFERRAL_COOKIE_NAME,
  PARTNER_REFERRAL_DESTINATION_PATH,
  partnerReferralCookieOptions,
  safePartnerReferrer,
  signPartnerReferralCookie,
  verifyPartnerReferralCookie,
} from '@/lib/partner/referral';
import {
  getPartnerTrackingSecret,
  hashPartnerTrackingValue,
  readPartnerClientIp,
  readPartnerCountry,
} from '@/lib/partner/tracking';
import type { PartnerDoc } from '@/lib/partner/types';

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ code: string }> };

function redirectHome(request: NextRequest): NextResponse {
  const response = NextResponse.redirect(
    new URL(PARTNER_REFERRAL_DESTINATION_PATH, request.nextUrl.origin),
    302
  );
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return response;
}

export async function GET(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  const { code } = await context.params;
  const normalized = normalizePartnerCode(code);

  if (!isPartnerProgramEnabled() || !isValidPartnerCode(normalized)) {
    return redirectHome(request);
  }

  let partner: PartnerDoc | null;
  try {
    partner = await getPartnerByCode(normalized);
  } catch (error) {
    console.error('Partner referral partner lookup failed:', error);
    return redirectHome(request);
  }
  if (!partner) return redirectHome(request);

  const destination = buildPartnerReferralDestination(
    normalized,
    request.nextUrl.searchParams,
    request.nextUrl.origin
  );
  const secret = getPartnerTrackingSecret();
  const existingToken = request.cookies.get(PARTNER_REFERRAL_COOKIE_NAME)?.value;
  let firstTouchCookieExists = false;
  if (existingToken && secret) {
    try {
      firstTouchCookieExists = Boolean(
        await verifyPartnerReferralCookie(existingToken, secret)
      );
    } catch (error) {
      console.error('Partner referral cookie verification failed:', error);
    }
  }

  const ip = readPartnerClientIp(request.headers);
  const ipHash = hashPartnerTrackingValue(ip, 'ip', secret);
  const uaHash = hashPartnerTrackingValue(
    request.headers.get('user-agent'),
    'user-agent',
    secret
  );

  let click;
  try {
    click = await recordPartnerClick({
      partnerId: partner.partner_id,
      code: partner.code,
      path: new URL(destination).pathname,
      referrer: safePartnerReferrer(request.headers.get('referer')),
      country: readPartnerCountry(request.headers),
      ipHash,
      uaHash,
    });
  } catch (error) {
    console.error('Partner referral click write failed:', error);
    return redirectHome(request);
  }

  const response = NextResponse.redirect(destination, 302);
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('X-Robots-Tag', 'noindex, nofollow');

  if (!firstTouchCookieExists && secret) {
    try {
      const payload = createPartnerReferralCookiePayload({
        clickId: click.click_id,
        partnerId: partner.partner_id,
        code: partner.code,
      });
      const token = await signPartnerReferralCookie(payload, secret);
      response.cookies.set({
        name: PARTNER_REFERRAL_COOKIE_NAME,
        value: token,
        ...partnerReferralCookieOptions(payload),
      });
    } catch (error) {
      console.error('Partner referral cookie signing failed:', error);
    }
  }

  return response;
}
