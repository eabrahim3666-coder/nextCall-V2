import { beforeEach, describe, expect, it, vi } from 'vitest';

// Shared state lives in vi.hoisted so the hoisted vi.mock factories can use it.
const h = vi.hoisted(() => ({
  events: [] as string[],
  consents: new Map<string, Record<string, unknown>>(),
  business: null as Record<string, unknown> | null,
  registerShouldFail: false,
  consentWriteShouldFail: false,
  consentReadShouldFail: false,
}));

// Route modules import server-only guards; vitest runs outside a Server
// Component, so neutralise the guard for this file.
vi.mock('server-only', () => ({}));

vi.mock('@/lib/astra', () => ({
  businessesCollection: { findOne: async () => h.business },
  getCollection: (name: string) => {
    if (name !== 'call_consents') throw new Error('unexpected collection: ' + name);
    return {
      insertOne: async (doc: Record<string, unknown>) => {
        if (h.consentWriteShouldFail) throw new Error('storage down');
        h.events.push('consent-write');
        const id = String(doc._id);
        if (h.consents.has(id)) throw new Error('duplicate key: ' + id);
        h.consents.set(id, doc);
        return { insertedId: id };
      },
      findOne: async (filter: { _id: string }) => {
        if (h.consentReadShouldFail) throw new Error('read down');
        return h.consents.get(filter._id) ?? null;
      },
      updateOne: async (filter: { _id: string }, update: { $set: Record<string, unknown> }) => {
        const doc = h.consents.get(filter._id);
        if (doc) Object.assign(doc, update.$set);
        return { modifiedCount: doc ? 1 : 0 };
      },
    };
  },
}));

vi.mock('@/lib/retell', () => ({
  default: {
    call: {
      registerPhoneCall: async () => {
        if (h.registerShouldFail) throw new Error('retell down');
        h.events.push('retell-register');
        return { call_id: 'call_retell_1' };
      },
    },
  },
}));

vi.mock('@/lib/caller-context', () => ({
  loadCallerMemory: async () => ({
    isReturning: false,
    historyText: '',
    greetingAddon: '',
    unfinishedBooking: false,
    upcomingAppointmentText: '',
    callerName: '',
  }),
  composeGreeting: (greeting: string) => greeting,
}));

vi.mock('@/lib/telegram', () => ({ sendTelegramMessage: async () => {} }));

import { POST as inbound } from '@/app/api/webhooks/telnyx/voice/[secret]/route';
import { POST as consent } from '@/app/api/webhooks/telnyx/voice/[secret]/consent/route';
import { hasAcceptedCallConsent } from '@/lib/call-consent-store';

const SECRET = 'txs_test-secret';
const TELNYX_NUMBER = '+15550002222';
const CALLER = '+15550001111';
const OWNER = '+15550009999';

function texmlRequest(fields: Record<string, string>, path = ''): Request {
  return new Request('https://www.getnextcall.com/api/webhooks/telnyx/voice/' + SECRET + path, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields).toString(),
  });
}

const ctx = (secret = SECRET) => ({ params: Promise.resolve({ secret }) }) as never;

const baseFields = { From: CALLER, To: TELNYX_NUMBER, CallSid: 'telnyx-call-1' };

beforeEach(() => {
  h.events = [];
  h.consents.clear();
  h.registerShouldFail = false;
  h.consentWriteShouldFail = false;
  h.consentReadShouldFail = false;
  h.business = {
    business_id: 'biz_1',
    business_name: 'Acme Plumbing',
    telnyx_numbers: [TELNYX_NUMBER],
    owner_phone: OWNER,
    plan_type: 'standard',
  };
  process.env.TELNYX_TEXML_WEBHOOK_SECRET = 'test-secret';
  process.env.RETELL_AGENT_ID = 'agent_test';
  process.env.NEXT_PUBLIC_APP_URL = 'https://www.getnextcall.com';
});

describe('inbound step', () => {
  it('plays the disclosure and never reaches Retell', async () => {
    const res = await inbound(texmlRequest(baseFields), ctx());
    const xml = await res.text();
    expect(res.status).toBe(200);
    expect(xml).toContain('<Gather');
    expect(xml).toContain('Press 1 to agree');
    expect(xml).toContain('action="https://www.getnextcall.com/api/webhooks/telnyx/voice/' + SECRET + '/consent"');
    expect(xml).not.toContain('<Sip');
    expect(h.consents.size).toBe(0);
    expect(h.events).toEqual([]);
  });
});

