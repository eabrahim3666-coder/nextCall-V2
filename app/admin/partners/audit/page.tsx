import Link from 'next/link';
import { ScrollText, Search, ShieldCheck } from 'lucide-react';
import { requireAdmin } from '@/lib/admin-auth';
import {
  ADMIN_AUDIT_ACTION_LABELS,
  ADMIN_AUDIT_LIMIT,
  listRecentPartnerAuditForAdmin,
  type AdminAuditListData,
} from '@/lib/partner/admin-audit';
import { PARTNER_AUDIT_ACTIONS } from '@/lib/partner/constants';

export const dynamic = 'force-dynamic';

type SearchParams = { searchParams: Promise<{ q?: string; action?: string }> };

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value || '—';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function StateBlock({ label, value }: { label: string; value: Record<string, unknown> | null }) {
  if (!value) return null;
  return (
    <div>
      <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-neutral-600">{label}</p>
      <pre className="mt-1 max-h-48 overflow-auto rounded-lg border border-white/[0.06] bg-black/40 p-2 text-[10px] leading-relaxed text-neutral-400">
        {JSON.stringify(value, null, 2)}
      </pre>
    </div>
  );
}

export default async function AdminPartnerAuditPage({ searchParams }: SearchParams) {
  await requireAdmin();
  const query = await searchParams;
  const q = typeof query.q === 'string' ? query.q : '';
  const action = typeof query.action === 'string' ? query.action : '';

  let data: AdminAuditListData | null = null;
  let loadError = false;
  try {
    data = await listRecentPartnerAuditForAdmin({ q, action });
  } catch (error) {
    console.error('Admin partner audit load failed:', error);
    loadError = true;
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <ScrollText className="size-5 text-indigo-300/80" aria-hidden />
            <h1 className="text-xl font-bold text-white">Partner audit log</h1>
          </div>
          <p className="mt-2 max-w-2xl text-xs leading-relaxed text-neutral-400">
            Append-only record of sensitive partner actions. Entries are never edited or
            deleted; corrections and reversals appear as new entries.
          </p>
        </div>
        <Link href="/admin/partners" className="text-[11px] text-indigo-300 hover:text-indigo-200">
          Back to directory →
        </Link>
      </div>

      <form method="get" action="/admin/partners/audit" className="flex flex-col gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-3 sm:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">Search audit entries</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-neutral-600" aria-hidden />
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Actor, target, reason, or action"
            className="w-full rounded-xl border border-white/[0.08] bg-black/30 py-2.5 pl-9 pr-3 text-xs text-neutral-200 outline-none placeholder:text-neutral-600 focus:border-indigo-400/40"
          />
        </label>
        <label className="sm:w-64">
          <span className="sr-only">Filter by action</span>
          <select
            name="action"
            defaultValue={action}
            className="w-full rounded-xl border border-white/[0.08] bg-black/30 px-3 py-2.5 text-xs text-neutral-300 outline-none focus:border-indigo-400/40"
          >
            <option value="">All actions</option>
            {PARTNER_AUDIT_ACTIONS.map((item) => (
              <option key={item} value={item}>{ADMIN_AUDIT_ACTION_LABELS[item]}</option>
            ))}
          </select>
        </label>
        <button type="submit" className="rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-black transition-colors hover:bg-zinc-100">
          Filter
        </button>
      </form>

      {loadError ? (
        <div className="rounded-2xl border border-rose-500/20 bg-rose-500/[0.05] p-6">
          <h2 className="text-sm font-semibold text-white">Audit log unavailable</h2>
          <p className="mt-2 text-xs leading-relaxed text-neutral-400">
            The recent audit slice could not be loaded. No admin action was changed. Retry
            before treating the absence of an entry as evidence.
          </p>
        </div>
      ) : data ? (
        <>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-neutral-500">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] px-3 py-1.5">
              <ShieldCheck className="size-3 text-emerald-300/80" aria-hidden />
              {data.rows.length} matching entries
            </span>
            <span>Scanned {data.scanned} of the newest {ADMIN_AUDIT_LIMIT}</span>
            {data.limited ? (
              <span className="text-amber-200">
                Scan limit reached; older entries may exist. Narrow the action filter.
              </span>
            ) : null}
          </div>

          <section className="overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.02]">
            {data.rows.length === 0 ? (
              <p className="p-6 text-xs text-neutral-500">No audit entries match this filter.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-black/20 text-[10px] uppercase tracking-wider text-neutral-600">
                    <tr>
                      <th className="px-4 py-3 font-medium">When</th>
                      <th className="px-4 py-3 font-medium">Actor</th>
                      <th className="px-4 py-3 font-medium">Action</th>
                      <th className="px-4 py-3 font-medium">Target</th>
                      <th className="px-4 py-3 font-medium">Reason</th>
                      <th className="px-4 py-3 font-medium">State</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {data.rows.map((row) => (
                      <tr key={row.auditId} className="align-top hover:bg-white/[0.02]">
                        <td className="whitespace-nowrap px-4 py-3.5 text-neutral-400">{formatDateTime(row.createdAt)}</td>
                        <td className="px-4 py-3.5 font-mono text-[10px] text-neutral-300">{row.actor}</td>
                        <td className="px-4 py-3.5 text-neutral-200">{row.actionLabel}</td>
                        <td className="break-all px-4 py-3.5 font-mono text-[10px] text-indigo-300/80">{row.target}</td>
                        <td className="max-w-md px-4 py-3.5 text-[11px] leading-relaxed text-neutral-400">{row.reason || '—'}</td>
                        <td className="px-4 py-3.5">
                          {row.before || row.after ? (
                            <details>
                              <summary className="cursor-pointer text-[10px] text-indigo-300 hover:text-indigo-200">View</summary>
                              <div className="mt-2 min-w-[260px] space-y-2">
                                <StateBlock label="Before" value={row.before} />
                                <StateBlock label="After" value={row.after} />
                              </div>
                            </details>
                          ) : (
                            <span className="text-[10px] text-neutral-600">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}

      <p className="text-[10px] leading-relaxed text-neutral-600">
        This view is intentionally bounded to the newest audit slice. It is not a legal
        archive; export or retain audit data through your normal database backup process.
      </p>
    </div>
  );
}
