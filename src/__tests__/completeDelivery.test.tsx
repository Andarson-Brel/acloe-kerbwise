import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { useCompleteDelivery } from '../hooks/useCompleteDelivery';
import { IDEMPOTENCY_KEY_MAX_AGE_MS, savePending } from '../api/pendingStore';
import { DeliveryDetailScreen } from '../screens/DeliveryDetailScreen';
import { deferred, detailJson, FakeServer, installFakeFetch } from '../test-support/fakeFetch';

let mockUuidCounter = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `key-${++mockUuidCounter}` }));

let server: FakeServer;

// On a cold Jest cache the first render transforms React Native's components lazily, which can
// take longer than a test's timeout. Warm up once here so the real tests are timed fairly.
beforeAll(async () => {
  installFakeFetch().on('GET', '/deliveries/1', () => ({ status: 200, body: detailJson({ id: 1 }) }));
  const { unmount } = await render(<DeliveryDetailScreen deliveryId={1} onBack={jest.fn()} onServerUpdate={jest.fn()} />);
  await screen.findByTestId('cash-input');
  await unmount();
  await AsyncStorage.clear();
}, 180_000);

beforeEach(async () => {
  mockUuidCounter = 0;
  await AsyncStorage.clear();
  server = installFakeFetch();
});

async function openDetail(detail: Record<string, unknown>) {
  server.on('GET', `/deliveries/${detail.id}`, () => ({ status: 200, body: detail }));
  const onServerUpdate = jest.fn();
  await render(<DeliveryDetailScreen deliveryId={detail.id as number} onBack={jest.fn()} onServerUpdate={onServerUpdate} />);
  await screen.findByText(String(detail.customerName));
  return { onServerUpdate };
}

