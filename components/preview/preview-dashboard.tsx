"use client";

import { useState } from "react";
import { CalendarClock, Flame, Phone, Sparkles } from "lucide-react";
import CallRow from "@/app/dashboard/_components/CallRow";

type PreviewCall = Record<string, unknown>;

/**
 * Sample dashboard body for /dashboard/preview.
 *
 * Renders the same CallRow cards the real Call Log uses, so the preview is a
 * faithful look at the product (including the light/dark themes, which are
 * toggled from the shell above this component).
 */
export function PreviewDashboard({ calls }: { calls: PreviewCall[] }) {
    const [filter, setFilter] = useState<"all" | "booked" | "hot">("all");
    const visible = calls.filter((c) =>
        filter === "all" ? true : filter === "booked" ? c.appointment_booked : c.lead_quality === "hot"
    );

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <div className="flex flex-wrap items-center gap-2">
                        <h1 className="text-2xl font-bold tracking-tight text-[var(--nx-text)]">Dashboard</h1>
                        <span className="rounded-full border border-[var(--nx-border-strong)] bg-[var(--nx-hover)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--nx-text-muted)]">
                            Sample data
                        </span>
                    </div>
                    <p className="mt-1 text-sm text-[var(--nx-text-muted)]">
                        Swift Pipe Plumbing · AI receptionist answering 24/7 on +1 (833) 805-0136.
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    {[
                        { id: "all", label: "All calls", icon: Phone },
                        { id: "booked", label: "Booked", icon: CalendarClock },
                        { id: "hot", label: "Hot leads", icon: Flame },
                    ].map(({ id, label, icon: Icon }) => (
                        <button
                            key={id}
                            type="button"
                            onClick={() => setFilter(id as typeof filter)}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                                filter === id
                                    ? "border-[#ff4b00]/40 bg-[#ff4b00]/10 text-[#ff4b00]"
                                    : "border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text-2)] hover:bg-[var(--nx-hover)]"
                            }`}
                        >
                            <Icon className="h-3.5 w-3.5" />
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
                <Metric label="Calls handled" value={String(calls.length)} hint="last 48 hours" />
                <Metric label="Appointments booked" value={String(calls.filter((c) => c.appointment_booked).length)} hint="synced to Google Calendar" />
                <Metric label="Hot leads" value={String(calls.filter((c) => c.lead_quality === "hot").length)} hint="ready to buy or book" />
            </div>

            <div className="overflow-hidden rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)]">
                <div className="flex items-center gap-2 border-b border-[var(--nx-border)] px-4 py-3 sm:px-6">
                    <Sparkles className="h-4 w-4 text-[#ff4b00]" />
                    <p className="text-sm font-medium text-[var(--nx-text)]">Call log</p>
                    <p className="text-xs text-[var(--nx-text-faint)]">open a row for the transcript</p>
                </div>
                {visible.length === 0 ? (
                    <p className="px-6 py-10 text-center text-sm text-[var(--nx-text-muted)]">Nothing in this filter.</p>
                ) : (
                    visible.map((call, i) => <CallRow key={i} call={call} isTrial={false} />)
                )}
            </div>
        </div>
    );
}

function Metric({ label, value, hint }: { label: string; value: string; hint: string }) {
    return (
        <div className="rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-surface)] p-4">
            <p className="text-xs text-[var(--nx-text-muted)]">{label}</p>
            <p className="mt-1 text-2xl font-semibold text-[var(--nx-text)]">{value}</p>
            <p className="mt-0.5 text-[11px] text-[var(--nx-text-faint)]">{hint}</p>
        </div>
    );
}
