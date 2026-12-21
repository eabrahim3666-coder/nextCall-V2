import Link from 'next/link';
import { Clock3, Percent, Settings2, ShieldCheck, Wallet } from 'lucide-react';
import { requireAdmin } from '@/lib/admin-auth';
import { PARTNER_MIN_PAYOUT_CENTS } from '@/lib/partner/constants';
import {
  formatAdminMinPayoutInput,
  formatAdminRatePercent,
} from '@/lib/partner/admin-ops';
import { readPartnerFeatureFlags } from '@/lib/partner/flags';
import { formatCents } from '@/lib/partner/money';
import { getPartnerSettings } from '@/lib/partner/store';
import type { PartnerSettingsDoc } from '@/lib/partner/types';
import { PartnerSettingsForm } from './_components/PartnerSettingsForm';

export const dynamic = 'force-dynamic';

const MINIMUM_PAYOUT_LABEL = formatCents(PARTNER_MIN_PAYOUT_CENTS);
const MINIMUM_PAYOUT_FLOOR_LABEL = formatCents(PARTNER_MIN_PAYOUT_CENTS).replace('.00', '');

function formatDateTime(value: string | undefined): string {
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

function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
      <p className="text-[10px] uppercase tracking-[0.14em] text-neutral-600">{label}</p>
      <p className="mt-2 text-xl font-bold text-white">{value}</p>
      <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">{hint}</p>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[150px_1fr] gap-3 py-2.5 border-b border-white/[0.04] last:border-b-0">
      <div className="text-[10px] uppercase tracking-wider text-neutral-500">{label}</div>
      <div className="text-xs text-neutral-300 break-words">{value || '—'}</div>
    </div>
  );
}

