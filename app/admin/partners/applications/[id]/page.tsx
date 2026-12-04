import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/admin-auth';
import { getPartnerApplicationForAdmin } from '@/lib/partner/admin-applications';
import { applicationReferenceFor } from '@/lib/partner/ids';
import { maskPayoutEmail } from '@/lib/partner/review';
import { getPartnerByClerkUserId } from '@/lib/partner/store';
import type { PartnerApplicationDoc, PartnerDoc } from '@/lib/partner/types';
import PartnerReviewPanel from '../_components/PartnerReviewPanel';
import { PartnerPayoutMethodPanel } from '../_components/PartnerPayoutMethodPanel';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ id: string }> };

const badge: Record<PartnerApplicationDoc['status'], string> = {
  pending: 'bg-amber-500/10 border-amber-500/20 text-amber-300',
  approved: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300',
  rejected: 'bg-rose-500/10 border-rose-500/20 text-rose-300',
};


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

function Field({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="grid grid-cols-[140px_1fr] gap-3 py-2.5 border-b border-white/[0.04] last:border-b-0">
      <div className="text-[10px] uppercase tracking-wider text-neutral-500">{label}</div>
      <div className="text-xs text-neutral-300 break-words">{typeof value === 'string' && value ? value : '—'}</div>
    </div>
  );
}

export default async function AdminPartnerApplicationDetailPage({ params }: Params) {
  await requireAdmin();
  const { id } = await params;

  let application: PartnerApplicationDoc | null = null;
  let partner: PartnerDoc | null = null;
  let loadError = false;

  try {
    application = await getPartnerApplicationForAdmin(id);
    if (application?.status === 'approved') {
      partner = await getPartnerByClerkUserId(application.clerk_user_id);
    }
  } catch (error) {
    console.error('Admin partner application detail failed:', error);
    loadError = true;
  }

  if (!loadError && !application) notFound();

  if (loadError || !application) {
    return (
      <div className="max-w-3xl mx-auto space-y-4">
        <Link
          href="/admin/partners/applications"
          className="text-xs text-neutral-400 hover:text-white transition-colors"
        >
          ← Applications
        </Link>
        <div className="rounded-2xl border border-rose-500/20 bg-rose-500/[0.06] p-5">
          <h1 className="text-sm font-semibold text-rose-300">Application unavailable</h1>
          <p className="mt-2 text-xs leading-relaxed text-neutral-400">
            The database could not be reached. Nothing has been changed. Retry in a moment before
            making a review decision.
          </p>
        </div>
      </div>
    );
  }

  const reference = applicationReferenceFor(application.application_id);
  const partnerCode = partner?.code ?? undefined;

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/admin/partners/applications"
            className="text-xs text-neutral-400 hover:text-white transition-colors border border-white/10 rounded-lg px-3 py-1.5 shrink-0"
          >
            ← Applications
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold text-white">{application.business_name}</h1>
            <p className="mt-0.5 font-mono text-[10px] text-neutral-500">{reference}</p>
          </div>
        </div>
        <span
          className={`inline-flex w-fit rounded-full border px-3 py-1 text-[11px] font-medium ${badge[application.status]}`}
        >
          {application.status}
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.35fr_0.65fr]">
        <div className="space-y-4">
          <div className="bg-white/[0.02] border border-white/[0.06] rounded-2xl p-5">
            <p className="text-[10px] uppercase tracking-wider text-neutral-600 mb-2">
              Business and contact
            </p>
            <Field label="Business name" value={application.business_name} />
            <Field label="Program type" value={application.type} />
            <Field label="Contact email" value={application.email} />
            <Field label="Country" value={application.country} />
            <Field label="Website / social" value={application.website} />
            {application.social && <Field label="Another profile" value={application.social} />}
            <Field label="Submitted" value={formatDateTime(application.created_at)} />
          </div>

          <div className="bg-white/[0.02] border border-white/[0.06] rounded-2xl p-5">
            <p className="text-[10px] uppercase tracking-wider text-neutral-600 mb-2">
              Audience and promotion plan
            </p>
            <div className="space-y-4 pt-1">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-neutral-500 mb-1.5">
                  Audience
                </div>
                <p className="text-xs leading-relaxed text-neutral-300 whitespace-pre-wrap">
                  {application.audience}
                </p>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-neutral-500 mb-1.5">
                  Promotion plan
                </div>
                <p className="text-xs leading-relaxed text-neutral-300 whitespace-pre-wrap">
                  {application.promotion_plan}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white/[0.02] border border-white/[0.06] rounded-2xl p-5">
            <p className="text-[10px] uppercase tracking-wider text-neutral-600 mb-2">
              Payout and terms
            </p>
            <Field label="Payoneer email" value={application.payout_email} />
            <Field label="Tax form" value={application.tax_form_type} />
            <Field label="Terms version" value={application.terms_version} />
            <Field
              label="Terms accepted"
              value={formatDateTime(application.terms_accepted_at)}
            />
            <Field label="Tax form status" value="Form not collected yet (M15 reminder)" />
          </div>
        </div>

        <div className="space-y-4">
          <PartnerReviewPanel
            applicationId={application._id}
            status={application.status}
            partnerCode={partnerCode}
          />

          {partner && application.status === 'approved' ? (
            <Link
              href={`/admin/partners/${encodeURIComponent(partner.partner_id)}`}
              className="block rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.06] p-5 transition-colors hover:bg-emerald-500/[0.1]"
            >
              <p className="text-[10px] uppercase tracking-wider text-emerald-300/80">
                Approved partner
              </p>
              <p className="mt-1 text-sm font-semibold text-white">
                Open partner record →
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-emerald-100/60">
                View immutable commission snapshots, payout history, and the current
                payout destination state.
              </p>
            </Link>
          ) : null}

          {partner && application.status === 'approved' ? (
            <PartnerPayoutMethodPanel
              partnerId={partner.partner_id}
              payoutEmail={partner.payout_email}
              maskedDestination={
                partner.payout_destination_masked?.trim() || maskPayoutEmail(partner.payout_email)
              }
              verifiedAt={partner.payout_method_verified_at ?? null}
            />
          ) : null}

          <div className="bg-white/[0.02] border border-white/[0.06] rounded-2xl p-5">
            <p className="text-[10px] uppercase tracking-wider text-neutral-600 mb-2">
              Internal review
            </p>
            <Field label="Application id" value={application.application_id} />
            <Field label="Clerk user" value={application.clerk_user_id} />
            <Field label="Reviewed by" value={application.reviewed_by ?? 'Not reviewed'} />
            <Field label="Reviewed at" value={formatDateTime(application.reviewed_at)} />
            <Field label="Review notes" value={application.review_notes ?? '—'} />
            {application.status === 'rejected' && (
              <Field label="Rejection reason" value={application.rejected_reason ?? '—'} />
            )}
            {partnerCode && <Field label="Partner code" value={partnerCode} />}
          </div>
        </div>
      </div>
    </div>
  );
}
