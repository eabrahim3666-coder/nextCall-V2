import { describe, expect, it } from 'vitest';
import {
  buildCallConsentRecord,
  buildConsentAcceptedTexml,
  buildConsentDisclosureTexml,
  buildHumanTransferTexml,
  buildNoConsentTexml,
  CALL_CONSENT_DISCLOSURE_VERSION,
  consentActionUrl,
  isDialableNumber,
  parseCallConsentDigits,
} from '@/lib/call-consent';

const ACTION = 'https://www.getnextcall.com/api/webhooks/telnyx/voice/txs_secret/consent';

describe('call consent key press', () => {
  it('accepts only 1 as consent', () => {
    expect(parseCallConsentDigits('1')).toBe('accepted');
    expect(parseCallConsentDigits(' 1 ')).toBe('accepted');
  });

  it('treats 2 as a request for a human', () => {
    expect(parseCallConsentDigits('2')).toBe('declined');
  });

  it('treats silence, empty input and unknown keys as no consent', () => {
    expect(parseCallConsentDigits('')).toBe('no_input');
    expect(parseCallConsentDigits(undefined)).toBe('no_input');
    expect(parseCallConsentDigits(null)).toBe('no_input');
    expect(parseCallConsentDigits('0')).toBe('no_input');
    expect(parseCallConsentDigits('9')).toBe('no_input');
    expect(parseCallConsentDigits('12')).toBe('no_input');
    expect(parseCallConsentDigits('yes')).toBe('no_input');
  });
});

describe('disclosure TeXML', () => {
  it('plays the disclosure through a Gather and never dials Retell', () => {
    const xml = buildConsentDisclosureTexml(ACTION);
    expect(xml).toContain('<Gather');
    expect(xml).toContain('numDigits="1"');
    expect(xml).toContain('actionOnEmptyResult="true"');
    expect(xml).toContain('action="' + ACTION + '"');
    expect(xml).toContain('Press 1 to agree');
    expect(xml).toContain('Press 2 to speak with a person');
    // No AI session can start while consent is still open.
    expect(xml).not.toContain('<Dial');
    expect(xml).not.toContain('<Sip');
    expect(xml).not.toContain('retellai.com');
  });

  it('escapes the action URL so a query string cannot break the document', () => {
    const xml = buildConsentDisclosureTexml('https://x.test/a?b=1&c=2');
    expect(xml).toContain('action="https://x.test/a?b=1&amp;c=2"');
  });
});

describe('consent outcomes', () => {
  it('bridges a consenting caller into the Retell SIP leg', () => {
    const xml = buildConsentAcceptedTexml('call_abc123');
    expect(xml).toContain('<Dial record="do-not-record">');
    expect(xml).toContain('<Sip>sip:call_abc123@sip.retellai.com</Sip>');
  });

  it('sends a declining caller straight to the human number', () => {
    const xml = buildHumanTransferTexml({ ownerPhone: '+15551234567' });
    expect(xml).toContain('<Number>+15551234567</Number>');
    expect(xml).toContain('record="do-not-record"');
    expect(xml).toContain('Connecting you to a person');
    // Nothing on the human path reaches the AI provider.
    expect(xml).not.toContain('retellai.com');
    expect(xml).not.toContain('<Sip');
  });

  it('does not dial anything when the call ends without consent', () => {
    const xml = buildNoConsentTexml();
    expect(xml).toContain('<Hangup />');
    expect(xml).not.toContain('<Dial');
    expect(xml).not.toContain('<Sip');
    expect(xml).not.toContain('retellai.com');
  });
});

describe('consent record', () => {
  const base = {
    businessId: 'biz_1',
    callerNumber: '+15550001111',
    dialedNumber: '+15550002222',
    callSid: 'telnyx-call-1',
    nowIso: '2026-12-09T10:00:00.000Z',
  };

  it('stores who, which business, which disclosure and when', () => {
    const record = buildCallConsentRecord({ ...base, decision: 'accepted', digits: '1' });
    expect(record).toMatchObject({
      _id: 'consent:telnyx-call-1',
      business_id: 'biz_1',
      caller_number: '+15550001111',
      dialed_number: '+15550002222',
      telnyx_call_sid: 'telnyx-call-1',
      disclosure_version: CALL_CONSENT_DISCLOSURE_VERSION,
      decision: 'accepted',
      digits: '1',
      consent_given_at: '2026-12-09T10:00:00.000Z',
      decided_at: '2026-12-09T10:00:00.000Z',
    });
  });

  it('keeps a negative decision on record without a consent timestamp', () => {
    const declined = buildCallConsentRecord({ ...base, decision: 'declined', digits: '2' });
    expect(declined.decision).toBe('declined');
    expect(declined.consent_given_at).toBeNull();
    const silent = buildCallConsentRecord({ ...base, decision: 'no_input', digits: '' });
    expect(silent.decision).toBe('no_input');
    expect(silent.consent_given_at).toBeNull();
  });

  it('falls back to a caller-derived key when the call id is missing', () => {
    const record = buildCallConsentRecord({ ...base, callSid: '', decision: 'no_input', digits: '' });
    expect(record._id).toBe('consent:+15550001111:+15550002222:2026-12-09T10:00:00.000Z');
  });
});

describe('helpers', () => {
  it('only dials full E.164 numbers', () => {
    expect(isDialableNumber('+15551234567')).toBe(true);
    expect(isDialableNumber('+1 (555) 123-4567')).toBe(false);
    expect(isDialableNumber('5551234567')).toBe(false);
    expect(isDialableNumber('')).toBe(false);
    expect(isDialableNumber(undefined)).toBe(false);
  });

  it('builds an absolute consent callback URL without a double slash', () => {
    expect(consentActionUrl({ baseUrl: 'https://x.test/', secretSegment: 'txs_abc' })).toBe(
      'https://x.test/api/webhooks/telnyx/voice/txs_abc/consent'
    );
  });
});