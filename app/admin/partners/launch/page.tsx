import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CircleDashed,
  Settings2,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { requireAdmin } from '@/lib/admin-auth';
import {
  PARTNER_HOLD_DAYS,
  PARTNER_TERMS_STATUS,
  PARTNER_TERMS_VERSION,
} from '@/lib/partner/constants';
import { readPartnerFeatureFlags } from '@/lib/partner/flags';
import {
  buildPartnerLaunchChecks,
  launchCheckSummary,
  partnerLaunchFlagViews,
  readPartnerLaunchEnv,
  type PartnerLaunchCheckStatus,
  type PartnerLaunchMetrics,
} from '@/lib/partner/launch-policy';
import { readPartnerLaunchMetrics } from '@/lib/partner/launch-store';

export const dynamic = 'force-dynamic';

const CHECK_BADGE: Record<PartnerLaunchCheckStatus, string> = {
  ready: 'border-emerald-400/20 bg-emerald-400/[0.06] text-emerald-200',
  attention: 'border-amber-400/20 bg-amber-400/[0.06] text-amber-100',
  blocked: 'border-rose-400/20 bg-rose-400/[0.06] text-rose-200',
};

const CHECK_LABEL: Record<PartnerLaunchCheckStatus, string> = {
  ready: 'Ready',
  attention: 'Attention',
  blocked: 'Blocked',
};

const MANUAL_GATES = [
  {
    title: 'Partner Terms v1 approved',
    detail:
      'Written legal approval for the final terms, disclosure language, and independent-contractor tax language.',
  },
  {
    title: 'Payout rail proven',
    detail:
      'Paddle destination reaches the Payoneer account, Bangladesh payout eligibility is confirmed, and a $1 test payout has evidence.',
  },
  {
    title: 'Three friendly partners',
    detail:
      'Three real referrals complete application, approval, referral click, signup, checkout, commission, and payout review without manual repair.',
  },
  {
    title: 'Support and marketing ready',
    detail:
      'A monitored demo line, real product screenshots, support ownership, and an incident contact are published.',
  },
  {
    title: 'Scheduler approved',
    detail:
      'Cron for notifications, statements, and commission release is configured only after go/no-go, with an owner and alert.',
  },
] as const;

const LAUNCH_ORDER = [
  'Freeze the release commit and confirm no partner kill switch is set to false in production.',
  'Apply the Astra allow-list migration with a dry run, then confirm the collection is reachable.',
  'Record legal and payout sign-off in the launch log. Do not mark a gate complete from a code comment.',
  'Run the read-only smoke script against the deployed origin.',
  'Confirm PARTNER_PROGRAM_ENABLED is on and complete the three friendly-partner referrals.',
  'Confirm PARTNER_EMAILS_ENABLED is on and verify one internal message and one real partner message.',
  'Confirm PARTNER_PAYOUTS_ENABLED is on only after the payout rail evidence is recorded. Keep the monthly schedule manual.',
  'Watch failed notifications, unknown sends, risk reviews, and open payouts for 24 hours. Record the result.',
] as const;

function CheckIcon({ status }: { status: PartnerLaunchCheckStatus }) {
  if (status === 'blocked') return <AlertCircle className="size-4 shrink-0 text-rose-400" aria-hidden />;
  if (status === 'attention') return <AlertTriangle className="size-4 shrink-0 text-amber-300" aria-hidden />;
  return <Check className="size-4 shrink-0 text-emerald-300" aria-hidden />;
}

function MetricCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
      <p className="text-[10px] uppercase tracking-[0.14em] text-neutral-600">{label}</p>
      <p className="mt-2 text-2xl font-bold tabular-nums text-white">{value}</p>
      <p className="mt-1 text-[10px] leading-relaxed text-zinc-500">{hint}</p>
    </div>
  );
}

