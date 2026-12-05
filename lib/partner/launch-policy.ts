import { PARTNER_TERMS_STATUS, PARTNER_TERMS_VERSION } from './constants';
import type { PartnerFeatureFlags } from './types';

export type PartnerLaunchCheckStatus = 'ready' | 'attention' | 'blocked';

export type PartnerLaunchEnv = {
  astra_token: boolean;
  astra_id: boolean;
  astra_keyspace: boolean;
  cron_secret: boolean;
  resend_api_key: boolean;
  app_url: boolean;
  app_url_valid: boolean;
  support_email: boolean;
  demo_number: boolean;
};

export type PartnerLaunchMetrics = {
  pending_applications: number;
  approved_partners: number;
  pending_commissions: number;
  available_commissions: number;
  open_payouts: number;
  commissions_in_risk_review: number;
  failed_notifications: number;
  sent_unknown_notifications: number;
};

export type PartnerLaunchCheck = {
  id: string;
  label: string;
  status: PartnerLaunchCheckStatus;
  detail: string;
};

export type PartnerLaunchCheckInput = {
  env: PartnerLaunchEnv;
  metrics: PartnerLaunchMetrics | null;
  terms_status?: string;
};

function present(value: string | undefined): boolean {
  return Boolean(value?.trim());
}

