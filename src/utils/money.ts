// Money is handled as integer pence inside the app. The API speaks pounds as JSON numbers
// with up to two decimals, so conversion happens only at the API boundary.

const MAX_PENCE = 100_000_000; // £1,000,000 — far above any parcel; guards against nonsense values.

/**
 * Converts an API pounds value to integer pence.
 * Returns null unless the value is a finite, non-negative number with at most two decimals.
 * Strings, nulls and other shapes are treated as unknown: we never guess an amount.
 */
export function poundsToPence(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
  const pence = Math.round(value * 100);
  // Reject values with more than two decimals (e.g. 1.005) rather than silently rounding money.
  if (Math.abs(value * 100 - pence) > 1e-6) return null;
  if (pence > MAX_PENCE) return null;
  return pence;
}

const API_DECIMAL = /^\d{1,7}(?:\.\d{1,2})?$/;

/**
 * Reads an amount from the API. Numbers go through poundsToPence. In --real mode the list
 * sends Instagram amounts as decimal strings ("110.00"), so a string is accepted only when it
 * is a plain decimal with at most two places. It is converted digit by digit, never through a
 * float. Anything else ("£110", "1e2", "", "12.345") is null, so the app never guesses money.
 */
export function parseApiAmount(value: unknown): number | null {
  if (typeof value === 'number') return poundsToPence(value);
  if (typeof value !== 'string' || !API_DECIMAL.test(value)) return null;
  const [whole, frac = ''] = value.split('.');
  const pence = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  return pence > MAX_PENCE ? null : pence;
}

/** Converts integer pence to the pounds number the API expects (e.g. 7750 -> 77.5). */
export function penceToPounds(pence: number): number {
  if (!Number.isInteger(pence) || pence < 0) throw new Error('pence must be a non-negative integer');
  return pence / 100;
}

const CASH_INPUT = /^(\d{1,7})(?:\.(\d{1,2}))?$/;

/**
 * Strictly parses what a courier typed into integer pence.
 * Accepts "12", "12.5", "12.50", "£12.50" and surrounding spaces.
 * Rejects commas, negative numbers, more than two decimals, exponents and anything else.
 */
export function parseCashInput(text: string): number | null {
  const cleaned = text.trim().replace(/^£\s*/, '');
  const match = CASH_INPUT.exec(cleaned);
  if (!match) return null;
  const whole = Number(match[1]);
  const fraction = match[2] === undefined ? 0 : Number(match[2].padEnd(2, '0'));
  const pence = whole * 100 + fraction;
  return pence > MAX_PENCE ? null : pence;
}

/** Formats integer pence as "£1,234.50" without floating point arithmetic. */
export function formatPence(pence: number): string {
  const whole = Math.floor(pence / 100);
  const fraction = String(pence % 100).padStart(2, '0');
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `£${grouped}.${fraction}`;
}
