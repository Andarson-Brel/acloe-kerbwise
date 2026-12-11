import { cashRequirement, parseDeliveryDetail } from '../types/delivery';
import { formatPence, parseCashInput, penceToPounds, poundsToPence } from '../utils/money';
import { buildTelUrl } from '../utils/phone';
import { detailJson } from '../test-support/fakeFetch';

describe('money', () => {
  test.each([
    ['12', 1200],
    ['12.5', 1250],
    ['12.50', 1250],
    ['£12.50', 1250],
    [' 0.05 ', 5],
    ['151.99', 15199],
    ['114.9', 11490],
  ])('parses %p as %p pence', (input, pence) => expect(parseCashInput(input)).toBe(pence));

  test.each(['', '12.505', '-5', '1e3', '12,50', '12.', '.5', 'abc', 'NaN', '1 2', '12.5.0'])("rejects %p", (input: string) =>
    expect(parseCashInput(input)).toBeNull(),
  );

  test('API pounds <-> pence round-trip without float drift', () => {
    for (const pounds of [40, 77.5, 114.9, 151.99, 188.25, 0.1, 0.29, 1234.56]) {
      const pence = poundsToPence(pounds)!;
      expect(Number.isInteger(pence)).toBe(true);
      expect(penceToPounds(pence)).toBe(pounds);
    }
  });

  test('unknown amounts stay unknown', () => {
    expect(poundsToPence(undefined)).toBeNull();
    expect(poundsToPence('12.50')).toBeNull();
    expect(poundsToPence(NaN)).toBeNull();
    expect(poundsToPence(-1)).toBeNull();
    expect(poundsToPence(1.005)).toBeNull();
  });

  test('formats pence', () => {
    expect(formatPence(7750)).toBe('£77.50');
    expect(formatPence(5)).toBe('£0.05');
    expect(formatPence(123456)).toBe('£1,234.56');
  });
});

describe('payment requirement', () => {
  test('paymentMode decides, not a zero amount', () => {
    expect(cashRequirement(parseDeliveryDetail(detailJson({ paymentMode: 'paid', amount: 225, cashDue: 0 }))!)).toEqual({ kind: 'paid' });
    expect(cashRequirement(parseDeliveryDetail(detailJson({ paymentMode: 'cash', amount: 0, cashDue: 0 }))!)).toEqual({
      kind: 'cash',
      duePence: 0,
    });
    expect(cashRequirement(parseDeliveryDetail(detailJson({ paymentMode: undefined }))!).kind).toBe('unknown');
  });

  test('cash needs a known, consistent amount', () => {
    expect(cashRequirement(parseDeliveryDetail(detailJson({ amount: undefined, cashDue: undefined }))!).kind).toBe('unknown');
    expect(cashRequirement(parseDeliveryDetail(detailJson({ amount: 10, cashDue: 12 }))!).kind).toBe('unknown');
    expect(cashRequirement(parseDeliveryDetail(detailJson({ amount: undefined, cashDue: 12 }))!)).toEqual({ kind: 'cash', duePence: 1200 });
  });
});

describe('call customer', () => {
  test('builds a tel: URL from a valid number', () => {
    expect(buildTelUrl('+447400000000')).toBe('tel:+447400000000');
    expect(buildTelUrl('+44 7400 000 000')).toBe('tel:+447400000000');
  });
  test.each([undefined, null, '', 'call me', '+44', '12345678901234567', 'tel:+447400000000;evil'])("rejects %p", (v: unknown) =>
    expect(buildTelUrl(v)).toBeNull(),
  );
});
