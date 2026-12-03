import { DataAPIClient } from '@datastax/astra-db-ts';

const RETRY_MAX = 3;
const RETRY_DELAY = 1000;

export async function withRetry<T>(fn: () => Promise<T>, attempt = 1): Promise<T> {
  try {
    return await fn();
  } catch (err: any) {
    const isRetryable =
      err?.name === 'DataAPIResponseError' ||
      err?.message?.includes?.('failed to complete') ||
      err?.message?.includes?.('Cassandra failure');
    if (isRetryable && attempt < RETRY_MAX) {
      await new Promise((r) => setTimeout(r, RETRY_DELAY * attempt));
      return withRetry(fn, attempt + 1);
    }
    throw err;
  }
}

// In-memory fallback store for when AstraDB credentials are not provided
const memoryStore = new Map<string, any[]>();

function getMemoryCollection(name: string) {
  if (!memoryStore.has(name)) {
    memoryStore.set(name, []);
  }
  const items = memoryStore.get(name)!;

  const matchesFilter = (doc: any, filter?: any): boolean => {
    if (!filter || Object.keys(filter).length === 0) return true;
    for (const [key, val] of Object.entries(filter)) {
      if (val && typeof val === 'object') {
        if ('$in' in (val as any)) {
          const inArr = (val as any).$in;
          if (Array.isArray(inArr) && !inArr.includes(doc[key])) return false;
        } else if ('$nin' in (val as any)) {
          const ninArr = (val as any).$nin;
          if (Array.isArray(ninArr) && ninArr.includes(doc[key])) return false;
        } else if (
          '$gt' in (val as any) ||
          '$gte' in (val as any) ||
          '$lt' in (val as any) ||
          '$lte' in (val as any)
        ) {
          // Range operators. Needed by the reply outbox (due/backoff windows) and
          // honoured by Astra itself, so the dev fallback must behave the same or
          // queued work would look invisible locally while working in production.
          const current = (key as string).includes('.')
            ? (key as string).split('.').reduce((o: any, k) => (o == null ? o : o[k]), doc)
            : doc[key];
          if (current === undefined || current === null) return false;
          const cmp = val as any;
          if ('$gt' in cmp && !(current > cmp.$gt)) return false;
          if ('$gte' in cmp && !(current >= cmp.$gte)) return false;
          if ('$lt' in cmp && !(current < cmp.$lt)) return false;
          if ('$lte' in cmp && !(current <= cmp.$lte)) return false;
        } else if ('$exists' in (val as any)) {
          const shouldExist = Boolean((val as any).$exists);
          const fieldVal = (key as string).includes('.')
            ? (key as string).split('.').reduce((o: any, k) => (o == null ? o : o[k]), doc)
            : doc[key];
          if (shouldExist ? fieldVal === undefined : fieldVal !== undefined) return false;
        } else if ('$ne' in (val as any)) {
          if (doc[key] === (val as any).$ne) return false;
        }
        // Unrecognized operator object — treat as equality (best effort).
        else if (doc[key] !== val) return false;
      } else if (doc[key] !== val) {
        return false;
      }
    }
    return true;
  };

  return {
    find: (filter?: any) => {
      const filtered = items.filter((d) => matchesFilter(d, filter));
      return {
        sort: (_sortObj?: any) => ({
          limit: (limitNum: number) => ({
            project: () => ({ toArray: async () => filtered.slice(0, limitNum) }),
            toArray: async () => filtered.slice(0, limitNum),
          }),
          project: () => ({
            limit: (limitNum: number) => ({ toArray: async () => filtered.slice(0, limitNum) }),
            toArray: async () => filtered,
          }),
          toArray: async () => filtered,
        }),
        limit: (limitNum: number) => ({
          project: () => ({ toArray: async () => filtered.slice(0, limitNum) }),
          toArray: async () => filtered.slice(0, limitNum),
        }),
        project: () => ({
          limit: (limitNum: number) => ({ toArray: async () => filtered.slice(0, limitNum) }),
          toArray: async () => filtered,
        }),
        toArray: async () => filtered,
      };
    },
    findOne: async (filter?: any) => {
      return items.find((d) => matchesFilter(d, filter)) || null;
    },
    insertOne: async (doc: any) => {
      const inserted = { _id: doc._id || `id_${Date.now()}_${Math.random().toString(36).slice(2)}`, ...doc };
      // Mirror Astra's unique-_id constraint so atomic dedupe behaves identically
      // in the in-memory fallback (tests, local dev).
      if (items.some((d) => d._id === inserted._id)) {
        const err: any = new Error(`Document with _id "${inserted._id}" already exists (duplicate key)`);
        err.name = "DataAPIResponseError";
        throw err;
      }
      items.push(inserted);
      return { insertedId: inserted._id };
    },
    updateOne: async (filter?: any, update?: any, options?: any) => {
      // Find an existing doc, or synthesize one when upsert was requested.
      let target = items.find((d) => matchesFilter(d, filter));
      let justInserted = false;
      if (!target && options?.upsert) {
        const seeded: any = { _id: `id_${Date.now()}_${Math.random().toString(36).slice(2)}` };
        // Seed identity fields from equality predicates in the filter so the
        // upserted doc matches the caller's intent (e.g. business_id + kind).
        if (filter && typeof filter === 'object') {
          for (const [k, v] of Object.entries(filter)) {
            if (v && typeof v === 'object') continue; // operator object — skip
            seeded[k] = v;
          }
        }
        items.push(seeded);
        target = seeded;
        justInserted = true;
      }
      if (!target) return { matchedCount: 0, modifiedCount: 0 };

      let modified = false;
      if (update?.$set) {
        Object.assign(target, update.$set);
        modified = true;
      }
      if (update?.$setOnInsert && justInserted) {
        Object.assign(target, update.$setOnInsert);
        modified = true;
      }
      if (update?.$inc) {
        for (const [k, v] of Object.entries(update.$inc)) {
          if (typeof v === 'number') {
            target[k] = (typeof target[k] === 'number' ? target[k] : 0) + v;
            modified = true;
          }
        }
      }
      if (update?.$push) {
        for (const [k, v] of Object.entries(update.$push)) {
          if (Array.isArray(v) && '$each' in (v as any)) {
            const each = (v as any).$each;
            if (Array.isArray(each)) {
              if (!Array.isArray(target[k])) target[k] = [];
              target[k].push(...each);
              modified = true;
            }
          } else if (v !== undefined) {
            if (!Array.isArray(target[k])) target[k] = [];
            target[k].push(v);
            modified = true;
          }
        }
      }
      return { matchedCount: 1, modifiedCount: modified ? 1 : 0 };
    },
    deleteOne: async (filter?: any) => {
      const idx = items.findIndex((d) => matchesFilter(d, filter));
      if (idx === -1) return { deletedCount: 0 };
      items.splice(idx, 1);
      return { deletedCount: 1 };
    },
    countDocuments: async (filter?: any) => {
      return items.filter((d) => matchesFilter(d, filter)).length;
    },
    deleteMany: async (filter?: any) => {
      const remaining = items.filter((d) => !matchesFilter(d, filter));
      const deletedCount = items.length - remaining.length;
      memoryStore.set(name, remaining);
      return { deletedCount };
    },
  };
}

