/**
 * Builds a tel: URL from the customer's phone field, or null when it is missing or not a
 * plausible phone number. Only digits and a leading "+" are kept, so nothing else can be
 * injected into the URL. This only opens the dialler; the courier still presses call.
 */
export function buildTelUrl(phone: unknown): string | null {
  if (typeof phone !== 'string') return null;
  const cleaned = phone.trim().replace(/[\s\-().]/g, '');
  if (!/^\+?\d{7,15}$/.test(cleaned)) return null;
  return `tel:${cleaned}`;
}
