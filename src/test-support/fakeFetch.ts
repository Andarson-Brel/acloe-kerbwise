// A scripted stand-in for global.fetch. Tests mock transport only; app code runs unchanged.

export interface RecordedCall {
  method: string;
  path: string;
  headers: Record<string, string>;
  body: unknown;
}

export type Reply = { status: number; body?: unknown } | { networkError: true } | Promise<{ status: number; body?: unknown }>;
type Handler = (call: RecordedCall) => Reply;

export interface FakeServer {
  calls: RecordedCall[];
  posts: () => RecordedCall[];
  gets: (pathPrefix?: string) => RecordedCall[];
  on: (method: string, path: string | RegExp, handler: Handler) => void;
}

export function installFakeFetch(): FakeServer {
  const routes: { method: string; path: string | RegExp; handler: Handler }[] = [];
  const calls: RecordedCall[] = [];

  const fetchMock = jest.fn(async (url: string, init: RequestInit = {}) => {
    const u = new URL(url);
    const call: RecordedCall = {
      method: (init.method ?? 'GET').toUpperCase(),
      path: u.pathname + u.search,
      headers: (init.headers ?? {}) as Record<string, string>,
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
    };
    calls.push(call);
    // Search routes from the last added, so a test can override an earlier default.
    const route = [...routes]
      .reverse()
      .find((r) => r.method === call.method && (typeof r.path === 'string' ? call.path === r.path : r.path.test(call.path)));
    if (!route) throw new Error(`No fake route for ${call.method} ${call.path}`);
    const reply = await route.handler(call);
    if ('networkError' in reply) throw new TypeError('Network request failed');
    const text = reply.body === undefined ? '' : JSON.stringify(reply.body);
    return { status: reply.status, text: async () => text } as unknown as Response;
  });
  (globalThis as unknown as { fetch: unknown }).fetch = fetchMock;

  return {
    calls,
    posts: () => calls.filter((c) => c.method === 'POST'),
    gets: (prefix = '') => calls.filter((c) => c.method === 'GET' && c.path.startsWith(prefix)),
    on: (method, path, handler) => routes.push({ method, path, handler }),
  };
}

export function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

/** A delivery as GET /deliveries/:id returns it in calm mode (fixture-shaped, fictional data). */
export function detailJson(overrides: Record<string, unknown> = {}) {
  return {
    id: 7,
    customerName: 'Test Customer',
    phone: '+447400000007',
    address: { line1: '1 Test Street', area: 'Hackney', landmark: 'green door' },
    items: 2,
    amount: 77.5,
    currency: 'GBP',
    paymentMode: 'cash',
    status: 'assigned',
    scheduledAt: '2026-12-10T12:00:00Z',
    channel: 'website',
    cashDue: 77.5,
    notes: '',
    ...overrides,
  };
}

export function listItem(id: number, overrides: Record<string, unknown> = {}) {
  const { cashDue: _c, notes: _n, ...rest } = detailJson({ id, ...overrides });
  return rest;
}
