import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { businessesCollection } from "@/lib/astra";
import { findBusinessByUserId, TRIAL_DURATION_MS } from "@/lib/business";
import { getPlan, MINUTE_PACKS, type PlanId } from "@/lib/plans";

const MINUTE_PACK_RATE_USD = Math.min(
    ...MINUTE_PACKS.map((pack) => pack.priceUsd / pack.minutes),
);

function paddleApiBase() {
    return process.env.PADDLE_API_KEY?.startsWith("pdl_sdbx_")
        ? "https://sandbox-api.paddle.com"
        : "https://api.paddle.com";
}

async function verifyPaidTransaction(transactionId: string, userId: string) {
    if (!process.env.PADDLE_API_KEY) return null;

    const response = await fetch(
        `${paddleApiBase()}/transactions/${encodeURIComponent(transactionId)}`,
        {
            headers: { Authorization: `Bearer ${process.env.PADDLE_API_KEY}` },
            cache: "no-store",
        },
    );

    if (!response.ok) return null;

    const result = await response.json();
    const transaction = result.data;
    const customData = transaction?.custom_data || {};

    // Never activate a business from an untrusted redirect alone.
    if (customData.clerk_user_id !== userId || transaction.status !== "completed") {
        return null;
    }

    return transaction;
}

function getPlanLimits(plan: string) {
    const planId: PlanId = plan === "premium" || plan === "trial" ? plan : "standard";
    return {
        minutes_limit: getPlan(planId).minutes,
        overage_rate: planId === "trial" ? 0 : MINUTE_PACK_RATE_USD,
    };
}

export async function GET(request: Request) {
    const { userId } = await auth();
    if (!userId) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let business = await findBusinessByUserId(userId);

    if (business?.status !== "active") {
        const transactionId = new URL(request.url).searchParams.get("transaction_id");
        if (transactionId) {
            try {
                const transaction = await verifyPaidTransaction(transactionId, userId);
                if (transaction) {
                    const customData = transaction.custom_data || {};
                    const plan = customData.plan || business?.plan_type || business?.plan || "standard";
                    const limits = getPlanLimits(plan);
                    const businessName = customData.business_name || business?.business_name || "New Business";
                    const trialStart = plan === "trial"
                        ? (business?.trial_started_at || new Date().toISOString())
                        : undefined;
                    const trialEnd = trialStart
                        ? new Date(new Date(trialStart).getTime() + TRIAL_DURATION_MS).toISOString()
                        : undefined;

                    await businessesCollection.updateOne(
                        { business_id: userId },
                        {
                            $set: {
                                business_id: userId,
                                business_name: businessName,
                                status: "active",
                                plan_type: plan,
                                paddle_transaction_id: transaction.id,
                                paddle_subscription_id: transaction.subscription_id,
                                paddle_customer_id: transaction.customer_id,
                                ...limits,
                                ...(trialStart && trialEnd
                                    ? { trial_started_at: trialStart, trial_ends_at: trialEnd }
                                    : {}),
                                updated_at: new Date().toISOString(),
                            },
                            $setOnInsert: {
                                created_at: new Date().toISOString(),
                                total_calls_processed: 0,
                                total_minutes_used: 0,
                                telnyx_number_id: "PROVISIONING_FAILED",
                                telnyx_number: "PROVISIONING_FAILED",
                                telnyx_numbers: ["PROVISIONING_FAILED"],
                            },
                        },
                        { upsert: true },
                    );
                    business = await findBusinessByUserId(userId);
                }
            } catch (error) {
                console.error("Paddle transaction verification failed:", error);
            }
        }
    }

    return NextResponse.json({ status: business?.status || "pending" });
}
