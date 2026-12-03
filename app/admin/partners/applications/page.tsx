import Link from 'next/link';
import { requireAdmin } from '@/lib/admin-auth';
import {
  listPartnerApplicationsForAdmin,
  partnerApplicationStats,
} from '@/lib/partner/admin-applications';
import { PARTNER_STATUSES } from '@/lib/partner/constants';
import { applicationReferenceFor } from '@/lib/partner/ids';
import type { PartnerApplicationStatus } from '@/lib/partner/types';

export const dynamic = 'force-dynamic';

const STATUSES = PARTNER_STATUSES.filter((status) => status !== 'suspended') as PartnerApplicationStatus[];

const badge: Record<PartnerApplicationStatus, string> = {
  pending: 'bg-amber-500/10 border-amber-500/20 text-amber-300',
  approved: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300',
  rejected: 'bg-rose-500/10 border-rose-500/20 text-rose-300',
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function asStatus(value: string | undefined): PartnerApplicationStatus | undefined {
  return STATUSES.find((status) => status === value);
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export default async function AdminPartnerApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const q = first(sp.q)?.trim() || undefined;
  const status = asStatus(first(sp.status));

  let applications: Awaited<ReturnType<typeof listPartnerApplicationsForAdmin>> = [];
  let stats: Awaited<ReturnType<typeof partnerApplicationStats>> = {
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
  };
  let loadError = false;

  try {
    [applications, stats] = await Promise.all([
      listPartnerApplicationsForAdmin({ status, q }),
      partnerApplicationStats(),
    ]);
  } catch (error) {
    console.error('Admin partner applications list failed:', error);
    loadError = true;
  }

  const statCards = [
    { label: 'Needs review', value: stats.pending, accent: 'text-amber-300' },
    { label: 'Approved', value: stats.approved, accent: 'text-emerald-300' },
    { label: 'Rejected', value: stats.rejected, accent: 'text-rose-300' },
    { label: 'All applications', value: stats.total, accent: 'text-neutral-200' },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Partner applications</h1>
          <p className="mt-1 text-xs text-neutral-500 max-w-2xl">
            Review every application by hand. Approval creates the partner record and a
            unique referral code. A written review note is required for both decisions.
          </p>
        </div>
        <Link
          href="/admin"
          className="text-xs text-neutral-400 hover:text-white transition-colors border border-white/10 rounded-lg px-3 py-1.5 w-fit"
        >
          ← Admin home
        </Link>
      </div>

      {loadError && (
        <div className="rounded-xl border border-rose-500/20 bg-rose-500/[0.06] px-4 py-3 text-xs text-rose-300">
          Applications could not be loaded. The database is unavailable; retry before making a
          decision.
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {statCards.map((card) => (
          <div
            key={card.label}
            className="bg-white/[0.02] border border-white/[0.06] rounded-2xl p-4"
          >
            <div className={`text-2xl font-bold ${card.accent}`}>{card.value}</div>
            <div className="text-[11px] text-neutral-500 mt-1">{card.label}</div>
          </div>
        ))}
      </div>

      <form
        method="get"
        className="bg-white/[0.02] border border-white/[0.06] rounded-2xl p-4 flex flex-col sm:flex-row gap-3"
      >
        <input
          type="search"
          name="q"
          defaultValue={q ?? ''}
          placeholder="Search business, email, country, or reference…"
          className="flex-1 min-w-0 bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-2 text-xs text-neutral-200 focus:outline-none focus:border-indigo-500/50 placeholder:text-neutral-600"
        />
        <select
          name="status"
          defaultValue={status ?? ''}
          className="bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-2 text-xs text-neutral-300 focus:outline-none focus:border-indigo-500/50"
        >
          <option value="">All statuses</option>
          {STATUSES.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <button
            type="submit"
            className="bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-medium rounded-lg px-4 py-2 transition-colors"
          >
            Filter
          </button>
          <Link
            href="/admin/partners/applications"
            className="bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-300 text-xs font-medium rounded-lg px-3 py-2 transition-colors"
          >
            Reset
          </Link>
        </div>
      </form>

      <div className="bg-white/[0.02] border border-white/[0.06] rounded-2xl overflow-hidden">
        {applications.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm text-neutral-300">No applications match this view.</p>
            <p className="mt-1 text-xs text-neutral-500">Try clearing the filters.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left min-w-[760px]">
              <thead>
                <tr className="border-b border-white/[0.06] text-[10px] uppercase tracking-wider text-neutral-500">
                  <th className="px-4 py-3 font-medium">Business</th>
                  <th className="px-4 py-3 font-medium">Contact</th>
                  <th className="px-4 py-3 font-medium">Country</th>
                  <th className="px-4 py-3 font-medium">Submitted</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Reference</th>
                  <th className="px-4 py-3 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {applications.map((application) => (
                  <tr
                    key={application._id}
                    className="border-b border-white/[0.04] last:border-b-0 hover:bg-white/[0.02] transition-colors"
                  >
                    <td className="px-4 py-3.5">
                      <div className="text-xs font-medium text-neutral-200">
                        {application.business_name}
                      </div>
                      <div className="text-[10px] text-neutral-500 mt-0.5">
                        {application.type}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-neutral-400 break-all max-w-[240px]">
                      {application.email}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-neutral-400">{application.country}</td>
                    <td className="px-4 py-3.5 text-xs text-neutral-500 whitespace-nowrap">
                      {formatDate(application.created_at)}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${badge[application.status]}`}
                      >
                        {application.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[10px] text-neutral-400 whitespace-nowrap">
                      {applicationReferenceFor(application.application_id)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <Link
                        href={`/admin/partners/applications/${applicationReferenceFor(application.application_id)}`}
                        className="text-xs text-indigo-300 hover:text-indigo-200 transition-colors whitespace-nowrap"
                      >
                        Review →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-[10px] text-neutral-600">
        Showing {applications.length} application{applications.length === 1 ? '' : 's'}. Personal
        customer data never appears in this queue.
      </p>
    </div>
  );
}
