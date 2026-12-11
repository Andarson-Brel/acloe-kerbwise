// Small fetch wrapper: base URL, auth header, timeout, JSON parsing.
// It never retries anything; callers decide what a failure means.

const DEFAULT_BASE_URL = 'http://10.0.2.2:4000'; // Android emulator -> host machine.

export const config = {
  baseUrl: (process.env.EXPO_PUBLIC_API_BASE_URL ?? DEFAULT_BASE_URL).replace(/\/+$/, ''),
  // Demo token from courier-api-notes.md; not a secret. Overridable for other environments.
  token: process.env.EXPO_PUBLIC_API_TOKEN ?? 'courier-demo-token',
  readTimeoutMs: 15_000,
  writeTimeoutMs: 20_000,
};

/** The request never got a response: we cannot know whether the server acted on it. */
export class NetworkError extends Error {
  constructor(readonly reason: 'timeout' | 'offline') {
    super(reason === 'timeout' ? 'Request timed out' : 'Network request failed');
    this.name = 'NetworkError';
  }
}

/** The server answered with an unexpected status or body. */
export class HttpError extends Error {
  constructor(readonly status: number, readonly body: unknown) {
    super(`HTTP ${status}`);
    this.name = 'HttpError';
  }
}

export interface ApiResponse {
  status: number;
  /** Parsed JSON, or null if the body was empty or not JSON. */
  body: unknown;
  /** The server's Date header, used as the app's only notion of "today". */
  date: string | null;
}

interface RequestOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
}

export async function request(path: string, options: RequestOptions = {}): Promise<ApiResponse> {
  const { method = 'GET', body, headers = {}, timeoutMs = config.readTimeoutMs } = options;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const res = await fetch(`${config.baseUrl}${path}`, {
      method,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${config.token}`,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    let parsed: unknown = null;
    try {
      const text = await res.text();
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = null;
    }
    const date = typeof res.headers?.get === 'function' ? res.headers.get('date') : null;
    return { status: res.status, body: parsed, date };
  } catch {
    throw new NetworkError(timedOut ? 'timeout' : 'offline');
  } finally {
    clearTimeout(timer);
  }
}