export default async function AdminPartnerSettingsPage() {
  await requireAdmin();

  let settings: PartnerSettingsDoc | null = null;
  let loadError = false;
  try {
    settings = await getPartnerSettings();
  } catch (error) {
    console.error('Admin partner settings load failed:', error);
    loadError = true;
  }

  if (loadError || !settings) {
    return (
      <div className="max-w-3xl mx-auto space-y-4">
        <Link href="/admin/partners" className="text-xs text-neutral-400 hover:text-white transition-colors">
          ← Partners
        </Link>
        <div className="rounded-2xl border border-rose-500/20 bg-rose-500/[0.06] p-6">
          <h1 className="text-lg font-bold text-white">Settings unavailable</h1>
          <p className="mt-2 text-xs leading-relaxed text-neutral-400">
            Program defaults could not be loaded. Check the database connection and
            retry before editing. No settings were changed.
          </p>
        </div>
      </div>
    );
  }

  const flags = readPartnerFeatureFlags();
  const baseRatePercent = formatAdminRatePercent(settings.base_rate_bps);
  const minimumCents = settings.min_payout_cents;
  const minimumAmount = formatAdminMinPayoutInput(minimumCents);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Program settings</h1>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-neutral-500">
            Configure the defaults copied onto future approved partners. Existing
            approved partners keep their immutable rate, minimum, hold, and policy snapshot.
          </p>
        </div>
        <Link
          href="/admin/partners"
          className="w-fit text-xs text-neutral-400 hover:text-white transition-colors border border-white/10 rounded-lg px-3 py-1.5"
        >
          ← Partners
        </Link>
      </div>

      <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
        <div className="flex items-center gap-2.5">
          <Settings2 className="size-4 text-indigo-300" aria-hidden />
          <h2 className="text-sm font-semibold text-white">Environment gates</h2>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <p className={`rounded-xl border px-3 py-2.5 text-[11px] leading-relaxed ${
            flags.program_enabled
              ? 'border-emerald-400/20 bg-emerald-400/[0.06] text-emerald-200'
              : 'border-amber-400/20 bg-amber-400/[0.06] text-amber-100'
          }`}>
            <span className="font-semibold">PARTNER_PROGRAM_ENABLED</span> is{' '}
            {flags.program_enabled ? 'on' : 'off'}. This settings page remains available
            for preparation, but public applications and referral access stay closed while off.
          </p>
          <p className={`rounded-xl border px-3 py-2.5 text-[11px] leading-relaxed ${
            flags.payouts_enabled
              ? 'border-emerald-400/20 bg-emerald-400/[0.06] text-emerald-200'
              : 'border-amber-400/20 bg-amber-400/[0.06] text-amber-100'
          }`}>
            <span className="font-semibold">PARTNER_PAYOUTS_ENABLED</span> is{' '}
            {flags.payouts_enabled ? 'on' : 'off'}. Partners cannot request payouts while off.
            These kill switches are environment flags, not editable settings.
          </p>
          <p className={`rounded-xl border px-3 py-2.5 text-[11px] leading-relaxed ${
            flags.emails_enabled
              ? 'border-emerald-400/20 bg-emerald-400/[0.06] text-emerald-200'
              : 'border-amber-400/20 bg-amber-400/[0.06] text-amber-100'
          }`}>
            <span className="font-semibold">PARTNER_EMAILS_ENABLED</span> is{' '}
            {flags.emails_enabled ? 'on' : 'off'}. Messages may still be queued, but the
            sender will not deliver them until this flag is on. Delivery also requires the
            partner program flag and a configured Resend key.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Base rate"
          value={`${baseRatePercent}%`}
          hint="Copied onto new partners at approval."
        />
        <StatCard
          label="Minimum payout"
          value={formatCents(minimumCents, settings.default_currency)}
          hint={`${MINIMUM_PAYOUT_LABEL} policy floor; future partners only.`}
        />
        <StatCard
          label="Attribution"
          value={`${settings.attribution_window_days} days`}
          hint="First-touch model. Compile-time policy in V1."
        />
        <StatCard
          label="Commission hold"
          value={`${settings.hold_days} days`}
          hint="Compile-time policy in V1; frozen per partner."
        />
      </div>

      <PartnerSettingsForm
        baseRatePercent={baseRatePercent}
        minPayoutAmount={minimumAmount}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-3xl border border-white/[0.07] bg-white/[0.02] p-6">
          <div className="flex items-center gap-2.5">
            <Clock3 className="size-4 text-zinc-500" aria-hidden />
            <h2 className="text-sm font-semibold text-white">Current policy snapshot</h2>
          </div>
          <div className="mt-4">
            <Field label="Attribution model" value={settings.attribution_model} />
            <Field label="Attribution window" value={`${settings.attribution_window_days} days`} />
            <Field label="Hold days" value={`${settings.hold_days} days`} />
            <Field label="Payout cadence" value={settings.payout_cadence} />
            <Field label="Payout provider" value={settings.payout_provider} />
            <Field label="Commission policy" value={settings.commission_policy_version} />
            <Field label="Terms version" value={settings.terms_version} />
            <Field label="Default currency" value={settings.default_currency} />
            <Field label="Last updated" value={formatDateTime(settings.updated_at)} />
            <Field label="Updated by" value={settings.updated_by ?? ''} />
          </div>
        </section>

        <section className="rounded-3xl border border-white/[0.07] bg-white/[0.02] p-6">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="size-4 text-emerald-300/80" aria-hidden />
            <h2 className="text-sm font-semibold text-white">Change safety</h2>
          </div>
          <ul className="mt-4 space-y-3 text-xs leading-relaxed text-zinc-400">
            <li className="flex gap-2">
              <Percent className="mt-0.5 size-3.5 shrink-0 text-zinc-600" aria-hidden />
              Existing partner snapshots are never rewritten. A rate change here applies
              only when a pending application is approved later.
            </li>
            <li className="flex gap-2">
              <Wallet className="mt-0.5 size-3.5 shrink-0 text-zinc-600" aria-hidden />
              The minimum payout cannot be saved below the non-negotiable {MINIMUM_PAYOUT_FLOOR_LABEL} floor.
            </li>
            <li className="flex gap-2">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-zinc-600" aria-hidden />
              Every real change requires a written reason and appends before/after values
              to the partner audit log. If the audit write fails after saving, verify the
              values before retrying; do not save again blindly.
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
}