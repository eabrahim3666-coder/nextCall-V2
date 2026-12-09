import { NextResponse } from 'next/server';
import { businessesCollection } from '@/lib/astra';
import { verifyTexmlFetchSecret } from '@/lib/security';
import retellClient from '@/lib/retell';
import { loadCallerMemory, composeGreeting } from '@/lib/caller-context';
import { businessTimezone } from '@/lib/timezone';
import {
  buildConsentAcceptedTexml,
  buildHumanTransferTexml,
  buildNoConsentTexml,
  CALL_CONSENT_NO_TRANSFER_TEXT,
  CALL_CONSENT_UNAVAILABLE_TEXT,
  isDialableNumber,
  parseCallConsentDigits,
} from '@/lib/call-consent';
import { markRetellCallRegistered, recordCallConsent } from '@/lib/call-consent-store';

export const runtime = 'nodejs';

// Step 2 of the consent gate. Telnyx posts the caller's key press here.
//
// Press 1  -> the decision is written to call_consents, and only then is the
//             call registered with Retell and bridged over SIP.
// Press 2  -> bridged to the human number; no Retell call is ever created.
// Anything else, including a timeout (empty Digits) -> no consent, no Retell,
//             and the call ends without any recording having started.
//
// Every branch returns TeXML, including the failures, because Telnyx renders
// whatever this endpoint replies with on the live call.
function xml(body: string, status = 200) {
  return new NextResponse(body, { status, headers: { 'Content-Type': 'text/xml' } });
}

export async function POST(
  request: Request,
  ctx: RouteContext<'/api/webhooks/telnyx/voice/[secret]/consent'>
) {
  try {
    const { secret: secretSegment } = await ctx.params;
    if (!verifyTexmlFetchSecret(secretSegment && secretSegment.startsWith('txs_') ? secretSegment.slice(4) : secretSegment)) {
      return xml('<Response><Say>Unauthorized request.</Say><Hangup /></Response>', 401);
    }

    const formData = await request.formData();
    const callerNumber = (formData.get('From') as string) || '';
    const telnyxNumber = (formData.get('To') as string) || '';
    const callSid = (formData.get('CallSid') as string) || (formData.get('CallUUID') as string) || '';
    const digits = ((formData.get('Digits') as string) || '').trim();

    if (!callerNumber || !telnyxNumber) {
      return xml('<Response><Say>Invalid request.</Say><Hangup /></Response>', 400);
    }

    const business = await businessesCollection.findOne({
      $or: [
        { telnyx_numbers: telnyxNumber },
        { telnyx_number: telnyxNumber },
        { twilio_numbers: telnyxNumber },
        { twilio_number: telnyxNumber },
      ],
    });

    if (!business) {
      console.error('Business not found for number during consent:', telnyxNumber);
      return xml(buildNoConsentTexml({ message: CALL_CONSENT_UNAVAILABLE_TEXT }));
    }

    const decision = parseCallConsentDigits(digits);

    // The proof is written before anything else. If this write fails the call
    // is treated as unconsented: no Retell registration, no recording.
    const stored = await recordCallConsent({
      businessId: business.business_id,
      callerNumber,
      dialedNumber: telnyxNumber,
      callSid,
      decision,
      digits,
    });

    if (decision === 'accepted' && stored.status === 'failed') {
      console.error(`Consent could not be stored for call ${callSid}; refusing to start the AI session.`);
      return xml(buildNoConsentTexml({ message: CALL_CONSENT_UNAVAILABLE_TEXT }));
    }

    if (decision === 'accepted') {
      // A duplicate delivery of the same key press after a successful
      // registration must not open a second AI session.
      if (stored.status === 'duplicate' && stored.record?.retell_call_id) {
        return xml(buildNoConsentTexml({ message: CALL_CONSENT_UNAVAILABLE_TEXT }));
      }

      if (!process.env.RETELL_AGENT_ID) {
        console.error('RETELL_AGENT_ID is not set — consenting call cannot be registered.');
        return xml(buildNoConsentTexml({ message: CALL_CONSENT_UNAVAILABLE_TEXT }));
      }

      // Caller memory is only read once consent exists.
      const callerMemory = await loadCallerMemory({
        businessId: business.business_id,
        phone: callerNumber,
        timeZone: businessTimezone(business),
      });

      const phoneCallResponse = await retellClient.call.registerPhoneCall({
        agent_id: process.env.RETELL_AGENT_ID as string,
        from_number: callerNumber,
        to_number: telnyxNumber,
        direction: 'inbound',
        metadata: {
          business_id: business.business_id,
          business_name: business.business_name,
          call_source: telnyxNumber,
          owner_phone: business.owner_phone || '',
          telnyx_call_sid: callSid,
          recording_consent: 'granted',
          consent_decided_at: stored.record?.decided_at || new Date().toISOString(),
          consent_disclosure_version: stored.record?.disclosure_version || '',
          returning_caller: callerMemory.isReturning ? 'true' : 'false',
          unfinished_booking: callerMemory.unfinishedBooking ? 'true' : 'false',
        },
        retell_llm_dynamic_variables: {
          business_name: business.business_name || '',
          business_type: business.business_type || '',
          service_area: business.service_area || '',
          owner_phone: business.owner_phone || '',
          business_id: business.business_id || '',
          customer_phone: callerNumber,
          knowledge_base: business.knowledge_base_text || '',
          greeting: composeGreeting(business.greeting_text || '', callerMemory.greetingAddon),
          greeting_tone: business.greeting_tone || 'friendly',
          routing_rules: JSON.stringify(business.routing_rules || {}),
          call_source: telnyxNumber,
          emergency_definition: business.emergency_definition || 'a life-threatening situation or severe property damage',
          is_returning_caller: callerMemory.isReturning ? 'true' : 'false',
          caller_name: callerMemory.callerName || '',
          caller_history: callerMemory.historyText,
          caller_unfinished_booking: callerMemory.unfinishedBooking ? 'true' : 'false',
          caller_upcoming_appointment: callerMemory.upcomingAppointmentText || '',
          twilio_call_sid: callSid,
        },
      });

      await markRetellCallRegistered(callSid, phoneCallResponse.call_id);

      console.log(
        `Consent recorded for ${business.business_name}; call ${callSid} registered with Retell as ${phoneCallResponse.call_id}`
      );

      return xml(buildConsentAcceptedTexml(phoneCallResponse.call_id));
    }

    if (decision === 'declined') {
      // No Retell call is created on this path, so there is nothing to record.
      if (isDialableNumber(business.owner_phone)) {
        return xml(buildHumanTransferTexml({ ownerPhone: business.owner_phone.trim() }));
      }
      console.warn(`Caller declined AI handling but ${business.business_id} has no dialable owner_phone.`);
      return xml(buildNoConsentTexml({ message: CALL_CONSENT_NO_TRANSFER_TEXT }));
    }

    // Timeout, empty Digits, or an unrecognised key: no consent.
    return xml(buildNoConsentTexml());
  } catch (error: unknown) {
    const err = error as { response?: { data?: unknown }; message?: string };
    console.error('Consent step failed:', err?.response?.data || err?.message || error);
    return xml(buildNoConsentTexml({ message: CALL_CONSENT_UNAVAILABLE_TEXT }));
  }
}