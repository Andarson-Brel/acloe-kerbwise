import { Delivery, DeliveryDetail, parseDelivery, parseDeliveryDetail } from '../types/delivery';
import { penceToPounds } from '../utils/money';
import { londonDateFromHttpDate } from '../utils/time';
import { config, HttpError, NetworkError, request } from './client';

export const PAGE_SIZE = 25; // The API's maximum page size.

export interface DeliveryPage {
  items: Delivery[];
  /** Cursor for the next page, or null on the last page. */
  next: number | null;
  /** Records dropped because they had no usable id. */
  skipped: number;
  /** Today's date in London by the server's clock (from its Date header), or null. */
  serverToday: string | null;
}

/** GET /deliveries?limit=25[&after=cursor]. Throws NetworkError or HttpError. */
export async function fetchDeliveryPage(after: number | null): Promise<DeliveryPage> {
  const query = after === null ? `limit=${PAGE_SIZE}` : `limit=${PAGE_SIZE}&after=${encodeURIComponent(after)}`;
  const res = await request(`/deliveries?${query}`);
  if (res.status !== 200) throw new HttpError(res.status, res.body);
  const body = res.body as { items?: unknown; next?: unknown } | null;
  if (!body || !Array.isArray(body.items)) throw new HttpError(res.status, res.body);
  const { next } = body;
  if (next !== null && !(typeof next === 'number' && Number.isInteger(next) && next >= 0)) {
    throw new HttpError(res.status, res.body);
  }
  const items: Delivery[] = [];
  let skipped = 0;
  for (const raw of body.items) {
    const d = parseDelivery(raw);
    if (d) items.push(d);
    else skipped += 1;
  }
  return { items, next, skipped, serverToday: londonDateFromHttpDate(res.date) };
}

export type DetailResult = { kind: 'ok'; delivery: DeliveryDetail } | { kind: 'not_found' };

/** GET /deliveries/:id. Throws NetworkError or HttpError for anything but 200/404. */
export async function fetchDeliveryDetail(id: number): Promise<DetailResult> {
  const res = await request(`/deliveries/${id}`);
  if (res.status === 404) return { kind: 'not_found' };
  if (res.status !== 200) throw new HttpError(res.status, res.body);
  const delivery = parseDeliveryDetail(res.body);
  if (!delivery || delivery.id !== id) throw new HttpError(res.status, res.body);
  return { kind: 'ok', delivery };
}

export type CompleteOutcome =
  /** 200 with status delivered: the server recorded the delivery. */
  | { kind: 'confirmed' }
  /** 409: state conflict (e.g. already delivered). Must re-read state from the server. */
  | { kind: 'conflict'; code: string | null }
  /** 422 cash_mismatch: definitive refusal, nothing was recorded. */
  | { kind: 'cash_mismatch'; expectedPence: number | null }
  /** Other definitive refusals (other 4xx). Nothing was recorded. */
  | { kind: 'rejected'; status: number }
  | { kind: 'not_found' }
  /** No trustworthy answer: the server may or may not have recorded it. Reconcile, never replay. */
  | { kind: 'uncertain'; reason: 'timeout' | 'offline' | 'server_error' | 'busy' | 'bad_response' };

/**
 * POST /deliveries/:id/complete — sent exactly once per call, never retried here.
 * deliveredAt is deliberately omitted: some couriers' phone clocks are wrong, and the server
 * then uses its own receive time. Omitting it also keeps a deliberate retry's body identical
 * for the same Idempotency-Key.
 */
export async function completeDelivery(
  id: number,
  cashPence: number,
  idempotencyKey: string,
): Promise<CompleteOutcome> {
  let res;
  try {
    res = await request(`/deliveries/${id}/complete`, {
      method: 'POST',
      body: { cashCollected: penceToPounds(cashPence) },
      headers: { 'Idempotency-Key': idempotencyKey },
      timeoutMs: config.writeTimeoutMs,
    });
  } catch (e) {
    if (e instanceof NetworkError) return { kind: 'uncertain', reason: e.reason };
    throw e;
  }
  const body = (typeof res.body === 'object' && res.body !== null ? res.body : {}) as Record<string, unknown>;
  switch (true) {
    case res.status === 200:
      return body.status === 'delivered' && body.id === id
        ? { kind: 'confirmed' }
        : { kind: 'uncertain', reason: 'bad_response' };
    case res.status === 409:
      return { kind: 'conflict', code: typeof body.code === 'string' ? body.code : null };
    case res.status === 422 && body.code === 'cash_mismatch': {
      const expected = body.expected;
      const expectedPence =
        typeof expected === 'number' && Number.isFinite(expected) && expected >= 0 ? Math.round(expected * 100) : null;
      return { kind: 'cash_mismatch', expectedPence };
    }
    case res.status === 404:
      return { kind: 'not_found' };
    // 429 and 5xx: we treat these as "unknown" rather than "failed", because a busy or failing
    // server may still have applied the write. The app checks the delivery before any retry.
    case res.status === 429:
      return { kind: 'uncertain', reason: 'busy' };
    case res.status >= 500:
      return { kind: 'uncertain', reason: 'server_error' };
    case res.status >= 400:
      return { kind: 'rejected', status: res.status };
    default:
      return { kind: 'uncertain', reason: 'bad_response' };
  }
}
