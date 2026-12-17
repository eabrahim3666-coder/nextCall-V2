import { auth } from "@clerk/nextjs/server";
import { callsCollection } from "@/lib/astra";
import { redirect } from "next/navigation";
import Link from "next/link";
import CallRow from "../../_components/CallRow";
import { findBusinessByUserId } from "@/lib/business";
import { SAMPLE_CALLS } from "@/lib/preview-data";

export const dynamic = 'force-dynamic';

/**
 * Call log for the static preview (/dashboard/preview/calls).
 *
 * Renders the same cards as the real page but from sample data, so a reviewer
 * can see the layout without signing in. Signing in on a deployment with
 * preview enabled always shows the real, tenant-scoped list instead.
 */
export default async function PreviewCallsPage() {
    const { userId } = await auth();
    if (userId) {
        const business = await findBusinessByUserId(userId);
        if (business) redirect("/dashboard/calls");
    }

    const calls = SAMPLE_CALLS;
    const booked = calls.filter((c) => c.appointment_booked).length;
    const hot = calls.filter((c) => c.lead_quality === "hot").length;

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <div className="flex flex-wrap items-center gap-2">
                        <h1 className="text-2xl font-bold tracking-tight text-[var(--nx-text)]">Call Log</h1>
                        <span className="rounded-full border border-[var(--nx-border-strong)] bg-[var(--nx-hover)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--nx-text-muted)]">
                            Sample data
                        </span>
                    </div>
                    <p className="mt-1 text-sm text-[var(--nx-text-muted)]">
                        Every call your AI receptionist handled. Open a row to read the transcript.
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    <Stat label="Calls" value={calls.length} />
                    <Stat label="Booked" value={booked} />
                    <Stat label="Hot leads" value={hot} />
                    <Link href="/dashboard/preview" className="text-sm font-medium whitespace-nowrap text-[#ff4b00] hover:underline">
                        ← Dashboard
                    </Link>
                </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)]">
                <div className="divide-y divide-[var(--nx-border)]">
                    {calls.map((call, i) => (
                        <CallRow key={i} call={call as unknown as Record<string, unknown>} isTrial={false} />
                    ))}
                </div>
            </div>
        </div>
    );
}

function Stat({ label, value }: { label: string; value: number }) {
    return (
        <div className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface)] px-3 py-1.5 text-center">
            <p className="text-sm font-semibold leading-tight text-[var(--nx-text)]">{value}</p>
            <p className="text-[10px] uppercase tracking-wider text-[var(--nx-text-faint)]">{label}</p>
        </div>
    );
}
