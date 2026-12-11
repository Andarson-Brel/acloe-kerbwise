// Regression tests for behaviour observed against `node courier-server.js --real` (Step 2).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { DeliveryDetailScreen } from '../screens/DeliveryDetailScreen';
import { detailJson, FakeServer, installFakeFetch, listItem } from '../test-support/fakeFetch';
import { cashRequirement, parseDelivery, parseDeliveryDetail } from '../types/delivery';
import { parseApiAmount } from '../utils/money';
import { formatDay, londonDateFromHttpDate, londonTime, otherDayLabel } from '../utils/time';

jest.mock('expo-crypto', () => ({ randomUUID: () => 'key-real' }));

describe('amounts sent as decimal strings (Instagram orders in --real)', () => {
  test('a plain decimal string is read exactly, digit by digit', () => {
    expect(parseApiAmount('110.00')).toBe(11000);
    expect(parseApiAmount('69.9')).toBe(6990);
    expect(parseApiAmount('256.99')).toBe(25699);
    expect(parseApiAmount('0')).toBe(0);
    expect(parseApiAmount(69.9)).toBe(6990);
  });

  test('anything that is not a plain decimal stays unknown, so money is never guessed', () => {
    for (const bad of ['£110', '1e2', '12.345', ' 110', '110 ', '', '-5', '1,000.00', '.5', '5.']) {
      expect(parseApiAmount(bad)).toBeNull();
    }
  });

  test('a list row with a string amount shows its cash due, and matches the detail', () => {
    const row = parseDelivery(listItem(31, { amount: '110.00', channel: 'instagram' }))!;
    expect(row.amountPence).toBe(11000);
    const detail = parseDeliveryDetail(detailJson({ id: 31, amount: 110, cashDue: 110 }))!;
    expect(cashRequirement(detail)).toEqual({ kind: 'cash', duePence: 11000 });
  });
});

describe('due times', () => {
  test('a time without a zone is London wall-clock time, whatever the phone zone', () => {
    expect(londonTime('2026-12-11T11:30:00')).toEqual({ dateKey: '2026-12-11', hhmm: '11:30', hour: 11 });
  });

  test('a time with a zone is converted to London time (GMT and BST)', () => {
    expect(londonTime('2026-12-11T13:05:00Z')?.hhmm).toBe('13:05');
    expect(londonTime('2026-07-01T12:00:00Z')?.hhmm).toBe('13:00');
  });

  test('impossible or malformed times are unknown', () => {
    expect(londonTime('2026-02-30T10:00:00')).toBeNull();
    expect(londonTime('2026-12-11T25:00:00')).toBeNull();
    expect(londonTime('not a date')).toBeNull();
    expect(londonTime(null)).toBeNull();
  });

  test("the day is shown only when it differs from the server's today", () => {
    const today = londonDateFromHttpDate('Fri, 11 Dec 2026 13:30:08 GMT');
    expect(today).toBe('2026-12-11');
    expect(otherDayLabel(londonTime('2026-12-11T11:30:00'), today)).toBeNull();
    expect(otherDayLabel(londonTime('2026-12-12T11:21:00'), today)).toBe(formatDay('2026-12-12'));
    expect(otherDayLabel(londonTime('2026-12-10T09:00:00Z'), today)).toBe(formatDay('2026-12-10'));
    // No server date yet: no label, and the phone's date is never used instead.
    expect(otherDayLabel(londonTime('2026-12-12T11:21:00'), null)).toBeNull();
  });
});

describe('409 reassigned', () => {
  let server: FakeServer;
  beforeEach(async () => {
    await AsyncStorage.clear();
    server = installFakeFetch();
  });

  test('tells the courier not to hand over or collect cash, and is not shown as delivered', async () => {
    server.on('GET', '/deliveries/14', () => ({ status: 200, body: detailJson({ id: 14, amount: 261.99, cashDue: 261.99 }) }));
    server.on('POST', '/deliveries/14/complete', () => ({
      status: 409,
      body: { code: 'reassigned', message: 'This delivery now belongs to another courier.' },
    }));
    await render(<DeliveryDetailScreen deliveryId={14} onBack={jest.fn()} onServerUpdate={jest.fn()} />);
    await screen.findByTestId('cash-input');
    await fireEvent.changeText(screen.getByTestId('cash-input'), '261.99');
    await fireEvent.press(screen.getByRole('button', { name: 'Mark delivered' }));

    expect(await screen.findByTestId('completion-rejected')).toHaveTextContent(/another courier/);
    expect(screen.getByTestId('completion-rejected')).toHaveTextContent(/Don't hand it over or collect cash/);
    expect(screen.queryByTestId('completion-delivered')).toBeNull();
    expect(server.posts()).toHaveLength(1);
  }, 60_000);
});
