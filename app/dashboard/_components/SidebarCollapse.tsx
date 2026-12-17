"use client";

import { useEffect, useRef, useState } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";

/**
 * Collapsible desktop nav rail.
 *
 * Collapsed, the rail shrinks to a narrow icon strip: links keep their icons
 * (with native hover tooltips), the setup widget collapses to its progress
 * ring, and one toggle at the top switches between the two states — so no
 * button is left stranded at the bottom of the page, which is what made the
 * first version look wrong.
 *
 * Both layouts are rendered and swapped with CSS from a single button, so the
 * open/closed state can never get out of sync with the markup. The inactive
 * copy is aria-hidden and inert, keeping it out of the tab order.
 */
const STORAGE_KEY = "nextcall:sidebar-collapsed";

export default function SidebarCollapse({
    children,
    compact,
}: {
    /** Full-width navigation with labels. */
    children: React.ReactNode;
    /** Icon-strip version of the same navigation. */
    compact?: React.ReactNode;
}) {
    const [expanded, setExpanded] = useState(true);
    const [hydrated, setHydrated] = useState(false);
    const mounted = useRef(false);

    useEffect(() => {
        try {
            if (localStorage.getItem(STORAGE_KEY) === "1") setExpanded(false);
        } catch {
            /* private mode / storage disabled — stay expanded */
        }
        mounted.current = true;
        setHydrated(true);
    }, []);

    // Tooltips for the collapsed rail. Injected once; a stylesheet rule is the
    // only way to get a pseudo-element tooltip without a portal library.
    useEffect(() => {
        const id = "nx-rail-tooltips";
        if (document.getElementById(id)) return;
        const style = document.createElement("style");
        style.id = id;
        style.textContent = [
            "@media (min-width: 768px) {",
            "  [data-rail-tip] { position: relative; }",
            "  [data-rail-tip]:hover::after {",
            "    content: attr(data-rail-tip);",
            "    position: absolute; left: calc(100% + 10px); top: 50%;",
            "    transform: translateY(-50%); padding: 4px 9px; border-radius: 8px;",
            "    font-size: 11px; font-weight: 500; white-space: nowrap; pointer-events: none;",
            "    z-index: 60; background: var(--nx-surface-2); color: var(--nx-text);",
            "    border: 1px solid var(--nx-border-strong);",
            "    box-shadow: 0 8px 24px -12px rgba(0,0,0,.45);",
            "  }",
            "}",
        ].join("\n");
        document.head.appendChild(style);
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
            className={`hidden md:flex shrink-0 flex-col border-r border-[var(--nx-border)] bg-[var(--nx-sidebar-bg)] sticky top-[56px] h-[calc(100vh-56px)] overflow-y-auto overflow-x-hidden transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${expanded ? "w-64 px-4 py-3" : "w-[72px] px-2.5 py-3"}`}
            aria-label="Main navigation"
        >
            <div className={`mb-1 shrink-0 flex items-center ${expanded ? "w-full justify-between" : "justify-center"}`}>
                {expanded && (
                    <span className="pl-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--nx-text-faint)]">
                        Menu
                    </span>
                )}
                <button
                    type="button"
                    onClick={toggle}
                    title={expanded ? "Collapse sidebar" : "Expand sidebar"}
                    aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"}
                    aria-expanded={expanded}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--nx-text-muted)] transition-colors hover:bg-[var(--nx-hover)] hover:text-[var(--nx-text)]"
                >
                    {expanded ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
                </button>
            </div>

            <div className="flex flex-1 flex-col">
                <div className={expanded ? "flex flex-col" : "hidden"} aria-hidden={!expanded}>
                    {children}
                </div>
                <div className={expanded ? "hidden" : "flex flex-col items-center"} aria-hidden={expanded}>
                    {compact}
                </div>
            </div>

            {/* Keeps the collapse state out of the SSR markup without warning. */}
            <span className="hidden" data-hydrated={hydrated} data-mounted={mounted.current} />
        </aside>
    );
}
