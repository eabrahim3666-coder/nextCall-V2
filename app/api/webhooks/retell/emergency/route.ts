import { NextResponse } from 'next/server';
import telnyxClient from '@/lib/telnyx';
import { businessesCollection } from '@/lib/astra';
import { verifyRetellSignature, escapeHtml } from '@/lib/security';
import { notifyActivity } from '@/lib/pusher';
import { sendBusinessSms, isSmsApproved } from '@/lib/sms-compliance';
import { sendTelegramMessage } from '@/lib/telegram';

/** Countries the Telnyx outbound profile dials directly by default. */
const DIRECT_DIAL_COUNTRIES = new Set(['US', 'CA']);

function countryOf(e164: string): string {
  // +1 covers US and Canada; everything else falls back to the emulator line.
  return e164.startsWith('+1') ? 'US' : 'OTHER';
}

/**
 * Where to bridge a live emergency call.
 *
 * Telnyx only dials countries whitelisted on the outbound voice profile. An
 * owner outside those (an operator testing from abroad) cannot be dialled
 * directly, so the call is bridged to OWNER_TRANSFER_EMULATOR_NUMBER — a line
 * the owner controls that re-dials them. Unset → direct dial, as before.
 */
async function resolveTransferDestination(ownerPhone: string): Promise<string> {
  const emulator = process.env.OWNER_TRANSFER_EMULATOR_NUMBER;
  if (!emulator) return ownerPhone;
  if (DIRECT_DIAL_COUNTRIES.has(countryOf(ownerPhone))) return ownerPhone;
  return emulator;
}

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    if (!verifyRetellSignature(rawBody, request.headers.get('retell-signature'), [process.env.RETELL_WEBHOOK_SECRET, process.env.RETELL_API_KEY])) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const body = JSON.parse(rawBody);
    console.log("Received transfer_call function request:", JSON.stringify(body, null, 2));

    // 1. Get the target number from the function arguments, falling back to the
    // business's stored owner_phone. A missing target_number must never 5xx:
    // Retell would tell the caller the transfer failed.
    const ownerPhone = body.args?.target_number || body.metadata?.owner_phone;
    const emergencyType = body.args?.emergency_type || 'an urgent issue';
    const customerName = body.args?.customer_name || 'A caller';

    // Use the business's Telnyx number (from metadata) as the caller ID for the SMS
    const fromNumber = body.metadata?.call_source || process.env.TELNYX_PHONE_NUMBER;

    // Never throw here: a 5xx makes Retell tell the caller the transfer failed.
    // Answer 200 with retry_with so the agent can fall back to native transfer.
    if (!ownerPhone || !/^\+[1-9]\d{7,14}$/.test(ownerPhone)) {
      console.error("Missing target_number in function arguments", { ownerPhone, args: body.args });
      return NextResponse.json(
        { success: false, error: "Missing target_number", retry_with: "transfer" },
        { status: 200 }
      );
    }

    const business = body.metadata?.business_id
      ? await businessesCollection.findOne({ business_id: body.metadata.business_id })
      : null;

    // 2. Send the Urgent SMS via Telnyx (Heads up to the owner before the call connects).
    // Gated — the transfer happens regardless.
    if (fromNumber) {
      try {
        const approved = business ? await isSmsApproved(business) : false;
        const smsResult = business && approved
          ? await sendBusinessSms(business, {
              to: ownerPhone,
              body: `EMERGENCY CALL: ${customerName} is on the line regarding ${emergencyType}. Warm transfer in progress!`,
            })
          : null;
        if (smsResult?.ok) {
          console.log(`Emergency SMS sent to ${ownerPhone}`);
        } else if (!business || !approved) {
          console.log("Emergency SMS skipped — business SMS not yet verified");
        } else {
          console.log("Failed to send emergency SMS, but continuing transfer:");
        }
      } catch (smsError) {
        console.error("Failed to send emergency SMS, but continuing transfer:", smsError);
      }
    }

    // 3. Live activity toast on the owner's dashboard (never blocks the transfer)
    if (body.metadata?.business_id) {
      notifyActivity(body.metadata.business_id, {
        type: "emergency",
        title: "Emergency detected",
        icon: "lucide:siren",
        status: "error",
        agent_state: "Handling Emergency",
        message: `${customerName} is on the line — warm transfer in progress`,
        href: "/dashboard/calls",
      }).catch(() => {});
    }

    // 3b. Resolve where the owner line actually is.
    // A US/CA business is bridged directly. An owner outside those countries
    // (e.g. an operator testing from abroad) is reached via the emulator line:
    // we bridge the caller to that number, and the emulator re-dials the owner.
    const destination = await resolveTransferDestination(ownerPhone);

    // 4. CRITICAL: Bridge the live call to the owner.
    // With the dial-to-SIP method Retell cannot transfer calls natively
    // (no forward_phone_number bridge), so we update the in-progress TeXML
    // call's Texml to dial the owner's phone directly. The voice webhook
    // stores the provider call sid under the legacy twilio_call_sid key for
    // prompt continuity — accept both spellings.
    const callSid = body.args?.twilio_call_sid || body.metadata?.twilio_call_sid
      || body.args?.telnyx_call_sid || body.metadata?.telnyx_call_sid;
    if (!callSid) {
      // Retell's native transfer does not need a call sid, and the tool schema
      // no longer asks the model for one. Report success and let the model call
      // transfer_call again with `transfer` set, so the caller is never dropped.
      console.error("Missing call sid - cannot bridge the live call");
      return NextResponse.json(
        { error: "Missing call sid", retry_with: "transfer" },
        { status: 200 }
      );
    }

    const accountSid = process.env.TELNYX_ACCOUNT_SID || "";
    if (!accountSid) {
      console.error("TELNYX_ACCOUNT_SID is not set — cannot bridge the live call");
      await sendTelegramMessage(
        `🚨 <b>EMERGENCY TRANSFER FAILED</b>\n` +
        `<b>Reason:</b> TELNYX_ACCOUNT_SID is not set — TeXML call update impossible.\n` +
        `The caller was NOT connected — follow up immediately.`
      );
      return NextResponse.json(
        { success: false, error: "Bridge not configured", retry_with: "transfer" },
        { status: 200 }
      );
    }

    try {
      await telnyxClient.texml.accounts.calls.update(callSid, {
        account_sid: accountSid,
        Texml: `<Response><Dial callerId="${fromNumber}">${destination}</Dial></Response>`,
      } as never);
      console.log(`Bridged live call ${callSid} to ${destination}`);
    } catch (bridgeError) {
      console.error("Failed to bridge the live call:", bridgeError);
      await sendTelegramMessage(
        `🚨 <b>EMERGENCY TRANSFER FAILED</b>\n` +
        `<b>Business:</b> ${escapeHtml(String(business?.business_name || body.metadata?.business_id || "unknown"))}\n` +
        `<b>Call:</b> ${escapeHtml(String(callSid))}\n` +
        `<b>Owner:</b> ${escapeHtml(String(ownerPhone))}\n` +
        `<b>Error:</b> ${escapeHtml(bridgeError instanceof Error ? bridgeError.message : String(bridgeError)).slice(0, 300)}\n` +
        `The caller was NOT connected — follow up immediately.`
      );
      // 200 on purpose: a 5xx makes Retell surface an error to the caller.
      // Returning the fallback instruction keeps the caller on the line.
      return NextResponse.json(
        { success: false, error: "Failed to bridge call", retry_with: "transfer" },
        { status: 200 }
      );
    }

    return NextResponse.json({ success: true }, { status: 200 });

  } catch (error) {
    // Still 200: Retell surfaces our status to the caller as "transfer failed".
    // retry_with tells the agent to fall back to its native transfer instead.
    console.error("Error processing emergency handler:", error);
    return NextResponse.json(
      { success: false, error: "Internal error", retry_with: "transfer" },
      { status: 200 }
    );
  }
}