let realDb: any = null;
if (process.env.ASTRA_DB_APPLICATION_TOKEN && process.env.ASTRA_DB_ID) {
  try {
    const client = new DataAPIClient(process.env.ASTRA_DB_APPLICATION_TOKEN);
    realDb = client.db(
      `https://${process.env.ASTRA_DB_ID}-${process.env.ASTRA_DB_REGION || 'us-east1'}.apps.astra.datastax.com`,
      {
        keyspace: process.env.ASTRA_DB_KEYSPACE,
      }
    );
  } catch (err) {
    console.warn('[AstraDB] Initialization deferred or fallback used:', err);
  }
} else if (process.env.NODE_ENV === 'production' && !process.env.ALLOW_MEMORY_DB) {
  // The in-memory fallback silently discards every write per serverless
  // instance while the app LOOKS healthy — catastrophic data loss in prod.
  // Crash loudly at boot instead (Vercel marks the deployment unhealthy).
  throw new Error(
    '[AstraDB] FATAL: ASTRA_DB_APPLICATION_TOKEN / ASTRA_DB_ID are not set in production. ' +
    'Refusing to start on the in-memory fallback store (it silently loses all data). ' +
    'Set the Astra env vars, or set ALLOW_MEMORY_DB=1 to explicitly acknowledge this.'
  );
}

export function getCollection(name: string): any {
  if (realDb) {
    try {
      return realDb.collection(name);
    } catch {
      return getMemoryCollection(name);
    }
  }
  return getMemoryCollection(name);
}

export const callsCollection = new Proxy({} as any, {
  get: (_, prop) => {
    const col = getCollection('calls');
    const val = col[prop];
    return typeof val === 'function' ? val.bind(col) : val;
  },
});

export const businessesCollection = new Proxy({} as any, {
  get: (_, prop) => {
    const col = getCollection('businesses');
    const val = col[prop];
    return typeof val === 'function' ? val.bind(col) : val;
  },
});

export const conversationsCollection = new Proxy({} as any, {
  get: (_, prop) => {
    const col = getCollection('conversations');
    const val = col[prop];
    return typeof val === 'function' ? val.bind(col) : val;
  },
});

export const notificationsCollection = new Proxy({} as any, {
  get: (_, prop) => {
    const col = getCollection('notifications');
    const val = col[prop];
    return typeof val === 'function' ? val.bind(col) : val;
  },
});

