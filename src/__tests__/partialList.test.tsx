// The list header must never present part of the round as the whole day (Step 2 review and
// Android testing): the app loads every page up front, says when it is still loading, and warns
// at the top, next to the totals, when a page or refresh failed.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useDeliveryList } from '../hooks/useDeliveryList';
import { DeliveryListScreen } from '../screens/DeliveryListScreen';
import { deferred, FakeServer, installFakeFetch, listItem } from '../test-support/fakeFetch';

let server: FakeServer;
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => listItem(from + i));
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

function Harness() {
  // Same options as App.tsx.
  const list = useDeliveryList({ loadAll: true });
  return <DeliveryListScreen list={list} unconfirmedIds={new Set()} onOpen={jest.fn()} />;
}

async function renderList() {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <Harness />
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  server = installFakeFetch();
  server.on('GET', /^\/deliveries\?limit=25$/, () => ({ status: 200, body: { items: range(1, 25), next: 25 } }));
});

test('loads every page without scrolling, and shows no "X of Y" count until the whole list is in', async () => {
  const page2 = deferred<{ status: number; body?: unknown }>();
  server.on('GET', /after=25$/, () => page2.promise);
  await renderList();

  // Page 1 is in and page 2 was requested without any scrolling.
  await screen.findByText('Loading your deliveries…');
  await waitFor(() => expect(server.gets('/deliveries?limit=25&after=25')).toHaveLength(1));
  expect(screen.getByText('Loading the rest of your list… 25 so far')).toBeTruthy();
  expect(screen.queryByText(/of 25 delivered/)).toBeNull();

  await act(async () => page2.resolve({ status: 200, body: { items: range(26, 40), next: null } }));
  expect(await screen.findByText(/ of 40 delivered$/)).toBeTruthy();
  expect(screen.queryByText(/Loading the rest/)).toBeNull();
  expect(screen.getByText("That's all 40 deliveries on your list.")).toBeTruthy();
});

test('a failed page warns at the top that the cash total may be incomplete, and never retries on its own', async () => {
  server.on('GET', /after=25$/, () => ({ networkError: true }));
  await renderList();

  expect(await screen.findByText('Only 25 deliveries loaded')).toBeTruthy();
  expect(screen.getByTestId('partial-list-warning').props.children).toMatch(/cash total may be incomplete/);
  expect(screen.getByText(/delivered, list incomplete$/)).toBeTruthy();
  expect(screen.queryByText(/of 25 delivered/)).toBeNull();
  expect(server.gets('/deliveries?limit=25&after=25')).toHaveLength(1);

  // Retrying from the top loads the rest; the warning goes and nothing is duplicated.
  server.on('GET', /after=25$/, () => ({ status: 200, body: { items: range(26, 40), next: null } }));
  await fireEvent.press(screen.getByRole('button', { name: 'Load the rest' }));
  await waitFor(() => expect(screen.queryByTestId('partial-list-warning')).toBeNull());
  expect(server.gets('/deliveries?limit=25&after=25')).toHaveLength(2);
  expect(await screen.findByText("That's all 40 deliveries on your list.")).toBeTruthy();
});

test('a failed refresh on an incomplete list keeps one warning, and loading resumes once Kerbwise answers', async () => {
  server.on('GET', /after=25$/, () => ({ networkError: true }));
  await renderList();
  await screen.findByText('Only 25 deliveries loaded');

  server.on('GET', /^\/deliveries\?limit=25$/, () => ({ networkError: true }));
  await act(async () => {
    await screen.getByTestId('delivery-list').props.refreshControl.props.onRefresh();
  });
  expect(screen.getByText('Only 25 deliveries loaded')).toBeTruthy();
  // One message, not two: the refresh failure is folded into the warning.
  expect(screen.queryByText(/^Couldn't refresh/)).toBeNull();

  // Kerbwise answers again: one tap loads page 2, and page 3 follows without another tap.
  server.on('GET', /after=25$/, () => ({ status: 200, body: { items: range(26, 50), next: 50 } }));
  server.on('GET', /after=50$/, () => ({ status: 200, body: { items: range(51, 60), next: null } }));
  await fireEvent.press(screen.getByRole('button', { name: 'Load the rest' }));
  expect(await screen.findByText("That's all 60 deliveries on your list.")).toBeTruthy();
  expect(screen.queryByTestId('partial-list-warning')).toBeNull();
  expect(screen.getByText(/ of 60 delivered$/)).toBeTruthy();
});
