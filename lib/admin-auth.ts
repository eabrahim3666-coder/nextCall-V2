import { auth, currentUser } from "@clerk/nextjs/server";

// ADMIN GATE
// Only backend-controlled signals grant admin: Clerk privateMetadata (set via
// the Clerk backend API / dashboard) or the ADMIN_EMAILS allowlist read from
// the server environment. publicMetadata is client-readable and potentially
// client-updatable, so it is never a trust anchor.

type ClerkUser = Awaited<ReturnType<typeof currentUser>>;

// The email compared against ADMIN_EMAILS. Prefer the Clerk PRIMARY email:
// an account can hold several addresses and emailAddresses[0] is not
// guaranteed to be the primary one.
export function adminCandidateEmail(user: ClerkUser): string | null {
    const emails = user?.emailAddresses ?? [];
    const primary = user?.primaryEmailAddressId
        ? emails.find((e) => e.id === user.primaryEmailAddressId)
        : undefined;
    return (primary?.emailAddress ?? emails[0]?.emailAddress)?.toLowerCase() ?? null;
}

export function isAdminUser(user: ClerkUser): boolean {
    if (user?.privateMetadata?.role === "admin") return true;
    const bossEmails = process.env.ADMIN_EMAILS?.split(",").map((e) => e.trim().toLowerCase()) || [];
    return bossEmails.includes(adminCandidateEmail(user) || "");
}

export async function requireAdmin(): Promise<string | null> {
    const { userId } = await auth();
    if (!userId) return null;

    const user = await currentUser();
    return isAdminUser(user) ? userId : null;
}
