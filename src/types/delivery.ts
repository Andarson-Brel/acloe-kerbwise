import { parseApiAmount } from '../utils/money';

// Types derived from courier-api-notes.md. Parsing is lenient about optional/odd fields so one
// bad record cannot blank the whole screen, but anything money- or status-related that is
// missing or malformed becomes null, and the UI refuses to complete a delivery on null data.

export type PaymentMode = 'cash' | 'paid';
export type DeliveryStatus = 'assigned' | 'out' | 'delivered';

export interface Address {
  line1: string | null;
  area: string | null;
  landmark: string | null;
}

export interface Delivery {
  id: number;
  customerName: string | null;
  phone: string | null;
  address: Address | null;
  /** Number of items in the parcel (the API sends a count, not a list). */
  items: number | null;
  /** Order total in integer pence, or null if the API sent no valid amount. */
  amountPence: number | null;
  currency: string | null;
  paymentMode: PaymentMode | null;
  status: DeliveryStatus | null;
  scheduledAt: string | null;
  channel: string | null;
}

export interface DeliveryDetail extends Delivery {
  /** Cash due in integer pence from GET /deliveries/:id, or null if absent/invalid. */
  cashDuePence: number | null;
  notes: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function str(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function parseAddress(value: unknown): Address | null {
  if (!isRecord(value)) return null;
  return { line1: str(value.line1), area: str(value.area), landmark: str(value.landmark) };
}

/** Parses one Delivery. Returns null only when there is no usable integer id. */
export function parseDelivery(value: unknown): Delivery | null {
  if (!isRecord(value)) return null;
  const { id } = value;
  if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) return null;
  const paymentMode = value.paymentMode === 'cash' || value.paymentMode === 'paid' ? value.paymentMode : null;
  const status =
    value.status === 'assigned' || value.status === 'out' || value.status === 'delivered' ? value.status : null;
  const items = typeof value.items === 'number' && Number.isInteger(value.items) && value.items >= 0 ? value.items : null;
  return {
    id,
    customerName: str(value.customerName),
    phone: str(value.phone),
    address: parseAddress(value.address),
    items,
    amountPence: parseApiAmount(value.amount),
    currency: str(value.currency),
    paymentMode,
    status,
    scheduledAt: str(value.scheduledAt),
    channel: str(value.channel),
  };
}

export function parseDeliveryDetail(value: unknown): DeliveryDetail | null {
  const base = parseDelivery(value);
  if (!base || !isRecord(value)) return null;
  return {
    ...base,
    cashDuePence: parseApiAmount(value.cashDue),
    notes: typeof value.notes === 'string' ? value.notes : null,
  };
}

export type CashRequirement =
  | { kind: 'paid' }
  | { kind: 'cash'; duePence: number }
  | { kind: 'unknown'; reason: string };

/**
 * Decides what the courier must collect. Payment mode alone decides paid vs cash; a zero
 * amount never means "paid". A cash delivery needs a known, consistent amount.
 */
export function cashRequirement(d: Delivery | DeliveryDetail): CashRequirement {
  if (d.paymentMode === 'paid') return { kind: 'paid' };
  if (d.paymentMode !== 'cash') return { kind: 'unknown', reason: 'payment type is missing' };
  if (d.currency !== null && d.currency !== 'GBP') return { kind: 'unknown', reason: 'currency is not GBP' };
  const cashDue = 'cashDuePence' in d ? d.cashDuePence : null;
  const amount = d.amountPence;
  if (cashDue !== null && amount !== null && cashDue !== amount) {
    return { kind: 'unknown', reason: 'the amount and cash due do not match' };
  }
  const due = cashDue ?? amount;
  if (due === null) return { kind: 'unknown', reason: 'the amount due is missing' };
  return { kind: 'cash', duePence: due };
}
