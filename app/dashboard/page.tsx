import PremiumAnalytics from "./_components/PremiumAnalytics";
import { auth } from "@clerk/nextjs/server";
import { callsCollection, withRetry } from "@/lib/astra";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Reveal } from "@/components/Reveal";
import DashboardCards from "./_components/DashboardCards";
import DashboardCharts from "./_components/DashboardCharts";
import { findBusinessByUserId } from "@/lib/business";
import { getComplianceRecord } from "@/lib/sms-compliance";

export const dynamic = "force-dynamic";

export default async function DashboardHome() {
    const { userId } = await auth();
    if (!userId) redirect("/");

    const business = await findBusinessByUserId(userId);

    let calls: any[] = [];
    try {
        calls = await withRetry(() =>
            callsCollection
                .find({ business_id: userId })
                .sort({ created_at: -1 })
                .limit(50)
                .toArray()
        );
    } catch {
        console.error("AstraDB unavailable — showing empty calls");
    }

    const formattedCalls = calls.map(call => ({
        call_id: call.call_id,
        customer_phone: call.customer_phone || "Unknown",
        customer_name: call.customer_name || null,
        customer_email: call.customer_email || null,
        summary: call.summary || "No summary",
        call_duration: call.call_duration || 0,
        created_at: call.created_at || new Date().toISOString(),
        is_flagged: call.is_flagged || false,
        sentiment: call.sentiment || "Neutral",
        lead_quality: call.lead_quality || "warm",
        appointment_booked: call.appointment_booked || false,
        is_emergency: call.is_emergency || false,
        call_source: call.call_source || "unknown",
    }));

    const businessName = business?.business_name || "Owner";

    const smsCompliance = business ? await getComplianceRecord(userId).catch(() => null) : null;
    const smsStatus = smsCompliance?.status || null;

    // Provisioning writes telnyx_* fields; twilio_* are legacy pre-migration
    // fallbacks. Reading only the legacy fields made freshly provisioned
    // businesses show zero numbers on the dashboard.
    const rawNumbers = Array.isArray(business?.telnyx_numbers) && business.telnyx_numbers.length > 0
        ? business.telnyx_numbers
        : Array.isArray(business?.twilio_numbers) && business.twilio_numbers.length > 0
            ? business.twilio_numbers
            : [business?.telnyx_number || business?.twilio_number];
    const activeNumbers = rawNumbers
        .filter((num): num is string => Boolean(num) && num !== "PROVISIONING_FAILED")
        .map((num) => ({ number: num, label: "Main Line" }));

    const recentCalls = formattedCalls.slice(0, 5);

    const isAIActive = business?.status === "active";
    const minutesUsed = business?.total_minutes_used || 0;
    const minutesLimit = business?.minutes_limit || 600;
    const minutesRemaining = Math.max(0, minutesLimit - minutesUsed);
    const minutesPercent = minutesLimit > 0 ? Math.min(100, Math.round((minutesUsed / minutesLimit) * 100)) : 0;

    const volumeData: { name: string; calls: number }[] = [];
    for (let i = 6; i >= 0; i--) {
        const date = new Date();
        date.setDate(date.getDate() - i);
        const dayName = date.toLocaleDateString("en-US", { weekday: "short" });
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");
        const dateString = `${year}-${month}-${day}`;

        const callsOnDay = formattedCalls.filter(call => {
            const callDateObj = new Date(call.created_at);
            if (isNaN(callDateObj.getTime())) return false;

            const callYear = callDateObj.getFullYear();
            const callMonth = String(callDateObj.getMonth() + 1).padStart(2, "0");
            const callDay = String(callDateObj.getDate()).padStart(2, "0");
            const callDateString = `${callYear}-${callMonth}-${callDay}`;

            return callDateString === dateString;
        }).length;

        volumeData.push({ name: dayName, calls: callsOnDay });
    }

    const sentimentCounts = { Positive: 0, Neutral: 0, Negative: 0 };
    formattedCalls.forEach(call => {
        if (call.sentiment === "Positive") sentimentCounts.Positive++;
        else if (call.sentiment === "Negative") sentimentCounts.Negative++;
        else sentimentCounts.Neutral++;
    });

    const sentimentData = [
        { name: "Positive", value: sentimentCounts.Positive },
        { name: "Neutral", value: sentimentCounts.Neutral },
        { name: "Negative", value: sentimentCounts.Negative },
    ];

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-[var(--nx-text)] tracking-tight">
                        Welcome back, {businessName}
                    </h1>
                    <p className="mt-1 text-sm text-[var(--nx-text-muted)]">
                        {isAIActive
                            ? "Your AI receptionist is online and managing your calls."
                            : "Set up your AI receptionist to start capturing leads."}
                    </p>
                </div>
                {isAIActive && (
                    <div className="flex items-center gap-2 px-4 py-2 bg-emerald-500/10 border border-emerald-500/20 rounded-full">
                        <span className="relative flex h-2.5 w-2.5">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                        </span>
                        <span className="text-sm font-medium text-emerald-400">AI Active</span>
                    </div>
                )}
            </div>

            {(!smsStatus || smsStatus !== "approved") && (
                <div className="p-5 rounded-2xl bg-amber-500/[0.07] border border-amber-500/20 flex items-start gap-4">
                    <span className="flex items-center justify-center w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex-shrink-0">
                        <svg className="w-5 h-5 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
                    </span>
                    <div className="flex-1">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                            <h3 className="text-sm font-semibold text-amber-300">No messages will be sent until your Business SMS registration is approved</h3>
                            <span className={`inline-block text-[10px] px-2.5 py-1 rounded-full border whitespace-nowrap text-center ${
                                smsStatus === "rejected"
                                    ? "bg-rose-500/10 text-rose-300 border-rose-500/20"
                                    : smsStatus === "pending"
                                        ? "bg-[#ff4b00]/10 text-[#ff4b00] border-[#ff4b00]/20"
                                        : "bg-amber-500/10 text-amber-300 border-amber-500/20"
                            }`}>
                                {smsStatus === "rejected" ? "Needs your attention" : smsStatus === "pending" ? "In review" : "Not registered"}
                            </span>
                        </div>
                        <p className="text-xs text-amber-200/60 mt-1.5 leading-relaxed">
                            Until your Toll-Free Verification application is approved, US carriers block all outbound texts — appointment
                            reminders, missed-call follow-ups, review requests and AI text replies will not go out. Calls, inbound texts
                            and your AI phone line keep working normally.
                        </p>
                        <div className="mt-3">
                            <Link
                                href="/dashboard/settings?focus=sms"
                                className="inline-flex items-center gap-2 bg-amber-400 text-black text-xs font-semibold px-5 py-2.5 rounded-full hover:bg-amber-300 transition-colors"
                            >
                                {smsStatus === "rejected" ? "Fix it now" : smsStatus === "pending" ? "View status" : "Register now — enable your messaging"}
                            </Link>
                        </div>
                    </div>
                </div>
            )}

            {isAIActive && (
                <Reveal direction="up" delay={0.05}>
                    <div className="relative overflow-hidden bg-[var(--nx-surface)] border border-[var(--nx-border-strong)] rounded-2xl p-6">
                        <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[#ff4b00]/40 to-transparent pointer-events-none" />
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-3">
                            <div className="flex items-center gap-3">
                                <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-[#ff4b00]/10 border border-[#ff4b00]/20">
                                    <svg className="w-5 h-5 text-[#ff4b00]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                                </div>
                                <div>
                                    <p className="text-sm font-semibold text-[var(--nx-text)]">Minutes Usage</p>
                                    <p className="text-xs text-[var(--nx-text-muted)]">{minutesUsed} of {minutesLimit} minutes used this month</p>
                                </div>
                            </div>
                            <div className="text-right">
                                <p className="text-2xl font-bold text-[var(--nx-text)]">{minutesRemaining}</p>
                                <p className="text-xs text-[var(--nx-text-muted)]">minutes remaining</p>
                            </div>
                        </div>
                        <div className="w-full bg-[var(--nx-surface)] rounded-full h-2.5 border border-[var(--nx-border-strong)]">
                            <div
                                className={`h-2.5 rounded-full transition-all duration-500 ${minutesPercent > 80 ? "bg-red-500" : minutesPercent > 50 ? "bg-amber-500" : "bg-[#ff4b00]"}`}
                                style={{ width: `${minutesPercent}%`, boxShadow: minutesPercent <= 50 ? "0 0 10px rgba(255,75,0,0.35)" : undefined }}
                            />
                        </div>
                        {minutesPercent > 80 && (
                            <p className="mt-2 text-xs text-red-400 font-medium">⚠ You&apos;re running low on minutes. Consider upgrading your plan.</p>
                        )}
                    </div>
                </Reveal>
            )}

            <DashboardCards
                calls={formattedCalls}
                totalCalls={business?.total_calls_processed || 0}
                minutesUsed={minutesUsed}
                activeNumbers={activeNumbers}
                planType={String(business?.plan_type || business?.plan || "standard")}
            />

            {isAIActive && (
                <div className="grid grid-cols-1 min-[420px]:grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
                    {[
                        { href: "/dashboard/settings?focus=step1", border: "hover:border-[#ff4b00]/30", chip: "bg-[#ff4b00]/10 border-[#ff4b00]/20 group-hover:bg-[#ff4b00]/20", iconColor: "text-[#ff4b00]", title: "Edit AI", sub: "Update knowledge", path: "M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" },
                        { href: "/dashboard/calls", border: "hover:border-emerald-500/30", chip: "bg-emerald-500/10 border-emerald-500/20 group-hover:bg-emerald-500/20", iconColor: "text-emerald-400", title: "Call Log", sub: "View all calls", path: "M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" },
                        { href: "/dashboard/settings", border: "hover:border-amber-500/30", chip: "bg-amber-500/10 border-amber-500/20 group-hover:bg-amber-500/20", iconColor: "text-amber-400", title: "Settings", sub: "Configure", path: "M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z" },
                        { href: "/dashboard/docs", border: "hover:border-[#ff4b00]/30", chip: "bg-[#ff4b00]/10 border-[#ff4b00]/20 group-hover:bg-purple-500/20", iconColor: "text-[#ff4b00]", title: "Docs", sub: "Guides & help", path: "M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" },
                    ].map((tile, i) => (
                        <Reveal key={tile.title} direction="up" delay={0.05 + i * 0.05} className="h-full">
                            <Link
                                href={tile.href}
                                className={`h-full flex items-center gap-3 p-4 bg-[var(--nx-surface)] border border-[var(--nx-border-strong)] rounded-xl hover:bg-[var(--nx-surface)] transition-all group ${tile.border}`}
                            >
                                <div className={`flex items-center justify-center w-10 h-10 rounded-lg border transition-colors ${tile.chip}`}>
                                    <svg className={`w-5 h-5 ${tile.iconColor}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={tile.path} /></svg>
                                </div>
                                <div>
                                    <p className="text-sm font-medium text-[var(--nx-text)]">{tile.title}</p>
                                    <p className="text-xs text-[var(--nx-text-muted)]">{tile.sub}</p>
                                </div>
                            </Link>
                        </Reveal>
                    ))}
                </div>
            )}

            {isAIActive && (
                <>
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        <Reveal direction="up" delay={0.1} className="lg:col-span-2">
                        <div className="h-full bg-[var(--nx-surface)] border border-[var(--nx-border-strong)] rounded-2xl p-6">
                            <div className="flex items-center justify-between mb-5">
                                <div>
                                    <h2 className="text-base font-bold text-[var(--nx-text)]">Recent Activity</h2>
                                    <p className="text-xs text-[var(--nx-text-muted)]">Latest calls handled by your AI</p>
                                </div>
                                {recentCalls.length > 0 && (
                                    <Link href="/dashboard/calls" className="text-xs font-medium text-[#ff4b00] hover:text-[#ff4b00]">View all →</Link>
                                )}
                            </div>

                            {recentCalls.length === 0 ? (
                                <div className="text-center py-10 border border-dashed border-[var(--nx-border-strong)] rounded-xl">
                                    <div className="flex items-center justify-center w-12 h-12 mx-auto rounded-full bg-[var(--nx-surface)] mb-3">
                                        <svg className="w-6 h-6 text-[var(--nx-text-faint)]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" /></svg>
                                    </div>
                                    <p className="text-sm text-[var(--nx-text-muted)]">No recent calls yet</p>
                                    <p className="text-xs text-[var(--nx-text-faint)] mt-1">Your AI is ready and waiting for calls!</p>
                                </div>
                            ) : (
                                <div className="divide-y divide-white/[0.06]">
                                    {recentCalls.map((call) => (
                                        <div key={call.call_id + "-" + call.created_at} className="flex items-center justify-between py-3 first:pt-0 last:pb-0">
                                            <div className="flex items-center gap-3 min-w-0 flex-1">
                                                <div className={`flex items-center justify-center w-8 h-8 rounded-lg ${call.sentiment === "Positive" ? "bg-emerald-500/10" : call.sentiment === "Negative" ? "bg-rose-500/10" : "bg-[var(--nx-surface)]"}`}>
                                                    <svg className={`w-4 h-4 ${call.sentiment === "Positive" ? "text-emerald-400" : call.sentiment === "Negative" ? "text-rose-500" : "text-[var(--nx-text-muted)]"}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" /></svg>
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <p className="text-sm font-medium text-[var(--nx-text)] truncate">{call.customer_phone}</p>
                                                    <p className="text-xs text-[var(--nx-text-muted)] truncate">{call.summary}</p>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-3 ml-4 flex-shrink-0">
                                                <span className={`h-2 w-2 rounded-full ${call.sentiment === "Positive" ? "bg-emerald-400" : call.sentiment === "Negative" ? "bg-rose-400" : "bg-[var(--nx-text-faint)]"}`} />
                                                <span className="text-xs text-[var(--nx-text-faint)] whitespace-nowrap">
                                                    {isNaN(new Date(call.created_at).getTime())
                                                        ? "--:--"
                                                        : new Date(call.created_at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
                                                </span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                        </Reveal>

                        <Reveal direction="up" delay={0.2}>
                        <div className="space-y-6">
                            {activeNumbers.length > 0 && (
                                <div className="bg-[var(--nx-surface)] border border-[var(--nx-border-strong)] rounded-2xl p-6">
                                    <h3 className="text-xs font-semibold text-[var(--nx-text-muted)] uppercase tracking-wider mb-3">Your AI Numbers</h3>
                                    <div className="space-y-4">
                                        {activeNumbers.map((numObj, i) => (
                                            <div key={i} className="flex items-center gap-3">
                                                <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-[#ff4b00]/10 border border-[#ff4b00]/20">
                                                    <svg className="w-5 h-5 text-[#ff4b00]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" /></svg>
                                                </div>
                                                <div>
                                                    <p className="text-sm font-semibold text-[var(--nx-text)]">{numObj.number}</p>
                                                    <p className="text-xs text-emerald-400">Active</p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="bg-gradient-to-br from-[#ff4b00]/10 to-[#ff4b00]/5 border border-[#ff4b00]/20 rounded-2xl p-6">
                                <h3 className="text-xs font-semibold text-[#ff4b00] uppercase tracking-wider mb-3">💡 Pro Tip</h3>
                                <p className="text-sm text-[var(--nx-text-2)] leading-relaxed">
                                    Forward your business number to your nextCall AI number so every missed call becomes a captured lead.
                                </p>
                                <Link href="/dashboard/docs" className="inline-block text-xs font-medium text-[#ff4b00] mt-3 hover:text-[#ff4b00]">
                                    Learn how →
                                </Link>
                            </div>
                        </div>
                        </Reveal>
                    </div>

                    {business?.plan_type === "premium" || business?.plan === "premium" ? (
                        <PremiumAnalytics
                            calls={formattedCalls}
                            businessType={business?.business_type || "General"}
                            avgJobValue={business?.avg_job_value || 0}
                        />
                    ) : (
                        <DashboardCharts volumeData={volumeData} sentimentData={sentimentData} />
                    )}
                </>
            )}
        </div>
    );
}
