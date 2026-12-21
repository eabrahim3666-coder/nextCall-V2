'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Check, Loader2, Percent, Wallet } from 'lucide-react';

import {
  PARTNER_BASE_RATE_BPS,
  PARTNER_MIN_PAYOUT_CENTS,
} from '@/lib/partner/constants';
import { formatCents } from '@/lib/partner/money';

const RATE_PLACEHOLDER = String(PARTNER_BASE_RATE_BPS / 100);
const MINIMUM_PAYOUT_INPUT = (PARTNER_MIN_PAYOUT_CENTS / 100).toFixed(2);
const MINIMUM_PAYOUT_LABEL = formatCents(PARTNER_MIN_PAYOUT_CENTS);

type SettingsFormState =
  | { status: 'idle' }
  | { status: 'saving' }
  | { status: 'error'; message: string; saved: boolean }
  | { status: 'saved'; message: string };

type FieldErrors = Partial<Record<'baseRatePercent' | 'minPayoutAmount' | 'reason', string>>;

function formatRatePercent(bps: unknown): string | null {
  if (typeof bps !== 'number' || !Number.isSafeInteger(bps) || bps < 0) return null;
  const percent = bps / 100;
  return Number.isInteger(percent) ? String(percent) : percent.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

function formatMinimumAmount(cents: unknown): string | null {
  if (typeof cents !== 'number' || !Number.isSafeInteger(cents) || cents < 0) return null;
  return (cents / 100).toFixed(2);
}

export function PartnerSettingsForm({
  baseRatePercent,
  minPayoutAmount,
}: {
  baseRatePercent: string;
  minPayoutAmount: string;
}) {
  const router = useRouter();
  const [baseRate, setBaseRate] = useState(baseRatePercent);
  const [minimum, setMinimum] = useState(minPayoutAmount);
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [state, setState] = useState<SettingsFormState>({ status: 'idle' });

  const saving = state.status === 'saving';

  function clearFeedback() {
    if (state.status !== 'idle') setState({ status: 'idle' });
    if (Object.keys(errors).length > 0) setErrors({});
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setState({ status: 'saving' });

    try {
      const response = await fetch('/api/admin/partners/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base_rate_percent: baseRate,
          min_payout_amount: minimum,
          reason,
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        error?: unknown;
        saved?: unknown;
        changed?: unknown;
        errors?: unknown;
        settings?: { base_rate_bps?: unknown; min_payout_cents?: unknown };
      };

      if (!response.ok) {
        const incoming = payload.errors;
        if (incoming && typeof incoming === 'object') {
          const next: FieldErrors = {};
          for (const field of ['baseRatePercent', 'minPayoutAmount', 'reason'] as const) {
            const value = (incoming as Record<string, unknown>)[field];
            if (typeof value === 'string') next[field] = value;
          }
          setErrors(next);
        }
        setState({
          status: 'error',
          saved: payload.saved === true,
          message:
            typeof payload.error === 'string'
              ? payload.error
              : 'Could not save program settings. Try again.',
        });
        return;
      }

      const nextRate = formatRatePercent(payload.settings?.base_rate_bps);
      const nextMinimum = formatMinimumAmount(payload.settings?.min_payout_cents);
      if (nextRate !== null) setBaseRate(nextRate);
      if (nextMinimum !== null) setMinimum(nextMinimum);
      setReason('');
      const changedCount = Array.isArray(payload.changed) ? payload.changed.length : 0;
      setState({
        status: 'saved',
        message:
          changedCount === 0
            ? 'No settings changed.'
            : 'Settings saved. New approvals will use these defaults; existing partner snapshots are unchanged.',
      });
      router.refresh();
    } catch {
      setState({ status: 'error', saved: false, message: 'Network error. Check your connection and try again.' });
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="rounded-3xl border border-white/[0.07] bg-white/[0.02] p-6 sm:p-8">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-indigo-400/20 bg-indigo-400/10">
          <Percent className="size-4 text-indigo-300" aria-hidden />
        </span>
        <div>
          <h2 className="text-lg font-semibold text-white">Future approval defaults</h2>
          <p className="mt-1 max-w-xl text-xs leading-relaxed text-zinc-500">
            These values are copied onto a new partner when an application is approved.
            Approved partners keep their existing rate and minimum until a separate
            partner-level change is made.
          </p>
        </div>
      </div>

      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="base-rate" className="block text-xs font-medium text-zinc-400">
            Base commission rate (%)
          </label>
          <input
            id="base-rate"
            name="base_rate_percent"
            type="text"
            inputMode="decimal"
            required
            maxLength={6}
            value={baseRate}
            onChange={(event) => { setBaseRate(event.target.value); clearFeedback(); }}
            disabled={saving}
            aria-invalid={Boolean(errors.baseRatePercent)}
            aria-describedby={errors.baseRatePercent ? 'base-rate-error' : 'base-rate-help'}
            className="mt-2 w-full rounded-xl border border-white/[0.1] bg-black/30 px-4 py-3 text-sm text-zinc-100 outline-none transition-colors placeholder:text-zinc-600 focus:border-[#ff7a2e]/60 disabled:opacity-60"
            placeholder={RATE_PLACEHOLDER}
          />
          {errors.baseRatePercent ? (
            <p id="base-rate-error" role="alert" className="mt-2 text-[11px] text-rose-300">{errors.baseRatePercent}</p>
          ) : (
            <p id="base-rate-help" className="mt-2 text-[11px] text-zinc-600">Up to two decimals, between 0% and 100%.</p>
          )}
        </div>

        <div>
          <label htmlFor="min-payout" className="block text-xs font-medium text-zinc-400">
            Minimum payout (USD)
          </label>
          <div className="relative mt-2">
            <Wallet className="pointer-events-none absolute left-3.5 top-1/2 size-3.5 -translate-y-1/2 text-zinc-600" aria-hidden />
            <input
              id="min-payout"
              name="min_payout_amount"
              type="text"
              inputMode="decimal"
              required
              maxLength={20}
              value={minimum}
              onChange={(event) => { setMinimum(event.target.value); clearFeedback(); }}
              disabled={saving}
              aria-invalid={Boolean(errors.minPayoutAmount)}
              aria-describedby={errors.minPayoutAmount ? 'min-payout-error' : 'min-payout-help'}
              className="w-full rounded-xl border border-white/[0.1] bg-black/30 py-3 pl-10 pr-4 text-sm text-zinc-100 outline-none transition-colors placeholder:text-zinc-600 focus:border-[#ff7a2e]/60 disabled:opacity-60"
              placeholder={MINIMUM_PAYOUT_INPUT}
            />
          </div>
          {errors.minPayoutAmount ? (
            <p id="min-payout-error" role="alert" className="mt-2 text-[11px] text-rose-300">{errors.minPayoutAmount}</p>
          ) : (
            <p id="min-payout-help" className="mt-2 text-[11px] text-zinc-600">The {MINIMUM_PAYOUT_LABEL} policy floor cannot be lowered.</p>
          )}
        </div>
      </div>

      <label htmlFor="settings-reason" className="mt-5 block text-xs font-medium text-zinc-400">
        Reason for this change
      </label>
      <textarea
        id="settings-reason"
        name="reason"
        required
        rows={3}
        maxLength={1000}
        value={reason}
        onChange={(event) => { setReason(event.target.value); clearFeedback(); }}
        disabled={saving}
        aria-invalid={Boolean(errors.reason)}
        aria-describedby={errors.reason ? 'settings-reason-error' : 'settings-reason-help'}
        className="mt-2 w-full resize-y rounded-xl border border-white/[0.1] bg-black/30 px-4 py-3 text-sm leading-relaxed text-zinc-100 outline-none transition-colors placeholder:text-zinc-600 focus:border-[#ff7a2e]/60 disabled:opacity-60"
        placeholder="Explain why the future approval defaults are changing."
        />
      {errors.reason ? (
        <p id="settings-reason-error" role="alert" className="mt-2 text-[11px] text-rose-300">{errors.reason}</p>
      ) : (
        <p id="settings-reason-help" className="mt-2 text-[11px] text-zinc-600">Stored in the append-only partner audit log.</p>
      )}

      {state.status === 'error' && (
        <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-rose-400/20 bg-rose-400/[0.06] px-3 py-2.5 text-xs leading-relaxed text-rose-200">
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {state.message}
        </p>
      )}

      {state.status === 'saved' && (
        <p role="status" className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] px-3 py-2.5 text-xs leading-relaxed text-emerald-200">
          <Check className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {state.message}
        </p>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-black transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
          {saving ? 'Saving…' : 'Save future defaults'}
        </button>
        <p className="text-[11px] text-zinc-600">Sensitive changes are audited.</p>
      </div>
    </form>
  );
}