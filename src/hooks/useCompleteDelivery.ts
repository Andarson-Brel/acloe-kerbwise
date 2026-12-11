import { randomUUID } from 'expo-crypto';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { completeDelivery, fetchDeliveryDetail } from '../api/deliveries';
import { clearPending, getPending, isKeyReusable, PendingAttempt, savePending } from '../api/pendingStore';
import { DeliveryDetail } from '../types/delivery';
import { formatPence } from '../utils/money';

/**
 * idle        nothing sent (or a corrected amount may be sent as a new attempt)
 * submitting  one POST in flight
 * reconciling reading GET /deliveries/:id to learn the real outcome
 * uncertain   the outcome is unknown and the server could not be reached to check
 * retryable   the server confirms the delivery is NOT recorded; the courier may retry on purpose
 * rejected    the server definitively refused; nothing was recorded
 * delivered   the server confirmed the delivery (by a 200 or by a fresh read)
 */
export type CompletionState =
  | { phase: 'idle' }
  | { phase: 'submitting' }
  | { phase: 'reconciling' }
  | { phase: 'uncertain'; message: string }
  | { phase: 'retryable'; message: string }
  | { phase: 'rejected'; message: string }
  | { phase: 'delivered'; message: string };

export const MESSAGES = {
  uncertain:
    "We couldn't confirm the update. Don't collect cash again. Check the delivery status before trying again.",
  stillUncertain:
    "Still can't reach Kerbwise, so this delivery is NOT confirmed. Don't collect cash again. Tap Check status when you have signal.",
  retryable:
    'Kerbwise has not recorded this delivery. If you handed it over, tap Try again. Call the office if it keeps failing.',
  deliveredConfirmed: 'Delivered. Kerbwise has recorded it.',
  deliveredFromServer: 'Delivered. Kerbwise already had this delivery recorded.',
  conflictNotDelivered:
    'Kerbwise refused this update and the delivery is not marked delivered. The details have been refreshed. Call the office.',
  notFound: 'This delivery is no longer on Kerbwise. Call the office before handing it over.',
  reassigned:
    "Kerbwise says this delivery now belongs to another courier, so it was not marked delivered. Don't hand it over or collect cash. Call the office.",
  rejectedOther: 'Kerbwise refused this update, so nothing was recorded. Call the office.',
  cashMismatch: (entered: number, expected: number | null) =>
    expected === null
      ? `Kerbwise did not accept ${formatPence(entered)}. Check the amount and try again.`
      : `That amount doesn't match the cash due. Kerbwise expects ${formatPence(expected)}, you entered ${formatPence(entered)}. Count the cash and correct the amount.`,
} as const;

interface Options {
  /** Called with every fresh server read of the delivery. */
  onServerDetail: (detail: DeliveryDetail) => void;
  /** Called once the server has confirmed the delivery is delivered. */
  onDelivered: () => void;
}

async function safely(task: Promise<void>): Promise<void> {
  try {
    await task;
  } catch {
    // Storage failure must not block the courier. The in-memory attempt still protects this session.
  }
}

