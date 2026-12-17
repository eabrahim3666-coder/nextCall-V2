"use client";

import { CalendarClock, ChevronDown, Clock, PlayCircle, User } from "lucide-react";
import JobStatusButtons from "./JobStatusButtons";

type CallRecord = Record<string, unknown>;
type CallRowProps = {
    call: CallRecord;
    isTrial: boolean;
};

type Turn = { role?: string; content?: string };

/**
 * The call-ended webhook stores `transcript` exactly as Retell sends it, which
 * is a list of {role, content} turns — not a string. The old version only
 * handled strings, so a finished call's transcript rendered as "No transcript
 * available" and the expanded panel looked empty.
 */
function toTurns(transcript: unknown): Turn[] {
    if (Array.isArray(transcript)) {
        return transcript
            .map((t): Turn => {
                if (typeof t === "string") return { role: "agent", content: t };
                const rec = t as Turn;
                return { role: rec?.role, content: rec?.content };
            })
            .filter((t) => typeof t.content === "string" && t.content.trim().length > 0);
    }
    if (typeof transcript === "string" && transcript.trim() && transcript !== "No transcript available.") {
        return transcript
            .split(/\n+/)
            .map((line) => line.trim())
            .filter(Boolean)
            .map((line) => {
                const m = line.match(/^(Agent|AI|Assistant|User|Customer|Caller)\s*[:\-]\s*(.*)$/i);
                if (m) {
                    const who = m[1].toLowerCase();
                    const role = who === "user" || who === "customer" || who === "caller" ? "user" : "agent";
                    return { role, content: m[2] };
                }
                return { role: "agent", content: line };
            });
    }
    return [];
}

const ROLE_LABEL: Record<string, string> = {
    agent: "AI Receptionist",
    user: "Caller",
    customer: "Caller",
    assistant: "AI Receptionist",
};

function fmtDate(value: unknown) {
    const d = new Date(String(value ?? ""));
    if (isNaN(d.getTime())) return { date: "--", time: "--:--" };
    return {
        date: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        time: d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }),
    };
}

