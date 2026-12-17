"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

/**
 * Dashboard theme controller.
 *
 * The app has no Tailwind `dark:` variant and the dashboard was built
 * dark-only, so the theme is driven by a `dark` / `light` class on <html>
 * that swaps the `--nx-*` surface tokens in globals.css.
 *
 * The theme is applied by a tiny inline script in app/layout.tsx *before
 * paint*, so there is no flash of the wrong theme; this provider only reads
 * that result after mount and writes the user's choice back to localStorage.
 */
export type Theme = "dark" | "light";

const STORAGE_KEY = "nextcall:theme";

type ThemeContextValue = {
    theme: Theme;
    /** False until the inline boot script's choice has been read. */
    resolved: boolean;
    setTheme: (theme: Theme) => void;
    toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyTheme(theme: Theme) {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    root.classList.toggle("light", theme === "light");
    root.style.colorScheme = theme;
}

export default function ThemeProvider({ children }: { children: React.ReactNode }) {
    const [theme, setThemeState] = useState<Theme>("dark");
    const [resolved, setResolved] = useState(false);

    useEffect(() => {
        const current = document.documentElement.classList.contains("light") ? "light" : "dark";
        setThemeState(current);
        setResolved(true);
    }, []);

    const setTheme = useCallback((next: Theme) => {
        setThemeState(next);
        applyTheme(next);
        try {
            localStorage.setItem(STORAGE_KEY, next);
        } catch {
            /* private mode — the choice just will not survive a reload */
        }
    }, []);

    const toggleTheme = useCallback(() => {
        setTheme(theme === "dark" ? "light" : "dark");
    }, [setTheme, theme]);

    const value = useMemo(
        () => ({ theme, resolved, setTheme, toggleTheme }),
        [theme, resolved, setTheme, toggleTheme]
    );

    return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** Read the current theme. Returns a static dark context outside the provider. */
export function useTheme(): ThemeContextValue {
    const ctx = useContext(ThemeContext);
    if (ctx) return ctx;
    return { theme: "dark", resolved: false, setTheme: () => {}, toggleTheme: () => {} };
}
