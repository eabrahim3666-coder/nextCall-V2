# M16 — Marketing and partner assets

> **Status:** code and static kit complete. The demo number and approved product screenshots are launch inputs, not invented assets. Feature flags were not changed.
> **Routes:** `/partner/assets` (approved partners only). Static files live under `/partner-assets/`.
> **Source of truth:** `lib/partner/marketing.ts` for copy, disclosures, asset inventory, and UTM links.

## What shipped

| Piece | Location | Notes |
|---|---|---|
| Partner asset page | `app/partner/assets/page.tsx` | Uses the existing Clerk + approved-partner gate; paused when the program flag is off |
| Asset inventory and copy | `lib/partner/marketing.ts` | Typed assets, caption templates, disclosure text, UTM allow-list builder |
| Test coverage | `tests/partner-marketing.test.ts` | 7 tests for links, allow-listing, sanitization, copy, and inventory |
| Reproducible artwork | `scripts/generate-partner-assets.mjs` | Renders PNG and SVG from the real transparent logo using `sharp` |
| Public kit files | `public/partner-assets/` | Six campaign assets plus the transparent mark |
| Dashboard entry point | `app/partner/_components/PartnerDashboard.tsx` | “Open asset kit” callout, visible on mobile and desktop |
| Desktop navigation | `app/partner/layout.tsx` | Adds “Assets”; hidden below `md` to avoid mobile header overflow |

The page does not create a second authentication stack. Signed-out visitors are redirected by
`app/partner/layout.tsx`; the page itself checks the program flag and requires an approved
partner record before rendering any link, file, or caption.

## Asset inventory

| File stem | Size | Best use |
|---|---|---|
| `nextcall-partner-banner-1200x630` | 1200 × 630 | Link previews, blog headers, email footers, Open Graph fallback |
| `nextcall-partner-square-1080x1080` | 1080 × 1080 | LinkedIn, Instagram, and Facebook feed posts |
| `nextcall-partner-story-1080x1920` | 1080 × 1920 | Stories, TikTok photo posts, Shorts end cards |
| `nextcall-partner-email-600x200` | 600 × 200 | Newsletter or email header where hosted images are allowed |
| `nextcall-partner-badge-1080x1080` | 1080 × 1080 | Approved-partner badge; do not use before approval |
| `nextcall-partner-one-pager-a4` | 1240 × 1754 | A4 one-pager at 150 dpi; print or attach |
| `nextcall-mark.png` | 1293 × 1167 | Transparent mark with 24px clear-space padding |

Every campaign asset ships as both `.png` and `.svg`. The SVG contains the real logo as an
embedded image; it is not a redrawn approximation. It is suitable for resizing and print,
but its text renders with the fonts available on the viewing machine. Edit copy in the
generator and rerender rather than hand-editing an SVG or PNG.

### Regenerate

```bash
node scripts/generate-partner-assets.mjs
```

`sharp` is already installed with the Next.js dependencies. The script:

1. Scans the alpha channel of `public/logo.png` to find the headset mark without clipping it.
2. Embeds the actual logo buffer in each SVG.
3. Renders PNGs at the exact social dimensions.
4. Writes the one-pager at A4 ratio and the transparent mark.

Do not hand-edit exported PNGs. Change the generator, rerender, and inspect the result.

## Copy and claims

### Safe to say

- “Earn 20% of eligible net revenue, including renewals.”
- “90-day first-touch attribution window.”
- “30-day hold before commission becomes available.”
- “$50 minimum payout, paid monthly through Payoneer.”
- “Applications are reviewed manually.”
- “Approval required. Income is not guaranteed.”
- “Eligible net revenue is the completed payment minus tax and payment processing fees.”

### Do not say

