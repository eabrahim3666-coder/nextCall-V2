/**
 * Backfill caller_profiles from historical call rows.
 *
 * The returning-caller memory (lib/caller-context.ts) is written by the
 * call-ended webhook going forward, but callers who phoned BEFORE this feature
 * shipped have no profile yet — so their first call after deploy would be
 * treated as a first call. This one-off script rebuilds every profile from the
 * `calls` collection so history is recognized immediately.
 *
 * Usage:
 *   node scripts/backfill-caller-profiles.mjs            # write
 *   node scripts/backfill-caller-profiles.mjs --dry-run  # report only
 *
 * Idempotent: re-running overwrites the same profile keys with the same data.
 */
import fs from "node:fs";
import path from "node:path";
import { DataAPIClient } from "@datastax/astra-db-ts";

const root = process.cwd();
const dryRun = process.argv.includes("--dry-run");

const env = fs.readFileSync(path.join(root, ".env.local"), "utf8");
const readEnv = (name) => env.match(new RegExp(`^${name}\\s*=\\s*(.+)$`, "m"))?.[1]?.trim();
const token = readEnv("ASTRA_DB_APPLICATION_TOKEN");
const dbId = readEnv("ASTRA_DB_ID");
const region = readEnv("ASTRA_DB_REGION") || "us-east1";
const keyspace = readEnv("ASTRA_DB_KEYSPACE");
if (!token || !dbId) throw new Error("ASTRA_DB_APPLICATION_TOKEN / ASTRA_DB_ID missing in .env.local");

const client = new DataAPIClient(token, {
  timeoutDefaults: { requestTimeoutMs: 45000, generalMethodTimeoutMs: 45000 },
});
const db = client.db(`https://${dbId}-${region}.apps.astra.datastax.com`, { keyspace });
const calls = db.collection("calls");
const profiles = db.collection("caller_profiles");

// The free Astra tier hibernates; the first request after idle returns a
// transient 503 "Resuming your database". Wait it out instead of failing.
async function withRetry(fn, attempts = 15) {
  let lastErr;
  for (let i = 1; i <= attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const status = err?.status ?? err?.raw?.status;
      const message = String(err?.message || "");
      const transient =
        status === 503 ||
        /resuming|hibernat|timeout|temporarily/i.test(message);
      if (!transient || i === attempts) throw err;
      console.log(`  attempt ${i} failed (${message.slice(0, 80)}) — retrying in 15s…`);
      await new Promise((r) => setTimeout(r, 15000));
    }
  }
  throw lastErr;
}

const BOOKING_INTENT = /\b(appoint\w*|book\w*|schedul\w*|reschedul\w*|slot|availability|available|come out|visit)\b/i;
const digits = (phone) => String(phone || "").replace(/\D/g, "").slice(-15);
const cleanName = (value) => {
  const name = String(value || "").replace(/\s+/g, " ").trim();
  if (!name || /^(unknown|n\/?a|none|null|undefined|customer|caller|the caller)$/i.test(name)) return null;
  return name.slice(0, 80);
};
const truncate = (value, max) => {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
};

// The Data API does not auto-create collections on upsert, and the production
// app reads this collection too — ensure it exists (idempotent).
try {
  await db.createCollection("caller_profiles");
  console.log("Created collection caller_profiles.");
} catch (err) {
  if (!/already exist/i.test(String(err?.message || err?.errors?.[0]?.message || ""))) throw err;
  console.log("Collection caller_profiles already exists.");
}

// Page through `calls` with a created_at cursor (ISO strings compare lexically).
const byCaller = new Map();
let cursor = null;
let scanned = 0;
for (;;) {
  const filter = cursor ? { created_at: { $gt: cursor } } : {};
  const page = await withRetry(() =>
    calls
      .find(filter, { limit: 500 })
      .sort({ created_at: 1 })
      .project({
        business_id: 1,
        customer_phone: 1,
        customer_name: 1,
        call_id: 1,
        summary: 1,
        appointment_booked: 1,
        appointment_requested: 1,
        appointment_date_time: 1,
        lead_quality: 1,
        created_at: 1,
      })
      .toArray()
  );

  if (!page.length) break;
  scanned += page.length;
  for (const row of page) {
    const businessId = String(row.business_id || "");
    const key = `${businessId}:${digits(row.customer_phone)}`;
    if (!businessId || key.endsWith(":")) continue;
    const list = byCaller.get(key) || [];
    list.push({
      business_id: businessId,
      phone: String(row.customer_phone || ""),
      call_id: row.call_id || null,
      at: row.created_at,
      summary: truncate(row.summary, 600),
      appointment_booked: Boolean(row.appointment_booked),
      appointment_requested: Boolean(
        row.appointment_requested ||
          row.appointment_booked ||
          BOOKING_INTENT.test(String(row.summary || ""))
      ),
      appointment_date_time: row.appointment_date_time || null,
      lead_quality: row.lead_quality || null,
      name: cleanName(row.customer_name),
    });
    byCaller.set(key, list);
  }
  cursor = page[page.length - 1].created_at;
  if (page.length < 500) break;
}

console.log(`Scanned ${scanned} call rows across ${byCaller.size} (business, phone) callers.`);
if (dryRun) {
  for (const [key, list] of [...byCaller.entries()].slice(0, 10)) {
    const latest = list[list.length - 1];
    console.log(`  [dry-run] ${key}: ${list.length} calls, last ${latest.at}, name=${latest.name || "—"}`);
  }
  console.log("Dry run — nothing written.");
  process.exit(0);
}

let written = 0;
for (const [key, list] of byCaller.entries()) {
  const sorted = list.sort((a, b) => String(a.at).localeCompare(String(b.at)));
  const latest = sorted[sorted.length - 1];
  const previous = sorted.slice(-3, -1).reverse().map((c) => ({
    call_id: c.call_id,
    at: c.at,
    summary: c.summary,
    appointment_booked: c.appointment_booked,
    appointment_requested: c.appointment_requested,
    appointment_date_time: c.appointment_date_time,
    lead_quality: c.lead_quality,
  }));
  await withRetry(() =>
    profiles.updateOne(
      { _id: key },
      {
        $set: {
          business_id: latest.business_id,
          phone: latest.phone,
          name: [...sorted].reverse().map((c) => c.name).find(Boolean) || null,
          last_call: {
            call_id: latest.call_id,
            at: latest.at,
            summary: latest.summary,
            appointment_booked: latest.appointment_booked,
            appointment_requested: latest.appointment_requested,
            appointment_date_time: latest.appointment_date_time,
            lead_quality: latest.lead_quality,
          },
          previous_calls: previous,
          last_call_at: latest.at,
          updated_at: new Date().toISOString(),
        },
        $inc: { call_count: sorted.length },
      },
      { upsert: true }
    )
  );
  written += 1;
}
console.log(`Wrote ${written} caller_profiles documents.`);
