import Link from 'next/link';
import { AlertTriangle, Inbox, Mail, Send } from 'lucide-react';
import { requireAdmin } from '@/lib/admin-auth';
import { PARTNER_TERMS_VERSION } from '@/lib/partner/constants';
import { isPartnerEmailsEnabled, isPartnerProgramEnabled } from '@/lib/partner/flags';
import {
  listPartnerNotificationsForAdmin,
  readPartnerEmailConfig,
  type AdminNotificationListData,
} from '@/lib/partner/notification-store';
import {
  PARTNER_NOTIFICATION_LABELS,
  PARTNER_NOTIFICATION_STATUS_LABELS,
} from '@/lib/partner/notifications';
import type { PartnerNotificationStatus } from '@/lib/partner/constants';
import {
  NotificationRetryControl,
  TermsBroadcastPanel,
} from './_components/NotificationAdminControls';

export const dynamic = 'force-dynamic';

type SearchParams = { searchParams: Promise<{ status?: string }> };

const STATUS_CLASSES: Record<PartnerNotificationStatus, string> = {
  queued: 'border-sky-400/20 bg-sky-400/[0.08] text-sky-200',
  sending: 'border-indigo-400/20 bg-indigo-400/[0.08] text-indigo-200',
  sent: 'border-emerald-400/20 bg-emerald-400/[0.08] text-emerald-200',
  sent_unknown: 'border-amber-400/20 bg-amber-400/[0.08] text-amber-200',
  failed: 'border-rose-400/20 bg-rose-400/[0.08] text-rose-200',
  skipped: 'border-white/[0.08] bg-white/[0.03] text-neutral-400',
};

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

