'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';

import type { CommissionRiskState, CommissionStatus } from '@/lib/partner/types';

type RiskAction = 'review' | 'clear' | 'void';

type Props = {
  commissionId: string;
  status: CommissionStatus;
  riskStatus: CommissionRiskState;
  riskReason: string;
  riskUpdatedAt: string | null;
  voidedAt: string | null;
  voidedBy: string;
  voidReason: string;
  hasPaidAllocations: boolean;
  hasOpenAllocation: boolean;
};

function formatDateTime(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function CommissionRiskPanel(props: Props) {
  const router = useRouter();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<RiskAction | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');


  async function run(action: RiskAction) {
    if (busy) return;
    const trimmed = reason.trim();
    if (trimmed.length < 10) {
      setError('Add a specific reason (at least 10 characters) before changing this commission.');
      return;
    }
    if (action === 'void') {
      const paidWarning = props.hasPaidAllocations
        ? ' This commission already has paid allocations; voiding creates a negative carry that future commissions must absorb.'
        : '';
      const confirmed = window.confirm(
        `Void this commission permanently? The original gross, tax, and fee snapshot stays unchanged.${paidWarning}`
      );
      if (!confirmed) return;
    }
    setBusy(action);
    setError('');
    setMessage('');
    try {
      const response = await fetch(
        `/api/admin/partners/commissions/${encodeURIComponent(props.commissionId)}/risk`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, reason: trimmed }),
        }
      );
      const body = (await response.json().catch(() => ({}))) as { error?: unknown };
      if (!response.ok) {
        setError(typeof body.error === 'string' ? body.error : 'Could not update this commission.');
        return;
      }
      setReason('');
      setMessage('Commission updated and audited.');
      router.refresh();
    } catch {
      setError('Could not reach the server. Try again.');
    } finally {
      setBusy(null);
    }
  }

  if (props.voidedAt) {
    return (
      <section className="rounded-2xl border border-rose-500/20 bg-rose-500/[0.04] p-5">
        <div className="flex items-center gap-2.5">
          <Trash2 className="size-4 text-rose-300" aria-hidden />
          <h2 className="text-sm font-semibold text-white">Commission voided</h2>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-neutral-400">
          Voided {formatDateTime(props.voidedAt)} by {props.voidedBy || 'an admin'}. Manual
          voids are separate from Paddle refunds and never rewrite the original snapshot.
        </p>
        <p className="mt-2 rounded-xl border border-white/[0.08] bg-black/20 px-3 py-2.5 text-[11px] leading-relaxed text-neutral-300">
          {props.voidReason || 'No void reason recorded.'}
        </p>
      </section>
    );
  }

  if (props.status === 'reversed') {
    return (
      <section className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5">
        <h2 className="text-sm font-semibold text-white">Reversed by Paddle</h2>
        <p className="mt-2 text-[11px] leading-relaxed text-neutral-500">
          A refund or chargeback already removed this commission. A manual void is not available.
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.035] p-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="size-4 text-amber-300/80" aria-hidden />
            <h2 className="text-sm font-semibold text-white">Review and void</h2>
          </div>
          <p className="mt-2 max-w-2xl text-[11px] leading-relaxed text-neutral-500">
            Starting a review moves an available commission back to pending and blocks release.
            Voiding removes the remaining net from payable money while preserving the
            original gross, tax, and fee snapshot.
          </p>
        </div>
        <span className="text-[10px] text-neutral-500">
          {props.riskStatus === 'review' ? 'Under review' : 'No review hold'}
        </span>
      </div>

      <p className="mt-3 text-[11px] leading-relaxed text-neutral-400">
        <span className="text-neutral-600">Risk note:</span>{' '}
        {props.riskReason || 'No risk note recorded.'}
        {props.riskUpdatedAt ? ` · ${formatDateTime(props.riskUpdatedAt)}` : ''}
      </p>
      {props.hasOpenAllocation ? (
        <p className="mt-3 rounded-xl border border-rose-400/20 bg-rose-400/[0.06] px-3 py-2.5 text-[11px] leading-relaxed text-rose-100">
          This commission is reserved in an open payout. Reject or fail that payout before
          reviewing or voiding it; otherwise the payout could still be marked paid.
        </p>
      ) : null}
      {props.hasPaidAllocations ? (
        <p className="mt-3 rounded-xl border border-rose-400/20 bg-rose-400/[0.06] px-3 py-2.5 text-[11px] leading-relaxed text-rose-100">
          Paid allocations exist. Voiding will create a negative carry; it will not claw
          money back from the partner automatically.
        </p>
      ) : null}

      <div className="mt-4 space-y-3">
        <label htmlFor="commission-risk-reason" className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
          Reason (required)
        </label>
        <textarea
          id="commission-risk-reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={3}
          maxLength={1000}
          placeholder="Describe the evidence and why this commission should be held or voided."
          className="w-full rounded-xl border border-white/[0.1] bg-black/30 px-3 py-2.5 text-xs text-neutral-200 outline-none transition-colors placeholder:text-neutral-600 focus:border-amber-400/40"
        />
        <div className="flex flex-wrap gap-2">
          {props.riskStatus !== 'review' ? (
            <button type="button" onClick={() => run('review')} disabled={busy !== null || props.hasOpenAllocation} className="inline-flex items-center gap-2 rounded-full border border-amber-400/25 bg-amber-400/[0.08] px-3.5 py-2 text-[11px] font-semibold text-amber-100 transition-colors hover:bg-amber-400/[0.14] disabled:opacity-50">
              {busy === 'review' ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <ShieldAlert className="size-3.5" aria-hidden />}
              Start review
            </button>
          ) : (
            <button type="button" onClick={() => run('clear')} disabled={busy !== null} className="inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/[0.08] px-3.5 py-2 text-[11px] font-semibold text-emerald-100 transition-colors hover:bg-emerald-400/[0.14] disabled:opacity-50">
              {busy === 'clear' ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <ShieldCheck className="size-3.5" aria-hidden />}
              Clear review
            </button>
          )}
          <button type="button" onClick={() => run('void')} disabled={busy !== null || props.hasOpenAllocation} className="inline-flex items-center gap-2 rounded-full border border-rose-400/30 bg-rose-500/[0.12] px-3.5 py-2 text-[11px] font-semibold text-rose-100 transition-colors hover:bg-rose-500/[0.2] disabled:opacity-50">
            {busy === 'void' ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Trash2 className="size-3.5" aria-hidden />}
            Void commission
          </button>
        </div>
        {error ? <p role="alert" className="text-[11px] leading-relaxed text-rose-300">{error}</p> : null}
        {message ? <p className="text-[11px] leading-relaxed text-emerald-300">{message}</p> : null}
      </div>
    </section>
  );
}