export const smsComplianceCollection = new Proxy({} as any, {
  get: (_, prop) => {
    const col = getCollection('sms_compliance');
    const val = col[prop];
    return typeof val === 'function' ? val.bind(col) : val;
  },
});

export const smsOptoutsCollection = new Proxy({} as any, {
  get: (_, prop) => {
    const col = getCollection('sms_optouts');
    const val = col[prop];
    return typeof val === 'function' ? val.bind(col) : val;
  },
});

export const incidentsCollection = new Proxy({} as any, {
  get: (_, prop) => {
    const col = getCollection('incidents');
    const val = col[prop];
    return typeof val === 'function' ? val.bind(col) : val;
  },
});

/**
 * One document per (business, caller phone) — the returning-caller memory the
 * inbound voice webhook reads before the call is registered with Retell.
 * Keyed by `_id` so the lookup is a single point read (no scan of `calls`)
 * on the call-answer path, where every millisecond is audible.
 */
export const callerProfilesCollection = new Proxy({} as any, {
  get: (_, prop) => {
    const col = getCollection('caller_profiles');
    const val = col[prop];
    return typeof val === 'function' ? val.bind(col) : val;
  },
});

export const recoveryGuardCollection = new Proxy({} as any, {
  get: (_, prop) => {
    const col = getCollection('recovery_ai_guard');
    const val = col[prop];
    return typeof val === 'function' ? val.bind(col) : val;
  },
});

/**
 * Durable outbox for replies the AI could not produce (yet).
 *
 * The inbound message and its job are written BEFORE any model call, so an
 * exhausted/rate-limited model DELAYS a reply instead of losing it; the
 * `flush-pending-replies` cron completes the job once a provider is healthy.
 * `_id` is derived from the provider's event id, so a retried webhook can never
 * enqueue the same message twice.
 */
export const pendingRepliesCollection = new Proxy({} as any, {
  get: (_, prop) => {
    const col = getCollection('pending_replies');
    const val = col[prop];
    return typeof val === 'function' ? val.bind(col) : val;
  },
});

const chatPhotosCollection = new Proxy({} as any, {
  get: (_, prop) => {
    const col = getCollection('chat_photos');
    const val = col[prop];
    return typeof val === 'function' ? val.bind(col) : val;
  },
});

const _webhookEventsCollection = new Proxy({} as any, {
  get: (_, prop) => {
    const col = getCollection('webhook_events');
    const val = col[prop];
    return typeof val === 'function' ? val.bind(col) : val;
  },
});

export async function saveChatPhoto(photoId: string, data: string): Promise<boolean> {
  try {
    await chatPhotosCollection.insertOne({ _id: photoId, data, created_at: new Date().toISOString() });
    return true;
  } catch {
    return false;
  }
}

export async function getChatPhoto(photoId: string): Promise<string | null> {
  try {
    const doc = await chatPhotosCollection.findOne({ _id: photoId });
    return typeof doc?.data === 'string' ? doc.data : null;
  } catch {
    return null;
  }
}

type JsonDoc = Record<string, unknown>;

async function webhookOp<T>(op: () => Promise<T>): Promise<T | null> {
  try {
    return await op();
  } catch {
    return null;
  }
}

export const webhookEventsCollection = {
  findOne: (filter: JsonDoc) => webhookOp<Record<string, any>>(() => _webhookEventsCollection.findOne(filter)),
  insertOne: (doc: JsonDoc) => webhookOp(() => _webhookEventsCollection.insertOne(doc)),
  updateOne: (filter: JsonDoc, update: JsonDoc) => webhookOp(() => _webhookEventsCollection.updateOne(filter, update)),
  deleteOne: (filter: JsonDoc) => webhookOp(() => _webhookEventsCollection.deleteOne(filter)),
};

/**
 * Atomically claim a dedupe key. Returns true ONLY for the first caller.
 *
 * Relies on `_id` uniqueness: the insert either succeeds (this caller owns the
 * event) or fails with a duplicate-key error (someone already claimed it). This
 * is safe under CONCURRENT webhook deliveries, unlike a find-then-insert race.
 *
 * Fails OPEN (returns true) on an unrecognised storage error, so a database
 * blip can never silently drop a customer message.
 */
export async function claimWebhookEventOnce(
  eventKey: string,
  doc: JsonDoc
): Promise<boolean> {
  try {
    await _webhookEventsCollection.insertOne({ _id: eventKey, ...doc });
    return true;
  } catch (err: any) {
    const msg = String(err?.message || '').toLowerCase();
    const name = String(err?.name || '');
    if (
      msg.includes('already exists') ||
      msg.includes('duplicate') ||
      msg.includes('unique') ||
      msg.includes('conflict') ||
      name === 'DuplicateKeyError'
    ) {
      return false;
    }
    console.error('[astra] claimWebhookEventOnce failed (proceeding without dedupe):', err);
    return true;
  }
}

const db = realDb || {
  collection: (name: string) => getCollection(name),
  createCollection: async () => {},
};

export default db;
