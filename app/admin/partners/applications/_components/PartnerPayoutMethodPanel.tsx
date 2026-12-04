'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Check, Loader2, ShieldCheck } from 'lucide-react';

import { payoutVerificationState } from '@/lib/partner/profile';

type VerifyState =
  | { status: 'idle' }
  | { status: 'saving' }
  | { status: 'error'; message: string }
  | { status: 'saved'; message: string };

export function PartnerPayoutMethodPanel({
  partnerId,
  payoutEmail,
  maskedDestination,
  verifiedAt,
}: {
  partnerId: string;
  payoutEmail: string;
  maskedDestination: string;
  verifiedAt: string | null;
}) {
  const router = useRouter();
  const [reason, setReason] = useState('');
  const [state, setState] = useState<VerifyState>({ status: 'idle' });
  const saving = state.status === 'saving';
  const verified = payoutVerificationState(verifiedAt) === 'verified';

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reason.trim().length < 5) {
      setState({ status: 'error', message: 'Write a reason of at least 5 characters.' });
      return;
    }

    setState({ status: 'saving' });
    try {
      const response = await fetch(`/api/admin/partners/${encodeURIComponent(partnerId)}/payout-method`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: unknown };
      if (!response.ok) {
        setState({
          status: 'error',
          message: typeof payload.error === 'string' ? payload.error : 'Could not verify this payout method.',
        });
        return;
      }
      setReason('');
      setState({ status: 'saved', message: 'Payout method verified. The partner can request a payout once their payable balance meets the minimum.' });
      router.refresh();
    } catch {
      setState({ status: 'error', message: 'Network error. Check your connection and try again.' });
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
      <div className="flex items-start gap-3">
        <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl border ${verified ? 'border-emerald-400/20 bg-emerald-400/10' : 'border-amber-400/20 bg-amber-400/10'}`}>
          <ShieldCheck className={`size-4 ${verified ? 'text-emerald-300' : 'text-amber-300'}`} aria-hidden />
        </span>
        <div>
          <h2 className="text-xs font-semibold text-neutral-200">Payout method</h2>
          <p className={`mt-1 text-[11px] font-medium ${verified ? 'text-emerald-300' : 'text-amber-300'}`}>
            {verified ? 'Verified for payout' : 'Awaiting verification'}
          </p>
        </div>
      </div>

      <p className="mt-3 text-[11px] leading-relaxed text-neutral-500">
        Destination {maskedDestination || 'not set'} · {payoutEmail || 'no email saved'}.
        Verify only after confirming this is the partner's own Payoneer account.
      </p>

      <label htmlFor="payout-method-reason" className="mt-4 block text-[11px] font-medium text-neutral-400">
        Verification note
      </label>
      <textarea
        id="payout-method-reason"
        value={reason}
        onChange={(event) => { setReason(event.target.value); setState({ status: 'idle' }); }}
        disabled={saving}
        rows={2}
        maxLength={1000}
        placeholder="How did you confirm this Payoneer destination?"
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
        {saving ? 'Verifying…' : verified ? 'Re-verify destination' : 'Verify payout method'}
      </button>
    </form>
  );
}
