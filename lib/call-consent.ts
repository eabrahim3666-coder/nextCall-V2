import { escapeHtml } from './security';

/**
 * Consent-first inbound call flow (Telnyx TeXML).
 *
 * The caller hears the disclosure, and nothing reaches Retell — no AI
 * session, no recording, no transcript — until the caller presses 1. The
 * disclosure is played by Telnyx before any SIP leg exists, so no audio
 * from the caller is captured by NextCall or Retell while consent is open.
 *
 * Bump CALL_CONSENT_DISCLOSURE_VERSION whenever the wording changes; every
 * stored consent record keeps the version it was collected under.
 */
export const CALL_CONSENT_DISCLOSURE_VERSION = 'v1';

export const CALL_CONSENT_DISCLOSURE_TEXT =
  'This call is answered by an AI assistant and may be recorded and transcribed so the business can help you. ' +
  'Press 1 to agree and continue. Press 2 to speak with a person instead, with no recording.';

export const CALL_CONSENT_DECLINED_TEXT = 'Connecting you to a person now.';

export const CALL_CONSENT_NO_INPUT_TEXT =
  'We did not receive a response, so the assistant cannot continue and nothing was recorded. ' +
  'Please call again and press 1 to agree.';

export const CALL_CONSENT_NO_TRANSFER_TEXT =
  'The assistant cannot continue without agreement and no one is available to take your call. Nothing was recorded. Goodbye.';

export const CALL_CONSENT_UNAVAILABLE_TEXT =
  'We cannot start the assistant right now and nothing was recorded. Please try again later.';

export type CallConsentDecision = 'accepted' | 'declined' | 'no_input';

/** 1 = agree, 2 = human without recording, anything else (or silence) = no consent. */
export function parseCallConsentDigits(digits: unknown): CallConsentDecision {
  const value = typeof digits === 'string' ? digits.trim() : '';
  if (value === '1') return 'accepted';
  if (value === '2') return 'declined';
  return 'no_input';
}

/** Only a full E.164 number is dialled; never an arbitrary caller-supplied string. */
export function isDialableNumber(value: unknown): value is string {
  return typeof value === 'string' && /^\+[1-9]\d{7,14}$/.test(value.trim());
}

function texml(lines: string[]): string {
  return ['<?xml version="1.0" encoding="UTF-8"?>', '<Response>', ...lines, '</Response>'].join('\n');
}

/**
 * Step 1 of the gate: play the disclosure and wait for one key press.
 * Deliberately contains no <Dial>: the caller never reaches Retell here.
 */
export function buildConsentDisclosureTexml(actionUrl: string): string {
  return texml([
    '  <Gather input="dtmf" numDigits="1" timeout="8" actionOnEmptyResult="true" method="POST" action="' +
      escapeHtml(actionUrl) +
      '">',
    '    <Say voice="alice">' + escapeHtml(CALL_CONSENT_DISCLOSURE_TEXT) + '</Say>',
    '  </Gather>',
    '  <Say voice="alice">' + escapeHtml(CALL_CONSENT_NO_INPUT_TEXT) + '</Say>',
    '  <Hangup />',
  ]);
}

/**
 * Step 2, press 1: consent is stored before this is returned.
 * `record` is spelled out even though it is the Telnyx default, so a later
 * edit cannot turn call recording on by accident.
 */
export function buildConsentAcceptedTexml(retellCallId: string): string {
  return texml([
    '  <Dial record="do-not-record">',
    '    <Sip>sip:' + escapeHtml(retellCallId) + '@sip.retellai.com</Sip>',
    '  </Dial>',
  ]);
}

/**
 * Step 2, press 2: a plain bridge to the human number. No SIP leg to Retell
 * and no <Gather>, so nothing on this path is recorded or transcribed.
 * callerId is passed through from the caller by Telnyx when omitted.
 */
export function buildHumanTransferTexml(input: { ownerPhone: string; callerId?: string }): string {
  const callerId = input.callerId ? ' callerId="' + escapeHtml(input.callerId) + '"' : '';
  return texml([
    '  <Say voice="alice">' + escapeHtml(CALL_CONSENT_DECLINED_TEXT) + '</Say>',
    '  <Dial record="do-not-record"' + callerId + '>',
    '    <Number>' + escapeHtml(input.ownerPhone) + '</Number>',
    '  </Dial>',
  ]);
}

/** No consent (silence, timeout, invalid key): stop the call, record nothing. */
export function buildNoConsentTexml(input?: { message?: string }): string {
  return texml([
    '  <Say voice="alice">' + escapeHtml(input?.message || CALL_CONSENT_NO_INPUT_TEXT) + '</Say>',
    '  <Hangup />',
  ]);
}

export type CallConsentRecord = {
  _id: string;
  business_id: string;
  caller_number: string;
  dialed_number: string;
  telnyx_call_sid: string;
  disclosure_version: string;
  decision: CallConsentDecision;
  digits: string;
  consent_given_at: string | null;
  decided_at: string;
  retell_call_id: string | null;
};

/** The stored proof: who, which business, which disclosure, and when. */
export function buildCallConsentRecord(input: {
  businessId: string;
  callerNumber: string;
  dialedNumber: string;
  callSid: string;
  decision: CallConsentDecision;
  digits: string;
  nowIso: string;
}): CallConsentRecord {
  return {
    _id: 'consent:' + (input.callSid || input.callerNumber + ':' + input.dialedNumber + ':' + input.nowIso),
    business_id: input.businessId,
    caller_number: input.callerNumber,
    dialed_number: input.dialedNumber,
    telnyx_call_sid: input.callSid,
    disclosure_version: CALL_CONSENT_DISCLOSURE_VERSION,
    decision: input.decision,
    digits: input.digits,
    consent_given_at: input.decision === 'accepted' ? input.nowIso : null,
    decided_at: input.nowIso,
    retell_call_id: null,
  };
}

/** Absolute URL Telnyx posts the key press back to. */
export function consentActionUrl(input: { baseUrl: string; secretSegment: string }): string {
  const base = input.baseUrl.replace(/\/+$/, '');
  return base + '/api/webhooks/telnyx/voice/' + encodeURIComponent(input.secretSegment) + '/consent';
}