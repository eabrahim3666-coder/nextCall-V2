/**
 * Sample content for the static dashboard preview (/dashboard/preview).
 *
 * Kept out of the layout so the demo data is clearly labelled and cannot be
 * mistaken for a real tenant. Every row here is fictional — the phone numbers
 * use the reserved 555-01xx range.
 */

export const SAMPLE_CALLS = [
    {
        customer_name: "John Smith",
        customer_phone: "+1 (512) 555-0117",
        summary:
            "Spreading under-sink leak at 1420 Highland Avenue, Austin 78704. Booked a diagnostic visit, quoted the $89 call-out and the $1,150 to $1,850 water-heater range.",
        sentiment: "Positive",
        lead_quality: "hot",
        appointment_booked: true,
        quote_given: true,
        quote_amount: "$89 diagnostic",
        call_duration_minutes: 3.6,
        appointment_date_time: new Date(Date.now() + 55 * 60_000).toISOString(),
        created_at: new Date(Date.now() - 6 * 60_000).toISOString(),
        transcript: [
            { role: "agent", content: "Thanks for calling Swift Pipe Plumbing, this is Riley. How can I help you today?" },
            { role: "user", content: "There is water pooling under my kitchen sink. It started an hour ago and it is getting worse." },
            { role: "agent", content: "Sorry to hear that. Our diagnostic visit is $89, and the fee is waived if you approve the repair on the same visit. Can I take your name and the service address?" },
            { role: "user", content: "John Smith, 512-555-0117, 1420 Highland Avenue, Austin 78704." },
            { role: "agent", content: "Booked for about an hour from now. You will get a reminder email before the visit. Thanks for calling Swift Pipe Plumbing!" },
        ],
    },
    {
        customer_name: "Marcus Bell",
        customer_phone: "+1 (512) 555-0163",
        summary: "Kitchen sink leak under the cabinet. Booked a diagnostic visit and agreed to the quoted $89 call-out.",
        sentiment: "Positive",
        lead_quality: "hot",
        appointment_booked: true,
        quote_given: true,
        call_duration_minutes: 4,
        appointment_date_time: null,
        created_at: new Date(Date.now() - 26 * 3_600_000).toISOString(),
        transcript: [
            { role: "agent", content: "Thanks for calling Swift Pipe Plumbing, this is Riley." },
            { role: "user", content: "My cabinet is full of water. What do you charge to look at it?" },
            { role: "agent", content: "The diagnostic is $89 and we can come out this afternoon. Shall I book it?" },
            { role: "user", content: "Yes please." },
        ],
    },
    {
        customer_name: "Priya Raman",
        customer_phone: "+1 (512) 555-0198",
        summary: "Asked for a repiping estimate on a 1970s house; needs to send photos before a visit is booked.",
        sentiment: "Neutral",
        lead_quality: "warm",
        appointment_booked: false,
        call_duration_minutes: 2.6,
        created_at: new Date(Date.now() - 30 * 3_600_000).toISOString(),
        transcript: [
            { role: "agent", content: "Thanks for calling Swift Pipe Plumbing, this is Riley." },
            { role: "user", content: "What would it cost to repipe a 1970s house?" },
            { role: "agent", content: "Repiping depends on the layout and access, so I would not want to guess. If you send photos of the basement and the supply lines I can get you a real number." },
        ],
    },
];
