'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Check, Loader2, Wallet } from 'lucide-react';

type PayoutMethodFormState =
  | { status: 'idle' }
  | { status: 'saving' }
  | { status: 'error'; message: string }
  | { status: 'saved'; message: string };

export function PayoutMethodForm({
  payoutEmail,
  payoutVerified,
}: {
  payoutEmail: string;
  payoutVerified: boolean;
}) {
  const router = useRouter();
  const [email, setEmail] = useState(payoutEmail);
  const [state, setState] = useState<PayoutMethodFormState>({ status: 'idle' });

  const saving = state.status === 'saving';

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState({ status: 'saving' });

    try {
      const response = await fetch('/api/partner/payout-method', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payout_email: email }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        error?: unknown;
        changed?: unknown;
        payout_email?: unknown;
      };

      if (!response.ok) {
        setState({
          status: 'error',
          message:
            typeof payload.error === 'string'
              ? payload.error
              : 'Could not save your payout email. Try again.',
        });
        return;
      }

      if (typeof payload.payout_email === 'string') setEmail(payload.payout_email);
      setState({
        status: 'saved',
        message:
          payload.changed === true
            ? 'Payout email saved. Verification is reset until the partner team reviews it.'
            : 'This is already your payout email.',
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
          <h2 className="text-lg font-semibold text-white">Payoneer payout email</h2>
<p
  className={`mt-1.5 text-[11px] font-medium ${
    payoutVerified ? 'text-emerald-300' : 'text-amber-300'
  }`}
>
  {payoutVerified ? 'Verified for payout' : 'Awaiting partner-team verification'}
</p>
          <p className="mt-1 max-w-lg text-xs leading-relaxed text-zinc-500">
            Use the email connected to your verified Payoneer account. A change resets
            verification until the partner team reviews the new destination.
          </p>
        </div>
      </div>

      <label htmlFor="payout-email" className="mt-6 block text-xs font-medium text-zinc-400">
        Email connected to Payoneer
      </label>
      <input
        id="payout-email"
        name="payout_email"
        type="email"
        inputMode="email"
        autoComplete="email"
        required
        maxLength={254}
        value={email}
        onChange={(event) => { setEmail(event.target.value); if (state.status !== 'idle') setState({ status: 'idle' }); }}
        disabled={saving}
        className="mt-2 w-full rounded-xl border border-white/[0.1] bg-black/30 px-4 py-3 text-sm text-zinc-100 outline-none transition-colors placeholder:text-zinc-600 focus:border-[#ff7a2e]/60 disabled:opacity-60"
        placeholder="you@example.com"
      />
      <p className="mt-2 text-[11px] leading-relaxed text-zinc-600">
        NextCall stores this email only. Bank details stay inside Payoneer. Never send card
        numbers or passwords.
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
          disabled={saving || email.trim().toLowerCase() === payoutEmail.trim().toLowerCase()}
          className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-black transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
          {saving ? 'Saving…' : 'Save payout email'}
        </button>
        <p className="text-[11px] text-zinc-600">Changes are written to the partner audit log.</p>
      </div>
    </form>
  );
}
