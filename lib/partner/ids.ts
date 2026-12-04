import { PARTNER_STATUSES } from './constants';
import type { PartnerStatus } from './constants';

/** Crockford-style alphabet: no I, O, 0, or 1, so codes survive phone calls. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const PARTNER_CODE_TOTAL_LENGTH = 9;
export const PARTNER_CODE_PATTERN = /^P[A-HJ-NP-Z2-9]{8}$/;
export const PARTNER_REFERENCE_PREFIX = 'NC-';
const STATEMENT_PERIOD_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

function cryptoApi(): Crypto {
  const api = globalThis.crypto;
  if (!api?.randomUUID || !api.getRandomValues) {
    throw new Error('A Web Crypto implementation is required for partner IDs');
  }
  return api;
}

export function newId(prefix: string): string {
  const cleanPrefix = prefix.trim().replace(/:+$/, '');
  if (!cleanPrefix) throw new Error('ID prefix is required');
  return `${cleanPrefix}:${cryptoApi().randomUUID()}`;
}

export function isPartnerStatus(value: unknown): value is PartnerStatus {
  return typeof value === 'string' && (PARTNER_STATUSES as readonly string[]).includes(value);
}

export function partnerIdFor(clerkUserId: string): string {
  const id = clerkUserId.trim();
  if (!id) throw new Error('Clerk user id is required');
  return `partner:${id}`;
}

/** Applications are append-only; a re-apply gets a new application document. */
export function newApplicationId(): string {
  return newId('papp');
}

/**
 * Deterministic per-user attempt key. The first insert wins, so two concurrent
 * submissions cannot create two open applications for the same Clerk account.
 */
export function applicationDocIdFor(clerkUserId: string, attempt: number): string {
  const id = clerkUserId.trim();
  if (!id) throw new Error('Clerk user id is required');
  if (!Number.isInteger(attempt) || attempt < 1) {
    throw new Error('Application attempt must be a positive integer');
  }
  return `papp:${id}:${attempt}`;
}

/** Short, stable reference for support without exposing the full internal id. */
export function applicationReferenceFor(applicationId: string): string {
  const suffix = applicationId.trim().split(':').pop() ?? '';
  if (!suffix) throw new Error('Application id is required');
  return `APP-${suffix.slice(-8).toUpperCase()}`;
}

export function newClickId(): string {
  return newId('pclick');
}

/** One active first-touch attribution per business. */
export function attributionIdFor(businessId: string): string {
  const id = businessId.trim();
  if (!id) throw new Error('Business id is required');
  return `pattr:${id}`;
}

/** One subscription-link document per Paddle subscription. */
export function subscriptionIdFor(subscriptionId: string): string {
  const id = subscriptionId.trim();
  if (!id) throw new Error('Subscription id is required');
  return `psub:${id}`;
}

/** One commission per finalized Paddle transaction (idempotency key). */
export function commissionIdFor(transactionId: string): string {
  const id = transactionId.trim();
  if (!id) throw new Error('Transaction id is required');
  return `pcomm:${id}`;
}

/** One ledger row per Paddle adjustment id, so webhook retries are no-ops. */
export function commissionReversalIdFor(adjustmentId: string): string {
  const id = adjustmentId.trim();
  if (!id) throw new Error('Paddle adjustment id is required');
  return `preversal:${id}`;
}

export function newPayoutId(): string {
  return newId('ppayout');
}

/** One live request guard per partner; duplicate _id insert is the only lock. */
export function payoutGuardIdFor(partnerId: string): string {
  const id = partnerId.trim();
  if (!id) throw new Error('Partner id is required');
  return `ppayoutguard:${id}`;
}

/** Prevents allocating the same commission to two payouts. */
export function payoutItemIdFor(payoutId: string, commissionId: string): string {
  if (!payoutId.trim() || !commissionId.trim()) {
    throw new Error('Payout id and commission id are required');
  }
  return `ppitem:${payoutId.trim()}:${commissionId.trim()}`;
}

export function statementIdFor(partnerId: string, period: string): string {
  if (!partnerId.trim()) throw new Error('Partner id is required');
  if (!STATEMENT_PERIOD_PATTERN.test(period)) throw new Error('Statement period must be YYYY-MM');
  return `pstmt:${partnerId.trim()}:${period}`;
}

export function newAuditId(): string {
  return newId('paudit');
}

export function codeReservationIdFor(code: string): string {
  return `code:${normalizePartnerCode(code)}`;
}

export function normalizePartnerCode(code: string): string {
  return code.trim().toUpperCase();
}

export function isValidPartnerCode(code: string): boolean {
  return PARTNER_CODE_PATTERN.test(normalizePartnerCode(code));
}

function secureRandomByte(): number {
  const bytes = new Uint8Array(1);
  cryptoApi().getRandomValues(bytes);
  return bytes[0];
}

/** Cryptographically generated; callers must still reserve the code in DB. */
export function generatePartnerCode(randomByte: () => number = secureRandomByte): string {
  let suffix = '';
  for (let i = 0; i < 8; i += 1) {
    const byte = randomByte();
    if (!Number.isInteger(byte) || byte < 0 || byte > 255) {
      throw new Error('Random byte must be an integer from 0 to 255');
    }
    suffix += CODE_ALPHABET[byte % CODE_ALPHABET.length];
  }
  return `P${suffix}`;
}

export function makePartnerReference(code: string): string {
  const normalized = normalizePartnerCode(code);
  if (!isValidPartnerCode(normalized)) throw new Error('Invalid partner code');
  return `${PARTNER_REFERENCE_PREFIX}${normalized.slice(1)}`;
}

export function isValidStatementPeriod(period: string): boolean {
  return STATEMENT_PERIOD_PATTERN.test(period);
}
