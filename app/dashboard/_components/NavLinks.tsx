"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  FileText,
  Settings,
  Building2,
  Brain,
  Mic,
  Phone,
  CreditCard,
  MessageSquare,
  Share2,
  Plug,
  ChevronDown,
} from "lucide-react";

/**
 * Icon-only version of the sidebar navigation, used when the rail is collapsed.
 * Every link keeps its tooltip (data-rail-tip) and its own target.
 */
export function NavLinksCompact({ planType = "standard" }: { planType?: string }) {
  const pathname = usePathname();
  const items = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/dashboard/docs", label: "Docs", icon: FileText },
    { href: "/dashboard/settings", label: "Settings", icon: Settings },
  ];

  return (
    <div className="flex flex-col items-center gap-1">
      {items.map(({ href, label, icon: Icon }) => {
        const isActive = href === "/dashboard" ? pathname === "/dashboard" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            data-rail-tip={label}
            aria-label={label}
            title={label}
            className={`relative flex h-10 w-10 items-center justify-center rounded-xl border transition-colors ${
              isActive
                ? "border-[var(--nx-border-strong)] bg-[var(--nx-hover-strong)] text-[var(--nx-text)]"
                : "border-transparent text-[var(--nx-text-muted)] hover:bg-[var(--nx-hover)] hover:text-[var(--nx-text)]"
            }`}
          >
            <Icon className={`h-4 w-4 ${isActive ? "text-[#ff4b00]" : ""}`} />
            {isActive && <span className="absolute -left-2.5 h-5 w-1 rounded-full bg-[#ff4b00]" />}
          </Link>
        );
      })}
      <span className="mt-1 text-[9px] uppercase tracking-wider text-[var(--nx-text-faint)]">{planType === "trial" ? "Trial" : "Pro"}</span>
    </div>
  );
}

