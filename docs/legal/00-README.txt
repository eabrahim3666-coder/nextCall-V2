==============================================================================
NEXTCALL — LEGAL & PARTNER TEXT EXPORT
Location: docs/legal/   (inside the NextCall project folder)
Exported: from the running app (localhost:3100) after the legal revision v4.
Every file below is the plain text the website actually publishes today.
To refresh: open the page, copy the text, and replace the file contents.
==============================================================================

FILES
-----
01-partner-terms.txt                  Partner Program Terms (draft v1) — ENTITY, CONSENT,
                                      COMMISSION, 5 RESTRICTION CASES, PAYOUTS, GOVERNING LAW.
02-privacy-policy.txt                 Privacy Policy — consent/purpose wording, referral cookie
                                      nc_partner_ref + full cookie table, data controller block.
03-terms-of-service.txt               Customer Terms of Service — contracting entity,
                                      Telnyx provider, Bangladesh governing law, contact block.
04-pricing-and-billing-policy.txt     Pricing & Billing Policy — the prices/taxes/refunds that
                                      feed 'eligible net revenue' for partner commission.
05-google-user-data-policy.txt        Google User Data & Limited Use Policy (no partner text,
                                      included for completeness).
06-partner-program-page.txt           Public partner page (preview) — 20%, 90 days, $50, FAQ.
07-partner-application-and-consent.txt Partner application gate + the consent checkbox copy.

WHERE EACH TEXT LIVES IN THE CODE
---------------------------------
Partner Terms........ app/partners/terms/page.tsx
Privacy Policy....... app/privacy/page.tsx  (dashboard copy: app/dashboard/privacy/page.tsx)
Terms of Service..... app/terms/page.tsx    (dashboard copy: app/dashboard/terms/page.tsx)
Pricing Policy....... app/pricing-policy/page.tsx
Google Data.......... app/google-user-data/page.tsx
Partner page......... app/partners/page.tsx
Application page..... app/partners/apply/page.tsx
Consent checkbox..... components/partners/PartnerApplicationForm.tsx
Legal entity object.. lib/legal.ts  →  LEGAL_ENTITY (single source of truth)

STATUS REMINDERS
----------------
* Partner Program Terms are a DRAFT (PARTNER_TERMS_STATUS = 'draft'); partner flags are OFF.
* Text marked [OWNER-APPROVED V1 — not a legal opinion] records an owner business
  decision. It is not a lawyer's or accountant's opinion, and no such approval is
  claimed anywhere in these pages.
* Formatting notes: page tables were converted to block form, e.g.
  '  Cookie: nc_partner_ref' lines. Nothing else was rewritten.
