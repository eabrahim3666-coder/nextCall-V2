import { formatLongDate } from "./format-date";

/**
 * Revision metadata for the public legal pages.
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
export const LEGAL_POLICY_VERSION = "v2";

/** ISO date of the last substantive change to any policy text above. */
export const LEGAL_LAST_UPDATED_ISO = "2026-12-09";

export const LEGAL_LAST_UPDATED_LABEL = formatLongDate(LEGAL_LAST_UPDATED_ISO);
