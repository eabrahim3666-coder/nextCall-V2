import { getCollection } from './astra';

/** One document per inbound call attempt, keyed by the Telnyx call id. */
const callConsentsCollection = {
  insertOne: (doc: unknown) => getCollection('call_consents').insertOne(doc),
  findOne: (filter: unknown) => getCollection('call_consents').findOne(filter),
  updateOne: (filter: unknown, update: unknown) =>
    getCollection('call_consents').updateOne(filter, update),
};
import {
  buildCallConsentRecord,
  type CallConsentDecision,
  type CallConsentRecord,
} from './call-consent';

export type RecordConsentResult =
  | { status: 'recorded'; record: CallConsentRecord }
  | { status: 'duplicate'; record: CallConsentRecord | null }
  | { status: 'failed'; record: null };

function isDuplicateKeyError(error: unknown): boolean {
  const err = error as { code?: number | string; message?: string; errorLabels?: string[] };
  if (!err) return false;
  if (err.code === 11000 || err.code === '11000') return true;
  return /duplicate|already exists/i.test(String(err.message || ''));
}

/**
 * Writes the consent proof before anything else happens on the call. Callers
 * must treat a non-'recorded' result as "no consent": do not register Retell.
 */
export async function recordCallConsent(input: {
  businessId: string;
  callerNumber: string;
  dialedNumber: string;
  callSid: string;
  decision: CallConsentDecision;
  digits: string;
  nowIso?: string;
}): Promise<RecordConsentResult> {
  const record = buildCallConsentRecord({
    businessId: input.businessId,
    callerNumber: input.callerNumber,
    dialedNumber: input.dialedNumber,
    callSid: input.callSid,
    decision: input.decision,
    digits: input.digits,
    nowIso: input.nowIso || new Date().toISOString(),
  });

  try {
    await callConsentsCollection.insertOne(record);
    return { status: 'recorded', record };
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      const existing = await callConsentsCollection
        .findOne({ _id: record._id })
        .catch(() => null);
      return { status: 'duplicate', record: (existing as CallConsentRecord) || null };
    }
    console.error('Failed to store call consent:', error);
    return { status: 'failed', record: null };
  }
}

export async function markRetellCallRegistered(callSid: string, retellCallId: string): Promise<void> {
  if (!callSid) return;
  try {
    await callConsentsCollection.updateOne(
      { _id: 'consent:' + callSid },
      { $set: { retell_call_id: retellCallId } }
    );
  } catch (error) {
    // Audit-trail only; the consent decision itself is already stored.
    console.error('Failed to attach the Retell call id to the consent record:', error);
  }
}

/**
 * Fail-closed check used by the post-call webhook before any transcript or
 * recording is stored. A storage error is treated as "no consent" so a
 * broken database can never turn into a silent recording of a caller who
 * never agreed.
 */
export async function hasAcceptedCallConsent(telnyxCallSid: string): Promise<boolean> {
  if (!telnyxCallSid) return false;
  try {
    const doc = await callConsentsCollection.findOne({ _id: 'consent:' + telnyxCallSid });
    return doc?.decision === 'accepted';
  } catch (error) {
    console.error('Failed to read call consent record; treating the call as unconsented:', error);
    return false;
  }
}