"use client";

import { useEffect, useState } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";

/**
 * Collapsible desktop nav rail.
 *
 * The dashboard sidebar is ~256px wide and every route renders inside the
 * remaining space, which squeezes wide content (Call Log, Settings, Billing)
 * on laptops. This makes the rail collapsible to an icon strip and remembers
 * the choice between visits.
 *
 * Server-rendered with `expanded` so there is no layout shift on load; the
 * saved preference is applied after mount.
 */
const STORAGE_KEY = "nextcall:sidebar-collapsed";

export default function SidebarCollapse({
    children,
}: {
    children: React.ReactNode;
}) {
    const [expanded, setExpanded] = useState(true);
    const [hydrated, setHydrated] = useState(false);

    useEffect(() => {
        try {
            if (localStorage.getItem(STORAGE_KEY) === "1") setExpanded(false);
        } catch {
            /* private mode / storage disabled — stay expanded */
        }
        setHydrated(true);
    }, []);

    const toggle = () => {
        setExpanded((prev) => {
            const next = !prev;
            try {
                localStorage.setItem(STORAGE_KEY, next ? "0" : "1");
            } catch {
                /* ignore */
            }
            return next;
        });
    };

    return (
        <aside
            className={`hidden md:flex shrink-0 border-r border-[var(--nx-border)] bg-[var(--nx-sidebar-bg)] sticky top-[56px] h-[calc(100vh-56px)] flex-col overflow-y-auto overflow-x-hidden transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                expanded ? "w-64 p-4" : "w-[76px] px-2 py-4"
            }`}
            aria-label="Main navigation"
        >
            <div className={expanded ? "flex flex-col flex-1" : "flex flex-col flex-1 items-center"}>
                {children}
            </div>

            <button
                type="button"
                onClick={toggle}
                title={expanded ? "Collapse sidebar" : "Expand sidebar"}
                aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"}
                aria-expanded={expanded}
                className={`mt-3 flex items-center rounded-xl border border-[var(--nx-border-strong)] bg-[var(--nx-hover)] text-[var(--nx-text-2)] hover:text-[var(--nx-text)] hover:bg-[var(--nx-hover-strong)] transition-all duration-200 ${
                    expanded ? "gap-2 px-3 py-2 self-start" : "w-10 h-10 justify-center"
                }`}
            >
                {expanded ? <PanelLeftClose className="w-4 h-4 shrink-0" /> : <PanelLeftOpen className="w-4 h-4 shrink-0" />}
                {expanded && <span className="text-xs font-medium">Collapse</span>}
            </button>
            {/* Keeps the collapse state out of the SSR markup without warning. */}
            <span className="hidden" data-hydrated={hydrated} />
        </aside>
    );
}
