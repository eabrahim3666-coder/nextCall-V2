import NotificationBell from "./_components/NotificationBell";
import ActivityFeed from "./_components/ActivityFeed";
import ChatWidget from "./_components/ChatWidget";
import { auth, currentUser } from "@clerk/nextjs/server";
import { UserButton } from "@clerk/nextjs";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import Link from "next/link";
import AIStatusPill from "./_components/AIStatusPill";
import NavLinks, { NavLinksCompact } from "./_components/NavLinks";
import MobileNav from "./_components/MobileNav";
import MinutesCounter from "./_components/MinutesCounter";
import DashboardAccessGate from "./_components/DashboardAccessGate";
import { findBusinessByUserId, isTrialExpired } from "@/lib/business";
import { getComplianceRecord } from "@/lib/sms-compliance";
import { computeSetupProgress, type SetupProgress } from "@/lib/setup-progress";
import SetupProgressSidebar, { SetupProgressCompact } from "./_components/SetupProgressSidebar";
import DisableLenis from "./_components/DisableLenis";
import ThemeProvider from "./_components/ThemeProvider";
import ThemeToggle from "./_components/ThemeToggle";
import SidebarCollapse from "./_components/SidebarCollapse";

export const dynamic = "force-dynamic";


export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
    // The preview routes (linked from the landing page) render sample content
    // inside this same chrome, without a Clerk session. They 404 on their own
    // unless DASHBOARD_PREVIEW is enabled, so reaching this branch means the
    // deployment opted in.
    const pathname = (await headers()).get("x-nextcall-pathname") || "";
    if (pathname.startsWith("/dashboard/preview")) {
        return (
            <DashboardShell preview={{ activeBusiness: true, published: true, trial: false, setup: PREVIEW_SETUP }}>
                {children}
            </DashboardShell>
        );
    }

    const { userId } = await auth();
    if (!userId) redirect("/");

    const user = await currentUser();
    const business = await findBusinessByUserId(userId);
    const isActiveBusiness = business?.status === "active";
    const isAIActive = isActiveBusiness && Number(business?.total_minutes_used || 0) < Number(business?.minutes_limit || 600);

    // Setup progression (sidebar widget) — hidden at 100%. `hasCalls` is false
    // here and the total_calls_processed counter inside the business doc
    // carries the signal, so no extra calls-collection query is needed.
    let setup: SetupProgress | null = null;
    if (isActiveBusiness && business) {
        const smsRecord = await getComplianceRecord(userId).catch(() => null);
        setup = computeSetupProgress(business, {
            smsApproved: smsRecord?.status === "approved",
            hasCalls: false,
        });
    }

    const planType = String(business?.plan_type || business?.plan || "standard");

    return (
        <DashboardShell
            userLabel={user?.firstName || user?.username || undefined}
            nav={{
                isActiveBusiness,
                planType,
                setup,
                minutes: business
                    ? {
                          used: Number(business?.total_minutes_used || 0),
                          limit: Number(business?.minutes_limit || 600),
                          planType,
                          paddleCustomerId: business?.paddle_customer_id || null,
                      }
                    : null,
                isAIActive,
            }}
            businessId={userId}
            showChat={Boolean(business && (business?.plan === "premium" || business?.plan_type === "premium"))}
        >
            <DashboardAccessGate
                hasBusiness={Boolean(business)}
                isActiveBusiness={isActiveBusiness}
                isTrialEnded={business ? isTrialExpired(business) : false}
            >
                {children}
            </DashboardAccessGate>
        </DashboardShell>
    );
}

type ShellNav = {
    isActiveBusiness: boolean;
    planType: string;
    setup: SetupProgress | null;
    minutes: {
        used: number;
        limit: number;
        planType: string;
        paddleCustomerId: string | null;
    } | null;
    isAIActive: boolean;
};

/** Chrome shared by the real dashboard and the static preview. */
/** Static-preview switches, so the shell can imitate any subscription state. */
export type PreviewFlags = {
    activeBusiness: boolean;
    published: boolean;
    trial: boolean;
    setup: SetupProgress | null;
};

export const PREVIEW_SETUP: SetupProgress = computeSetupProgress(
    {
        business_name: "Swift Pipe Plumbing",
        owner_phone: "+1 512 555 0100",
        business_type: "plumbing",
        service_area: "Austin, TX",
        hours: "Mon-Fri 8-6",
        services: "Leaks, water heaters",
        ai_name: "Riley",
        greeting_text: "Thanks for calling Swift Pipe Plumbing!",
        avg_job_value: 240,
    } as never,
    { smsApproved: false, hasCalls: true }
);

