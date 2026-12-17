import NotificationBell from "./_components/NotificationBell";
import ActivityFeed from "./_components/ActivityFeed";
import ChatWidget from "./_components/ChatWidget";
import { auth, currentUser } from "@clerk/nextjs/server";
import { UserButton } from "@clerk/nextjs";
import { redirect } from "next/navigation";
import Link from "next/link";
import AIStatusPill from "./_components/AIStatusPill";
import NavLinks from "./_components/NavLinks";
import MobileNav from "./_components/MobileNav";
import MinutesCounter from "./_components/MinutesCounter";
import DashboardAccessGate from "./_components/DashboardAccessGate";
import { findBusinessByUserId, isTrialExpired } from "@/lib/business";
import { getComplianceRecord } from "@/lib/sms-compliance";
import { computeSetupProgress, type SetupProgress } from "@/lib/setup-progress";
import SetupProgressSidebar from "./_components/SetupProgressSidebar";
import DisableLenis from "./_components/DisableLenis";
import ThemeProvider from "./_components/ThemeProvider";
import ThemeToggle from "./_components/ThemeToggle";
import SidebarCollapse from "./_components/SidebarCollapse";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
    children,
}: {
    children: React.ReactNode;
}) {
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
                        {isActiveBusiness && (
                            <MobileNav
                                planType={String(business?.plan_type || business?.plan || "standard")}
                                setup={setup}
                            />
                        )}
                    </div>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-4 min-w-0">
                    <ThemeToggle />
                    {isActiveBusiness && <NotificationBell />}
                    {isActiveBusiness && business && (
                        <MinutesCounter
                            used={Number(business?.total_minutes_used || 0)}
                            limit={Number(business?.minutes_limit || 600)}
                            planType={String(business?.plan_type || business?.plan || "standard")}
                            paddleCustomerId={business?.paddle_customer_id || null}
                        />
                    )}
                    {isActiveBusiness && (
                        <div className="hidden sm:flex"><AIStatusPill isActive={isAIActive} /></div>
                    )}
                    <span className="text-sm text-[var(--nx-text-2)] hidden lg:block">
                        {user?.firstName || user?.username}&apos;s Dashboard
                    </span>
                    <UserButton appearance={{ elements: { avatarBox: "w-8 h-8" } }} />
                </div>
            </nav>

            <div className="flex min-h-[calc(100vh-56px)]">
                {/* Left sidebar — desktop, collapsible and themed */}
                <SidebarCollapse>
                    {isActiveBusiness && (
                        <NavLinks
                            vertical
                            planType={String(business?.plan_type || business?.plan || "standard")}
                        />
                    )}
                    {setup && !setup.allDone && (
                        <SetupProgressSidebar setup={setup} />
                    )}
                </SidebarCollapse>

                <main className="flex-1 p-3 sm:p-6 pb-0 flex flex-col min-w-0">
                    <div className="flex-1">
                        <DashboardAccessGate
                            hasBusiness={Boolean(business)}
                            isActiveBusiness={isActiveBusiness}
                            isTrialEnded={business ? isTrialExpired(business) : false}
                        >
                            {children}
                        </DashboardAccessGate>
                    </div>

                {isActiveBusiness && (
                    <div className="mt-12 pt-6 pb-4 border-t border-[var(--nx-border)]">
                        <div className="flex flex-col md:flex-row justify-between items-center gap-2 text-xs text-[var(--nx-text-faint)]">
                            <p>© {new Date().getFullYear()} NextCall. All rights reserved. Trade License TRAD/BCC/30653/2026.</p>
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

            {isActiveBusiness && (business?.plan === "premium" || business?.plan_type === "premium") && (
                <ChatWidget businessId={userId} />
            )}

            {isActiveBusiness && business && <ActivityFeed businessId={userId} />}
        </div>
        </ThemeProvider>
    );
}
