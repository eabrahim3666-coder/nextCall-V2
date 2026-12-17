import { auth } from "@clerk/nextjs/server";
import { callsCollection } from "@/lib/astra";
import { redirect } from "next/navigation";
import Link from "next/link";
import CallRow from "../_components/CallRow";
import { findBusinessByUserId } from "@/lib/business";

export const dynamic = 'force-dynamic';

export default async function CallsPage() {
    const { userId } = await auth();
    if (!userId) redirect("/");

    const business = await findBusinessByUserId(userId);
    const isTrial = (business?.plan_type || business?.plan || "standard") === "trial";

    // Fetch the 100 most recent calls
    const calls = await callsCollection
        .find({ business_id: userId })
        .sort({ created_at: -1 })
        .limit(100)
        .toArray();

    const booked = calls.filter((c) => c.appointment_booked).length;
    const hot = calls.filter((c) => c.lead_quality === "hot").length;

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-[var(--nx-text)]">Call Log</h1>
                    <p className="mt-1 text-sm text-[var(--nx-text-muted)]">
                        Every call your AI receptionist handled. Open a row to read the transcript.
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    <Stat label="Calls" value={calls.length} />
                    <Stat label="Booked" value={booked} />
                    <Stat label="Hot leads" value={hot} />
                    <Link
                        href="/dashboard"
                        className="text-sm font-medium whitespace-nowrap text-[#ff4b00] hover:underline"
                    >
                        ← Dashboard
                    </Link>
                </div>
            </div>

            {/* Call list — one card per call. The old table needed six columns
                side by side, which on a laptop hid the Appointments column off
                the right edge; a stacked card keeps every field visible. */}
            <div className="overflow-hidden rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)]">
                {calls.length === 0 ? (
                    <div className="py-16 text-center">
                        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--nx-hover)]">
                            <svg className="h-6 w-6 text-[var(--nx-text-faint)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                            </svg>
                        </div>
                        <p className="text-sm text-[var(--nx-text-2)]">No calls yet</p>
                        <p className="mt-1 text-xs text-[var(--nx-text-faint)]">Your AI is ready and waiting for calls.</p>
                    </div>
                ) : (
                    <div className="divide-y divide-[var(--nx-border)]">
                        {calls.map((call) => (
                            <CallRow key={String(call.call_id)} call={call as Record<string, unknown>} isTrial={isTrial} />
                        ))}
                    </div>
                )}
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
