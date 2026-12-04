'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, PauseCircle, PlayCircle, ShieldAlert, ShieldCheck, UserX } from 'lucide-react';

import type { PartnerStatus } from '@/lib/partner/constants';
import type { PartnerRiskState } from '@/lib/partner/types';

type RiskAction = 'review' | 'payout_hold' | 'clear' | 'suspend' | 'reinstate';

type Props = {
  partnerId: string;
  status: PartnerStatus;
  riskStatus: PartnerRiskState;
  riskReason: string;
  riskUpdatedAt: string | null;
  suspendedAt: string | null;
  suspensionReason: string | null;
  reinstatedAt: string | null;
};

const RISK_LABELS: Record<PartnerRiskState, string> = {
  clear: 'Clear',
  review: 'Under review',
  payout_hold: 'Payout hold',
};

const RISK_CLASSES: Record<PartnerRiskState, string> = {
  clear: 'border-emerald-400/20 bg-emerald-400/[0.08] text-emerald-200',
  review: 'border-amber-400/20 bg-amber-400/[0.08] text-amber-200',
  payout_hold: 'border-rose-400/20 bg-rose-400/[0.08] text-rose-200',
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

export function PartnerRiskPanel(props: Props) {
  const router = useRouter();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<RiskAction | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function run(action: RiskAction) {
    if (busy) return;
    const trimmed = reason.trim();
    if (trimmed.length < 10) {
      setError('Add a specific reason (at least 10 characters) before changing risk state.');
      return;
    }
    if (action === 'suspend') {
      const confirmed = window.confirm(
        'Suspend this partner? New referral and renewal commissions will stop immediately, and open payouts cannot advance until reinstatement.'
      );
      if (!confirmed) return;
    }
    setBusy(action);
    setError('');
    setMessage('');
    try {
      const response = await fetch(`/api/admin/partners/${encodeURIComponent(props.partnerId)}/risk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, reason: trimmed }),
      });
      const body = (await response.json().catch(() => ({}))) as { error?: unknown };
      if (!response.ok) {
        setError(typeof body.error === 'string' ? body.error : 'Could not update risk state.');
        return;
      }
      setReason('');
      setMessage('Risk state updated and audited.');
      router.refresh();
    } catch {
      setError('Could not reach the server. Try again.');
    } finally {
      setBusy(null);
    }
  }

  const active = props.riskStatus;
  const canRisk = props.status === 'approved';

  return (
    <section className="rounded-3xl border border-rose-500/15 bg-rose-500/[0.025] p-5 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="size-4 text-rose-300/80" aria-hidden />
            <h2 className="text-sm font-semibold text-white">Risk and enforcement</h2>
          </div>
          <p className="mt-2 max-w-2xl text-[11px] leading-relaxed text-neutral-500">
            Every manual action requires a reason and writes an append-only audit entry.
            Suspension stops new commissions; a payout hold blocks money movement without
            changing commission snapshots.
          </p>
        </div>
        <span className={`inline-flex w-fit rounded-full border px-3 py-1.5 text-[10px] font-semibold ${RISK_CLASSES[active]}`}>
          {RISK_LABELS[active]}
        </span>
      </div>

      <div className="mt-4 grid gap-2 text-[11px] leading-relaxed text-neutral-400 sm:grid-cols-2">
        <p>
          <span className="text-neutral-600">Risk note:</span>{' '}
          {props.riskReason || 'No risk note recorded.'}
        </p>
        <p>
          <span className="text-neutral-600">Updated:</span>{' '}
          {formatDateTime(props.riskUpdatedAt)}
        </p>
        {props.suspendedAt ? (
          <p className="sm:col-span-2">
            <span className="text-neutral-600">Suspension:</span>{' '}
            {formatDateTime(props.suspendedAt)}
            {props.suspensionReason ? ` — ${props.suspensionReason}` : ''}
          </p>
        ) : null}
        {props.reinstatedAt ? (
          <p className="sm:col-span-2">
            <span className="text-neutral-600">Reinstated:</span>{' '}
            {formatDateTime(props.reinstatedAt)}
          </p>
        ) : null}
      </div>

      {props.status === 'pending' || props.status === 'rejected' ? (
        <p className="mt-4 rounded-xl border border-white/[0.08] bg-black/20 px-3 py-2.5 text-[11px] text-neutral-500">
          Risk actions are available only after approval.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          <label htmlFor="partner-risk-reason" className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
            Reason (required)
          </label>
          <textarea
            id="partner-risk-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            maxLength={1000}
            placeholder="Describe the evidence, decision, and any follow-up required."
            className="w-full rounded-xl border border-white/[0.1] bg-black/30 px-3 py-2.5 text-xs text-neutral-200 outline-none transition-colors placeholder:text-neutral-600 focus:border-rose-400/40"
          />
          <div className="flex flex-wrap gap-2">
            {canRisk && active !== 'review' ? (
              <button type="button" onClick={() => run('review')} disabled={busy !== null} className="inline-flex items-center gap-2 rounded-full border border-amber-400/25 bg-amber-400/[0.08] px-3.5 py-2 text-[11px] font-semibold text-amber-100 transition-colors hover:bg-amber-400/[0.14] disabled:opacity-50">
                {busy === 'review' ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <ShieldAlert className="size-3.5" aria-hidden />}
                Start review
              </button>
            ) : null}
            {canRisk && active !== 'payout_hold' ? (
              <button type="button" onClick={() => run('payout_hold')} disabled={busy !== null} className="inline-flex items-center gap-2 rounded-full border border-rose-400/25 bg-rose-400/[0.08] px-3.5 py-2 text-[11px] font-semibold text-rose-100 transition-colors hover:bg-rose-400/[0.14] disabled:opacity-50">
                {busy === 'payout_hold' ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <PauseCircle className="size-3.5" aria-hidden />}
                Hold payouts
              </button>
            ) : null}
            {canRisk && active !== 'clear' ? (
              <button type="button" onClick={() => run('clear')} disabled={busy !== null} className="inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/[0.08] px-3.5 py-2 text-[11px] font-semibold text-emerald-100 transition-colors hover:bg-emerald-400/[0.14] disabled:opacity-50">
                {busy === 'clear' ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <ShieldCheck className="size-3.5" aria-hidden />}
                Clear risk
              </button>
            ) : null}
            {props.status === 'approved' ? (
              <button type="button" onClick={() => run('suspend')} disabled={busy !== null} className="inline-flex items-center gap-2 rounded-full border border-rose-400/30 bg-rose-500/[0.12] px-3.5 py-2 text-[11px] font-semibold text-rose-100 transition-colors hover:bg-rose-500/[0.2] disabled:opacity-50">
                {busy === 'suspend' ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <UserX className="size-3.5" aria-hidden />}
                Suspend partner
              </button>
            ) : null}
            {props.status === 'suspended' ? (
              <button type="button" onClick={() => run('reinstate')} disabled={busy !== null} className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/[0.1] px-3.5 py-2 text-[11px] font-semibold text-emerald-100 transition-colors hover:bg-emerald-500/[0.18] disabled:opacity-50">
                {busy === 'reinstate' ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <PlayCircle className="size-3.5" aria-hidden />}
                Reinstate partner
              </button>
            ) : null}
          </div>
          {error ? <p role="alert" className="text-[11px] leading-relaxed text-rose-300">{error}</p> : null}
          {message ? <p className="text-[11px] leading-relaxed text-emerald-300">{message}</p> : null}
        </div>
      )}
    </section>
  );
}