export function useCompleteDelivery(deliveryId: number, { onServerDetail, onDelivered }: Options) {
  const [state, setState] = useState<CompletionState>({ phase: 'idle' });
  /** Synchronous lock: one courier action produces at most one request. */
  const busy = useRef(false);
  /** The current unconfirmed attempt and its Idempotency-Key. */
  const attempt = useRef<PendingAttempt | null>(null);
  const mounted = useRef(true);
  const callbacks = useRef({ onServerDetail, onDelivered });
  useLayoutEffect(() => {
    callbacks.current = { onServerDetail, onDelivered };
  });

  const set = useCallback((s: CompletionState) => {
    if (mounted.current) setState(s);
  }, []);

  const forgetAttempt = useCallback(async () => {
    attempt.current = null;
    await safely(clearPending(deliveryId));
  }, [deliveryId]);

  /** Reads the authoritative state. Never sends a write. */
  const reconcile = useCallback(
    async (after: 'uncertain' | 'conflict', conflictCode: string | null = null) => {
      set({ phase: 'reconciling' });
      let result;
      try {
        result = await fetchDeliveryDetail(deliveryId);
      } catch {
        set({ phase: 'uncertain', message: after === 'uncertain' ? MESSAGES.stillUncertain : MESSAGES.uncertain });
        return;
      }
      if (result.kind === 'not_found') {
        await forgetAttempt();
        set({ phase: 'rejected', message: MESSAGES.notFound });
        return;
      }
      callbacks.current.onServerDetail(result.delivery);
      if (result.delivery.status === 'delivered') {
        await forgetAttempt();
        set({ phase: 'delivered', message: MESSAGES.deliveredFromServer });
        callbacks.current.onDelivered();
      } else if (after === 'uncertain' && attempt.current) {
        // Not recorded yet. Keep the key: a deliberate retry reuses it, so if the first request
        // is still somewhere in flight the server can still recognise the duplicate.
        set({ phase: 'retryable', message: MESSAGES.retryable });
      } else {
        await forgetAttempt();
        set({
          phase: 'rejected',
          message: conflictCode === 'reassigned' ? MESSAGES.reassigned : MESSAGES.conflictNotDelivered,
        });
      }
    },
    [deliveryId, forgetAttempt, set],
  );

  // After a restart, an unconfirmed attempt for this delivery must be reconciled before anything else.
  useEffect(() => {
    mounted.current = true;
    let cancelled = false;
    (async () => {
      let saved: PendingAttempt | null = null;
      try {
        saved = await getPending(deliveryId);
      } catch {
        saved = null;
      }
      if (cancelled || !saved || busy.current) return;
      attempt.current = saved;
      busy.current = true;
      try {
        await reconcile('uncertain');
      } finally {
        busy.current = false;
      }
    })();
    return () => {
      cancelled = true;
      mounted.current = false;
    };
  }, [deliveryId, reconcile]);

  /**
   * Sends one completion request. cashPence is 0 for paid deliveries.
   * Allowed only from idle, rejected or retryable. Never retries on its own.
   */
  const submit = useCallback(
    async (cashPence: number) => {
      if (busy.current) return;
      busy.current = true;
      try {
        const now = Date.now();
        let current = attempt.current;
        // Reuse the key only for a deliberate retry of the same amount within the key's lifetime.
        // A different amount, or an expired key, is a new attempt with a new key. We only get here
        // after a reconcile showed the delivery is not recorded, so a new key cannot double-record.
        if (!current || current.cashPence !== cashPence || !isKeyReusable(current, now)) {
          current = { deliveryId, idempotencyKey: randomUUID(), cashPence, createdAt: now };
        }
        attempt.current = current;
        set({ phase: 'submitting' });
        // Persist before sending, so a crash mid-request still leads to a reconcile on restart.
        await safely(savePending(current));

        const outcome = await completeDelivery(deliveryId, cashPence, current.idempotencyKey);
        switch (outcome.kind) {
          case 'confirmed':
            await forgetAttempt();
            set({ phase: 'delivered', message: MESSAGES.deliveredConfirmed });
            callbacks.current.onDelivered();
            break;
          case 'conflict':
            await reconcile('conflict', outcome.code);
            break;
          case 'cash_mismatch':
            // Definitive: nothing recorded. The key is dropped; a corrected amount is a new attempt.
            await forgetAttempt();
            set({ phase: 'rejected', message: MESSAGES.cashMismatch(cashPence, outcome.expectedPence) });
            // Refresh what is shown as due, without changing the courier's input.
            try {
              const fresh = await fetchDeliveryDetail(deliveryId);
              if (fresh.kind === 'ok') callbacks.current.onServerDetail(fresh.delivery);
            } catch {
              // The refusal message already tells the courier what to do.
            }
            break;
          case 'not_found':
            await forgetAttempt();
            set({ phase: 'rejected', message: MESSAGES.notFound });
            break;
          case 'rejected':
            await forgetAttempt();
            set({ phase: 'rejected', message: MESSAGES.rejectedOther });
            break;
          case 'uncertain':
            set({ phase: 'uncertain', message: MESSAGES.uncertain });
            await reconcile('uncertain');
            break;
        }
      } finally {
        busy.current = false;
      }
    },
    [deliveryId, forgetAttempt, reconcile, set],
  );

  /** "Check status" button: a read-only reconcile for an unconfirmed attempt. */
  const checkStatus = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      await reconcile('uncertain');
    } finally {
      busy.current = false;
    }
  }, [reconcile]);

  return { state, submit, checkStatus };
}