| Avoid | Reason |
|---|---|
| “Guaranteed income”, “passive income”, “unlimited earnings” | Commission depends on completed customer payments |
| “Earn on every signup” or “get paid per lead” | Commission is calculated only from eligible completed payments |
| “Instant approval” | Review is manual |
| “Lifetime commission on every customer” without qualification | Terms control eligibility, chargebacks, and program changes |
| “Official NextCall employee/reviewer” | Partners are independent contractors |
| “No disclosure needed” | Disclosure is required by the program and by advertising rules |
| Fake dashboard screenshots, customer logos, reviews, or call recordings | Misleading and a privacy risk |

The approved caption templates are in `PARTNER_MARKETING_CAPTIONS`. Personalize only the
bracketed details (audience, reason, first name) and keep the commission language intact.

### Short descriptions

**25 words**

> NextCall answers calls 24/7 and captures every lead for local businesses. Refer a business and earn 20% of eligible net revenue, including renewals.

**50 words**

> NextCall is an AI receptionist for businesses that cannot afford to miss a call. It answers every call and captures every lead, 24/7. Refer a business through the partner program and earn 20% of eligible net revenue, including renewals. Applications are reviewed manually. Approval required; income is not guaranteed.

**One line**

> NextCall partner: AI receptionists that answer every call and capture every lead. I may earn a commission on referrals.

## UTM guide

Campaign parameters go **after** the partner redirect, never before it:

```text
https://www.getnextcall.com/r/PABCDEFGH?utm_source=linkedin&utm_medium=partner&utm_campaign=partner_program_launch&utm_content=square_post
```

| Field | Required | Example | Rule |
|---|---|---|---|
| `utm_source` | yes | `linkedin`, `x`, `newsletter` | Platform or place |
| `utm_medium` | yes | `partner` | Keep constant so reports are comparable |
| `utm_campaign` | yes | `partner_program_launch` | Lowercase, underscores |
| `utm_content` | no | `square_post`, `story`, `email_header` | Creative or placement |
| `utm_term` | no | `agency_audience` | Audience/theme; never a person |

Only these five keys are forwarded by `/r/[code]`. Unknown keys are discarded. The partner
code is always taken from the path and cannot be replaced by a query parameter. Values are
trimmed, stripped of control characters, and capped at 200 characters.

Rules:

- Never put a name, email, phone number, customer ID, or free-text note in a UTM value.
- No coupon codes, passwords, or sensitive campaign IDs.
- UTM values do not change commission, attribution, or the customer’s price.
- First touch still wins for 90 days; a later campaign link does not overwrite it.
- Use `/r/CODE` for every public link. Do not link directly to the homepage with `?ref=`.

The page’s “Campaign example” uses `buildPartnerMarketingLink`, so it cannot drift from the
redirect allow-list.

## Disclosure

**Short**

> Disclosure: I may earn a commission if you subscribe through my link. This does not change your price.

**Full**

> Disclosure: I am a NextCall partner and may earn a commission if you subscribe through my link. This does not change the price you pay. I only recommend tools I believe are a good fit; a commission does not buy a positive review.

Placement:

- Put the disclosure next to the link or above the fold, not in a collapsed footer.
- Video: say it in the first 30 seconds and keep it in the description.
- Podcast: say it once near the recommendation, not only in the show notes.
- Newsletter: put it in the same block as the link.
- Do not hide it behind “affiliate link” with no explanation.

The partner is responsible for following the disclosure rules of each platform and
jurisdiction. Legal review of final copy remains an M17 launch gate.

## FTC affiliate disclosure

The US Federal Trade Commission treats a commission as a material connection. When the FTC
Endorsement Guides apply, the disclosure must be **clear and conspicuous**, in plain language,
and unavoidable **before or at the point of the recommendation** — not only in a footer, bio,
“legal” page, or a link that says “affiliate link” without explanation.

- Say what the relationship is: “I may earn a commission if you sign up through my link” or
  “Paid NextCall partner.” A platform’s paid-partnership label is useful but does not by itself
  replace the partner’s own disclosure.
