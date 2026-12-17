"use client";

import { useState, useEffect } from "react";

import { minutePurchaseOptions, minutePackPrice } from "@/lib/plans";

export default function MinutesCounter({
    used,
    limit,
    planType,
    paddleCustomerId,
}: {
    used: number;
    limit: number;
    planType: string;
    paddleCustomerId: string | null;
}) {
    const [open, setOpen] = useState(false);
    // Top-ups start at the cheapest allowed batch, e.g. 200 minutes.
    const purchaseOptions = minutePurchaseOptions(planType === "premium" ? "premium" : "standard");
    const [minutes, setMinutes] = useState(purchaseOptions[0] ?? 200);
    const [loading, setLoading] = useState(false);
    const percent = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
    const low = percent > 80;

    useEffect(() => {
        function close(e: MouseEvent) {
            const target = e.target as HTMLElement;
            if (!target.closest("[data-minutes-widget]")) setOpen(false);
        }
        document.addEventListener("click", close);
        return () => document.removeEventListener("click", close);
    }, []);

    const handleBuy = async () => {
        setLoading(true);
        try {
            const res = await fetch("/api/checkout/paddle-minutes", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ minutes }),
            });
            const data = await res.json();
            if (!res.ok) { alert(data.error || "Error"); return; }
            const Paddle = (window as unknown as { Paddle?: { Checkout: { open: (config: Record<string, unknown>) => void } } }).Paddle;
            if (Paddle) {
                Paddle.Checkout.open({
                    transactionId: data.transactionId,
                    settings: { successUrl: `${window.location.origin}/dashboard/settings?focus=billing` },
                });
            } else {
                alert("Payment loading. Try again.");
            }
        } catch { alert("Checkout failed."); } finally { setLoading(false); setOpen(false); }
    };

    return (
        <div className="relative" data-minutes-widget>
            <button
                type="button"
                onClick={() => setOpen(!open)}
                className={`flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border transition-all ${low ? "bg-rose-500/10 border-rose-500/30 text-rose-500" : "bg-[var(--nx-surface)] border-[var(--nx-border)] text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]"}`}
            >
                <span>{used}</span>
                <span className="text-[var(--nx-text-faint)]">/</span>
                <span>{limit}</span>
                <span className={`w-1.5 h-1.5 rounded-full ${low ? "bg-rose-400 animate-pulse" : "bg-[var(--nx-text-faint)]"}`} />
            </button>

            {open && (
                <div className="absolute right-0 top-full mt-2 w-72 max-w-[calc(100vw-1.5rem)] bg-[var(--nx-surface-2)] border border-[var(--nx-border)] rounded-2xl p-5 shadow-2xl z-50">
                    <p className="text-sm font-semibold text-[var(--nx-text)] mb-1">Minutes</p>
                    <p className="text-xs text-[var(--nx-text-muted)] mb-4">
                        {used} of {limit} min used ({percent}%)
                    </p>
                    <div className="w-full bg-[var(--nx-hover-strong)] rounded-full h-2 mb-4">
                        <div
                            className={`h-2 rounded-full transition-all ${low ? "bg-rose-500" : "bg-[#ff4b00]"}`}
                            style={{ width: `${percent}%` }}
                        />
                    </div>
                    {paddleCustomerId && planType !== "trial" && (
                        <>
                            <p className="text-xs font-medium text-[var(--nx-text)] mb-2">Buy more minutes</p>
                            <div className="flex items-center gap-2">
                                <select
                                    value={minutes}
                                    onChange={(e) => setMinutes(Number(e.target.value))}
                                    className="flex-1 bg-[var(--nx-surface)] border border-[var(--nx-border)] rounded-lg px-2 py-1.5 text-xs text-[var(--nx-text)] focus:outline-none"
                                >
                                    {purchaseOptions.map(n => (
                                        <option key={n} value={n} className="bg-[var(--nx-surface-2)]">
                                            {n} min — ${minutePackPrice(n).toFixed(2)}
                                        </option>
                                    ))}
                                </select>
                                <button
                                    type="button"
                                    onClick={handleBuy}
                                    disabled={loading}
                                    className="bg-[#ff4b00] text-white text-xs font-medium px-4 py-1.5 rounded-lg hover:bg-indigo-600 transition-colors disabled:opacity-30"
                                >
                                    {loading ? "..." : "Buy"}
                                </button>
                            </div>
                            <a href="/dashboard/settings?focus=billing" className="block mt-3 text-[10px] text-[var(--nx-text-faint)] hover:text-[var(--nx-text)] transition-colors">
                                Manage in Settings →
                            </a>
                        </>
                    )}
                    {!paddleCustomerId && (
                        <p className="text-[10px] text-amber-500">Subscribe to a plan to buy minutes.</p>
                    )}
                    {paddleCustomerId && planType === "trial" && (
                        <p className="text-[10px] text-amber-500">Upgrade to a paid plan to buy minutes.</p>
                    )}
                </div>
            )}
        </div>
    );
}
