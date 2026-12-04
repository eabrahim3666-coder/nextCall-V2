'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Check, Loader2, Wallet } from 'lucide-react';

import { formatCents } from '@/lib/partner/money';
import { parsePartnerPayoutAmount } from '@/lib/partner/payouts';

type RequestState =
  | { status: 'idle' }
  | { status: 'saving' }
  | { status: 'error'; message: string }
  | { status: 'saved'; message: string };

export function PayoutRequestForm({
  payableCents,
  currencyCode,
  minPayoutCents,
}: {
  payableCents: number;
  currencyCode: string;
  minPayoutCents: number;
}) {
  const router = useRouter();
  const [amount, setAmount] = useState('');
  const [state, setState] = useState<RequestState>({ status: 'idle' });
  const saving = state.status === 'saving';
  const minimum = formatCents(minPayoutCents, currencyCode);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parsePartnerPayoutAmount(amount);
    if (!parsed.ok) {
      setState({ status: 'error', message: parsed.message });
      return;
    }
    if (parsed.amountCents < minPayoutCents) {
      setState({ status: 'error', message: `The minimum payout is ${minimum}.` });
      return;
    }
    if (parsed.amountCents > payableCents) {
      setState({
        status: 'error',
        message: `Your requested amount is higher than the ${formatCents(payableCents, currencyCode)} available balance.`,
      });
      return;
    }

    setState({ status: 'saving' });
    try {
      const response = await fetch('/api/partner/payouts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: unknown };
      if (!response.ok) {
        setState({
          status: 'error',
          message: typeof payload.error === 'string' ? payload.error : 'Could not request a payout.',
        });
        return;
      }
      setAmount('');
      setState({
        status: 'saved',
        message: 'Payout requested. The partner team will review the Payoneer destination and update the status.',
      });
      router.refresh();
    } catch {
      setState({ status: 'error', message: 'Network error. Check your connection and try again.' });
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="rounded-3xl border border-white/[0.07] bg-white/[0.02] p-6 sm:p-8">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/20 bg-emerald-400/10">
          <Wallet className="size-4 text-emerald-300" aria-hidden />
        </span>
        <div>
          <h2 className="text-lg font-semibold text-white">Request a payout</h2>
          <p className="mt-1 max-w-lg text-xs leading-relaxed text-zinc-500">
            Requests allocate the oldest available commissions first. Minimum {minimum}. One open
            request is allowed at a time.
          </p>
        </div>
      </div>

      <label htmlFor="payout-amount" className="mt-6 block text-xs font-medium text-zinc-400">
        Amount ({currencyCode})
      </label>
      <input
        id="payout-amount"
        name="amount"
        type="text"
        inputMode="decimal"
        required
        autoComplete="off"
        placeholder={minimum}
        value={amount}
        onChange={(event) => {
          setAmount(event.target.value);
          if (state.status !== 'idle') setState({ status: 'idle' });
        }}
        disabled={saving}
        className="mt-2 w-full rounded-xl border border-white/[0.1] bg-black/30 px-4 py-3 text-sm text-zinc-100 outline-none transition-colors placeholder:text-zinc-600 focus:border-[#ff7a2e]/60 disabled:opacity-60"
      />
      <p className="mt-2 text-[11px] leading-relaxed text-zinc-600">
        Available to request {formatCents(payableCents, currencyCode)}. Payoneer fees are absorbed
        by NextCall and are not deducted from your commission.
      </p>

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
          disabled={saving || !amount.trim()}
          className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-black transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
          {saving ? 'Requesting…' : 'Request payout'}
        </button>
        <p className="text-[11px] text-zinc-600">Commissions stay in the ledger until the request is approved.</p>
      </div>
    </form>
  );
}
