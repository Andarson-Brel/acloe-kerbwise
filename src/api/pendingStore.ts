import AsyncStorage from '@react-native-async-storage/async-storage';

// Persists only the minimum needed to recover an unconfirmed completion after an app restart.
// No customer data (names, addresses, phone numbers) is ever written to the phone.

export interface PendingAttempt {
  deliveryId: number;
  idempotencyKey: string;
  /** The exact amount sent with this key; a deliberate retry must resend the same body. */
  cashPence: number;
  /** Device time when the key was created (Date.now()), used only to measure the key's age. */
  createdAt: number;
}

const STORAGE_KEY = 'kerbwise.pendingCompletions.v1';

/**
 * The API keeps idempotency keys for 24 hours. We stop reusing a key after 23 hours, leaving a
 * margin, because after expiry the server may treat a "retry" as a brand-new request.
 */
export const IDEMPOTENCY_KEY_MAX_AGE_MS = 23 * 60 * 60 * 1000;

export function isKeyReusable(attempt: PendingAttempt, now: number): boolean {
  const age = now - attempt.createdAt;
  // A negative age means the device clock moved backwards; we cannot trust the age then.
  return age >= 0 && age < IDEMPOTENCY_KEY_MAX_AGE_MS;
}

function isAttempt(v: unknown): v is PendingAttempt {
  if (typeof v !== 'object' || v === null) return false;
  const a = v as Record<string, unknown>;
  return (
    typeof a.deliveryId === 'number' &&
    typeof a.idempotencyKey === 'string' &&
    typeof a.cashPence === 'number' &&
    Number.isInteger(a.cashPence) &&
    typeof a.createdAt === 'number'
  );
}

async function readAll(): Promise<Record<string, PendingAttempt>> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return {};
    const out: Record<string, PendingAttempt> = {};
    for (const [k, v] of Object.entries(parsed)) if (isAttempt(v)) out[k] = v;
    return out;
  } catch {
    return {};
  }
}

async function writeAll(all: Record<string, PendingAttempt>): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(all));
}

export async function getPending(deliveryId: number): Promise<PendingAttempt | null> {
  return (await readAll())[String(deliveryId)] ?? null;
}

export async function listPendingIds(): Promise<number[]> {
  return Object.values(await readAll()).map((a) => a.deliveryId);
}

export async function savePending(attempt: PendingAttempt): Promise<void> {
  const all = await readAll();
  all[String(attempt.deliveryId)] = attempt;
  await writeAll(all);
}

export async function clearPending(deliveryId: number): Promise<void> {
  const all = await readAll();
  if (!(String(deliveryId) in all)) return;
  delete all[String(deliveryId)];
  await writeAll(all);
}