describe('marking a delivery delivered', () => {
  test('cash delivery, correct amount: one POST with the exact payload; Delivered only after the server confirms', async () => {
    await openDetail(detailJson({ id: 7, amount: 77.5, cashDue: 77.5 }));
    const reply = deferred<{ status: number; body?: unknown }>();
    server.on('POST', '/deliveries/7/complete', () => reply.promise);

    await fireEvent.changeText(screen.getByTestId('cash-input'), '77.50');
    await fireEvent.press(screen.getByRole('button', { name: 'Mark delivered' }));

    expect(server.posts()).toHaveLength(1);
    expect(server.posts()[0].body).toEqual({ cashCollected: 77.5 });
    expect(server.posts()[0].headers['Idempotency-Key']).toBe('key-1');
    // Still waiting for the server: nothing says delivered yet.
    expect(screen.queryByTestId('completion-delivered')).toBeNull();
    expect(screen.getByRole('button', { name: 'Sending…' })).toBeDisabled();

    await act(async () => {
      reply.resolve({ status: 200, body: { id: 7, status: 'delivered', deliveredAt: 'x', receivedAt: 'x' } });
    });
    expect(await screen.findByTestId('completion-delivered')).toHaveTextContent('Delivered. Kerbwise has recorded it.');
    expect(server.posts()).toHaveLength(1);
    expect(await AsyncStorage.getAllKeys().then((k) => AsyncStorage.multiGet(k))).toEqual([
      ['kerbwise.pendingCompletions.v1', '{}'],
    ]);
  });

  test('cash delivery, wrong amount refused by the server: courier-friendly message, not delivered, input kept', async () => {
    // The screen shows £77.50 due, but the server now expects £80.00 (the order changed).
    await openDetail(detailJson({ id: 8, customerName: 'Wrong Amount', amount: 77.5, cashDue: 77.5 }));
    server.on('POST', '/deliveries/8/complete', () => {
      // After refusing, a fresh read shows the server's current amount.
      server.on('GET', '/deliveries/8', () => ({
        status: 200,
        body: detailJson({ id: 8, customerName: 'Wrong Amount', amount: 80, cashDue: 80 }),
      }));
      return { status: 422, body: { code: 'cash_mismatch', expected: 80 } };
    });

    await fireEvent.changeText(screen.getByTestId('cash-input'), '77.50');
    await fireEvent.press(screen.getByRole('button', { name: 'Mark delivered' }));

    expect(await screen.findByTestId('completion-rejected')).toHaveTextContent(
      "That amount doesn't match the cash due. Kerbwise expects £80.00, you entered £77.50. Count the cash and correct the amount.",
    );
    expect(screen.queryByTestId('completion-delivered')).toBeNull();
    expect(screen.getByTestId('cash-input')).toHaveDisplayValue('77.50');
    expect(screen.getByTestId('cash-input')).toBeEnabled();
    expect(server.posts()).toHaveLength(1);

    // A corrected amount is a new attempt with a new Idempotency-Key.
    server.on('POST', '/deliveries/8/complete', () => ({ status: 200, body: { id: 8, status: 'delivered' } }));
    expect(screen.getByText('Collect £80.00 cash')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('cash-input'), '80.00');
    await fireEvent.press(screen.getByRole('button', { name: 'Mark delivered' }));
    expect(await screen.findByTestId('completion-delivered')).toBeTruthy();
    expect(server.posts()).toHaveLength(2);
    expect(server.posts()[1].body).toEqual({ cashCollected: 80 });
    expect(server.posts()[1].headers['Idempotency-Key']).not.toBe(server.posts()[0].headers['Idempotency-Key']);
  });

  test('cash delivery, obviously wrong amount is caught before sending and the input is kept', async () => {
    await openDetail(detailJson({ id: 9, customerName: 'Typo Customer' }));
    await fireEvent.changeText(screen.getByTestId('cash-input'), '7.75');
    await fireEvent.press(screen.getByRole('button', { name: 'Mark delivered' }));
    expect(server.posts()).toHaveLength(0);
    expect(screen.getByTestId('cash-input-error')).toHaveTextContent(
      "That amount doesn't match the cash due. This delivery is £77.50, you entered £7.75. Count the cash and correct the amount.",
    );
    expect(screen.getByTestId('cash-input')).toHaveDisplayValue('7.75');

    await fireEvent.changeText(screen.getByTestId('cash-input'), '77.5.0');
    await fireEvent.press(screen.getByRole('button', { name: 'Mark delivered' }));
    expect(screen.getByTestId('cash-input-error')).toHaveTextContent('Enter the cash you collected, like 12.50');
    expect(server.posts()).toHaveLength(0);
  });

  test('paid delivery: no cash input, sends cashCollected 0', async () => {
    await openDetail(detailJson({ id: 6, customerName: 'Paid Customer', paymentMode: 'paid', amount: 225, cashDue: 0 }));
    server.on('POST', '/deliveries/6/complete', () => ({ status: 200, body: { id: 6, status: 'delivered' } }));

    expect(screen.queryByTestId('cash-input')).toBeNull();
    expect(screen.getByText('Do not collect any money.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Mark delivered (already paid)' }));

    expect(await screen.findByTestId('completion-delivered')).toBeTruthy();
    expect(server.posts()).toHaveLength(1);
    expect(server.posts()[0].body).toEqual({ cashCollected: 0 });
  });

  test('rapid double tap produces exactly one POST (synchronous lock, not just a disabled button)', async () => {
    server.on('POST', '/deliveries/7/complete', () => ({ status: 200, body: { id: 7, status: 'delivered' } }));
    const { result } = await renderHook(() => useCompleteDelivery(7, { onServerDetail: jest.fn(), onDelivered: jest.fn() }));
    await act(async () => {
      // Two taps in the same tick, before React re-renders with the disabled state.
      void result.current.submit(7750);
      void result.current.submit(7750);
      await Promise.resolve();
    });
    await waitFor(() => expect(result.current.state.phase).toBe('delivered'));
    expect(server.posts()).toHaveLength(1);
  });

  test('lost connection after submit: no automatic replay; reconciles with GET; deliberate retry reuses the key', async () => {
    await openDetail(detailJson({ id: 7 }));
    server.on('POST', '/deliveries/7/complete', () => ({ networkError: true }));

    await fireEvent.changeText(screen.getByTestId('cash-input'), '77.50');
    await fireEvent.press(screen.getByRole('button', { name: 'Mark delivered' }));

    // Reconcile read the server (still not delivered) and offered a deliberate retry.
    expect(await screen.findByTestId('completion-retryable')).toHaveTextContent(/Kerbwise has not recorded this delivery\./);
    expect(server.posts()).toHaveLength(1);
    expect(server.gets('/deliveries/7')).toHaveLength(2); // initial load + reconcile
    expect(screen.queryByTestId('completion-delivered')).toBeNull();
    expect(screen.getByTestId('cash-input')).toHaveDisplayValue('77.50');

    server.on('POST', '/deliveries/7/complete', () => ({ status: 200, body: { id: 7, status: 'delivered' } }));
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('completion-delivered')).toBeTruthy();
    expect(server.posts()).toHaveLength(2);
    expect(server.posts()[1].headers['Idempotency-Key']).toBe(server.posts()[0].headers['Idempotency-Key']);
  });

  test('timeout where the server did record it: reconcile shows Delivered without sending again', async () => {
    await openDetail(detailJson({ id: 7 }));
    server.on('POST', '/deliveries/7/complete', () => {
      // The server applies the write, but the answer never reaches the phone.
      server.on('GET', '/deliveries/7', () => ({ status: 200, body: detailJson({ id: 7, status: 'delivered' }) }));
      return { networkError: true };
    });
    await fireEvent.changeText(screen.getByTestId('cash-input'), '77.50');
    await fireEvent.press(screen.getByRole('button', { name: 'Mark delivered' }));

    expect(await screen.findByTestId('completion-delivered')).toHaveTextContent(/Kerbwise already had this delivery recorded/);
    expect(server.posts()).toHaveLength(1);
  });

  test('outcome unknown and server unreachable: stays "not confirmed" with a Check status action, never a resend', async () => {
    await openDetail(detailJson({ id: 7 }));
    server.on('POST', '/deliveries/7/complete', () => {
      server.on('GET', '/deliveries/7', () => ({ networkError: true }));
      return { status: 503, body: {} };
    });
    await fireEvent.changeText(screen.getByTestId('cash-input'), '77.50');
    await fireEvent.press(screen.getByRole('button', { name: 'Mark delivered' }));

    expect(await screen.findByTestId('completion-uncertain')).toHaveTextContent(/NOT confirmed/);
    expect(screen.queryByRole('button', { name: 'Mark delivered' })).toBeNull();
    expect(screen.getByTestId('cash-input')).not.toBeEnabled();
    expect(server.posts()).toHaveLength(1);

    server.on('GET', '/deliveries/7', () => ({ status: 200, body: detailJson({ id: 7, status: 'delivered' }) }));
    await fireEvent.press(screen.getByRole('button', { name: 'Check status' }));
    expect(await screen.findByTestId('completion-delivered')).toBeTruthy();
    expect(server.posts()).toHaveLength(1);
  });

  test('409 conflict refreshes from the server and shows its real state instead of an error', async () => {
    const { onServerUpdate } = await openDetail(detailJson({ id: 7 }));
    server.on('POST', '/deliveries/7/complete', () => {
      server.on('GET', '/deliveries/7', () => ({ status: 200, body: detailJson({ id: 7, status: 'delivered' }) }));
      return { status: 409, body: { code: 'already_delivered', deliveredAt: null } };
    });
    await fireEvent.changeText(screen.getByTestId('cash-input'), '77.50');
    await fireEvent.press(screen.getByRole('button', { name: 'Mark delivered' }));

    expect(await screen.findByTestId('completion-delivered')).toBeTruthy();
    expect(server.posts()).toHaveLength(1);
    expect(onServerUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ id: 7, status: 'delivered' }));
  });

  test('409 while the server still says not delivered is shown as a refusal, not as delivered', async () => {
    await openDetail(detailJson({ id: 7 }));
    server.on('POST', '/deliveries/7/complete', () => ({ status: 409, body: { code: 'conflict' } }));
    await fireEvent.changeText(screen.getByTestId('cash-input'), '77.50');
    await fireEvent.press(screen.getByRole('button', { name: 'Mark delivered' }));
    expect(await screen.findByTestId('completion-rejected')).toHaveTextContent(/not marked delivered/);
    expect(screen.queryByTestId('completion-delivered')).toBeNull();
  });

  test('after an app restart an unconfirmed attempt is reconciled first, and a retry reuses its key', async () => {
    await savePending({ deliveryId: 7, idempotencyKey: 'saved-key', cashPence: 7750, createdAt: Date.now() - 60_000 });
    await openDetail(detailJson({ id: 7 }));

    expect(await screen.findByTestId('completion-retryable')).toBeTruthy();
    expect(server.posts()).toHaveLength(0); // nothing was replayed on start-up

    server.on('POST', '/deliveries/7/complete', () => ({ status: 200, body: { id: 7, status: 'delivered' } }));
    await fireEvent.changeText(screen.getByTestId('cash-input'), '77.50');
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByTestId('completion-delivered');
    expect(server.posts()[0].headers['Idempotency-Key']).toBe('saved-key');
  });

  test('a key older than the 24-hour retention (with margin) is not reused after reconciliation', async () => {
    await savePending({
      deliveryId: 7,
      idempotencyKey: 'old-key',
      cashPence: 7750,
      createdAt: Date.now() - IDEMPOTENCY_KEY_MAX_AGE_MS - 1,
    });
    await openDetail(detailJson({ id: 7 }));
    await screen.findByTestId('completion-retryable');

    server.on('POST', '/deliveries/7/complete', () => ({ status: 200, body: { id: 7, status: 'delivered' } }));
    await fireEvent.changeText(screen.getByTestId('cash-input'), '77.50');
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByTestId('completion-delivered');
    expect(server.posts()[0].headers['Idempotency-Key']).toBe('key-1');
  });

  test('cash delivery with no known amount cannot be completed', async () => {
    await openDetail(detailJson({ id: 31, customerName: 'No Amount', amount: undefined, cashDue: undefined }));
    expect(screen.getByText(/Payment can't be checked: the amount due is missing/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Mark delivered' })).toBeNull();
    expect(screen.queryByTestId('cash-input')).toBeNull();
  });
});
