import { describe, expect, it } from 'vitest';

import {
  buildPartnerLaunchChecks,
  launchCheckSummary,
  partnerLaunchFlagViews,
  readPartnerLaunchEnv,
  type PartnerLaunchEnv,
  type PartnerLaunchMetrics,
} from '../lib/partner/launch-policy';

const ENV: PartnerLaunchEnv = {
  astra_token: true,
  astra_id: true,
  astra_keyspace: true,
  cron_secret: true,
  resend_api_key: true,
  app_url: true,
  app_url_valid: true,
  support_email: false,
  demo_number: true,
};

const METRICS: PartnerLaunchMetrics = {
  pending_applications: 0,
  approved_partners: 0,
  pending_commissions: 0,
  available_commissions: 0,
  open_payouts: 0,
  commissions_in_risk_review: 0,
  failed_notifications: 0,
  sent_unknown_notifications: 0,
};

function checkStatuses(input: Parameters<typeof buildPartnerLaunchChecks>[0]) {
  return Object.fromEntries(
    buildPartnerLaunchChecks(input).map((check) => [check.id, check.status])
  );
}

describe('partner launch policy', () => {
  it('reports ready when configuration, terms, and live counters are clear', () => {
    const checks = buildPartnerLaunchChecks({
      env: ENV,
      metrics: METRICS,
      terms_status: 'approved',
    });
    expect(checks.every((check) => check.status === 'ready')).toBe(true);
    expect(launchCheckSummary(checks)).toEqual({ ready: checks.length, attention: 0, blocked: 0 });
  });

  it('blocks launch when an Astra setting is missing', () => {
    const statuses = checkStatuses({
      env: { ...ENV, astra_token: false },
      metrics: METRICS,
      terms_status: 'approved',
    });
    expect(statuses.astra).toBe('blocked');
    expect(statuses.live_metrics).toBeUndefined();
  });

  it('blocks launch when cron authentication is missing', () => {
    const statuses = checkStatuses({
      env: { ...ENV, cron_secret: false },
      metrics: METRICS,
      terms_status: 'approved',
    });
    expect(statuses.cron).toBe('blocked');
  });

  it('flags an invalid public URL and missing email provider', () => {
    const statuses = checkStatuses({
      env: { ...ENV, app_url_valid: false, resend_api_key: false },
      metrics: METRICS,
      terms_status: 'approved',
    });
    expect(statuses.app_url).toBe('attention');
    expect(statuses.resend).toBe('attention');
  });

  it('blocks draft terms from production launch', () => {
    const statuses = checkStatuses({ env: ENV, metrics: METRICS, terms_status: 'draft' });
    expect(statuses.terms).toBe('blocked');
  });

  it('fails closed when live metrics cannot be read', () => {
    const checks = buildPartnerLaunchChecks({
      env: ENV,
      metrics: null,
      terms_status: 'approved',
    });
    expect(checks.find((check) => check.id === 'live_metrics')?.status).toBe('blocked');
    expect(checks.some((check) => check.id === 'failed_notifications')).toBe(false);
  });

  it('raises attention for failed, unknown, and risk-reviewed records', () => {
    const checks = buildPartnerLaunchChecks({
      env: { ...ENV, demo_number: false },
      metrics: {
        ...METRICS,
        failed_notifications: 2,
        sent_unknown_notifications: 1,
        commissions_in_risk_review: 3,
      },
      terms_status: 'approved',
    });
    const byId = Object.fromEntries(checks.map((check) => [check.id, check]));
    expect(byId.failed_notifications?.status).toBe('attention');
    expect(byId.failed_notifications?.detail).toContain('2 messages');
    expect(byId.sent_unknown_notifications?.status).toBe('attention');
    expect(byId.commission_risk?.status).toBe('attention');
    expect(byId.demo_number?.status).toBe('attention');
  });

  it('never carries environment values into the boolean launch view', () => {
    const env = readPartnerLaunchEnv({
      ASTRA_DB_APPLICATION_TOKEN: 'secret-token',
      ASTRA_DB_ID: 'db-id',
      ASTRA_DB_KEYSPACE: 'ks',
      CRON_SECRET: 'cron-secret',
      RESEND_API_KEY: 'resend-secret',
      NEXT_PUBLIC_APP_URL: 'https://example.com',
      PARTNER_DEMO_NUMBER: '+15550100000',
    });
    expect(env.astra_token).toBe(true);
    expect(env.demo_number).toBe(true);
    expect(env.app_url_valid).toBe(true);
    expect(Object.values(env).every((value) => typeof value === 'boolean')).toBe(true);
  });

  it('exposes all three kill switches as explicit views', () => {
    const views = partnerLaunchFlagViews({
      program_enabled: false,
      payouts_enabled: false,
      emails_enabled: false,
      manual_adjustment_reason_required: true,
    });
    expect(views.map((view) => view.name)).toEqual([
      'PARTNER_PROGRAM_ENABLED',
      'PARTNER_PAYOUTS_ENABLED',
      'PARTNER_EMAILS_ENABLED',
    ]);
    expect(views.every((view) => view.enabled === false)).toBe(true);
  });
});
