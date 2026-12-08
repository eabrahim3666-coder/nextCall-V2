import { notFound, redirect } from 'next/navigation';
import { auth } from '@clerk/nextjs/server';

import { isPartnerStatementPeriod } from '@/lib/partner/earnings';
import { getPartnerEarnings } from '@/lib/partner/earnings-store';
import { isPartnerProgramEnabled } from '@/lib/partner/flags';
import { partnerCanEarnCommissions } from '@/lib/partner/risk';
import { getPartnerByClerkUserId } from '@/lib/partner/store';
import type { PartnerDoc } from '@/lib/partner/types';
import { PartnerStatement } from '../../_components/PartnerStatement';

export const dynamic = 'force-dynamic';

export default async function PartnerStatementPage({
  params,
}: {
  params: Promise<{ period: string }>;
}) {
  const { userId } = await auth();
  if (!userId) {
    redirect(`/sign-in?redirect_url=${encodeURIComponent('/partner/earnings')}`);
  }
  if (!isPartnerProgramEnabled()) redirect('/partner/earnings');

  const { period } = await params;
  if (!isPartnerStatementPeriod(period)) notFound();

  let partner: PartnerDoc | null = null;
  try {
    partner = await getPartnerByClerkUserId(userId);
  } catch (error) {
    console.error('Partner statement partner lookup failed:', error);
    throw error;
  }
  // History stays readable after leaving the program.
  if (!partner || !partnerCanEarnCommissions(partner)) redirect('/partner/earnings');

  let data;
  try {
    data = await getPartnerEarnings(partner);
  } catch (error) {
    console.error('Partner statement load failed:', error);
    throw error;
  }

  const statement = data.statements.find((item) => item.period === period);
  if (!statement) notFound();

  return (
    <div className="mx-auto max-w-5xl">
      <PartnerStatement
        partner={partner}
        statement={statement}
        rows={data.rows.filter((row) => row.period === period)}
      />
    </div>
  );
}