/** Chrome shared by the real dashboard and the static preview. */
export function DashboardShell({
    children,
    nav,
    preview,
    userLabel,
    businessId,
    showChat = false,
}: {
    children: React.ReactNode;
    nav?: ShellNav;
    preview?: PreviewFlags;
    userLabel?: string;
    businessId?: string;
    showChat?: boolean;
}) {
    const isActiveBusiness = nav?.isActiveBusiness ?? preview?.activeBusiness ?? false;
    const setup = nav?.setup ?? preview?.setup ?? null;
    const planType = nav?.planType ?? (preview?.published ? "premium" : "trial");

    return (
        <ThemeProvider>
        <div className="nx-shell min-h-screen overflow-x-clip bg-[var(--nx-page)] text-[var(--nx-text)] dashboard-root">
            <DisableLenis />
            <nav className="bg-[var(--nx-header-bg)] backdrop-blur-xl border-b border-[var(--nx-border)] px-3 sm:px-6 py-3 flex justify-between items-center gap-2 sticky top-0 z-50">
                <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                    <Link href="/dashboard" className="flex items-center shrink-0">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src="/logo.png" alt="Next Call" className="h-7 w-auto" />
                    </Link>
                    <div className="md:hidden ml-2">
                        {isActiveBusiness && <MobileNav planType={planType} setup={setup} />}
                    </div>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-4 min-w-0">
                    <ThemeToggle />
                    {isActiveBusiness && <NotificationBell preview={Boolean(preview)} />}
                    {isActiveBusiness && nav?.minutes && (
                        <MinutesCounter
                            used={nav.minutes.used}
                            limit={nav.minutes.limit}
                            planType={nav.minutes.planType}
                            paddleCustomerId={nav.minutes.paddleCustomerId}
                        />
                    )}
                    {isActiveBusiness && nav && (
                        <div className="hidden sm:flex"><AIStatusPill isActive={nav.isAIActive} /></div>
                    )}
                    {preview?.activeBusiness && (
                        <>
                            <span className="hidden sm:inline-flex items-center rounded-full border border-[var(--nx-border)] bg-[var(--nx-hover)] px-2.5 py-1 text-xs font-medium text-[var(--nx-text-2)]">
                                68 / 1000 min
                            </span>
                            <div className="hidden sm:flex"><AIStatusPill isActive /></div>
                        </>
                    )}
                    <span className="text-sm text-[var(--nx-text-2)] hidden lg:block">
                        {preview ? "Preview mode" : `${userLabel || "Your"}'s Dashboard`}
                    </span>
                    {preview ? (
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#ff4b00]/15 text-[11px] font-semibold text-[#ff4b00]">PV</span>
                    ) : (
                        <UserButton appearance={{ elements: { avatarBox: "w-8 h-8" } }} />
                    )}
                </div>
            </nav>

            <div className="flex min-h-[calc(100vh-56px)]">
                {/* Left sidebar — desktop, collapsible and themed */}
                <SidebarCollapse
                    compact={
                        setup ? (
                            <>
                                <NavLinksCompact planType={planType} />
                                {!setup.allDone && <SetupProgressCompact setup={setup} />}
                            </>
                        ) : undefined
                    }
                >
                    <NavLinks vertical planType={planType} />
                    {setup && !setup.allDone && <SetupProgressSidebar setup={setup} />}
                </SidebarCollapse>

                <main className="flex-1 p-3 sm:p-6 pb-0 flex flex-col min-w-0">
                    <div className="flex-1">
                        {children}
                    </div>

                {isActiveBusiness && (
                    <div className="mt-12 pt-6 pb-4 border-t border-[var(--nx-border)]">
                        <div className="flex flex-col md:flex-row justify-between items-center gap-2 text-xs text-[var(--nx-text-faint)]">
                            <p>© {new Date().getFullYear()} NextCall. All rights reserved. Trade Licence TRAD/BCC/30653/2026.</p>
                            <div className="flex gap-4">
                                <Link href="/dashboard/docs" className="hover:text-[var(--nx-text)] transition-colors">Documentation</Link>
                                <Link href="/dashboard/terms" className="hover:text-[var(--nx-text)] transition-colors">Terms of Service</Link>
                                <Link href="/dashboard/privacy" className="hover:text-[var(--nx-text)] transition-colors">Privacy Policy</Link>
                                <Link href="/dashboard/support" className="hover:text-[var(--nx-text)] transition-colors">Support</Link>
                            </div>
                        </div>
                    </div>
                )}
            </main>
            </div>

            {showChat && businessId && <ChatWidget businessId={businessId} />}
            {isActiveBusiness && businessId && <ActivityFeed businessId={businessId} />}
        </div>
        </ThemeProvider>
    );
}
