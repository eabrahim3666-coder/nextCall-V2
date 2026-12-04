'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Check, Loader2 } from 'lucide-react';

import { PARTNER_PAYOUT_REASON_LIMITS, PARTNER_PAYOUT_REFERENCE_LIMITS } from '@/lib/partner/payouts';
import type { PayoutStatus } from '@/lib/partner/types';

type Action = 'approve' | 'processing' | 'paid' | 'reject' | 'fail';

const ACTIONS: Record<PayoutStatus, { value: Action; label: string }[]> = {
  requested: [
    { value: 'approve', label: 'Approve request' },
    { value: 'reject', label: 'Reject and release' },
  ],
  approved: [
    { value: 'processing', label: 'Mark processing' },
    { value: 'reject', label: 'Reject and release' },
  ],
  processing: [
    { value: 'paid', label: 'Mark paid' },
    { value: 'fail', label: 'Mark failed and release' },
  ],
  paid: [],
  rejected: [],
  failed: [],
};

type ActionState =
  | { status: 'idle' }
  | { status: 'saving' }
  | { status: 'error'; message: string }
  | { status: 'saved'; message: string };

export function PartnerPayoutActionPanel({
  payoutId,
  status,
  reference,
}: {
  payoutId: string;
  status: PayoutStatus;
  reference: string | null;
}) {
  const router = useRouter();
  const actions = ACTIONS[status];
  const [action, setAction] = useState<Action>(actions[0]?.value ?? 'approve');
  const [reason, setReason] = useState('');
  const [nextReference, setNextReference] = useState(reference ?? '');
  const [state, setState] = useState<ActionState>({ status: 'idle' });

  const saving = state.status === 'saving';
  const requiresReference = action === 'paid';
  const allowsReference = action === 'paid' || action === 'processing';

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reason.trim().length < PARTNER_PAYOUT_REASON_LIMITS.min) {
      setState({ status: 'error', message: `Write a reason of at least ${PARTNER_PAYOUT_REASON_LIMITS.min} characters.` });
      return;
    }
    if (requiresReference && nextReference.trim().length < PARTNER_PAYOUT_REFERENCE_LIMITS.min) {
      setState({ status: 'error', message: 'Record the Payoneer transaction ID before marking this payout paid.' });
      return;
    }

    setState({ status: 'saving' });
    try {
      const response = await fetch(`/api/admin/partners/payouts/${encodeURIComponent(payoutId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          reason,
          reference: allowsReference ? nextReference : undefined,
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: unknown };
      if (!response.ok) {
        setState({
          status: 'error',
          message: typeof payload.error === 'string' ? payload.error : 'Could not update this payout.',
        });
        return;
      }
      setReason('');
      setState({ status: 'saved', message: 'Payout status updated. The audit log records this decision.' });
      router.refresh();
    } catch {
      setState({ status: 'error', message: 'Network error. Check your connection and try again.' });
    }
  }

  if (actions.length === 0) {
    return (
      <section className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
        <h2 className="text-xs font-semibold text-neutral-200">Payout closed</h2>
        <p className="mt-2 text-[11px] leading-relaxed text-neutral-500">
          This payout is final. Committed commission snapshots are never edited, and a paid
          payout cannot be reallocated.
        </p>
      </section>
    );
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
      <h2 className="text-xs font-semibold text-neutral-200">Admin decision</h2>
      <p className="mt-1.5 text-[11px] leading-relaxed text-neutral-500">
        Every action is written to the partner audit log with the reason below. Rejecting or
        failing a request releases its commission allocation.
      </p>

      <label htmlFor="payout-action" className="mt-4 block text-[11px] font-medium text-neutral-400">Action</label>
      <select
        id="payout-action"
        value={action}
        onChange={(event) => { setAction(event.target.value as Action); setState({ status: 'idle' }); }}
        disabled={saving}
        className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#0a0a0a] px-3 py-2 text-xs text-neutral-200 outline-none transition-colors focus:border-indigo-500/50 disabled:opacity-60"
      >
        {actions.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>

      {allowsReference ? (
        <>
          <label htmlFor="payout-reference" className="mt-3 block text-[11px] font-medium text-neutral-400">
            Payoneer transaction ID {requiresReference ? '(required)' : '(optional)'}
          </label>
          <input
            id="payout-reference"
            value={nextReference}
            onChange={(event) => { setNextReference(event.target.value); setState({ status: 'idle' }); }}
            disabled={saving}
            maxLength={PARTNER_PAYOUT_REFERENCE_LIMITS.max}
            placeholder="Record the ID from Payoneer"
            className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#0a0a0a] px-3 py-2 font-mono text-xs text-neutral-200 outline-none transition-colors focus:border-indigo-500/50 placeholder:text-neutral-600 disabled:opacity-60"
          />
        </>
      ) : null}

      <label htmlFor="payout-reason" className="mt-3 block text-[11px] font-medium text-neutral-400">Reason</label>
      <textarea
        id="payout-reason"
        value={reason}
        onChange={(event) => { setReason(event.target.value); setState({ status: 'idle' }); }}
        disabled={saving}
        rows={3}
        maxLength={PARTNER_PAYOUT_REASON_LIMITS.max}
        placeholder="Explain the decision for the audit log…"
        className="mt-1.5 w-full resize-y rounded-lg border border-white/10 bg-[#0a0a0a] px-3 py-2 text-xs leading-relaxed text-neutral-200 outline-none transition-colors focus:border-indigo-500/50 placeholder:text-neutral-600 disabled:opacity-60"
      />

      {state.status === 'error' ? (
        <p role="alert" className="mt-3 flex items-start gap-2 rounded-lg border border-rose-400/20 bg-rose-400/[0.06] px-3 py-2 text-[11px] leading-relaxed text-rose-200">
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {state.message}
        </p>
      ) : null}
      {state.status === 'saved' ? (
        <p role="status" className="mt-3 flex items-start gap-2 rounded-lg border border-emerald-400/20 bg-emerald-400/[0.06] px-3 py-2 text-[11px] leading-relaxed text-emerald-200">
          <Check className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {state.message}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={saving}
        className="mt-4 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-[11px] font-semibold text-black transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {saving ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
        {saving ? 'Saving…' : 'Save decision'}
      </button>
    </form>
  );
}