export default function CallRow({ call, isTrial }: CallRowProps) {
    const turns = toTurns(call.transcript);
    const recordingUrl = typeof call.recording_url === "string" ? call.recording_url : "";
    const canExpand = turns.length > 0 || Boolean(recordingUrl);

    const durationMin = Number(call.call_duration_minutes) || Math.ceil(Number(call.call_duration || 0) / 60);
    const { date, time } = fmtDate(call.created_at);
    const sentiment = String(call.sentiment || "Neutral");
    const phone = typeof call.customer_phone === "string" ? call.customer_phone : "";
    const name = (call.customer_name as string) || "Unknown caller";
    const summary = (call.summary as string) || "No summary available";

    return (
        // A <details> row: no client state needed, and every card expands and
        // collapses with the native disclosure behaviour (keyboard included).
        <details className="group border-b border-[var(--nx-border)] last:border-0 open:bg-[var(--nx-hover)]/40">
            <summary
                className="flex list-none cursor-pointer items-start gap-4 px-4 sm:px-6 py-4 hover:bg-[var(--nx-hover)] transition-colors [&::-webkit-details-marker]:hidden"
                aria-label={`Call from ${name}. Expand for transcript.`}
            >
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--nx-border)] bg-[var(--nx-hover)] text-[var(--nx-text-2)]">
                    <User className="h-4 w-4" />
                </span>

                <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-sm font-medium text-[var(--nx-text)]">{name}</span>
                        {phone && <span className="text-xs text-[var(--nx-text-muted)]">{phone}</span>}
                        {call.channel === "sms" && <Tag tone="sky">SMS</Tag>}
                    </span>
                    <span className="mt-1 block text-sm leading-relaxed text-[var(--nx-text-2)] line-clamp-2 group-open:line-clamp-none">
                        {summary}
                    </span>
                    <span className="mt-2 flex flex-wrap gap-1.5">
                        {call.lead_quality === "hot" && <Tag tone="rose">🔥 Hot Lead</Tag>}
                        {call.appointment_booked ? <Tag tone="emerald">📅 Booked</Tag> : null}
                        {call.is_emergency ? <Tag tone="amber">🚨 Emergency</Tag> : null}
                        {call.quote_given ? <Tag tone="violet">💵 {(call.quote_amount as string) || "Quote given"}</Tag> : null}
                    </span>
                    <span className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--nx-text-faint)]">
                        <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" /> {durationMin} min
                        </span>
                        <span>
                            {date} · {time}
                        </span>
                        {call.appointment_booked && call.appointment_date_time ? (
                            <span className="inline-flex items-center gap-1 text-emerald-500">
                                <CalendarClock className="h-3 w-3" /> Appt {fmtDate(call.appointment_date_time).date}
                            </span>
                        ) : null}
                        <SentimentChip sentiment={sentiment} />
                        <span className="ml-auto inline-flex items-center gap-1 font-medium text-[var(--nx-text-2)]">
                            {canExpand ? "Transcript" : "Details"}
                            <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
                        </span>
                    </span>
                </span>
            </summary>

            <div className="px-4 sm:px-6 pb-5">
                {recordingUrl && (
                    <div className="mb-4">
                        <p className="mb-1.5 inline-flex items-center gap-1 text-xs font-medium text-[var(--nx-text-muted)]">
                            <PlayCircle className="h-3.5 w-3.5" /> Recording
                        </p>
                        <audio controls className="h-9 w-full max-w-xl" src={recordingUrl} preload="none">
                            Your browser does not support audio playback.
                        </audio>
                    </div>
                )}

                {turns.length > 0 ? (
                    <div className="max-h-80 space-y-2.5 overflow-y-auto rounded-xl border border-[var(--nx-border)] bg-[var(--nx-surface-2)] p-4">
                        {turns.map((turn, i) => {
                            const isCaller = (turn.role || "").toLowerCase() === "user";
                            return (
                                <div key={i} className={isCaller ? "flex flex-col items-end" : "flex flex-col items-start"}>
                                    <span className="mb-0.5 text-[10px] uppercase tracking-wider text-[var(--nx-text-faint)]">
                                        {ROLE_LABEL[(turn.role || "agent").toLowerCase()] || turn.role}
                                    </span>
                                    <p
                                        className={`max-w-[85%] rounded-xl px-3 py-2 text-sm leading-relaxed ${
                                            isCaller
                                                ? "bg-[var(--nx-hover-strong)] text-[var(--nx-text)]"
                                                : "border border-[var(--nx-border)] bg-[var(--nx-surface)] text-[var(--nx-text-2)]"
                                        }`}
                                    >
                                        {turn.content}
                                    </p>
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <p className="text-xs text-[var(--nx-text-faint)]">Transcript was not recorded for this call.</p>
                )}

                {!isTrial && call.appointment_booked ? (
                    <div className="mt-4">
                        <p className="mb-2 text-[10px] uppercase tracking-wider text-[var(--nx-text-faint)]">Job status</p>
                        <JobStatusButtons callId={String(call.call_id)} jobStatus={call.job_status as string} />
                    </div>
                ) : null}
            </div>
        </details>
    );
}

const TONES: Record<string, string> = {
    sky: "bg-sky-500/10 text-sky-500 border-sky-500/25",
    rose: "bg-rose-500/10 text-rose-500 border-rose-500/25",
    emerald: "bg-emerald-500/10 text-emerald-600 border-emerald-500/25",
    amber: "bg-amber-500/10 text-amber-600 border-amber-500/25",
    violet: "bg-violet-500/10 text-violet-500 border-violet-500/25",
    neutral: "bg-[var(--nx-hover)] text-[var(--nx-text-muted)] border-[var(--nx-border)]",
};

function Tag({ tone, children }: { tone: keyof typeof TONES; children: React.ReactNode }) {
    return (
        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${TONES[tone]}`}>
            {children}
        </span>
    );
}

function SentimentChip({ sentiment }: { sentiment: string }) {
    const tone =
        sentiment === "Positive" ? "emerald" : sentiment === "Negative" ? "rose" : "neutral";
    return (
        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium ${TONES[tone]}`}>
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            {sentiment}
        </span>
    );
}