- Keep the disclosure in the same visual and auditory place as the claim. In video, say it in
  the video and put it in the description; in a podcast, say it near the recommendation; in a
  newsletter, put it in the same block as the link.
- Do not describe a paid recommendation as an independent review or an unbiased endorsement.
  Do not make commission claims that depend on a customer staying subscribed unless you also
  explain the eligibility and refund rules.
- The disclosure must not contradict the recommendation (for example, “not sponsored” next to
  a commission link).
- Follow the platform’s own branded-content tools and rules in addition to this guidance.

Official reference: [FTC Endorsement Guides](https://www.ftc.gov/business-guidance/resources/ftcs-endorsement-guides).

## Email and CAN-SPAM

If you send marketing email to US recipients, **you are the sender**, not NextCall. The
CAN-SPAM Act requires:

- accurate “From,” “Reply-To,” and routing information, and a subject line that is not
  deceptive;
- a clear identification that the message is an advertisement or solicitation where required;
- a valid physical postal address for the sender;
- a clear and conspicuous opt-out mechanism that works without requiring a password, payment,
  or unnecessary information;
- honouring an opt-out within **10 business days** and not sending further messages to that
  address after the request; and
- monitoring anyone who sends email on your behalf.

Do not use purchased lists unless they were obtained lawfully and the recipients have not
opted out. Do not spoof headers, use misleading subject lines, or route opt-outs to a page
that does not work. Keep evidence of opt-out requests and suppression. An unsubscribe link
must not be hidden behind a login.

For SMS, WhatsApp, or similar messaging, obtain the consent required by applicable law,
identify the sender, and honour STOP or equivalent opt-outs immediately. Do not send to a
number that has opted out.

Official reference: [FTC CAN-SPAM compliance guide](https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business).

This guidance is operational, not legal advice. Partners must follow the stricter rule if
their local law, platform, or audience requires more. Legal review of final campaign copy
remains an M17 launch gate.

## Demo line

The kit intentionally contains no invented phone number. A public demo line is a launch
input. Once a monitored line exists, set:

```bash
PARTNER_DEMO_NUMBER=+15550100000
```

The assets page reads this server-side and renders a `tel:` link. It is never embedded in
the static PNGs or SVGs, so a changed number does not require rerendering artwork. If the
variable is absent, the page tells partners to use the program page or support instead.

Do not publish a number that is not answered, not monitored, or not permitted to record.
If the line records calls, confirm the required consent notice before publishing.

### 60-second demo script

1. Call from a quiet phone, not a customer’s phone.
2. Say: “Hi, I need a quote for a bathroom remodel. Can someone call me back on Thursday?”
3. Listen for: immediate answer, name and callback capture, a clear next step, and a polite close.
4. Hang up and confirm the demo workspace received the lead.
5. Do not record the call without consent. Do not use a real customer’s details.

## Screenshots

**External input:** the repository has no clean demo workspace, so no real product screenshot
has been fabricated. The current kit uses typography and the real logo only. Capture the
approved pack before publishing social posts that need product UI.

Shot list:

| File | Size | Content |
|---|---|---|
| `dashboard-overview-1440x900.png` | 1440 × 900 | Demo business dashboard, no real names |
| `call-detail-1440x900.png` | 1440 × 900 | A completed demo call with synthetic transcript |
| `lead-capture-1440x900.png` | 1440 × 900 | Captured lead and next step |
| `mobile-dashboard-390x844.png` | 390 × 844 | Mobile view, same demo workspace |
| `partner-dashboard-1440x900.png` | 1440 × 900 | Approved partner overview with demo totals |

Rules:

- Use a dedicated demo tenant. Never expose a real customer, caller, email, phone number, or payment.
- Use clearly synthetic names such as “Demo Plumbing” and reserved `555` numbers.
- Hide browser bookmarks, tabs, extensions, OS notifications, and the Clerk user menu.
- Do not edit numbers or reviews into a screenshot.
- Do not call an illustration a screenshot.
- Export at 1× or 2× and keep text readable at mobile sizes.
- Add approved files under `public/partner-assets/screenshots/`, then register them in
  `PARTNER_MARKETING_ASSETS` and rerun the marketing tests.

Until the pack exists, the assets page explicitly asks partners to request current screenshots
from support and not to invent a dashboard.

## Brand rules

- Use the supplied logo or mark without recoloring, stretching, cropping, or adding effects.
- Keep clear space around the mark of at least half the mark’s height.
- The badge may be used only by an approved partner and must not imply employment,
  certification, or an endorsement by NextCall beyond the partner relationship.
- Do not use the NextCall name in a domain, social handle, ad account, or paid-search
  keyword in a way that suggests you are NextCall.
- Do not run brand bidding, coupon-site spam, unsolicited bulk email, or incentivized signups.
- Do not alter the 20%, 90-day, 30-day, or $50 numbers. If policy changes, regenerate the
  kit and update `lib/partner/marketing.ts` in the same change.

## Accessibility

Use these alt-text patterns when publishing:

- Banner: “NextCall Partner Program: refer businesses and earn 20% recurring commission.”
- Square: “Refer the businesses you already help. Earn 20% recurring commission with NextCall.”
- Story: “Your next referral can keep paying. NextCall Partner Program.”
- Badge: “NextCall Partner Program badge.”
- Mark: “NextCall logo.”
- One-pager: “NextCall Partner Program one-pager with commission details and disclosure.”

Do not put the full commission terms in alt text; keep it short and point to the page.

## Verification

```bash
node node_modules/vitest/vitest.mjs run tests/partner-marketing.test.ts
node node_modules/typescript/bin/tsc --noEmit
node node_modules/eslint/bin/eslint.js app/partner lib/partner/marketing.ts tests/partner-marketing.test.ts --max-warnings=0
node node_modules/next/dist/bin/next build
```

Manual route checks:

| Flag / account | Route | Expected |
|---|---|---|
| off | `/partner/assets` signed in | Paused state; no referral link or downloads |
| on | `/partner/assets` signed out | Redirect to Clerk with `/partner/assets` return URL |
| on | `/partner/assets` as pending/rejected | Redirect to `/partner` |
| on | `/partner/assets` as approved partner | Referral link, six asset cards, captions, UTM table, disclosure, demo state |
| any | `/partner-assets/...` | Static file, no auth; only approved partners are given the curated page |

The static files are public by design because social platforms and email clients must fetch
them. Do not put private data in the asset folder.

## M16 exit checklist

| Item | Status |
|---|---|
| Six campaign assets plus mark, PNG and SVG | ✅ complete |
| One-pager with terms, disclosure, and CTA | ✅ complete |
| Approved caption templates and disclosure blocks | ✅ complete |
| Partner-only asset page with real referral link | ✅ complete |
| UTM allow-list builder and tests | ✅ complete |
| Mobile and desktop entry points | ✅ complete |
| Demo number published | ⏳ external input (`PARTNER_DEMO_NUMBER`) |
| Product screenshot pack | ⏳ external input (clean demo tenant) |
| Legal review of final copy and disclosure | ⏳ M17 gate |
| Print proof of the A4 one-pager | ⏳ optional, before an event |

Until these external items are supplied, partners can use the typographic kit and the
program page. Do not fill the gaps with invented numbers or screenshots.

## Related

- [M15-EMAILS.md](./M15-EMAILS.md) — partner email and outbox
- [M02-PUBLIC-SITE.md](./M02-PUBLIC-SITE.md) — public program page and terms
- [M00-POLICY.md](./M00-POLICY.md) — commission policy
- [M00-LEGAL-CHECKLIST.md](./M00-LEGAL-CHECKLIST.md) — legal gates