export default function NavLinks({ planType = "standard", vertical = false }: { planType?: string; vertical?: boolean }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const focus = searchParams.get("focus");
  const isSettingsActive = pathname.startsWith("/dashboard/settings");
  const [settingsOpen, setSettingsOpen] = useState(isSettingsActive);

  const links = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/dashboard/docs", label: "Docs", icon: FileText },
    { href: "/dashboard/settings", label: "Settings", icon: Settings },
  ];

  const settingsSubLinks = [
    { id: "business", label: "Business Info", href: "/dashboard/settings?focus=business", icon: Building2 },
    { id: "knowledge", label: "AI Knowledge", href: "/dashboard/settings?focus=knowledge", icon: Brain },
    { id: "greeting", label: "Greeting & Tone", href: "/dashboard/settings?focus=greeting", icon: Mic },
    { id: "routing", label: "Call Routing", href: "/dashboard/settings?focus=routing", icon: Phone },
    { id: "billing", label: "Billing & Plan", href: "/dashboard/settings?focus=billing", icon: CreditCard },
    { id: "sms", label: "Business SMS", href: "/dashboard/settings?focus=sms", icon: MessageSquare },
    { id: "referrals", label: "Referrals", href: "/dashboard/settings?focus=referrals", icon: Share2 },
    { id: "integrations", label: "Integrations", href: "/dashboard/settings?focus=integrations", icon: Plug },
  ];

  return (
    <div className={vertical ? "flex flex-col gap-1.5 text-sm font-medium" : "flex gap-1 text-sm font-medium"}>
      {links.map((link) => {
        const Icon = link.icon;
        // Settings with dropdown when vertical (left sidebar)
        if (vertical && link.href === "/dashboard/settings") {
          return (
            <div key={link.href} className="w-full">
              <button
                onClick={() => setSettingsOpen(!settingsOpen)}
                className={`relative w-full text-left px-3 py-2.5 rounded-xl transition-all duration-300 ease-in-out flex items-center gap-2.5
                  ${isSettingsActive ? "text-[var(--nx-text)] bg-[var(--nx-hover-strong)] border border-[var(--nx-border-strong)] shadow-[0_0_20px_-10px_rgba(255,75,0,0.3)]" : "text-[var(--nx-text-2)] hover:text-[var(--nx-text)] hover:bg-[var(--nx-hover)] border border-transparent"}`}
              >
                <span className={`flex items-center justify-center w-7 h-7 rounded-lg transition-colors ${isSettingsActive ? "bg-[#ff4b00]/20 text-[#ff4b00] border border-[#ff4b00]/30" : "bg-[var(--nx-hover)] text-[var(--nx-text-muted)] group-hover:text-[var(--nx-text)]"}`}>
                  <Icon className="w-3.5 h-3.5" />
                </span>
                <span className="flex-1">{link.label}</span>
                <ChevronDown className={`w-3.5 h-3.5 text-[var(--nx-text-muted)] transition-transform duration-200 ${settingsOpen ? "rotate-180 text-[var(--nx-text)]" : ""}`} />
                <span className={`absolute left-0 top-1/2 -translate-y-1/2 w-1 bg-[#ff4b00] rounded-full transition-all duration-300 ease-in-out ${isSettingsActive ? "h-6 shadow-[0_0_10px_rgba(255,75,0,0.6)]" : "h-0"}`} />
              </button>
              <AnimatePresence initial={false}>
                {settingsOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                    className="overflow-hidden"
                  >
                    <div className="mt-1.5 ml-3 pl-3 border-l border-[var(--nx-border)] flex flex-col gap-1 py-1">
                      {settingsSubLinks.map((sub) => {
                        const SubIcon = sub.icon;
                        const isSubActive = isSettingsActive && (focus === sub.id || (!focus && sub.id === "business"));
                        return (
                          <Link
                            key={sub.id}
                            href={sub.href}
                            className={`group flex items-center gap-2 px-3 py-2 rounded-lg text-xs transition-all duration-200 ${isSubActive ? "text-[var(--nx-text)] bg-[#ff4b00]/10 border border-[#ff4b00]/25 shadow-[0_0_15px_-5px_rgba(255,75,0,0.4)]" : "text-[var(--nx-text-muted)] hover:text-[var(--nx-text)] hover:bg-[var(--nx-hover)] border border-transparent"}`}
                          >
                            <SubIcon className={`w-3.5 h-3.5 shrink-0 transition-colors ${isSubActive ? "text-[#ff4b00]" : "text-[var(--nx-text-faint)] group-hover:text-[var(--nx-text)]"}`} />
                            {sub.label}
                          </Link>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        }

        const isActive = link.href === "/dashboard" ? pathname === "/dashboard" : pathname.startsWith(link.href);
        const LinkIcon = link.icon;

        return (
          <Link
            key={link.href}
            href={link.href}
            className={`relative px-3 py-2.5 rounded-xl transition-all duration-300 ease-in-out flex items-center gap-2.5
              ${vertical ? "w-full" : "px-2.5 sm:px-4 py-2 rounded-full"}
              ${isActive ? "text-[var(--nx-text)] bg-[var(--nx-hover-strong)] border border-[var(--nx-border-strong)] shadow-[0_0_20px_-10px_rgba(255,75,0,0.2)]" : "text-[var(--nx-text-2)] hover:text-[var(--nx-text)] hover:bg-[var(--nx-hover)] border border-transparent"}`}
          >
            <span className={`flex items-center justify-center w-7 h-7 rounded-lg transition-colors ${isActive ? "bg-[#ff4b00]/20 text-[#ff4b00] border border-[#ff4b00]/30" : "bg-[var(--nx-hover)] text-[var(--nx-text-muted)]"}`}>
              <LinkIcon className="w-3.5 h-3.5" />
            </span>
            {link.label}
            {vertical ? (
              <span className={`absolute left-0 top-1/2 -translate-y-1/2 w-1 bg-[#ff4b00] rounded-full transition-all duration-300 ease-in-out ${isActive ? "h-6 shadow-[0_0_10px_rgba(255,75,0,0.6)]" : "h-0"}`} />
            ) : (
              <span className={`absolute bottom-0.5 left-1/2 -translate-x-1/2 h-0.5 bg-[#ff4b00] rounded-full transition-all duration-300 ease-in-out ${isActive ? "w-4/5" : "w-0"}`} />
            )}
          </Link>
        );
      })}
    </div>
  );
}
