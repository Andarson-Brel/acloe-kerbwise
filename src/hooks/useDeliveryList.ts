import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchDeliveryPage } from '../api/deliveries';
import { Delivery } from '../types/delivery';
import { readErrorMessage } from '../utils/errors';

export interface DeliveryListState {
  deliveries: Delivery[];
  /** True until the first page has loaded or failed. */
  initialLoading: boolean;
  /** Error for the first page when nothing is loaded yet. */
  initialError: string | null;
  loadingMore: boolean;
  /** Error for a later page; earlier records stay on screen. */
  pageError: string | null;
  refreshing: boolean;
  /** Error from a pull-to-refresh; the previous list stays on screen. */
  refreshError: string | null;
  /** The server said there is no next page. */
  complete: boolean;
  /** Records the app could not read (no usable id), across loaded pages. */
  skipped: number;
  /** Today's date in London by the server's clock, or null until a page says. Never the phone's date. */
  serverToday: string | null;
}

const initialState: DeliveryListState = {
  deliveries: [],
  initialLoading: true,
  initialError: null,
  loadingMore: false,
  pageError: null,
  refreshing: false,
  refreshError: null,
  complete: false,
  skipped: 0,
  serverToday: null,
};

/**
 * Merges a page into the list by id. A record already on screen is updated in place (no
 * duplicate card, no jump); new ids are appended. The API's order may shift between requests,
 * so ids, not positions, are the identity.
 */
export function mergeById(existing: Delivery[], incoming: Delivery[]): Delivery[] {
  const index = new Map(existing.map((d, i) => [d.id, i]));
  const out = existing.slice();
  for (const d of incoming) {
    const at = index.get(d.id);
    if (at === undefined) {
      index.set(d.id, out.length);
      out.push(d);
    } else {
      out[at] = d;
    }
  }
  return out;
}

/**
 * @param options.loadAll Keep fetching pages, one at a time, until the server says there are no
 * more, instead of waiting for the courier to scroll. The app uses this so the totals ("X of Y
 * delivered", cash to collect) describe the whole round, not just the first page. It never
 * retries a failed page on its own: that stays the courier's tap.
 */
export function useDeliveryList(options: { loadAll?: boolean } = {}) {
  const { loadAll = false } = options;
  const [state, setState] = useState<DeliveryListState>(initialState);
  const cursor = useRef<number | null>(null);
  const complete = useRef(false);
  // One page request at a time. Set synchronously so duplicate onEndReached calls are ignored.
  const inFlight = useRef(false);
  // Bumped by refresh; responses from an older generation are dropped.
  const generation = useRef(0);

  const loadMore = useCallback(async () => {
    if (inFlight.current || complete.current) return;
    inFlight.current = true;
    const gen = generation.current;
    const isFirst = cursor.current === null;
    setState((s) => ({ ...s, loadingMore: !isFirst, pageError: null, initialError: null }));
    try {
      const page = await fetchDeliveryPage(cursor.current);
      if (gen !== generation.current) return;
      cursor.current = page.next;
      complete.current = page.next === null;
      setState((s) => ({
        ...s,
        deliveries: mergeById(s.deliveries, page.items),
        initialLoading: false,
        loadingMore: false,
        // A page arrived, so Kerbwise is reachable again; an earlier refresh failure no longer applies.
        refreshError: null,
        complete: complete.current,
        skipped: s.skipped + page.skipped,
        serverToday: page.serverToday ?? s.serverToday,
      }));
    } catch (e) {
      if (gen !== generation.current) return;
      const message = readErrorMessage(e);
      setState((s) =>
        s.deliveries.length === 0
          ? { ...s, initialLoading: false, loadingMore: false, initialError: message }
          : { ...s, loadingMore: false, pageError: message },
      );
    } finally {
      if (gen === generation.current) inFlight.current = false;
    }
  }, []);

  /**
   * Pull-to-refresh: reloads from the first page. The current list stays visible until the
   * new first page arrives; on failure it is kept and an error is shown.
   */
  const refresh = useCallback(async () => {
    const gen = ++generation.current;
    inFlight.current = true;
    setState((s) => ({ ...s, refreshing: true, refreshError: null, pageError: null }));
    try {
      const page = await fetchDeliveryPage(null);
      if (gen !== generation.current) return;
      cursor.current = page.next;
      complete.current = page.next === null;
      setState((s) => ({
        ...s,
        deliveries: mergeById([], page.items),
        initialLoading: false,
        initialError: null,
        refreshing: false,
        loadingMore: false,
        complete: complete.current,
        skipped: page.skipped,
        serverToday: page.serverToday ?? s.serverToday,
      }));
    } catch (e) {
      if (gen !== generation.current) return;
      const message = readErrorMessage(e);
      setState((s) =>
        s.deliveries.length === 0
          ? { ...s, refreshing: false, initialLoading: false, initialError: message }
          : { ...s, refreshing: false, refreshError: message },
      );
    } finally {
      if (gen === generation.current) inFlight.current = false;
    }
  }, []);

  /** Applies a server-confirmed change (e.g. delivered) to the row already on screen. */
  const applyServerUpdate = useCallback((update: Delivery) => {
    setState((s) =>
      s.deliveries.some((d) => d.id === update.id) ? { ...s, deliveries: mergeById(s.deliveries, [update]) } : s,
    );
  }, []);

  useEffect(() => {
    void loadMore();
  }, [loadMore]);

  // Load the rest of the round as soon as each page lands. Stops on the last page, on any error,
  // and while a refresh is running (the refresh starts again from the first page).
  const { initialLoading, loadingMore, pageError, refreshing, refreshError, deliveries } = state;
  const done = state.complete;
  useEffect(() => {
    if (!loadAll || initialLoading || loadingMore || done || pageError || refreshing || refreshError) return;
    if (deliveries.length === 0) return;
    void loadMore();
  }, [loadAll, initialLoading, loadingMore, done, pageError, refreshing, refreshError, deliveries.length, loadMore]);

  return { ...state, loadMore, refresh, applyServerUpdate };
}
