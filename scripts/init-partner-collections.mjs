#!/usr/bin/env node
/**
 * Create the partner-program collection. Safe to re-run; an existing collection
 * is left untouched.
 *
 * node scripts/init-partner-collections.mjs --dry-run
 * node scripts/init-partner-collections.mjs
 *
 * Every partner document lives in one physical collection. Astra's collection
 * API always allocates eight internal indexes per indexed collection and the
 * keyspace is limited to 100 indexes; twelve separate indexed collections are
 * impossible. One collection with an `entity` discriminator keeps all logical
 * document types while using a shared index set that stays far below the cap.
 * Application code supplies
 * deterministic string `_id`s, which Astra accepts even though the collection's
 * default id type is `uuid`.
 *
 * The allow-list is the set of shared filter/sort paths. Add a path here before
 * filtering on it; the index count does not grow when the list grows.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DataAPIClient } from '@datastax/astra-db-ts';

const PARTNER_COLLECTION = 'partner_program';

const ALLOWED_FIELDS = [
  'entity',
  'type',
  'clerk_user_id',
  'email_key',
  'payout_email_key',
  'code',
  'status',
  'partner_id',
  'business_id',
  'attribution_id',
  'subscription_id',
  'transaction_id',
  'payout_id',
  'commission_id',
  'kind',
  'period',
  'action',
  'admin_id',
  'path',
  'currency_code',
  'created_at',
  'updated_at',
  'earned_at',
  'available_at',
  'expires_at',
  'requested_at',
  'notification_id',
  'event_key',
  'next_attempt_at',
  'sent_at',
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
  console.log(`Would ensure ${PARTNER_COLLECTION} in keyspace ${keyspace || '(default)'} with shared indexes:`);
  for (const field of ALLOWED_FIELDS) console.log(`- ${field}`);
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

try {
  await db.createCollection(PARTNER_COLLECTION, {
    defaultId: { type: 'uuid' },
    indexing: { allow: ALLOWED_FIELDS },
  });
  console.log(`created ${PARTNER_COLLECTION}`);
} catch (err) {
  const message = String(err?.message || err?.errors?.[0]?.message || '');
  if (/already exist/i.test(message)) {
    console.log(`exists ${PARTNER_COLLECTION}`);
  } else {
    throw err;
  }
}

console.log('Partner collection ready. PARTNER_PROGRAM_ENABLED / PARTNER_PAYOUTS_ENABLED remain off.');
