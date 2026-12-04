import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getActivePartnerAttribution } from '@/lib/partner/attribution-store';
import { getPartnerByCode } from '@/lib/partner/store';

export async function POST(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Resolve the partner server-side from the stored first-touch attribution.
    // Client-supplied query values are never trusted for commission identity.
    let partnerFields: { partner_id: string; partner_code: string } | null = null;
    try {
      const attribution = await getActivePartnerAttribution(userId);
      if (attribution) {
        const partner = await getPartnerByCode(attribution.code);
        if (partner && partner.partner_id === attribution.partner_id) {
          partnerFields = {
            partner_id: partner.partner_id,
            partner_code: partner.code,
          };
        }
      }
    } catch (error) {
      // A lookup failure must not block checkout; the payment is still valid.
      // It is logged so a missing commission can be reconciled manually.
      console.error('Partner attribution lookup failed during checkout:', error);
    }

    const body = await request.json();

    // Security Fix: Map the requested plan to the secure environment variable priceId
    // This prevents users from passing a cheaper priceId to the backend
    const priceIdMap = {
      trial: process.env.NEXT_PUBLIC_PADDLE_TRIAL_PRICE_ID,
      standard: process.env.NEXT_PUBLIC_PADDLE_STANDARD_PRICE_ID,
      premium: process.env.NEXT_PUBLIC_PADDLE_PREMIUM_PRICE_ID
    };
    
    const securePriceId = priceIdMap[body.plan as 'trial' | 'standard' | 'premium'];

    if (!securePriceId) {
      return NextResponse.json({ error: "Invalid plan selected." }, { status: 400 });
    }

    const paddleApiBase = process.env.PADDLE_API_KEY?.startsWith('pdl_sdbx_') 
      ? 'https://sandbox-api.paddle.com' 
      : 'https://api.paddle.com';

    const response = await fetch(`${paddleApiBase}/transactions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.PADDLE_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        items: [{ price_id: securePriceId, quantity: 1 }],
        custom_data: {
          clerk_user_id: userId, // Security Fix: Use the secure server-side userId, not the client value
          business_name: body.business_name || "New Business",
          plan: body.plan,
          ...(body.ref ? { ref: body.ref } : {}),
          ...(partnerFields ?? {})
        }
      })
    });

    const data = await response.json();

    if (!response.ok) {
      console.error("Paddle API Error:", data.error);
      return NextResponse.json({ error: data.error || "Failed to create Paddle checkout" }, { status: 400 });
    }

    // Return the transaction ID — frontend opens this via Paddle.js overlay
    return NextResponse.json({ transactionId: data.data.id });

  } catch (error) {
    console.error("Checkout API Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}