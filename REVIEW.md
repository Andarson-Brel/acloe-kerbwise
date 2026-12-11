# Review: "Add the Delivered button" (React Native)

**Verdict: Request changes.** Thanks, Kwesi. The screen is small and easy to read, the idea of retrying on a bad signal is the right instinct, and keeping the API calls in `api.ts` is a good split. The problems below are all about one thing: the app must never let a courier, the office or the customer believe something different from what Kerbwise actually recorded, especially when money is involved. Four of the five block the merge.

## How I checked

- **Line numbers** are counted from the top of each changed file in the PR.
- **Server behaviour** was checked by sending the PR's exact requests to the challenge server in `--real` mode (`node courier-server.js --real`). I didn't change the server.
- **The courier log** (`courier-log-rn.txt`, 12 Nov) was set against the code. Its crash points at `src/DeliveriesScreen.tsx:30:46`, which is the `£{d.amount.toFixed(2)}` line in this PR, so that phone was running this change.

---

## 1. Retrying the POST five times can send duplicates, and turns a recorded delivery into "Error"

- **Priority:** P0
- **Where:** `src/api.ts` lines 21–33 (`markDelivered`): the `for` loop, `if (res.status === 200) return true`, and `catch (e) {}`.

**Scenario.** This is the courier log at 15:12:20.

1. The courier taps Delivered on #33.
2. The first POST gets no answer within 30 s.
3. The loop immediately sends four more POSTs with no pause and no `Idempotency-Key`. All four get `409`.
4. The loop sees "not 200" and returns `false`, and the app shows "Error".

In `--real` I watched the same pattern on #33. The server records the delivery within about 3 s but takes about 25 s to answer, and every repeat then gets `409 already_delivered`. The phone's log doesn't keep the 409 body, so this is very likely what happened to that courier, but it isn't proven.

**Consequence.**

- The courier is told the delivery failed when Kerbwise has probably recorded it. They may tap again, ring the office, or redo the drop and collect cash a second time.
- Without an idempotency key, a server that didn't detect repeats would record the delivery up to five times.
- The loop also:
  - retries answers that will never change (`422`, `404`);
  - hammers the server after a `429 slow_down` or `503`;
  - hides every exception, so we can't tell a dropped signal from a server error.

**Requested change.**

- Send **one** POST per tap, with an `Idempotency-Key` (the API notes say keys are kept for 24 hours). Save the key before sending.
- Treat each answer by its status code:
  - `200`: delivered.
  - `422 cash_mismatch`: a clear refusal; show the expected amount.
  - `409`: look the delivery up with `GET /deliveries/:id` and show what the server says.
  - Timeout, no network, `429`, `5xx`: "Not confirmed". Check with a GET, and never send another POST automatically.
- A retry happens only when the courier taps it, and it reuses the same key.

**Tests.**

- A timeout followed by a GET that says `delivered` shows Delivered and sends exactly one POST.
- `409` is checked with a GET, not shown as "Error".
- A double tap sends one POST.

**Merge blocker: Yes.** It can report a recorded delivery as failed. Without the server's protection it could also record one several times.

## 2. The row disappears before Kerbwise confirms, and failure doesn't bring it back

- **Priority:** P0
- **Where:** `src/DeliveriesScreen.tsx` lines 18–22 (`deliver`): `setDeliveries(...filter...)` runs before `await markDelivered`, then there's a bare `Alert.alert('Error')`.

**Scenario.** The courier taps Delivered in a lift or basement flat with no signal. The row vanishes, and a few seconds later an alert says only "Error". The log shows this at 15:12:22: "delivery 33 removed from the screen", then "showing alert: Error".

**Consequence.**

- On screen the delivery looks done, but the alert says it isn't, and there's no row left to retry from or check.
- The 2-second reload (finding 5) may bring the row back or may not, depending on what the server recorded. The courier sees the delivery flicker without being told why.
- `deliver` also filters a `deliveries` array captured at render time. If a reload lands while the POST is in flight, a row the courier already handled can come back.

**Requested change.**

