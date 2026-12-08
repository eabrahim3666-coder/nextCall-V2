const MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
];

/**
 * Deterministic long-form date ("December 7, 2026").
 *
 * Deliberately locale- and timezone-free: these labels are rendered by server
 * components and by client components during SSR, so a locale-dependent
 * format would risk a hydration mismatch.
 */
export function formatLongDate(iso: string): string {
    const [year, month, day] = iso.split("-").map(Number);
    const name = MONTHS[month - 1];
    if (!name || !day || !year) throw new Error(`Invalid ISO date: ${iso}`);
    return `${name} ${day}, ${year}`;
}
