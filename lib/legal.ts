import { formatLongDate } from "./format-date";

/**
 * Revision metadata and verified operator details for the public legal pages.
 *
 * "Last updated" must be a *fixed* revision date. Rendering `new Date()` on
 * every request silently re-dates a legal document to "today", which is
 * misleading and contradicts the Terms' own promise to update the Last updated
 * date when the terms change (app/terms/page.tsx, Changes to these Terms).
 *
 * Bump LEGAL_POLICY_VERSION and LEGAL_LAST_UPDATED_ISO in the same commit that
 * edits any of:
 *   app/terms/page.tsx            app/dashboard/terms/page.tsx
 *   app/privacy/page.tsx          app/dashboard/privacy/page.tsx
 *   app/pricing-policy/page.tsx   app/google-user-data/page.tsx
 *   app/partners/terms/page.tsx
 */
export const LEGAL_POLICY_VERSION = "v5";

/** ISO date of the last substantive change to any policy text above. */
export const LEGAL_LAST_UPDATED_ISO = "2026-12-10";

export const LEGAL_LAST_UPDATED_LABEL = formatLongDate(LEGAL_LAST_UPDATED_ISO);

/**
 * Operating identity, transcribed from the E-Trade Licence issued by Barishal
 * City Corporation (TRAD/BCC/30653/2026). Change these values only from the
 * licence itself; every public legal page reads them from here.
 */
export const LEGAL_ENTITY = {
  tradeName: "NextCall",
  legalForm: "Sole proprietorship (Bangladesh)",
  proprietor: "Md. Emon Akon",
  licenceNumber: "TRAD/BCC/30653/2026",
  licenceAuthority: "Barishal City Corporation",
  licenceIssuedOn: "27 September 2026",
  licenceValidUntil: "30 June 2027",
  address:
    "Holding No 0042, Bhuyian Mansion, Fakirbari Road, Barishal Sadar, Barishal - 8200, Bangladesh",
  supportEmail: "support@getnextcall.com",
  website: "https://www.getnextcall.com",
  customerMarket: "United States only",
} as const;

/** True when the operating identity has every field a public document needs. */
export function hasVerifiedOperatorIdentity(): boolean {
  return Object.values(LEGAL_ENTITY).every((value) => typeof value === "string" && value.trim().length > 0);
}