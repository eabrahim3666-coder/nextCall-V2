import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { businessesCollection } from '@/lib/astra';
import { minutePurchaseOptions } from '@/lib/plans';

function getLimits(planType: string) {
    // Only the fixed pack sizes are sold (200 and 500 minutes today). Each size
    // is a single Paddle unit, so `quantity` is always 1 and the minutes added
    // are read back from the transaction's custom data.
    const planId = planType === 'premium' ? 'premium' : 'standard';
    const options = minutePurchaseOptions(planId);
    const priceEnv = planType === 'premium'
        ? 'NEXT_PUBLIC_PADDLE_PREMIUM_MINUTES_PRICE_ID'
        : 'NEXT_PUBLIC_PADDLE_STANDARD_MINUTES_PRICE_ID';
    return { options, priceEnv };
}

export async function POST(request: Request) {
    try {
        const { userId } = await auth();
        if (!userId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const business = await businessesCollection.findOne({ business_id: userId });
        if (!business) {
            return NextResponse.json({ error: "Business not found" }, { status: 404 });
        }

        const biz = business as Record<string, unknown>;
        const planType = (biz.plan_type as string) || 'standard';
        if (planType === 'trial') {
            return NextResponse.json({ error: "Upgrade to a paid plan to buy minutes." }, { status: 403 });
        }
        const { options, priceEnv } = getLimits(planType);

        const priceId = process.env[priceEnv];
        if (!priceId) {
            return NextResponse.json({ error: "Minute packs not configured yet. Contact support." }, { status: 501 });
        }

        const body = await request.json();
        const requestedMinutes = parseInt(body.minutes, 10);
        if (!options.includes(requestedMinutes)) {
            return NextResponse.json(
                { error: `Choose one of the available packs: ${options.join(', ')} minutes.` },
                { status: 400 }
            );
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
                items: [{ price_id: priceId, quantity: 1 }],
                custom_data: {
                    clerk_user_id: userId,
                    purpose: 'additional_minutes',
                    minutes_added: requestedMinutes,
                }
            })
        });

        const data = await response.json();
        if (!response.ok) {
            console.error("Paddle API Error:", data.error);
            return NextResponse.json({ error: data.error || "Failed to create checkout" }, { status: 400 });
        }

        return NextResponse.json({ transactionId: data.data.id });
    } catch (error) {
        console.error("Minutes checkout error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
