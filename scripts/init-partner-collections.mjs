#!/usr/bin/env node
/**
 * Create the partner-program collections. Safe to re-run: Astra createCollection
 * is a no-op when the collection already exists with the same options.
 *
 *   node scripts/init-partner-collections.mjs --dry-run
 *   node scripts/init-partner-collections.mjs
 *
 * Unique secondary indexes are not available on Astra collections; uniqueness
 * for partner codes is enforced through the `partner_code_reservations._id`
 * document (see lib/partner/store.ts).
 */
import fs from 'node:fs';
import path from 'node:path';
import { DataAPIClient } from '@datastax/astra-db-ts';

const COLLECTIONS = [
  'partners',
  'partner_applications',
  'partner_clicks',
  'partner_attributions',
  'partner_subscriptions',
  'partner_commissions',
  'partner_payouts',
  'partner_payout_items',
  'partner_statements',
  'partner_settings',
  'partner_audit_logs',
  'partner_code_reservations',
];

const root = process.cwd();
const dryRun = process.argv.includes('--dry-run');
const envPath = path.join(root, '.env.local');
const env = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
const readEnv = (name) =>
  env.match(new RegExp(`^${name}\\s*=\\s*(.+)$`, 'm'))?.[1]?.trim() || process.env[name];

const token = readEnv('ASTRA_DB_APPLICATION_TOKEN');
const dbId = readEnv('ASTRA_DB_ID');
const region = readEnv('ASTRA_DB_REGION') || 'us-east1';
const keyspace = readEnv('ASTRA_DB_KEYSPACE');
const endpoint = readEnv('ASTRA_DB_API_ENDPOINT') ||
  (dbId ? `https://${dbId}-${region}.apps.astra.datastax.com` : null);

if (dryRun) {
  console.log(`Would ensure ${COLLECTIONS.length} partner collections in keyspace ${keyspace || '(default)'}:`);
  for (const name of COLLECTIONS) console.log(`- ${name}`);
  process.exit(0);
}

if (!token || !endpoint) {
  throw new Error(
    'ASTRA_DB_APPLICATION_TOKEN and either ASTRA_DB_ID or ASTRA_DB_API_ENDPOINT are required'
  );
}

const client = new DataAPIClient(token, {
  timeoutDefaults: { requestTimeoutMs: 45000, collectionAdminTimeoutMs: 90000 },
});
const db = client.db(endpoint, keyspace ? { keyspace } : {});

for (const name of COLLECTIONS) {
  try {
    await db.createCollection(name, { defaultId: { type: 'string' } });
    console.log(`created ${name}`);
  } catch (err) {
    const message = String(err?.message || err?.errors?.[0]?.message || '');
    if (/already exist/i.test(message)) {
      console.log(`exists  ${name}`);
      continue;
    }
    throw err;
  }
}

console.log('Partner collections ready. PARTNER_PROGRAM_ENABLED / PARTNER_PAYOUTS_ENABLED remain off.');