export default async function AdminPartnerNotificationsPage({ searchParams }: SearchParams) {
  await requireAdmin();
  const query = await searchParams;
  const status = typeof query.status === 'string' ? query.status : '';
  const programEnabled = isPartnerProgramEnabled();
  const emailsEnabled = isPartnerEmailsEnabled();
  const emailConfig = readPartnerEmailConfig();

  let data: AdminNotificationListData | null = null;
  let loadError = false;
  try {
    data = await listPartnerNotificationsForAdmin({ status });
  } catch (error) {
    console.error('Admin partner notification list failed:', error);
    loadError = true;
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <Mail className="size-5 text-indigo-300/80" aria-hidden />
            <h1 className="text-xl font-bold text-white">Partner emails</h1>
          </div>
          <p className="mt-2 max-w-2xl text-xs leading-relaxed text-neutral-400">
            Durable outbox for application, payout, statement, terms, and tax messages.
            Bodies are rendered when queued, and each event has a fixed id so a retry
            cannot create a second email.
          </p>
        </div>
        <Link href="/admin/partners" className="text-[11px] text-indigo-300 hover:text-indigo-200">
          Back to directory →
        </Link>
      </div>

      {!programEnabled || !emailsEnabled || !emailConfig.configured ? (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-400/20 bg-amber-400/[0.05] p-4">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-300" aria-hidden />
          <div className="space-y-1 text-[11px] leading-relaxed text-amber-100/80">
            {!programEnabled ? <p>Partner program flag is off. Queued messages will not be sent.</p> : null}
            {!emailsEnabled ? <p>PARTNER_EMAILS_ENABLED is off. Queued messages will not be sent.</p> : null}
            {programEnabled && emailsEnabled && !emailConfig.configured ? (
              <p>RESEND_API_KEY is missing. The sender will return an error until it is configured.</p>
            ) : null}
          </div>
        </div>
      ) : null}

      {programEnabled ? <TermsBroadcastPanel currentVersion={PARTNER_TERMS_VERSION} /> : null}

      {data ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {(['queued', 'sending', 'sent', 'sent_unknown', 'failed', 'skipped'] as PartnerNotificationStatus[]).map(
            (item) => (
              <div key={item} className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-3">
                <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-neutral-600">
                  {PARTNER_NOTIFICATION_STATUS_LABELS[item]}
                </p>
                <p className={`mt-1 text-lg font-bold ${item === 'failed' && data.counts[item] > 0 ? 'text-rose-300' : 'text-white'}`}>
                  {data.counts[item]}
                </p>
              </div>
            )
          )}
        </div>
      ) : null}

      <form method="get" action="/admin/partners/notifications" className="flex flex-col gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-3 sm:flex-row">
        <label className="flex-1">
          <span className="sr-only">Filter by delivery status</span>
          <select
            name="status"
            defaultValue={status}
            className="w-full rounded-xl border border-white/[0.08] bg-black/30 px-3 py-2.5 text-xs text-neutral-300 outline-none focus:border-indigo-400/40"
          >
            <option value="">All statuses</option>
            {(['queued', 'sending', 'sent', 'sent_unknown', 'failed', 'skipped'] as PartnerNotificationStatus[]).map(
              (item) => (
                <option key={item} value={item}>{PARTNER_NOTIFICATION_STATUS_LABELS[item]}</option>
              )
            )}
          </select>
        </label>
        <button type="submit" className="rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-black transition-colors hover:bg-zinc-100">
          Filter
        </button>
      </form>

      {loadError ? (
        <div className="rounded-2xl border border-rose-500/20 bg-rose-500/[0.05] p-6">
          <h2 className="text-sm font-semibold text-white">Email queue unavailable</h2>
          <p className="mt-2 text-xs leading-relaxed text-neutral-400">
            The recent notification slice could not be loaded. No email or retry was changed.
            Retry before assuming a message was or was not queued.
          </p>
        </div>
      ) : data ? (
        <>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-neutral-500">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] px-3 py-1.5">
              <Inbox className="size-3 text-indigo-300/80" aria-hidden />
              {data.rows.length} recent message{data.rows.length === 1 ? '' : 's'}
            </span>
            <span>Newest {data.limit} records; older messages are not shown.</span>
            <span className="inline-flex items-center gap-1.5 text-neutral-600">
              <Send className="size-3" aria-hidden /> Sender runs only when both flags are on.
            </span>
          </div>

          <section className="overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.02]">
            {data.rows.length === 0 ? (
              <p className="p-6 text-xs text-neutral-500">No partner emails match this filter.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-black/20 text-[10px] uppercase tracking-wider text-neutral-600">
                    <tr>
                      <th className="px-4 py-3 font-medium">Created</th>
                      <th className="px-4 py-3 font-medium">Type</th>
                      <th className="px-4 py-3 font-medium">Recipient</th>
                      <th className="px-4 py-3 font-medium">Subject</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Attempts</th>
                      <th className="px-4 py-3 font-medium">Last error</th>
                      <th className="px-4 py-3 font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {data.rows.map((row) => (
                      <tr key={row.notificationId} className="align-top hover:bg-white/[0.02]">
                        <td className="whitespace-nowrap px-4 py-3.5 text-neutral-400">
                          {formatDateTime(row.createdAt)}
                        </td>
                        <td className="px-4 py-3.5 text-neutral-200">
                          {PARTNER_NOTIFICATION_LABELS[row.type]}
                          {row.partnerId ? (
                            <Link
                              href={`/admin/partners/${encodeURIComponent(row.partnerId)}`}
                              className="mt-1 block font-mono text-[9px] text-indigo-300/70 hover:text-indigo-200"
                            >
                              {row.partnerId}
                            </Link>
                          ) : null}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-[10px] text-neutral-300">
                          {row.recipientMasked}
                        </td>
                        <td className="max-w-xs px-4 py-3.5 text-[11px] leading-relaxed text-neutral-300">
                          {row.subject}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className={`inline-flex rounded-full border px-2.5 py-1 text-[9px] font-semibold ${STATUS_CLASSES[row.status]}`}>
                            {PARTNER_NOTIFICATION_STATUS_LABELS[row.status]}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-center font-mono text-[10px] text-neutral-400">
                          {row.attempts}
                        </td>
                        <td className="max-w-xs px-4 py-3.5 text-[10px] leading-relaxed text-rose-200/80">
                          {row.lastError ? (
                            <details>
                              <summary className="cursor-pointer text-indigo-300 hover:text-indigo-200">View</summary>
                              <p className="mt-1 break-words">{row.lastError}</p>
                            </details>
                          ) : (
                            <span className="text-neutral-600">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          {row.status === 'failed' ? (
                            <NotificationRetryControl notificationId={row.notificationId} subject={row.subject} />
                          ) : row.status === 'sent_unknown' ? (
                            <span className="text-[10px] leading-relaxed text-amber-200">
                              Check the provider before resending.
                            </span>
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
        Partner email does not include full payout addresses, tax identifiers, or bank
        details. A sent-but-unconfirmed row is deliberately not retryable: check the
        Resend dashboard before asking engineering for a manual resend.
      </p>
    </div>
  );
}