describe('consent step', () => {
  it('stores consent before registering Retell when the caller presses 1', async () => {
    const res = await consent(texmlRequest({ ...baseFields, Digits: '1' }), ctx());
    const xml = await res.text();

    expect(h.events).toEqual(['consent-write', 'retell-register']);
    expect(xml).toContain('<Sip>sip:call_retell_1@sip.retellai.com</Sip>');
    expect(xml).toContain('record="do-not-record"');

    const record = h.consents.get('consent:telnyx-call-1')!;
    expect(record).toMatchObject({
      business_id: 'biz_1',
      caller_number: CALLER,
      dialed_number: TELNYX_NUMBER,
      telnyx_call_sid: 'telnyx-call-1',
      decision: 'accepted',
      digits: '1',
      disclosure_version: 'v1',
    });
    expect(typeof record.consent_given_at).toBe('string');
    expect(record.retell_call_id).toBe('call_retell_1');
  });

  it('bridges a caller who presses 2 to the owner with no AI leg', async () => {
    const res = await consent(texmlRequest({ ...baseFields, Digits: '2' }), ctx());
    const xml = await res.text();

    expect(h.events).toEqual(['consent-write']);
    expect(xml).toContain('<Number>' + OWNER + '</Number>');
    expect(xml).toContain('record="do-not-record"');
    expect(xml).not.toContain('retellai.com');
    expect(h.consents.get('consent:telnyx-call-1')).toMatchObject({
      decision: 'declined',
      consent_given_at: null,
    });
  });

  it('treats a timeout (empty Digits) as no consent', async () => {
    const res = await consent(texmlRequest(baseFields), ctx());
    const xml = await res.text();

    expect(h.events).toEqual(['consent-write']);
    expect(xml).not.toContain('<Dial');
    expect(xml).not.toContain('retellai.com');
    expect(h.consents.get('consent:telnyx-call-1')).toMatchObject({
      decision: 'no_input',
      consent_given_at: null,
    });
  });

  it('treats an unrecognised key as no consent', async () => {
    const res = await consent(texmlRequest({ ...baseFields, Digits: '7' }), ctx());
    const xml = await res.text();

    expect(h.events).toEqual(['consent-write']);
    expect(xml).not.toContain('<Dial');
    expect(h.consents.get('consent:telnyx-call-1')).toMatchObject({ decision: 'no_input' });
  });

  it('does not register Retell when the consent write fails', async () => {
    h.consentWriteShouldFail = true;
    const res = await consent(texmlRequest({ ...baseFields, Digits: '1' }), ctx());
    const xml = await res.text();

    expect(h.events).toEqual([]);
    expect(xml).not.toContain('<Sip');
    expect(xml).toContain('<Hangup />');
  });

  it('never emits a SIP dial when Retell registration fails', async () => {
    h.registerShouldFail = true;
    const res = await consent(texmlRequest({ ...baseFields, Digits: '1' }), ctx());
    const xml = await res.text();

    expect(xml).not.toContain('<Sip');
    expect(xml).toContain('<Hangup />');
  });

  it('rejects a request whose URL secret does not match', async () => {
    const res = await consent(texmlRequest({ ...baseFields, Digits: '1' }, ''), ctx('txs_wrong'));
    expect(res.status).toBe(401);
    expect(h.events).toEqual([]);
  });
});
describe('post-call gate', () => {
  it('reports consent only for a call that pressed 1, and fails closed on read errors', async () => {
    expect(await hasAcceptedCallConsent('telnyx-declined')).toBe(false);

    await consent(texmlRequest({ ...baseFields, CallSid: 'telnyx-declined', Digits: '2' }), ctx());
    expect(await hasAcceptedCallConsent('telnyx-declined')).toBe(false);

    await consent(texmlRequest({ ...baseFields, CallSid: 'telnyx-accepted', Digits: '1' }), ctx());
    expect(await hasAcceptedCallConsent('telnyx-accepted')).toBe(true);

    h.consentReadShouldFail = true;
    expect(await hasAcceptedCallConsent('telnyx-accepted')).toBe(false);
  });
});
