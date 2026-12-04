'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, MailQuestion } from 'lucide-react';

type ApiBody = {
  error?: unknown;
  saved?: unknown;
  notification?: { created?: unknown } | null;
};

export function TaxReminderPanel({
  partnerId,
  recipient,
  taxFormType,
}: {
  partnerId: string;
  recipient: string;
  taxFormType: string | null;
}) {
  const router = useRouter();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const trimmed = reason.trim();
    if (trimmed.length < 10) {
      setError('Add a specific reason (at least 10 characters) before sending a reminder.');
      return;
    }
    const confirmed = window.confirm(
      `Queue a tax-form reminder to ${recipient}? Only one reminder per partner per month can be queued.`
    );
    if (!confirmed) return;

    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch(
        `/api/admin/partners/${encodeURIComponent(partnerId)}/tax-reminder`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: trimmed }),
        }
      );
      const body = (await response.json().catch(() => ({}))) as ApiBody;
      if (!response.ok) {
        const messageText =
          typeof body.error === 'string' ? body.error : 'Could not queue the tax reminder.';
        setError(body.saved === true ? `${messageText} Do not repeat the action.` : messageText);
        return;
      }
      const created = body.notification?.created === true;
      setReason('');
      setMessage(
        created
          ? 'Tax reminder queued. It will send on the next sender run.'
          : 'A tax reminder is already queued for this partner this month.'
      );
      router.refresh();
    } catch {
      setError('Could not reach the server. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-3xl border border-sky-400/15 bg-sky-400/[0.025] p-5 sm:p-6">
      <div className="flex items-start gap-2.5">
        <MailQuestion className="mt-0.5 size-4 text-sky-300/80" aria-hidden />
        <div>
          <h2 className="text-sm font-semibold text-white">Tax form reminder</h2>
          <p className="mt-2 max-w-2xl text-[11px] leading-relaxed text-neutral-500">
            Queues a generic reminder to the partner’s contact email. The email never asks
            for tax IDs or banking details. The same partner can receive at most one reminder
            per UTC month.
          </p>
          <p className="mt-1 text-[10px] text-neutral-600">
            Recipient: {recipient} · Form on file: {taxFormType || 'None recorded'}
          </p>
        </div>
      </div>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <label className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
          Reason (required)
          <textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={2}
            maxLength={1000}
            placeholder="Why is a reminder needed now?"
            className="mt-1 w-full rounded-xl border border-white/[0.1] bg-black/30 px-3 py-2.5 text-xs font-normal normal-case tracking-normal text-neutral-200 outline-none placeholder:text-neutral-600 focus:border-sky-400/40"
          />
        </label>
        <button
          type="submit"
          disabled={busy || reason.trim().length < 10}
          className="inline-flex items-center gap-2 rounded-full border border-sky-400/25 bg-sky-400/[0.08] px-3.5 py-2 text-[11px] font-semibold text-sky-100 transition-colors hover:bg-sky-400/[0.14] disabled:opacity-50"
        >
          {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <MailQuestion className="size-3.5" aria-hidden />}
          Queue tax reminder
        </button>
        {error ? <p role="alert" className="text-[10px] leading-relaxed text-rose-300">{error}</p> : null}
        {message ? <p role="status" className="text-[10px] leading-relaxed text-emerald-300">{message}</p> : null}
      </form>
    </section>
  );
}
