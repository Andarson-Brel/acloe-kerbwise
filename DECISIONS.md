# Decisions and verification

## Outcome

- **Android phone (Expo Go, mock API over the LAN): all 28 checks pass.** I found three problems on the first run, fixed them, and re-tested on the phone. All three fixes work:
  - the keyboard no longer covers the cash field;
  - the list no longer shows a partial count such as "4 of 25";
  - the cash error now shows above the Mark delivered button.
- **iOS Simulator (iPhone 16e, Expo Go 58): passes** against the calm mock and the `--real` server, including the full Step 2 walkthrough.
- **Automated checks:** `npm test` 5 suites, 62/62 pass. `npx tsc --noEmit` and `npx expo lint` are clean.
- **Step 2:** ten findings against `--real`, four of them fixed in the app. Trade-offs and open questions for Kerbwise are below.

## Test environments

| Platform | Device | API | Started with |
|---|---|---|---|
| Android | My Android phone, Expo Go (SDK 58), same network as the Mac | Calm mock and `--real`, over the LAN | `EXPO_PUBLIC_API_BASE_URL=http://$(ipconfig getifaddr en0):4000 npx expo start --clear` |
| iOS | iOS Simulator, iPhone 16e, iOS 26.2, Expo Go 58.0.7 | Calm mock and `--real` on the same Mac | `EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:4000 npx expo start --clear` |

The mock (`node courier-server.js [--real]`) was run unmodified. It keeps its data in memory, so each restart resets the deliveries.

## Step 1: device verification

### Android: results