- Keep the row and show "Sending…" with the button disabled until the server answers.
- Remove or mark it only on a confirmed `200`, or after a GET shows `delivered`.
- If the outcome is unknown, keep the row and show "Not confirmed: don't collect cash again", with a "Check status" action.
- Use a functional update: `setDeliveries((list) => …)`.

**Tests.**

- After a failed or uncertain POST, the row is still on screen with a message that names the delivery.
- No success state is shown before a `200`.

**Merge blocker: Yes.** It shows a state the server hasn't confirmed, which is the exact confusion in the 15:12 log.

## 3. The courier never enters the cash, so wrong amounts can't be caught, and every paid delivery fails

- **Priority:** P0
- **Where:**
  - `src/DeliveriesScreen.tsx` line 20: `markDelivered(d.id, d.amount)`.
  - `src/api.ts` line 27: `cashCollected: cash`.
  - The `Delivery` type, lines 4–10, has no `paymentMode`.

**Scenario.**

- **Cash delivery.** The customer is £10 short, or the courier rounds. The app still reports the full amount due as "collected", because it sends `d.amount` and not what the courier was handed.
- **Paid delivery.** The app sends the order total as cash. In `--real`, a paid delivery POSTed with `cashCollected` equal to its amount got `422 {"code":"cash_mismatch","expected":0}` straight away. With finding 1's loop that becomes five refusals, a vanished row and "Error". This happens for **every** paid delivery.

**Consequence.**

- Hannah asked for the app to stop couriers recording the wrong cash amount. This change records the expected amount whatever was collected, so the weekly cash losses stay hidden.
- Couriers can't complete any already-paid order at all.
- Without `paymentMode`, the screen can't tell a courier "already paid, don't take money", so they may ask a customer to pay twice.

**Requested change.**

- Add `paymentMode` to the type.
- **Cash orders:** ask the courier to type the cash they collected, in pounds and pence. Compare it with `cashDue` from `GET /deliveries/:id` in whole pence, not floats. Block it if it doesn't match.
- **Paid orders:** send `0` and show "Already paid: do not collect money".
- Show the server's `expected` value from a 422.

**Tests.**

- A paid delivery sends `cashCollected: 0`.
- A cash delivery sends exactly what was typed.
- A mismatch is blocked before any request is sent.
- `12.30` and `12.3` are treated as equal.

**Merge blocker: Yes.** It records the wrong cash state and breaks all paid deliveries.

## 4. One unexpected value blanks the whole list (the 15:07 blank screens)

