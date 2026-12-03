import 'server-only';

import { withRetry } from '@/lib/astra';
import { PARTNER_AUDIT_ACTIONS, PARTNER_ENTITIES, type PartnerAuditAction } from './constants';
import { newAuditId } from './ids';
import { getPartnerCollection } from './store';
import type { PartnerAuditLogDoc } from './types';

export type PartnerAuditInput = {
  actor: string;
  action: PartnerAuditAction;
  target: string;
  reason: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  ipHash?: string;
};

/**
 * Append-only audit write for sensitive partner/admin actions. There is
 * intentionally no update or delete helper: corrections are new audit entries.
 */
export async function recordPartnerAudit(input: PartnerAuditInput): Promise<PartnerAuditLogDoc> {
  const actor = input.actor.trim();
  const target = input.target.trim();
  const reason = input.reason.trim();
  if (!actor) throw new Error('Audit actor is required');
  if (!target) throw new Error('Audit target is required');
  if (!reason) throw new Error('Audit reason is required');
  if (!(PARTNER_AUDIT_ACTIONS as readonly string[]).includes(input.action)) {
    throw new Error(`Unknown audit action: ${input.action}`);
  }

  const id = newAuditId();
  const doc: PartnerAuditLogDoc = {
    _id: id,
    entity: PARTNER_ENTITIES.auditLogs,
audit_id: id,
    actor,
    action: input.action,
    target,
    reason,
    before: input.before ?? null,
    after: input.after ?? null,
    ip_hash: input.ipHash,
    created_at: new Date().toISOString(),
  };
  await withRetry(() => getPartnerCollection('auditLogs').insertOne(doc));
  return doc;
}
