'use client';

import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';

type CopyState = 'idle' | 'copied' | 'failed';

export function CopyPartnerCode({
  code,
  value,
  label = 'Copy code',
}: {
  code: string;
  value?: string;
  label?: string;
}) {
  const [state, setState] = useState<CopyState>('idle');
  const clipboardValue = value ?? code;

  useEffect(() => {
    if (state === 'idle') return;
    const timer = window.setTimeout(() => setState('idle'), 2500);
    return () => window.clearTimeout(timer);
  }, [state]);

  async function copyCode() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(clipboardValue);
      setState('copied');
    } catch {
      setState('failed');
    }
  }

  const idleLabel = label;
  const displayLabel =
    state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : idleLabel;

  return (
    <button
      type="button"
      onClick={copyCode}
      className="inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.04] px-4 py-2.5 text-sm font-medium text-zinc-200 transition-colors hover:border-white/25 hover:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
      aria-label={`${displayLabel}: ${clipboardValue}`}
    >
      {state === 'copied' ? (
        <Check className="size-4 text-emerald-300" aria-hidden />
      ) : (
        <Copy className="size-4" aria-hidden />
      )}
      <span aria-live="polite">{displayLabel}</span>
    </button>
  );
}
