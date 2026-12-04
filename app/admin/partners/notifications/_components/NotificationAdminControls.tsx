'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Megaphone, RotateCcw, ShieldAlert } from 'lucide-react';

type ApiBody = {
  error?: unknown;
  saved?: unknown;
  queued?: unknown;
  duplicate?: unknown;
  failed?: unknown;
};

function apiError(body: ApiBody, fallback: string): string {
  const message = typeof body.error === 'string' ? body.error : fallback;
  if (body.saved === true) {
    return `${message} Do not repeat the action; contact engineering.`;
  }
  return message;
}

export function NotificationRetryControl({
  notificationId,
  subject,
}: {
  notificationId: string;
  subject: string;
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
      setError('Add a specific reason (at least 10 characters) before retrying.');
      return;
    }
    const confirmed = window.confirm(
      'Retry this failed email? The sender will attempt delivery again on its next run.'
    );
    if (!confirmed) return;

    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch(
        `/api/admin/partners/notifications/${encodeURIComponent(notificationId)}/retry`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: trimmed }),
        }
      );
      const body = (await response.json().catch(() => ({}))) as ApiBody;
      if (!response.ok) {
        setError(apiError(body, 'Could not queue the retry.'));
        return;
      }
      setReason('');
      setMessage('Retry queued. Delivery will be attempted on the next sender run.');
      router.refresh();
    } catch {
      setError('Could not reach the server. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="group min-w-[220px] rounded-xl border border-white/[0.08] bg-black/20">
      <summary className="cursor-pointer list-none px-3 py-2 text-[10px] font-semibold text-amber-200 hover:text-amber-100">
        Retry: {subject}
      </summary>
      <form onSubmit={submit} className="space-y-2 border-t border-white/[0.06] p-3">
        <label className="block text-[9px] font-semibold uppercase tracking-[0.14em] text-neutral-600">
          Reason (required)
          <textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={2}
            maxLength={1000}
            placeholder="Why is a retry safe now?"
            className="mt-1 w-full rounded-lg border border-white/[0.1] bg-black/30 px-2.5 py-2 text-[11px] font-normal normal-case tracking-normal text-neutral-200 outline-none placeholder:text-neutral-600 focus:border-amber-400/40"
          />
        </label>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-400/[0.08] px-3 py-1.5 text-[10px] font-semibold text-amber-100 transition-colors hover:bg-amber-400/[0.14] disabled:opacity-50"
        >
          {busy ? <Loader2 className="size-3 animate-spin" aria-hidden /> : <RotateCcw className="size-3" aria-hidden />}
          Queue retry
        </button>
        {error ? <p role="alert" className="text-[10px] leading-relaxed text-rose-300">{error}</p> : null}
        {message ? <p role="status" className="text-[10px] leading-relaxed text-emerald-300">{message}</p> : null}
      </form>
    </details>
  );
}

export function TermsBroadcastPanel({ currentVersion }: { currentVersion: string }) {
  const router = useRouter();
  const [version, setVersion] = useState('');
  const [reason, setReason] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const canSubmit =
    /^v\d{1,3}(?:\.\d{1,3})?$/.test(version.trim()) &&
    reason.trim().length >= 10 &&
    confirmation.trim().toUpperCase() === 'SEND' &&
    !busy;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
    const confirmed = window.confirm(
      `Queue a terms update email to every approved partner for ${version.trim()}? Emails cannot be unsent.`
    );
    if (!confirmed) return;

    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/admin/partners/notifications/terms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          termsVersion: version.trim(),
          reason: reason.trim(),
        }),
      });
      const body = (await response.json().catch(() => ({}))) as ApiBody;
      if (!response.ok) {
        setError(apiError(body, 'Could not queue the terms update.'));
        return;
      }
      const queued = typeof body.queued === 'number' ? body.queued : 0;
      const duplicate = typeof body.duplicate === 'number' ? body.duplicate : 0;
      const failed = typeof body.failed === 'number' ? body.failed : 0;
      setMessage(
        `Queued ${queued} new email${queued === 1 ? '' : 's'}; ${duplicate} already queued; ${failed} failed to queue.`
      );
      setConfirmation('');
      router.refresh();
    } catch {
      setError('Could not reach the server. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-3xl border border-indigo-400/15 bg-indigo-400/[0.025] p-5 sm:p-6">
      <div className="flex items-start gap-2.5">
        <Megaphone className="mt-0.5 size-4 text-indigo-300/80" aria-hidden />
        <div>
          <h2 className="text-sm font-semibold text-white">Announce a terms update</h2>
          <p className="mt-2 max-w-2xl text-[11px] leading-relaxed text-neutral-500">
            Queues one email per approved partner for a specific terms version. The
            deterministic event key prevents a second broadcast of the same version, even
            if this button is used again. Current profile version: {currentVersion}.
          </p>
        </div>
      </div>
      <form onSubmit={submit} className="mt-4 grid gap-3 lg:grid-cols-[160px_1fr] lg:items-end">
        <label className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
          Terms version
          <input
            value={version}
            onChange={(event) => setVersion(event.target.value)}
            maxLength={12}
            placeholder="v2.1"
            className="mt-1 w-full rounded-xl border border-white/[0.1] bg-black/30 px-3 py-2.5 text-xs font-normal normal-case tracking-normal text-neutral-200 outline-none placeholder:text-neutral-600 focus:border-indigo-400/40"
          />
        </label>
        <label className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
          Reason (required)
          <textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={2}
            maxLength={1000}
            placeholder="What changed and why partners need to review it?"
            className="mt-1 w-full rounded-xl border border-white/[0.1] bg-black/30 px-3 py-2.5 text-xs font-normal normal-case tracking-normal text-neutral-200 outline-none placeholder:text-neutral-600 focus:border-indigo-400/40"
          />
        </label>
        <label className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
          Type SEND to confirm
          <input
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            maxLength={8}
            placeholder="SEND"
            className="mt-1 w-full rounded-xl border border-white/[0.1] bg-black/30 px-3 py-2.5 text-xs font-normal normal-case tracking-normal text-neutral-200 outline-none placeholder:text-neutral-600 focus:border-indigo-400/40 lg:w-40"
          />
        </label>
        <button
          type="submit"
          disabled={!canSubmit}
          className="inline-flex w-fit items-center gap-2 rounded-full border border-indigo-400/30 bg-indigo-400/[0.12] px-4 py-2.5 text-[11px] font-semibold text-indigo-100 transition-colors hover:bg-indigo-400/[0.2] disabled:opacity-40"
        >
          {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <ShieldAlert className="size-3.5" aria-hidden />}
          Queue announcement
        </button>
      </form>
      {error ? <p role="alert" className="mt-3 text-[11px] leading-relaxed text-rose-300">{error}</p> : null}
      {message ? <p role="status" className="mt-3 text-[11px] leading-relaxed text-emerald-300">{message}</p> : null}
    </section>
  );
}
