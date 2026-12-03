'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

type ReviewAction = 'approve' | 'reject';

type ReviewResponse = {
  ok?: boolean;
  error?: string;
  application?: { status?: string };
  partner?: { code?: string };
};

export default function PartnerReviewPanel({
  applicationId,
  status,
  partnerCode,
}: {
  applicationId: string;
  status: 'pending' | 'approved' | 'rejected';
  partnerCode?: string;
}) {
  const router = useRouter();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<ReviewAction | null>(null);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  async function submit(action: ReviewAction) {
    if (busy) return;
    const note = reason.trim();
    if (note.length < 5) {
      setResult({ ok: false, message: 'Add a review note of at least 5 characters.' });
      return;
    }
    const prompt =
      action === 'approve'
        ? 'Approve this application and create the partner record?'
        : 'Reject this application? This decision is recorded in the audit log.';
    if (!window.confirm(prompt)) return;

    setBusy(action);
    setResult(null);
    try {
      const response = await fetch(
        `/api/admin/partners/applications/${encodeURIComponent(applicationId)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, reason: note }),
        }
      );
      const data = (await response.json().catch(() => ({}))) as ReviewResponse;
      if (response.ok && data.ok) {
        setResult({
          ok: true,
          message:
            action === 'approve'
              ? `Approved. Partner code ${data.partner?.code ?? partnerCode ?? ''} is ready.`
              : 'Rejected. The decision was recorded in the audit log.',
        });
        setReason('');
        router.refresh();
      } else {
        setResult({ ok: false, message: data.error || 'The review could not be saved.' });
      }
    } catch {
      setResult({ ok: false, message: 'Network error. Nothing was changed; try again.' });
    } finally {
      setBusy(null);
    }
  }

  if (status !== 'pending') {
    return (
      <div className="bg-white/[0.02] border border-white/[0.06] rounded-2xl p-5 space-y-3">
        <div className="text-xs font-semibold text-neutral-300">Review decision</div>
        {status === 'approved' ? (
          <>
            <p className="text-xs leading-relaxed text-emerald-300">
              This application is approved. A partner record and referral code were created.
            </p>
            {partnerCode && (
              <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2">
                <div className="text-[10px] uppercase tracking-wider text-emerald-200/60">
                  Partner code
                </div>
                <div className="mt-1 font-mono text-sm font-semibold text-emerald-200">
                  {partnerCode}
                </div>
              </div>
            )}
          </>
        ) : (
          <p className="text-xs leading-relaxed text-rose-300">
            This application was rejected. The reason is stored on the application and in the
            audit log. Re-application is handled by the partner team.
          </p>
        )}
      </div>
    );
  }

  const canSubmit = reason.trim().length >= 5 && !busy;

  return (
    <div className="bg-white/[0.02] border border-white/[0.06] rounded-2xl p-5 space-y-4">
      <div>
        <div className="text-xs font-semibold text-neutral-300">Admin decision</div>
        <p className="mt-1 text-[11px] leading-relaxed text-neutral-500">
          Write the reason for your decision. It is stored with the reviewer id and timestamp in
          the append-only audit log. Approval creates a partner record; rejection creates none.
        </p>
      </div>

      <textarea
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        rows={4}
        maxLength={1000}
        placeholder="e.g. Verified the site and audience; promotion plan is specific and compliant."
        className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-2.5 text-xs text-neutral-300 focus:outline-none focus:border-indigo-500/50 placeholder:text-neutral-600 resize-y"
      />
      <div className="flex items-center justify-between gap-3 text-[10px] text-neutral-600">
        <span>Minimum 5 characters. No customer or bank credentials.</span>
        <span>{reason.trim().length}/1000</span>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <button
          type="button"
          onClick={() => submit('approve')}
          disabled={!canSubmit}
          className="bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 text-emerald-300 text-xs font-medium rounded-lg px-4 py-2.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {busy === 'approve' ? 'Approving…' : 'Approve and create partner' }
        </button>
        <button
          type="button"
          onClick={() => submit('reject')}
          disabled={!canSubmit}
          className="bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-rose-300 text-xs font-medium rounded-lg px-4 py-2.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {busy === 'reject' ? 'Rejecting…' : 'Reject application'}
        </button>
      </div>

      {result && (
        <div
          className={`text-[11px] rounded-lg px-3 py-2 border ${
            result.ok
              ? 'text-emerald-300 border-emerald-500/20 bg-emerald-500/5'
              : 'text-rose-300 border-rose-500/20 bg-rose-500/5'
          }`}
        >
          {result.message}
        </div>
      )}
    </div>
  );
}
