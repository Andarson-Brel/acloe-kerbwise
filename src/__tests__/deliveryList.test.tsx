import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useDeliveryList } from '../hooks/useDeliveryList';
import { deferred, FakeServer, installFakeFetch, listItem } from '../test-support/fakeFetch';

let server: FakeServer;

function range(from: number, to: number) {
  return Array.from({ length: to - from + 1 }, (_, i) => listItem(from + i));
}

/** Calm-mode contract: 60 deliveries, limit 25, cursor `after`, next null on the last page. */
function calmPages() {
  server.on('GET', /^\/deliveries\?limit=25$/, () => ({ status: 200, body: { items: range(1, 25), next: 25 } }));
  server.on('GET', /after=25$/, () => ({ status: 200, body: { items: range(26, 50), next: 50 } }));
  server.on('GET', /after=50$/, () => ({ status: 200, body: { items: range(51, 60), next: null } }));
}

beforeEach(() => {
  server = installFakeFetch();
});

test('loads all 60 deliveries as 25 + 25 + 10 using the next cursor, then stops', async () => {
  calmPages();
  const { result } = await renderHook(() => useDeliveryList());
  await waitFor(() => expect(result.current.deliveries).toHaveLength(25));
  await act(() => result.current.loadMore());
  await act(() => result.current.loadMore());
  await act(() => result.current.loadMore()); // must not request a 4th page

  const ids = result.current.deliveries.map((d) => d.id);
  expect(ids).toHaveLength(60);
  expect(new Set(ids).size).toBe(60);
  expect(result.current.complete).toBe(true);
  expect(server.gets().map((c) => c.path)).toEqual([
    '/deliveries?limit=25',
    '/deliveries?limit=25&after=25',
    '/deliveries?limit=25&after=50',
  ]);
});

test('concurrent end-of-list events trigger only one page request', async () => {
  calmPages();
  const { result } = await renderHook(() => useDeliveryList());
  await waitFor(() => expect(result.current.deliveries).toHaveLength(25));
  const second = deferred<{ status: number; body?: unknown }>();
  server.on('GET', /after=25$/, () => second.promise);
  await act(async () => {
    void result.current.loadMore();
    void result.current.loadMore();
    void result.current.loadMore();
  });
  expect(server.gets('/deliveries?limit=25&after=25')).toHaveLength(1);
  await act(async () => second.resolve({ status: 200, body: { items: range(26, 50), next: 50 } }));
  expect(result.current.deliveries).toHaveLength(50);
});

test('a failed next page keeps earlier records and can be retried without duplicates', async () => {
  calmPages();
  server.on('GET', /after=25$/, () => ({ networkError: true }));
  const { result } = await renderHook(() => useDeliveryList());
  await waitFor(() => expect(result.current.deliveries).toHaveLength(25));
  await act(() => result.current.loadMore());
  expect(result.current.deliveries).toHaveLength(25);
  expect(result.current.pageError).toMatch(/No connection/);

  server.on('GET', /after=25$/, () => ({ status: 200, body: { items: range(26, 50), next: 50 } }));
  await act(() => result.current.loadMore());
  await act(() => result.current.loadMore());
  expect(result.current.pageError).toBeNull();
  const ids = result.current.deliveries.map((d) => d.id);
  expect(new Set(ids).size).toBe(60);
  expect(ids).toHaveLength(60);
});

test('overlapping pages (order shifted between requests) do not create duplicate rows', async () => {
  server.on('GET', /^\/deliveries\?limit=25$/, () => ({ status: 200, body: { items: range(1, 25), next: 25 } }));
  // The list shifted: page 2 repeats ids 20-25 with fresher data.
  server.on('GET', /after=25$/, () => ({
    status: 200,
    body: { items: [...range(20, 24), listItem(25, { status: 'delivered' }), ...range(26, 44)], next: null },
  }));
  const { result } = await renderHook(() => useDeliveryList());
  await waitFor(() => expect(result.current.deliveries).toHaveLength(25));
  await act(() => result.current.loadMore());
  const ids = result.current.deliveries.map((d) => d.id);
  expect(ids).toHaveLength(44);
  expect(new Set(ids).size).toBe(44);
  expect(result.current.deliveries.find((d) => d.id === 25)?.status).toBe('delivered');
});

test('a stale page response that arrives after a refresh is ignored', async () => {
  calmPages();
  const { result } = await renderHook(() => useDeliveryList());
  await waitFor(() => expect(result.current.deliveries).toHaveLength(25));
  const slow = deferred<{ status: number; body?: unknown }>();
  server.on('GET', /after=25$/, () => slow.promise);
  await act(async () => {
    void result.current.loadMore();
  });
  await act(() => result.current.refresh());
  await act(async () => slow.resolve({ status: 200, body: { items: range(26, 50), next: 50 } }));
  expect(result.current.deliveries.map((d) => d.id)).toEqual(range(1, 25).map((d) => d.id));
});

test('first-page failure shows an error state; a record with a missing amount does not crash the list', async () => {
  server.on('GET', /^\/deliveries\?limit=25$/, () => ({ status: 503, body: {} }));
  const { result } = await renderHook(() => useDeliveryList());
  await waitFor(() => expect(result.current.initialError).toMatch(/busy/));
  expect(result.current.deliveries).toHaveLength(0);

  server.on('GET', /^\/deliveries\?limit=25$/, () => ({
    status: 200,
    body: { items: [listItem(1), listItem(2, { amount: undefined }), { nope: true }], next: null },
  }));
  await act(() => result.current.loadMore());
  expect(result.current.deliveries.map((d) => d.id)).toEqual([1, 2]);
  expect(result.current.deliveries[1].amountPence).toBeNull();
  expect(result.current.skipped).toBe(1);
});

test('true empty day', async () => {
  server.on('GET', /^\/deliveries\?limit=25$/, () => ({ status: 200, body: { items: [], next: null } }));
  const { result } = await renderHook(() => useDeliveryList());
  await waitFor(() => expect(result.current.initialLoading).toBe(false));
  expect(result.current.deliveries).toHaveLength(0);
  expect(result.current.complete).toBe(true);
  expect(result.current.initialError).toBeNull();
});