function absoluteHttpUrl(value: string | undefined): boolean {
  if (!value?.trim()) return false;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function readPartnerLaunchEnv(
  env: Record<string, string | undefined> = process.env
): PartnerLaunchEnv {
  return {
    astra_token: present(env.ASTRA_DB_APPLICATION_TOKEN),
    astra_id: present(env.ASTRA_DB_ID),
    astra_keyspace: present(env.ASTRA_DB_KEYSPACE),
    cron_secret: present(env.CRON_SECRET),
    resend_api_key: present(env.RESEND_API_KEY),
    app_url: present(env.NEXT_PUBLIC_APP_URL),
    app_url_valid: absoluteHttpUrl(env.NEXT_PUBLIC_APP_URL),
    support_email: present(env.PARTNER_SUPPORT_EMAIL),
    demo_number: present(env.PARTNER_DEMO_NUMBER),
  };
}

function configChecks(env: PartnerLaunchEnv): PartnerLaunchCheck[] {
  const astraReady = env.astra_token && env.astra_id && env.astra_keyspace;
  return [
    {
      id: 'astra',
      label: 'Astra connection',
      status: astraReady ? 'ready' : 'blocked',
      detail: astraReady
        ? 'ASTRA_DB_ID, ASTRA_DB_APPLICATION_TOKEN, and ASTRA_DB_KEYSPACE are present.'
        : 'Set ASTRA_DB_ID, ASTRA_DB_APPLICATION_TOKEN, and ASTRA_DB_KEYSPACE before launch.',
    },
    {
      id: 'cron',
      label: 'Cron authentication',
      status: env.cron_secret ? 'ready' : 'blocked',
      detail: env.cron_secret
        ? 'CRON_SECRET is present; both partner cron routes reject calls without it.'
        : 'CRON_SECRET is missing. The notification and statement routes cannot be scheduled safely.',
    },
    {
      id: 'app_url',
      label: 'Public app URL',
      status: env.app_url_valid ? 'ready' : 'attention',
      detail: env.app_url_valid
        ? 'NEXT_PUBLIC_APP_URL is present and uses http or https.'
        : env.app_url
          ? 'NEXT_PUBLIC_APP_URL is not a valid absolute http(s) URL.'
          : 'NEXT_PUBLIC_APP_URL is unset. Links fall back to the production origin; set it for staging and previews.',
    },
    {
      id: 'resend',
      label: 'Email provider',
      status: env.resend_api_key ? 'ready' : 'attention',
      detail: env.resend_api_key
        ? 'RESEND_API_KEY is present. The default sender is NextCall Partners <updates@getnextcall.com>; override it with PARTNER_EMAIL_FROM if needed.'
        : 'RESEND_API_KEY is missing. Queueing still works, but delivery cannot start until it is configured.',
    },
  ];
}

function operationalChecks(metrics: PartnerLaunchMetrics | null): PartnerLaunchCheck[] {
  if (!metrics) {
    return [
      {
        id: 'live_metrics',
        label: 'Live operational data',
        status: 'blocked',
        detail: 'The partner collection could not be read. Fix the database connection before launch; no zeros are assumed.',
      },
    ];
  }

  const checks: PartnerLaunchCheck[] = [];
  if (metrics.failed_notifications > 0) {
    checks.push({
      id: 'failed_notifications',
      label: 'Failed partner notifications',
      status: 'attention',
      detail: metrics.failed_notifications + ' message' + (metrics.failed_notifications === 1 ? '' : 's') + ' failed after retries. Review the admin inbox; retry only rows marked failed.',
    });
  } else {
    checks.push({
      id: 'failed_notifications',
      label: 'Failed partner notifications',
      status: 'ready',
      detail: 'No failed partner notification is waiting for review.',
    });
  }

  if (metrics.sent_unknown_notifications > 0) {
    checks.push({
      id: 'sent_unknown_notifications',
      label: 'Unknown delivery outcomes',
      status: 'attention',
      detail: metrics.sent_unknown_notifications + ' message' + (metrics.sent_unknown_notifications === 1 ? '' : 's') + ' has an unknown provider outcome. Do not bulk retry; inspect the provider log and record the decision.',
    });
  }

  if (metrics.commissions_in_risk_review > 0) {
    checks.push({
      id: 'commission_risk',
      label: 'Commission risk review',
      status: 'attention',
      detail: metrics.commissions_in_risk_review + ' commission' + (metrics.commissions_in_risk_review === 1 ? '' : 's') + ' is in manual review. Resolve the review before treating the payable balance as final.',
    });
  }

  return checks;
}

export function buildPartnerLaunchChecks(input: PartnerLaunchCheckInput): PartnerLaunchCheck[] {
  const termsStatus = input.terms_status ?? PARTNER_TERMS_STATUS;
  const checks: PartnerLaunchCheck[] = [
    ...configChecks(input.env),
    {
      id: 'terms',
      label: 'Partner Terms ' + PARTNER_TERMS_VERSION,
      status: termsStatus === 'approved' ? 'ready' : 'blocked',
      detail:
        termsStatus === 'approved'
          ? 'The terms version is approved for production.'
          : 'The terms status is ' + termsStatus + '. Production launch requires written legal approval and an approved terms version.',
    },
    ...operationalChecks(input.metrics),
    {
      id: 'demo_number',
      label: 'Partner demo line',
      status: input.env.demo_number ? 'ready' : 'attention',
      detail: input.env.demo_number
        ? 'PARTNER_DEMO_NUMBER is present; the asset page renders a monitored demo link.'
        : 'PARTNER_DEMO_NUMBER is unset. Partners see an honest “not published” message; do not invent a number.',
    },
  ];

  return checks;
}

export function launchCheckSummary(checks: PartnerLaunchCheck[]): {
  ready: number;
  attention: number;
  blocked: number;
} {
  return checks.reduce(
    (summary, check) => {
      summary[check.status] += 1;
      return summary;
    },
    { ready: 0, attention: 0, blocked: 0 }
  );
}

export type PartnerLaunchFlagView = {
  name: string;
  enabled: boolean;
  detail: string;
};

export function partnerLaunchFlagViews(flags: PartnerFeatureFlags): PartnerLaunchFlagView[] {
  return [
    {
      name: 'PARTNER_PROGRAM_ENABLED',
      enabled: flags.program_enabled,
      detail: 'Public program, applications, referral redirect, and partner dashboard.',
    },
    {
      name: 'PARTNER_PAYOUTS_ENABLED',
      enabled: flags.payouts_enabled,
      detail: 'Partner payout requests and admin payout actions.',
    },
    {
      name: 'PARTNER_EMAILS_ENABLED',
      enabled: flags.emails_enabled,
      detail: 'Delivery from the durable notification outbox.',
    },
  ];
}