| Area | Checks | Result |
|---|---|---|
| Android-specific | Back button and gesture (detail → list, Today → Deliveries, never exits unexpectedly); keyboard and number pad; the dialler opens with the number filled in; Google Maps opens with the address; the largest system font size; smooth scrolling through all 60; haptics, and motion stopping with "Remove animations"; a readable status bar over orange and white | **Pass** (keyboard after the fix below) |
| Main flows, calm mock | Intro and checklist; the whole list; wrong cash refused (#59, £100 against £106.99); right cash completes; paid delivery (#57); double tap gives one success screen | **Pass** |
| No signal | Refresh with the API stopped keeps the rows; detail shows "Couldn't load" and recovers; a completion with the API stopped shows **Not confirmed**, never "Delivery complete", and Check status resolves it; airplane mode gives the same safe messages | **Pass** |
| Busy day, `--real` | #32 string amount shows £147.50 and completes; #33 slow POST resolves to Delivered; #14 reassigned message; #12 times out after 15 s; #58 "Status unknown" blocks completion; #26 no-phone message; other-day labels; failed page shows the amber "Only 25 deliveries loaded" warning and Load the rest recovers | **Pass** |
| Leaving the app | Home and return keeps the list and scroll position; after swiping the app away, a "Not confirmed" delivery checks with the server when opened and never resends | **Pass** |

### Android: problems found and fixed

| Problem on the first run | Cause | Fix | Re-test on the phone |
|---|---|---|---|
| On #8, the number pad covered the cash field and Mark delivered | `KeyboardAvoidingView` was set for iOS only, on the assumption that Android resizes the window. Expo runs Android edge-to-edge, so it doesn't. | `behavior="padding"` on both platforms. The cash field scrolls into view once the keyboard has opened. | **Pass** |
| The header read "4 of 25 delivered" and £2,619.18 to collect while only page 1 was loaded, which reads as the whole day | Later pages loaded only when the courier scrolled | The list loads every page straight away, one request at a time (3 requests for 60). Until the last page arrives, the header reads "Loading your deliveries…", the totals show "…" and the progress bar is empty. After a failed page it reads "N delivered, list incomplete", with the amber warning. The Today tab's notice says whether the list is still loading or failed. | **Pass** |
| The cash error sat under the field, out of the courier's line of sight | Layout | The error is a "Check the amount" banner in the bottom bar, right above Mark delivered, and the field turns red. When the error appears, the screen scrolls so the field stays visible above the bar. | **Pass** |

The list never retries a failed page on its own; the courier taps Load the rest.

### iOS Simulator: results

| # | Check | Result |
|---|---|---|
| 1 | List loads every page | **Pass.** All 60 load, and the footer reads "That's all 60 deliveries on your list." |
| 2a | Wrong cash is refused | **Pass.** #58 (£69.90) with `60.00`: refused, the amount stays in the box, nothing is sent. |
| 2b | Correct cash completes | **Pass.** `69.90`: "Delivered. Kerbwise has recorded it.", and the server returns `status: delivered`. The list keeps its scroll position. |
| 3 | Paid delivery | **Pass.** #57: "Already paid. Do not collect any money.", no cash box, and it completes. |
| 4 | Double tap | **Pass.** One success screen and no error. The unit test "rapid double tap sends one POST" proves a single POST. |
| 5 | Call customer | **Pass** on Android (the dialler opens). The simulator has no Phone app and shows "This phone couldn't open the dialler. Call the office." |
| 6a | Detail with the API down | **Pass.** "Couldn't load this delivery…" with Try again, which recovers once the API is back. |
| 6b | Completing with the API down | **Pass.** "…this delivery is NOT confirmed. Don't collect cash again. Tap Check status when you have signal." The input locks, the badge stays "To deliver", and nothing is resent. |
| 6c | Recovery | **Pass.** Check status shows "not recorded… tap Try again". Try again, with the same Idempotency-Key, gives Delivered. |
| 6d | List refresh with the API down | **Pass.** "Couldn't refresh. No connection to Kerbwise…" and all 60 rows stay. |

## UI design

The UI went through four passes, all visual only. [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) documents the final system.

| Pass | Direction | Main changes |
|---|---|---|
| 1 | Clean, animated, with onboarding | A theme, intro slides and a "Before you start" checklist, a Deliveries tab and a Today tab, a success screen, native-driver animation |
| 2 | Professional and restrained, with a token system | 4 type sizes and 2 weights, an 8pt grid, Mark delivered pinned above the keyboard, rows at about twice the earlier density, layouts that stack at large text sizes |
| 3 | Brand character | Vivid orange, illustrations built in code, a map header, colour-coded icons, a celebration, Open in Maps |
| 4 | Calmer and more grown-up | Smaller type and radii, 1pt outlines instead of shadows, a custom SVG icon set (`react-native-svg`), a tab bar clear of Android's navigation bar, a status bar that follows the content, a Today notice that can be closed |

**What stayed the same in every pass:**

- The completion hook, list hook, API client, money parsing and paging. Their behaviour changed only for the fixes recorded in this document.
- Every test-facing label, `testID` and message string.
- The original 51 tests.

The celebration appears only when the hook reaches `delivered`, which needs a `200` or a fresh `GET` showing `delivered`. It can't appear for an uncertain update.

**What I left out of the design sample:**

- a map home screen;
- login;
- earnings and bonus zones;
- vehicle and account settings;
- notifications.

The Kerbwise API has no data or endpoints for these, so building them would mean inventing behaviour. The Today tab says earnings aren't shown for that reason.

**Checks on every pass:**

- The tests, typecheck and lint pass.
- No hex colours appear outside `src/theme.ts`.
- Bugs found on the simulator and fixed along the way:
  - the tab bar and filter didn't stretch;
  - "No deliveries today" flashed during a retry;
  - content scrolled under the status bar;
  - the intro dots rendered as squares;
  - times, names and the address broke at the largest text size;
  - Open in Maps covered the map at large text sizes, so it moved into the sheet.

**Contrast:** white text on the brand orange measures 4.56:1. The smaller white text on the header and count bubble uses the darker `brand` colour.

**A testing incident, explained.** On one outage run, #10 was recorded as delivered just after the API restarted.

- Only the submit path shows "Delivered. Kerbwise has recorded it.", so the cause was a POST, not a status check.
- A code change saved at that moment remounted the screen. The remount ran a read-only reconcile, which found #10 not recorded and showed Try again where Check status had been. The next tap was therefore a deliberate retry, with the saved key.
- A clean re-run on #11 confirmed that Check status sends nothing.

Try again appearing where Check status was is noted as a possible improvement. The server can't double-record, because the key is reused.

## Step 2: real conditions (`--real`)

### Method

- I ran the app against `node courier-server.js --real`, on the iOS Simulator and on the Android phone.
- I sent direct HTTP probes (small Node `fetch` scripts) to a second `--real` instance on port 4001. They paged the whole list, read every detail, and sent POSTs with and without the same `Idempotency-Key`.
- Screenshots are in `docs/screenshots/step2-real/`; the numbers in brackets below refer to them. They show the mock's invented customer names, and this document uses delivery ids only.

### Walkthrough

| # | Brief item | What I did | Result |
|---|---|---|---|
| 1 | The whole list | Loaded every page | 60 unique records. Probe: 25 per page, no duplicates or gaps, about 600 ms per page. |
| 2 | Early, middle and late deliveries | Opened #6, #12, #14, #26, #32, #33, #58 | Address, due day and time, and payment are shown. #12 never answers (F8). |
| 3 | Valid cash and paid completions | #32 cash, whose list amount arrives as a string; #33 paid | #32 shows the success screen, and the server returns `delivered` [04]. #33: see F7 [05, 06]. |
| 4 | Wrong cash amount | #32 with £140.00 (due £147.50) | Refused in the app, nothing sent, and the server stays `assigned` [03]. Probe: the server itself answers `422 cash_mismatch` with `expected`. |
| 5 | Rapid repeated taps | Two taps about 100 ms apart on #32 | One success screen, and the server shows `delivered`. The unit test proves a single POST; the mock has no request log. |
| 6 | API stopped with the app open | Stopped the server, then pulled to refresh | All 60 rows stay, with "Couldn't refresh. No connection to Kerbwise." [10]. No crash. |
| 7 | Interrupted completion | Mark delivered on #33, server killed at about 3 s | The server had already recorded `delivered` at 3 s. The app shows "Not confirmed… Don't collect cash again" with a read-only Check status [14]. There is no success screen and no second POST. |
| 8 | Restart and recover | Restarted the server and tapped Check status; also relaunched the app after a full simulator restart | Check status sends a GET only. The reset server says `assigned`, and the app offers a manual Try again [15]. After relaunching, #6 and #11 keep "Not confirmed" from their stored attempts. Opening #6 runs one GET, with no POST [12, 13]. |
| 9 | A page fails, then retry | Server stopped at the end of page 1 | The 25 rows stay, and the error and Try again show at the bottom [16]. The amber warning shows under the totals [20]. After a restart, the retry loads the rest with no duplicates [17, 21]. |
| 10 | Background and navigation | Home for 10 s; list ↔ detail many times | The same rows and scroll position [18]. No crash. |

### Findings

Each finding is marked **Reproduced** (seen in the app) or **Probe** (seen over HTTP).

1. **Some list amounts are strings. Reproduced.**
   - 20 cash orders send `amount` and `cashDue` as strings (`"110.00"`); their detail sends numbers.
   - Those rows showed "Check" and were left out of the cash total [00].
2. **Some due times have no time zone. Reproduced.** They were read as device-local time and showed one hour early on a UTC+1 device [00].
3. **"Today's" list includes other days. Reproduced.**
   - The `Date` header says 11 Dec, but the list includes deliveries due 10 and 12 Dec.
   - Nothing on a row said so.
4. **Undocumented status `failed` on #58. Reproduced.**
   - The app shows "Status unknown" and blocks completion [01, 02].
   - Probe: the server accepts a completion anyway.
5. **Six records have `phone: null`** (#4, 15, 26, 37, 48, 59). Reproduced: #26 says there's no valid number and dials nothing [19].
6. **POST error responses. Probe, unless noted.**
   - Random 503 `unavailable` and 429 `slow_down`, with no `Retry-After`, and the state is unchanged.
   - 409 `reassigned` on #14 while its GET still says `assigned`. Reproduced in the app [07].
   - 409 `already_delivered` includes `deliveredAt`.
   - Repeating the same key returns the same 200.
7. **A slow POST that has already succeeded. Reproduced.**
   - The #33 POST takes about 25 s, but the server records `delivered` within 3 s.
   - The app's 20 s timeout marks the outcome uncertain, and its automatic GET then shows Delivered [06].
   - This matches the "uncertain" pattern in the supplied log.
8. **`GET /deliveries/12` never responds. Reproduced.** A skeleton shows for 15 s, then "Couldn't load this delivery… taking too long" with Try again [08, 09].
9. **Pages were stable. Probe.**
   - The shifting ids in the supplied log did not happen.
   - The old `limit=50&page=1` form still returns ids 1–25.
   - A cursor from before a restart still worked, because the mock's data is deterministic.
10. **A stored attempt is flagged in the list until its delivery is opened. Reproduced** [12, 15].

### Changes made

- **F1 — strict string amounts** (`parseApiAmount`, `src/utils/money.ts`).
  - Accepts numbers, or strings matching `^\d{1,7}(\.\d{1,2})?$`. Anything else is unknown and blocks completion.
  - The cash total is correct again, and valid rows no longer show "Check".
- **F2 — times with no zone are read as London time** (`src/utils/time.ts`). Times with an offset are converted to Europe/London. Used in list rows, the detail screen and the Today tab.
- **F3 — show the due day.**
  - A row shows e.g. "Sat 12 Dec" when the due date differs from the server's `Date` header, not the phone's clock.
  - The detail screen always shows the day.
  - The footer reads "That's all N deliveries on your list."
- **F6 — a clear `reassigned` message.** After a GET confirms the delivery isn't delivered, the courier is told it belongs to another courier: don't hand it over or collect cash, and call the office.
- **Partial-list warning.**
  - **Problem:** a failed page was shown only in the footer, while the totals at the top counted loaded rows only.
  - **Fix:** an amber warning under the totals: "Only N deliveries loaded. The cash total may be incomplete." It has a **Load the rest** button.
  - It is not a modal, and the loaded rows stay usable.
  - A failed refresh on an incomplete list is folded into the same warning.
  - A successful page clears an old refresh error. Before this, the warning could stay after the list recovered.
- **Tests:**
  - 8 in `realMode.test.tsx`;
  - 3 in `partialList.test.tsx`, covering: every page loads without scrolling, with no "X of Y" until the list is complete; a failed page warns and is not retried automatically; a failed refresh shows one warning and loading resumes after a retry.
  - The original 51 tests are unchanged.
- **Kept as it was, on purpose:**
  - One POST per attempt, with an `Idempotency-Key`.
  - A timeout, 429 or 5xx is uncertain and leads to a GET, never an automatic resend.
  - The attempt is saved before sending and reconciled after a relaunch.
  - 422 is final.
  - Unknown statuses block completion.

### Trade-offs

- **No offline queue and no automatic retries for completions,** even after 503 or 429. The courier sees "Not confirmed" or "Not recorded yet" and decides. This is slower on a bad day, but it can't double-record a delivery or cash.
- **No background sweep on launch.** Stored attempts are reconciled when their delivery is opened, and the list flags them until then. A sweep would clear the flags sooner, at the cost of a burst of requests on start-up.
- **The 20 s write timeout was not raised** to cover the 25 s POST. The reconcile already gives the right answer without keeping a courier at the door.
- **`failed` stays blocked,** even though the server accepts it, until Kerbwise says what it means.
- **Other-day deliveries are labelled, not hidden,** so a delivery the office meant to include isn't lost.
- **The whole list loads up front:** 3 small requests for 60 deliveries, in exchange for totals that are never partial without saying so.

### Open questions for Kerbwise

1. Are string amounts in the list intended? Is the detail always authoritative for cash?
2. What time zone is a `scheduledAt` with no offset in? Is London correct?
3. What does `failed` mean, and may a courier complete a `failed` delivery?
4. Should "today's" list include other days? If so, what should the courier do with them?
5. After 409 `reassigned`, why does the detail still say `assigned`, and which should the app trust?
6. Is a 503 or 429 ever applied on the server? Will `Retry-After` be sent?
7. Is the hang on #12 a known fault, and what should a courier do with a delivery that won't open?
8. How long is an `Idempotency-Key` honoured, and does it survive a backend restart or deploy?
9. Is a 25 s completion realistic in production?
10. What is the office's process for records with no phone number?

### Limits of the mock

Some things the mock can't show:

- **The mock has no request log,** so "exactly one POST" rests on the unit test and the single success screen, not on a server-side count.
- **The mock forgets its data on restart,** so recovery to Delivered after a restart can't be shown end to end. With a server that keeps its data, the same Check status GET returns Delivered, as it did for #33 without a restart (F7).
- **The shifting ids in the supplied log didn't happen against the mock.** Merging pages by id is covered by unit tests.
- **The London-time reading (F2) is an assumption until Kerbwise confirms it.** If those times are UTC, they are one hour late in summer and correct in winter.
