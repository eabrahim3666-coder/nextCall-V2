'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const ITEMS = [
  { label: 'Directory', href: '/admin/partners', exact: true },
  { label: 'Applications', href: '/admin/partners/applications', exact: false },
  { label: 'Commissions', href: '/admin/partners/commissions', exact: false },
  { label: 'Payouts', href: '/admin/partners/payouts', exact: false },
  { label: 'Emails', href: '/admin/partners/notifications', exact: false },
  { label: 'Audit', href: '/admin/partners/audit', exact: false },
  { label: 'Launch', href: '/admin/partners/launch', exact: true },
  { label: 'Settings', href: '/admin/partners/settings', exact: false },
] as const;

export function PartnerOpsNav({ pendingApplications }: { pendingApplications: number }) {
  const pathname = usePathname() ?? '';
  if (!pathname.startsWith('/admin/partners')) return null;

  return (
    <div className="border-b border-white/[0.07] bg-black/20">
      <nav aria-label="Partner operations" className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-4 py-2">
        <span className="mr-3 hidden text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-600 sm:block">
          Partner ops
        </span>
        {ITEMS.map((item) => {
          const active = item.exact
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`relative inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors ${
                active
                  ? 'border-white/10 bg-white/[0.08] text-white'
                  : 'border-transparent text-neutral-400 hover:bg-white/[0.04] hover:text-white'
              }`}
            >
              {item.label}
              {item.href === '/admin/partners/applications' && pendingApplications > 0 ? (
                <span className="min-w-[16px] rounded-full bg-amber-500 px-1 text-center text-[9px] font-bold leading-4 text-black">
                  {pendingApplications > 99 ? '99+' : pendingApplications}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}