export default async function AdminPartnerLaunchPage() {
  const adminId = await requireAdmin();
  if (!adminId) redirect('/');

  const flags = readPartnerFeatureFlags();
  const env = readPartnerLaunchEnv();
  let metrics: PartnerLaunchMetrics | null = null;
  let metricsFailed = false;
  try {
    metrics = await readPartnerLaunchMetrics();
  } catch (error) {
    console.error('Admin partner launch metrics failed:', error);
    metricsFailed = true;
  }

  const checks = buildPartnerLaunchChecks({
    env,
    metrics,
    terms_status: PARTNER_TERMS_STATUS,
  });
  const summary = launchCheckSummary(checks);
  const flagViews = partnerLaunchFlagViews(flags);
  const blocked = summary.blocked > 0;
  const attention = summary.attention > 0;
  const metricValue = (value: number | undefined) => (metrics ? String(value ?? 0) : '—');

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-indigo-300">
            <ShieldCheck className="size-3.5" aria-hidden />
            Read-only launch console
          </div>
          <h1 className="mt-2 text-xl font-bold text-white">Partner program readiness</h1>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-neutral-500">
            Automated configuration and live operational checks. This page never changes a
            feature flag, sends an email, or moves money.
          </p>
        </div>
        <Link
          href="/admin/partners/settings"
          className="w-fit rounded-lg border border-white/10 px-3 py-1.5 text-xs text-neutral-400 transition-colors hover:text-white"
        >
          Program settings →
        </Link>
      </div>

      <section
        className={`rounded-2xl border p-5 ${
          blocked
            ? 'border-rose-400/20 bg-rose-400/[0.06]'
            : attention
              ? 'border-amber-400/20 bg-amber-400/[0.06]'
              : 'border-emerald-400/20 bg-emerald-400/[0.06]'
        }`}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              {blocked ? (
                <AlertCircle className="size-4 text-rose-300" aria-hidden />
              ) : attention ? (
                <AlertTriangle className="size-4 text-amber-300" aria-hidden />
              ) : (
                <Check className="size-4 text-emerald-300" aria-hidden />
              )}
              {blocked
                ? 'Automated checks are blocking launch'
                : attention
                  ? 'Automated checks need review'
                  : 'Automated checks are clear'}
            </h2>
            <p className="mt-2 max-w-2xl text-xs leading-relaxed text-neutral-300">
              {blocked
                ? 'Resolve every blocked item below, then complete the external gates. Environment kill switches can pause the program if an incident requires it.'
                : attention
                  ? 'The core checks are clear, but the external gates and attention items below still require a human decision.'
                  : 'The automated configuration and counters are clear. External gates below still require sign-off before enabling traffic.'}
            </p>
          </div>
          <div className="flex gap-2 text-center">
            {(['ready', 'attention', 'blocked'] as const).map((status) => (
              <div key={status} className={`min-w-[64px] rounded-xl border px-3 py-2 ${CHECK_BADGE[status]}`}>
                <div className="text-lg font-bold tabular-nums">{summary[status]}</div>
                <div className="text-[9px] uppercase tracking-wide">{CHECK_LABEL[status]}</div>
              </div>
            ))}
          </div>
        </div>
        {metricsFailed ? (
          <p className="mt-3 text-[11px] text-rose-200">
            Live counters could not be read. Fix the database connection before trusting this view.
          </p>
        ) : null}
      </section>

      <section className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
        <div className="flex items-center gap-2.5">
          <Settings2 className="size-4 text-indigo-300" aria-hidden />
          <h2 className="text-sm font-semibold text-white">Kill switches</h2>
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-neutral-500">
          Flags are environment values. Changes require a deploy or runtime configuration
          update; this page cannot toggle them.
        </p>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {flagViews.map((view) => (
            <div
              key={view.name}
              className="rounded-xl border border-white/[0.06] bg-black/10 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <code className="break-all text-[10px] text-neutral-400">{view.name}</code>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide ${
                    view.enabled
                      ? 'border-emerald-400/20 bg-emerald-400/[0.08] text-emerald-200'
                      : 'border-white/10 bg-white/[0.03] text-neutral-500'
                  }`}
                >
                  {view.enabled ? 'ON' : 'OFF'}
                </span>
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-zinc-500">{view.detail}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
        <h2 className="text-sm font-semibold text-white">Automated checks</h2>
        <p className="mt-1 text-[11px] leading-relaxed text-neutral-500">
          Terms version {PARTNER_TERMS_VERSION} is currently {PARTNER_TERMS_STATUS}. The
          terms gate requires the approved final status.
        </p>
        <ul className="mt-4 divide-y divide-white/[0.05]">
          {checks.map((check) => (
            <li key={check.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
              <CheckIcon status={check.status} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-medium text-white">{check.label}</p>
                  <span
                    className={`rounded-full border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide ${CHECK_BADGE[check.status]}`}
                  >
                    {CHECK_LABEL[check.status]}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-neutral-400">{check.detail}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-white">Live operational snapshot</h2>
            <p className="mt-1 text-[11px] text-neutral-500">
              Counts only. No partner, customer, or payment details are selected.
            </p>
          </div>
          <span className="text-[10px] uppercase tracking-wide text-neutral-600">Read-only</span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <MetricCard label="Pending applications" value={metricValue(metrics?.pending_applications)} hint="Awaiting manual review." />
          <MetricCard label="Approved partners" value={metricValue(metrics?.approved_partners)} hint="Active partner records." />
          <MetricCard label="Pending commissions" value={metricValue(metrics?.pending_commissions)} hint={`Inside the ${PARTNER_HOLD_DAYS}-day hold.`} />
          <MetricCard label="Available commissions" value={metricValue(metrics?.available_commissions)} hint="Eligible but not reserved." />
          <MetricCard label="Open payouts" value={metricValue(metrics?.open_payouts)} hint="Requested, approved, or processing." />
          <MetricCard label="Commission risk reviews" value={metricValue(metrics?.commissions_in_risk_review)} hint="Manual fraud decision outstanding." />
          <MetricCard label="Failed notifications" value={metricValue(metrics?.failed_notifications)} hint="Retry only rows marked failed." />
          <MetricCard label="Unknown sends" value={metricValue(metrics?.sent_unknown_notifications)} hint="Never bulk retry; inspect the provider." />
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
          <div className="flex items-center gap-2.5">
            <Users className="size-4 text-indigo-300" aria-hidden />
            <h2 className="text-sm font-semibold text-white">Manual gates</h2>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-neutral-500">
            These are deliberately not inferred from environment variables. Record evidence
            in the launch log and get a second reviewer.
          </p>
          <ul className="mt-4 space-y-3">
            {MANUAL_GATES.map((gate) => (
              <li key={gate.title} className="rounded-xl border border-white/[0.06] bg-black/10 p-3">
                <div className="flex items-start gap-2">
                  <CircleDashed className="mt-0.5 size-3.5 shrink-0 text-amber-300" aria-hidden />
                  <div>
                    <p className="text-xs font-medium text-white">{gate.title}</p>
                    <p className="mt-1 text-[10px] leading-relaxed text-zinc-500">{gate.detail}</p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
          <div className="flex items-center gap-2.5">
            <Wallet className="size-4 text-indigo-300" aria-hidden />
            <h2 className="text-sm font-semibold text-white">Launch order</h2>
          </div>
          <ol className="mt-4 space-y-3">
            {LAUNCH_ORDER.map((step, index) => (
              <li key={step} className="flex gap-3">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full border border-indigo-400/20 bg-indigo-400/[0.08] text-[10px] font-semibold text-indigo-200">
                  {index + 1}
                </span>
                <p className="text-[11px] leading-relaxed text-neutral-400">{step}</p>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <section className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.05] p-5">
        <h2 className="text-sm font-semibold text-amber-100">Rollback order</h2>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-[11px] leading-relaxed text-amber-100/80">
          <li>Turn off <code className="text-amber-100">PARTNER_PAYOUTS_ENABLED</code> and <code className="text-amber-100">PARTNER_EMAILS_ENABLED</code> first, then <code className="text-amber-100">PARTNER_PROGRAM_ENABLED</code>.</li>
          <li>Pause the notification, statement, and commission-release schedules.</li>
          <li>Redeploy the last reviewed commit. Do not delete the collection or audit rows.</li>
          <li>Preserve queued and unknown-outcome notifications for investigation; do not bulk retry them.</li>
          <li>Record the incident, affected interval, and reconciliation result in the launch log.</li>
        </ol>
      </section>

      <p className="text-[10px] leading-relaxed text-neutral-600">
        Automated checks cover configuration and counters only. Legal approval, payout
        evidence, friendly-partner results, support ownership, and scheduler changes remain
        human gates. See <span className="text-neutral-400">docs/partner/M17-QA-LAUNCH.md</span>
        in the repository.
      </p>
    </div>
  );
}
