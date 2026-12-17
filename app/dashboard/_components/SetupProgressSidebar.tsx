"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { motion, animate, useReducedMotion } from "framer-motion";
import type { SetupProgress } from "@/lib/setup-progress";

const RING_RADIUS = 26;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/**
 * Game-style setup progression widget for the dashboard sidebar:
 * a glowing gradient ring with a count-up percentage, a segmented
 * notch bar (one notch per setup item), and a "Next up" checklist
 * where every remaining step's full label is the deep link itself.
 * The pulsing dot marks the ACTIVE step: the first remaining item by
 * default, or whichever step the user last clicked (selection sticks
 * across dashboard navigation because the sidebar never unmounts).
 * Hides itself at 100% (the parent decides by not rendering it).
 */
export default function SetupProgressSidebar({ setup }: { setup: SetupProgress }) {
    const remaining = setup.remaining;
    const reduceMotion = useReducedMotion();

    // The step the user focused on — falls back to the first remaining
    // step, and auto-reverts if the selected one gets completed.
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const activeId = remaining.some((i) => i.id === selectedId)
        ? (selectedId as string)
        : remaining[0]?.id;

    // Count-up percentage — snaps instantly when prefers-reduced-motion.
    const [displayPercent, setDisplayPercent] = useState(reduceMotion ? setup.percent : 0);
    useEffect(() => {
        if (reduceMotion) return;
        const controls = animate(0, setup.percent, {
            duration: 1.1,
            ease: [0.16, 1, 0.3, 1],
            onUpdate: (v) => setDisplayPercent(Math.round(v)),
        });
        return () => controls.stop();
    }, [setup.percent, reduceMotion]);

    return (
        <div className="mt-4 pt-3 border-t border-[var(--nx-border)]">
            {/* Ring + header */}
            <div className="flex items-center gap-3">
                <SetupRing percent={setup.percent} displayPercent={displayPercent} reduceMotion={!!reduceMotion} />
                <div className="min-w-0">
                    <p className="text-[10px] font-semibold text-[var(--nx-text-muted)] uppercase tracking-wider">Setup Progress</p>
                    <p className="text-xs text-[var(--nx-text-2)] mt-0.5">
                        <span className="text-[#ff4b00] font-medium">
                            {setup.remaining.length} step{setup.remaining.length === 1 ? "" : "s"}
                        </span>{" "}
                        to full power
                    </p>
                </div>
            </div>

            {/* Live-call blockers — the AI cannot serve a caller without these */}
            {setup.blockers.length > 0 && (
                <div className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] p-2.5">
                    <p className="text-[9px] uppercase tracking-wider text-amber-400/90 mb-1 font-semibold">
                        Your AI can&apos;t serve callers yet
                    </p>
                    {setup.blockers.map((item) => (
                        <Link
                            key={item.id}
                            href={item.fixUrl ?? "/dashboard/settings"}
                            className="block text-[10px] leading-snug text-[var(--nx-text-2)] hover:text-[var(--nx-text)] transition-colors"
                        >
                            <span className="text-amber-400">•</span>{" "}
                            <span className="text-[var(--nx-text)]">{item.label}</span> — {item.hint}
                        </Link>
                    ))}
                </div>
            )}

            {/* Segmented notch bar — one notch per setup item */}
            <div className="mt-3.5 flex gap-1">
                {setup.items.map((item, i) => (
                    <motion.div
                        key={item.id}
                        className={`h-1 flex-1 rounded-full ${
                            item.done
                                ? "bg-gradient-to-r from-[#ff4b00] to-[#ff8a4d] shadow-[0_0_6px_rgba(255,75,0,0.45)]"
                                : "bg-[var(--nx-hover-strong)]"
                        }`}
                        initial={{ opacity: reduceMotion ? 1 : 0, scaleY: reduceMotion ? 1 : 0.3 }}
                        animate={{ opacity: 1, scaleY: 1 }}
                        transition={{ delay: reduceMotion ? 0 : 0.04 * i, duration: 0.3 }}
                    />
                ))}
            </div>

            {/* Next up checklist — full labels, each one the deep link itself */}
            {remaining.length > 0 && (
                <div className="mt-3.5">
                    <p className="text-[9px] uppercase tracking-wider text-[var(--nx-text-faint)] mb-0.5">Next up</p>
                    <ul>
                        {remaining.map((item, idx) => (
                            <motion.li
                                key={item.id}
                                initial={{ opacity: reduceMotion ? 1 : 0, x: reduceMotion ? 0 : -6 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ delay: reduceMotion ? 0 : 0.25 + 0.07 * idx, duration: 0.35, ease: "easeOut" }}
                                className={`group flex items-center gap-2 py-1.5 px-1.5 -mx-1.5 rounded-lg transition-colors ${
                                    item.id === activeId ? "bg-[#ff4b00]/[0.07]" : "hover:bg-[var(--nx-hover)]"
                                }`}
                            >
                                {item.id === activeId ? (
                                    // Pulsing live dot marks the active step (AIStatusPill pattern)
                                    <span className="relative flex h-1.5 w-1.5 shrink-0">
                                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#ff4b00] opacity-75" />
                                        <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[#ff4b00]" />
                                    </span>
                                ) : (
                                    <span
                                        onClick={() => setSelectedId(item.id)}
                                        className="w-1.5 h-1.5 rounded-full bg-[var(--nx-text-faint)] shrink-0 cursor-pointer hover:bg-[#ff4b00] transition-colors"
                                    />
                                )}
                                {item.fixUrl ? (
                                    <Link
                                        href={item.fixUrl}
                                        onClick={() => setSelectedId(item.id)}
                                        className={`flex-1 min-w-0 text-[11px] transition-colors truncate ${
                                            item.id === activeId ? "text-[var(--nx-text)]" : "text-[var(--nx-text-2)] hover:text-[var(--nx-text)]"
                                        }`}
                                    >
                                        {item.label}
                                    </Link>
                                ) : (
                                    <span
                                        onClick={() => setSelectedId(item.id)}
                                        className={`flex-1 min-w-0 text-[11px] transition-colors truncate flex items-center gap-1.5 cursor-pointer ${
                                            item.id === activeId ? "text-[var(--nx-text)]" : "text-[var(--nx-text-2)] hover:text-[var(--nx-text)]"
                                        }`}
                                    >
                                        {item.label}
                                        <span className="text-[9px] text-[var(--nx-text-faint)] shrink-0">(auto)</span>
                                    </span>
                                )}
                            </motion.li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
}

/** The progress ring on its own (shared by the sidebar and the collapsed rail). */
function SetupRing({
    percent,
    displayPercent,
    reduceMotion,
    size = 56,
}: {
    percent: number;
    displayPercent: number;
    reduceMotion: boolean;
    size?: number;
}) {
    const offset = RING_CIRCUMFERENCE - (RING_CIRCUMFERENCE * percent) / 100;
    return (
        <div className="relative shrink-0" style={{ width: size, height: size }}>
            <svg viewBox="0 0 64 64" className="-rotate-90" width={size} height={size}>
                <defs>
                    <linearGradient id="setupRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#ff4b00" />
                        <stop offset="100%" stopColor="#ffb07a" />
                    </linearGradient>
                </defs>
                <circle cx="32" cy="32" r={RING_RADIUS} fill="none" stroke="var(--nx-border-strong)" strokeWidth={5} />
                <motion.circle
                    cx="32"
                    cy="32"
                    r={RING_RADIUS}
                    fill="none"
                    stroke="url(#setupRingGrad)"
                    strokeWidth={5}
                    strokeLinecap="round"
                    strokeDasharray={RING_CIRCUMFERENCE}
                    initial={{ strokeDashoffset: reduceMotion ? offset : RING_CIRCUMFERENCE }}
                    animate={{ strokeDashoffset: offset }}
                    transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
                    style={{ filter: "drop-shadow(0 0 5px rgba(255,75,0,0.55))" }}
                />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-xs font-bold text-[var(--nx-text)] tabular-nums">{displayPercent}%</span>
            </div>
        </div>
    );
}

/**
 * Icon-strip version of the setup widget for the collapsed rail: just the ring,
 * plus an amber dot when the AI still cannot take calls. Hovering shows what is
 * missing via the rail tooltip.
 */
export function SetupProgressCompact({ setup }: { setup: SetupProgress }) {
    const missing = setup.blockers.length > 0
        ? `${setup.blockers.length} blocking: ${setup.blockers.map((b) => b.label).join(", ")}`
        : `${setup.remaining.length} step${setup.remaining.length === 1 ? "" : "s"} left`;
    return (
        <div className="mt-3 flex flex-col items-center gap-1" data-rail-tip={missing} title={missing}>
            <SetupRing percent={setup.percent} displayPercent={setup.percent} reduceMotion size={40} />
            {setup.blockers.length > 0 && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />}
        </div>
    );
}