- **Priority:** P1 (it caused the blank screens, so it's still a blocker)
- **Where:**
  - `src/DeliveriesScreen.tsx` line 30: `d.amount.toFixed(2)` and `d.phone.replace('+44', '0')`.
  - `src/api.ts` line 19: `return data.items`, with no checks.

**Scenario.** The log shows it at 15:07:31 and again at 15:07:48. The list page with ids 31–55 loaded, then `TypeError: d.amount.toFixed is not a function (it is undefined)` was thrown at line 30, and the screen went blank.

That wording means `amount` arrived but wasn't a number. If it had been missing, the error would read "cannot read property 'toFixed' of undefined". In `--real` I found 20 orders (ids 31–59, the Instagram ones) whose list `amount` is a string such as `"110.00"`. Calling `.toFixed` on a string throws exactly this error.

Six records also have `phone: null`, and `.replace` on `null` would crash the same way. One bad row throws inside `map`, so the courier loses every delivery on screen, not just that row.

**Consequence.**

- The courier can't see their round.
- When the list does show, the cash figure for those orders may be misread.

**Requested change.**

- Check and convert each record when it arrives in `api.ts`, not in the UI:
  - accept a number or a plain decimal string for `amount`;
  - treat anything else as unknown;
  - allow `phone` to be `null`.
- A row with an unknown amount should still show, labelled "Amount unknown, call the office", and cash completion should be blocked for it.
- Consider an error boundary so a single row can never blank the screen.

**Tests.** Render a list containing a string amount, a missing amount and a `null` phone. All rows show, and no exception is thrown.

**Merge blocker: Yes.** It's the confirmed cause of blank screens in the field.

## 5. The list never shows more than 25 deliveries, and reloads the whole list every 2 seconds, forever

- **Priority:** P1
- **Where:**
  - `src/api.ts` line 13: `?limit=50&page=1`.
  - `src/DeliveriesScreen.tsx` line 10: `setInterval(load, 2000)`, never cleared.
  - Lines 13–16: `load` has no error handling.

**Scenario.**

- **Only 25 rows.** The API pages with `limit` (25 at most) and `after`/`next`. `limit=50&page=1` isn't part of the contract. In `--real` it returns 25 items and `next: 25`, which this code ignores. A courier with 40 drops never sees 15 of them.
- **Shifting rows.** In the log the same request returned ids 1–25, then 10–34, then 31–55, so rows silently swap in and out. I couldn't reproduce that shift locally.
- **Constant reloading.** Every 2 seconds the full list is fetched and replaces state, including while a completion is in flight (finding 2).
- **Errors.** With no signal, each failed `load` is an unhandled promise rejection; the log shows one at 15:09:02.
- **Leaks.** The interval isn't cleared on unmount, so it leaks and keeps fetching.

**Consequence.**

- Deliveries go missing from the courier's view.
- About 1,800 list requests an hour, on couriers' pay-as-you-go data and 2 GB phones.
- Errors are hidden.

**Requested change.**

- Page with `limit=25` and `after=next` until `next` is `null`, de-duplicating by `id`.
- Replace the 2-second poll with pull-to-refresh and refresh on returning to the app. If polling is really needed, use a long interval, clear it in the effect's cleanup, and pause it while a completion is in progress.
- Catch errors and show "Couldn't load, try again" while keeping the rows already on screen.

**Tests.** With a fake API serving 60 deliveries, all 60 load as 25 + 25 + 10, with no duplicates. A failed page keeps the earlier rows and can be retried. Unmounting stops all requests.

**Merge blocker: No, as a single item,** because findings 1–4 already block the merge. It should be fixed in the same PR, though: hidden deliveries are a real operational risk.

---

## Also worth fixing (smaller, not blockers on their own)

- **Customer data in the logs.**
  - **Where:** `src/api.ts` line 17, `console.log(JSON.stringify(data))`.
  - **Problem:** it writes every customer's name, phone number and address into device logs. Couriers lose phones, and Tomasz asked us to be careful about personal data on devices.
  - **Fix:** remove it.
- **Fixed text size.**
  - **Where:** `src/DeliveriesScreen.tsx` lines 29–30, `allowFontScaling={false}`.
  - **Problem:** several older couriers use large text. Please let the layout wrap instead.
- **The `deliveredAt` timestamp.**
  - **Where:** `src/api.ts` line 27, `deliveredAt: new Date().toString()`.
  - **Problem:** this isn't ISO 8601, and some couriers' phone clocks are wrong.
  - **Fix:** leave it out so the server uses its receive time, or send `toISOString()` only once the clock is known to be right.
- **Hard-coded settings.**
  - **Where:** `src/api.ts` lines 1–2.
  - **Problem:** the base URL `10.0.2.2` only works in an emulator, and the token is in source.
  - **Fix:** read both from configuration.
- **HTTP status not checked.**
  - **Where:** `src/api.ts` line 16, in `fetchDeliveries`.
  - **Problem:** it parses the body without checking `res.ok`, so a 401 or 503 becomes `undefined` items.
- **The test.**
  - **Where:** `src/__tests__/DeliveriesScreen.test.tsx` lines 7–8.
  - **Problem:** it sleeps 3 s, depends on the real network, and never touches the Delivered button. The interval also keeps running after the test ends.
  - **Fix:** use a fake `fetch`, and cover the cases asked for in findings 1–5.
- **"Tested on my own phone".**
  - **Problem:** the courier's experience depends on bad signal, slow answers and odd data.
  - **Fix:** a short test plan in the PR description, covering no signal, a slow POST, a paid order and a cash order, would make review much easier.

Happy to pair on the completion flow. Of everything here, it's the part that most rewards getting right once.
