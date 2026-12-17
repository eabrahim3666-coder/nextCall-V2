import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { PreviewDashboard } from "@/components/preview/preview-dashboard";
import { SAMPLE_CALLS } from "@/lib/preview-data";

export const metadata: Metadata = {
    title: "NextCall — Dashboard preview",
    robots: { index: false, follow: false },
};

/**
 * Static, signed-out proof of the dashboard design.
 *
 * Useful for grant reviewers or prospective customers who cannot sign in, and
 * for checking the light/dark themes without a Clerk session. The route always
 * exists, but only renders when DASHBOARD_PREVIEW is set on the deployment —
 * otherwise it 404s like any route that was never written. Sample data only
 * (lib/preview-data.ts); no tenant data is read.
 */
const PREVIEW_ENABLED = process.env.NODE_ENV !== "production" || !!process.env.DASHBOARD_PREVIEW;

// Sample timestamps are relative to the request, so never prerender.
export const dynamic = "force-dynamic";

export default function PreviewPage() {
    if (!PREVIEW_ENABLED) notFound();
    return <PreviewDashboard calls={SAMPLE_CALLS} />;
}
