import Link from "next/link";
import { LEGAL_LAST_UPDATED_LABEL } from "@/lib/legal";
import { getPlan, MINUTE_PACKS } from "@/lib/plans";

const trialPlan = getPlan("trial");
const standardPlan = getPlan("standard");
const premiumPlan = getPlan("premium");
const trialDuration = trialPlan.period.replace(/^\//, "");
const trialPriceLabel = `${trialPlan.price} ${trialPlan.period.replace("/", "/ ")}`;
const standardPriceLabel = `${standardPlan.price} ${standardPlan.period.replace("/", "/ ")}`;
const premiumPriceLabel = `${premiumPlan.price} ${premiumPlan.period.replace("/", "/ ")}`;
const minutePackText = MINUTE_PACKS.map(
    (pack) => `${pack.minutes} minutes for $${pack.priceUsd}`
).join(" or ");

export default function PricingPolicyPage() {
    return (
        <div className="min-h-screen bg-[#0C0C0C] text-white">
            <div className="max-w-4xl mx-auto px-6 py-24">
                <Link href="/" className="text-sm text-indigo-400 hover:text-indigo-300 mb-8 inline-block">
                    &larr; Back to Home
                </Link>

                <h1 className="text-3xl font-semibold tracking-tight mb-2">Pricing & Billing Policy</h1>
                <p className="text-xs text-neutral-500 mb-12">Last updated: {LEGAL_LAST_UPDATED_LABEL}</p>

                <div className="space-y-10 text-sm text-neutral-300 leading-relaxed">

                    <section>
                        <h2 className="text-lg font-medium text-white mb-3">1. Subscription Plans & Features</h2>
                        <p>NextCall offers three subscription tiers. All prices are listed in USD unless otherwise stated. By selecting a plan, you agree to the recurring monthly fees and features associated with that tier.</p>
                        <p className="mt-3"><strong>Availability:</strong> NextCall is currently offered to customers located in the United States only. Plans include US (+1) phone numbers supplied through Telnyx. Calls and SMS between the US and other countries depend on carrier and Telnyx routing, verification, and messaging requirements, so we do not offer service to, or guarantee calling or messaging in, other countries at this time. NextCall is a sole proprietorship operated from Bangladesh and is not a US company; Paddle acts as the Merchant of Record for payments.</p>

                        <div className="mt-6 space-y-4">
                            <div className="border border-white/[0.06] rounded-2xl p-6 bg-white/[0.02]">
                                <h3 className="text-base font-medium text-white mb-2">{trialPlan.name} ({trialPriceLabel})</h3>
                                <ul className="list-disc list-inside space-y-1 text-neutral-400">
                                    <li>{trialPlan.minutes} minutes of AI call handling included.</li>
                                    <li>24/7 AI Receptionist &amp; {trialPlan.phoneNumbers} local phone number.</li>
                                    <li>Basic call summaries and lead capture.</li>
                                    <li>A card is required at checkout. The trial itself is {trialPlan.price}.</li>
                                </ul>
                            </div>

                            <div className="border border-white/[0.06] rounded-2xl p-6 bg-white/[0.02]">
                                <h3 className="text-base font-medium text-white mb-2">{standardPlan.name} Plan ({standardPriceLabel})</h3>
                                <ul className="list-disc list-inside space-y-1 text-neutral-400">
                                    <li>{standardPlan.minutes} minutes included per month.</li>
                                    <li>Need more? Buy additional minute packs anytime.</li>
                                    <li>Follow-up emails, Google Calendar sync, Appointment reminders.</li>
                                    <li>Custom greeting &amp; tone, Emergency call routing, Email support.</li>
                                </ul>
                            </div>

                            <div className="border border-indigo-500/20 rounded-2xl p-6 bg-indigo-500/[0.02]">
                                <h3 className="text-base font-medium text-white mb-2">{premiumPlan.name} Plan ({premiumPriceLabel})</h3>
                                <ul className="list-disc list-inside space-y-1 text-neutral-400">
                                    <li>{premiumPlan.minutes} minutes included per month.</li>
                                    <li>Need more? Buy additional minute packs anytime.</li>
                                    <li>{premiumPlan.phoneNumbers} phone numbers, Priority call routing, Advanced analytics.</li>
                                    <li>Zapier / Webhooks integrations, Lead value tracking, Priority support chat.</li>
                                </ul>
                            </div>
                        </div>
                    </section>

                    <section>
                        <h2 className="text-lg font-medium text-white mb-3">2. Free Trial Terms & Conversion</h2>
                        <p>The {trialDuration} Free Trial is limited to <strong>one per business or individual</strong>. The trial includes {trialPlan.minutes} minutes of AI call handling. A valid payment method is required at checkout to start the trial. The trial itself is {trialPlan.price}.</p>
                        <p className="mt-3"><strong>Trial Expiration:</strong> If you do not select a paid plan before the end of the {trialDuration} trial period, your account access will pause until you upgrade. No payment is automatically charged at the end of the trial. You must manually select either the Standard or Premium plan to continue using the Service.</p>
                    </section>

                    <section>
                        <h2 className="text-lg font-medium text-white mb-3">3. Billing Cycle, Consent & Renewals</h2>
                        <p>Paid subscriptions (Standard and Premium) are billed monthly in advance. Subscriptions automatically renew at the end of each billing cycle unless you cancel before the renewal date. Before a paid checkout, we ask you to affirmatively confirm that you understand the subscription renews monthly at the price shown plus applicable tax until cancelled, and that you authorize Paddle to charge your payment method for each renewal. The consent box is not pre-checked.</p>
                        <p className="mt-3">You can change how your plan renews at any time from <strong>Dashboard → Settings → Billing</strong>. <strong>Automatic monthly renewal</strong> (the default) lets Paddle charge your saved payment method each month until you cancel. <strong>Pay manually each month</strong> stops automatic charging: your plan is not renewed until you complete a payment yourself from the same screen, and if no payment is made by the end of the paid period the Service pauses until you pay. Switching to manual renewal takes effect at the end of the period you have already paid for; switching back to automatic renewal cancels any pending end-of-period cancellation.</p>
                        <p className="mt-3">To cancel, choose <strong>Manage or cancel subscription</strong>, which opens Paddle&apos;s secure customer portal, where you can also update your card and download invoices. Cancellation stops future charges; paid access continues until the end of the current billing period. Paddle emails a receipt after each charge, and retained invoices remain available in the portal. The renewal date is based on the date you originally upgraded from the Free Trial.</p>
                    </section>

                    <section>
                        <h2 className="text-lg font-medium text-white mb-3">4. Minute Limits & Additional Minutes</h2>
                        <p>NextCall incurs real-time telephony and AI processing costs from our infrastructure providers. Each plan includes a set number of minutes per billing cycle. If you reach your plan&apos;s minute limit, the Service is temporarily paused — you will never be charged beyond your plan price without an explicit purchase. To keep the Service running, you can buy additional minute packs (billed immediately at the rates shown in Settings → Billing) or upgrade your plan. Additional minute packs are non-refundable once purchased, except where a mandatory consumer right applies or the charge was duplicate or erroneous. Unused minutes do not roll over to the next billing cycle.</p>
                        <p className="mt-3"><strong>Current additional minute packs:</strong> {minutePackText}.</p>
                    </section>

                    <section>
                        <h2 className="text-lg font-medium text-white mb-3">5. Taxes</h2>
                        <p>Paddle acts as the Merchant of Record for all NextCall subscriptions. Paddle is responsible for calculating, collecting, and remitting applicable sales tax, VAT, or similar transaction taxes based on your billing address. The final price at checkout may include these applicable taxes.</p>
                    </section>

                    <section>
                        <h2 className="text-lg font-medium text-white mb-3">6. Upgrades & Downgrades</h2>
                        <p>You can upgrade or downgrade your subscription at any time from your Dashboard settings. Upgrades take effect immediately, and the prorated difference for the remainder of the current billing cycle will be charged. Downgrades will take effect at the start of your next billing cycle.</p>
                    </section>

                    <section>
                        <h2 className="text-lg font-medium text-white mb-3">7. Price Changes</h2>
                        <p>We reserve the right to modify our subscription pricing or the pricing of additional minute packs. We will provide you with reasonable advance notice (at least 30 days) via email or in-app notification before any price changes take effect. Continued use of the Service after the effective date of a price change constitutes your agreement to the new pricing.</p>
                    </section>

                    <section className="border border-white/[0.06] rounded-2xl p-6 bg-white/[0.02]">
                        <h2 className="text-lg font-medium text-white mb-3">8. Refunds</h2>
                        <p>Our voluntary policy allows a refund request within <strong>7 days</strong> of an initial paid subscription. Requests go to support@getnextcall.com and are reviewed based on usage and the circumstances. This voluntary policy does not cover additional minute packs or active renewals, and it does not limit any refund or cancellation right that mandatory law gives you.</p>
                        <p className="mt-3">Paddle is the Merchant of Record. Where a refund is approved, Paddle processes it to the original payment method; timing depends on Paddle and your bank. If you are a consumer in a jurisdiction with a statutory cooling-off or refund right — for example, the EU/UK 14-day withdrawal right where it applies — that right prevails over this policy. Where the law allows a digital service to begin immediately, we may ask you to expressly request that start and acknowledge that the withdrawal right ends after full performance. The <a href="https://www.paddle.com/legal/buyer-terms" target="_blank" rel="noreferrer" className="text-indigo-400 hover:text-indigo-300">Paddle Buyer Terms</a> also apply. <Link href="/terms#refund-policy" className="text-indigo-400 hover:text-indigo-300">View the full Refund Policy</Link>.</p>
                    </section>

                    <section>
                        <h2 className="text-lg font-medium text-white mb-3">9. Contact & Support</h2>
                        <p>For any billing inquiries or support requests, please contact us:</p>
                        <p className="mt-3">
                            NextCall (Trade License TRAD/BCC/30653/2026)<br />
                            Holding No 0042, Bhuyian Mansion, Fakirbari Road, Barishal Sadar, Barishal - 8200, Bangladesh<br />
                            Email: <a href="mailto:support@getnextcall.com" className="text-indigo-400 hover:text-indigo-300">support@getnextcall.com</a><br />
                        </p>
                    </section>
                </div>
            </div>
        </div>
    );
}