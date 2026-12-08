import 'server-only';

import { withRetry } from '@/lib/astra';
import {
  PARTNER_AUDIT_ACTIONS,
  PARTNER_ENTITIES,
  type PartnerAuditAction,
} from './constants';
import { normalizeAdminSearch } from './admin-ops';
import { getPartnerCollection } from './store';
import type { PartnerAuditLogDoc } from './types';

export const ADMIN_AUDIT_LIMIT = 500;

export const ADMIN_AUDIT_ACTION_LABELS: Record<PartnerAuditAction, string> = {
  'application.approve': 'Application approved',
  'application.reject': 'Application rejected',
  'attribution.override': 'Attribution overridden',
  'commission.adjust': 'Commission adjusted',
  'commission.risk': 'Commission risk changed',
  'commission.void': 'Commission voided',
  'payout.request': 'Payout requested',
  'payout.approve': 'Payout approved',
  'payout.reject': 'Payout rejected',
  'payout.paid': 'Payout paid',
  'payout.fail': 'Payout failed',
  'partner.suspend': 'Partner suspended',
  'partner.reinstate': 'Partner reinstated',
  'partner.left': 'Partner left the program',
  'partner.return': 'Partner returned to the program',
  'partner.risk': 'Partner risk changed',
  'settings.update': 'Settings updated',
  'code.change': 'Partner code changed',
  'payout_method.change': 'Payout method changed',
  'notification.retry': 'Notification retry queued',
  'notification.terms_broadcast': 'Terms update notifications queued',
  'notification.tax_reminder': 'Tax reminder queued',
};

export type AdminAuditRow = {
  auditId: string;
  actor: string;
  action: PartnerAuditAction | string;
  actionLabel: string;
  target: string;
  reason: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  createdAt: string;
};

export type AdminAuditListData = {
  rows: AdminAuditRow[];
  scanned: number;
  limited: boolean;
  action: PartnerAuditAction | null;
};

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function recordOrNull(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function parseAction(value: unknown): PartnerAuditAction | null {
  return (PARTNER_AUDIT_ACTIONS as readonly string[]).includes(text(value))
    ? (value as PartnerAuditAction)
    : null;
}

function actionLabel(action: string): string {
  return (ADMIN_AUDIT_ACTION_LABELS as Record<string, string>)[action] ?? action;
}

function normalizeAuditRow(doc: PartnerAuditLogDoc): AdminAuditRow | null {
  const auditId = text(doc.audit_id) || text(doc._id);
  const actor = text(doc.actor);
  const target = text(doc.target);
  const reason = text(doc.reason);
  const action = text(doc.action);
  const createdAt = text(doc.created_at);
  if (!auditId || !actor || !target || !action || !createdAt) return null;
  return {
    auditId,
    actor,
    action,
    actionLabel: actionLabel(action),
    target,
    reason,
    before: recordOrNull(doc.before),
    after: recordOrNull(doc.after),
    createdAt,
  };
}

/**
 * Bounded recent audit read. There is deliberately no index on `target`, so
 * the page scans the newest indexed timestamp slice and filters in memory. It
 * clearly reports when the scan limit was reached instead of implying complete
 * history.
 */
export async function listRecentPartnerAuditForAdmin(input: {
  q?: unknown;
  action?: unknown;
} = {}): Promise<AdminAuditListData> {
  const q = normalizeAdminSearch(input.q);
  const action = parseAction(input.action);
  const filter: Record<string, unknown> = { entity: PARTNER_ENTITIES.auditLogs };
  if (action) filter.action = action;

  const docs = (await withRetry(() =>
    getPartnerCollection('auditLogs')
      .find(filter, { sort: { created_at: -1 }, limit: ADMIN_AUDIT_LIMIT })
      .toArray()
  )) as PartnerAuditLogDoc[];

  const rows = docs
    .map(normalizeAuditRow)
    .filter((row): row is AdminAuditRow => row !== null)
    .filter((row) => {
      if (!q) return true;
      return [row.actor, row.action, row.actionLabel, row.target, row.reason].some((value) =>
        value.toLowerCase().includes(q)
      );
    });

  return {
    rows,
    scanned: docs.length,
    limited: docs.length >= ADMIN_AUDIT_LIMIT,
    action,
  };
}
