"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "./ThemeProvider";

/** Light/dark switch for the dashboard. Choice persists in localStorage. */
export default function ThemeToggle({ compact = false }: { compact?: boolean }) {
    const { theme, toggleTheme } = useTheme();
    const isDark = theme === "dark";

    return (
        <button
            type="button"
            onClick={toggleTheme}
            title={isDark ? "Switch to light theme" : "Switch to dark theme"}
            aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
            className={`shrink-0 inline-flex items-center justify-center rounded-lg border border-[var(--nx-border-strong)] bg-[var(--nx-hover)] text-[var(--nx-text-2)] hover:text-[var(--nx-text)] hover:bg-[var(--nx-hover-strong)] transition-colors ${
                compact ? "h-8 w-8" : "gap-2 h-8 px-2.5"
            }`}
        >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            {!compact && (
                <span className="text-xs font-medium hidden lg:inline">{isDark ? "Light" : "Dark"}</span>
            )}
        </button>
    );
}
