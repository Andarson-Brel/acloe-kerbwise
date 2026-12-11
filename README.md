# Kerbwise courier app

A courier-facing mobile app for the Kerbwise technical assessment. A courier sees today's deliveries, opens one to see the address and what is due, calls the customer, and marks it delivered. For cash-on-delivery orders, the courier enters the cash collected.

**Built with React Native and TypeScript** (Expo SDK 58, React Native 0.88).

## Prerequisites

- Node 18 or newer (developed on Node 24) and npm
- The mock API `courier-server.js`, supplied with the assessment
- One of:
  - an Android phone with **Expo Go** from the Play Store, on the same Wi-Fi as your computer
  - an Android emulator (Android Studio), using `http://10.0.2.2:4000` as the API address
  - the iOS Simulator (Xcode) with Expo Go 58; see "Run on the iOS Simulator"

## Install

```bash
npm install
```

## Start the mock API

From the folder that contains `courier-server.js`:

```bash
node courier-server.js          # Step 1: calm system
node courier-server.js --real   # Step 2: behaves like a busy live day
```

It listens on port **4000** and keeps its data in memory. Restart it to reset the data.

## Point the app at the API

The app reads `EXPO_PUBLIC_API_BASE_URL` (default `http://10.0.2.2:4000`).

```bash
cp .env.example .env.local   # .env.local is git-ignored
```

- **Android emulator:** `http://10.0.2.2:4000` (the emulator's alias for your computer; `localhost` would be the emulator itself).
- **Physical phone with Expo Go:** `http://<your computer's LAN IP>:4000`. On macOS, `ipconfig getifaddr en0` gives the IP. The phone and computer must be on the same Wi-Fi, and the computer's firewall must allow incoming connections to Node on port 4000. To check, open `http://<LAN IP>:4000/deliveries` in the phone's browser: a `401` JSON response means the phone can reach the API.

Restart Expo after changing `.env.local` (`EXPO_PUBLIC_` values are inlined when the bundle is built).

## Run on Android

```bash
npx expo start
```

Scan the QR code with Expo Go on the phone. For an emulator, press `a` in the Expo terminal.

**Cleartext HTTP:** the mock API is plain `http://`. Expo Go and debug builds allow that. A release APK doesn't, because Android 9+ blocks plain HTTP by default. Only the `apk-test` build profile turns it on (see below); every other build stays HTTPS-only.

## Build a test APK (EAS, cloud)

The API address is baked into the APK when it's built, and `.env.local` isn't uploaded to EAS. So you set the address in EAS, and you rebuild if it changes.

1. Start the mock on your computer: `node courier-server.js` (or `--real`).
2. Put the phone on the same Wi-Fi as the computer. Find the computer's address with `ipconfig getifaddr en0` (macOS). On the phone's browser, open `http://<that address>:4000/deliveries`: a `401` JSON reply means the phone can reach it. For an emulator, use `10.0.2.2` instead.
3. Sign in and link the project, once:

   ```bash
   npx eas-cli@latest login
   ```

   ```bash
   npx eas-cli@latest init
   ```

   If `init` says it can't write to the dynamic config, add the `extra.eas.projectId` it prints to `app.json`.
4. Set the API address for the build:

   ```bash
   npx eas-cli@latest env:set --name EXPO_PUBLIC_API_BASE_URL --value http://<address>:4000 --environment preview --visibility plaintext
   ```

5. Build:

   ```bash
   npx eas-cli@latest build -p android --profile apk-test
   ```

6. Open the link or QR code EAS prints on the phone, install the APK, and allow installs from that source when Android asks.

How it's wired:
- `eas.json`'s `apk-test` profile builds an APK (not an AAB) and sets `KERBWISE_ANDROID_CLEARTEXT=1`.
- `app.config.js` adds `expo-build-properties` with `usesCleartextTraffic: true` only when that flag is set.
- The Android package ID is `com.kerbwise.courier`.

## Run on the iOS Simulator

The simulator shares the computer's network, so `localhost` works and no LAN IP is needed:

```bash
EXPO_PUBLIC_API_BASE_URL=http://localhost:4000 npx expo start --localhost
```

Press `i` in the Expo terminal, or open `exp://127.0.0.1:8081` in the simulator. Expo Go must match the project's SDK (58). An older Expo Go stops at its splash screen.

## Tests

```bash
npm test             # jest --runInBand
npm run typecheck    # tsc --noEmit
```

The tests mock the network at `fetch` and run the real app code: hooks, screens, parsing and money handling. They cover:

- Completing a delivery: correct cash, wrong cash (server 422 and caught on the phone), paid (sends `cashCollected: 0`, no cash box), rapid double tap → one POST, lost connection → no automatic resend and a status check, deliberate retry reuses the Idempotency-Key, 409 → state refreshed from the server, a 503 with the server unreachable → "not confirmed", restart recovery, a key older than 23 h is not reused, missing amount → cannot complete.
- Paging: 25 + 25 + 10 = 60 unique ids, stops at `next: null`, one request at a time, a failed page keeps earlier rows, overlapping pages do not duplicate rows, a stale response after a refresh is ignored, empty day, a malformed record does not crash.
- Money parsing and formatting, payment rules, and building the `tel:` link.
- Real-mode cases (from Step 2): amounts sent as decimal strings, due times with no time zone, the due-day label, a `409 reassigned` answer, and the warning shown at the top when the list is only partly loaded.

The suite runs in one process (`--runInBand`). On this machine, parallel Jest workers were roughly 10× slower and hit timeouts.

To check the app's assumptions against a real mock (this completes two deliveries, so restart the mock afterwards):

```bash
node scripts/contract-check.mjs http://localhost:4000
```

## How it behaves

**List.** The app pages with the server's cursor: `GET /deliveries?limit=25`, then `&after=<next>` until `next` is `null`. It loads every page as soon as the previous one arrives, one request at a time, without waiting for the courier to scroll (3 small requests for 60 deliveries). Until the last page is in, the header says "Loading your deliveries…" and the totals show "…", so a partial count is never shown as the whole day. It never uses page numbers or the phone's date; the server decides what "today" is. Rows are merged by delivery id, so a page that overlaps an earlier one updates rows instead of duplicating them. Only one page request runs at a time. If a later page fails, the rows already loaded stay, with a "Try again" button at the bottom. An amber warning also appears under the totals ("Only N deliveries loaded. The cash total may be incomplete."), with a **Load the rest** button, because the totals only count loaded rows. Pull to refresh reloads from the first page; the old list stays visible until the new one arrives.

**Amounts and times from the API.** An amount may arrive as a number or as a plain decimal string (`"110.00"`); anything else is treated as unknown, never guessed. Due times are shown in London time. A time with no time zone is read as London wall-clock time (an assumption; see DECISIONS.md). A row shows the day (e.g. "Sat 12 Dec") when a delivery is due on a different day from the server's date, which comes from the HTTP `Date` header, not the phone's clock.

**Detail.** Shows the full address and landmark, item count, due day and time, notes, and what to collect. Whether money is due comes from `paymentMode`, never from a zero amount. A cash delivery whose amount is missing or inconsistent cannot be completed and tells the courier to call the office. "Call customer" opens the dialler with a validated `tel:` link and never places the call itself.

**Marking delivered** — the money and the record come first:

- The courier's input is parsed strictly into whole pence (`12`, `12.5`, `12.50`, `£12.50`). The app blocks an amount that does not match the cash due. The server still makes the final decision. The error shows in the bottom bar, right above Mark delivered, and the field turns red; both stay visible with the keyboard open.
- The screen pads itself for the keyboard on both platforms. Android runs edge-to-edge, so the window no longer shrinks for the keyboard on its own.
- One tap sends exactly one `POST /deliveries/:id/complete` with an `Idempotency-Key`. A synchronous lock (not just the disabled button) stops double taps. `deliveredAt` is not sent, because some couriers' phone clocks are wrong; the server records its own receive time.
- **Delivered** appears only after the server's `200` or a fresh `GET` that shows `delivered`.
- `422 cash_mismatch` → a plain explanation with the expected amount. The typed amount is kept. A corrected amount is a new attempt with a new key.
- `409` → re-read the delivery and show what the server says. A `409 reassigned` tells the courier the delivery belongs to someone else: don't hand it over or collect cash.
- **Unknown outcome** (timeout, no signal, 5xx, 429, malformed 200) → "We couldn't confirm the update…". The app never resends on its own. It reads `GET /deliveries/:id`: if delivered, it shows Delivered; if not, the courier can tap **Try again**, which reuses the **same** key so a late duplicate is harmless. If the server cannot be reached, it shows "NOT confirmed" and a **Check status** button.
- The API keeps idempotency keys for 24 hours. The app stops reusing a key after 23 hours and only issues a new one after a status check has shown the delivery is not recorded.
- To survive an app restart, the app stores only `{deliveryId, idempotencyKey, cashPence, createdAt}` for an unconfirmed attempt (AsyncStorage). When that delivery is opened again, it checks the status before allowing anything else, and the row shows "Not confirmed". No names, addresses, phone numbers or lists are stored on the phone.

**Screens and motion.** The visual system (tokens, components, screenshots) is described in [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).

- **Launch:** a white "K" mark on the brand orange; the same mark is the app icon. The native splash and the in-app launch screen look the same, so the hand-over doesn't jump. Once the app is ready, the mark eases forward and the orange fades away to reveal it. It shows for at least 0.6 s, so it never flashes past, and with Reduce Motion it just fades. The list starts loading underneath. Expo Go shows its own loading screen first, with the app icon or name; a built APK shows the orange splash.
- **First launch:** three illustrated intro slides on the brand orange, then a "Before you start" self-check (vehicle, bag, phone, change) as a grid of cards. The checklist is local only and nothing is sent. The only thing stored is a "seen the intro" flag (`kerbwise.onboarding.v1`). "Replay the intro" on the Today tab shows it again.
- **Deliveries tab:** an orange header with the title and progress, an outlined card with two figures (still to deliver, cash to collect), and To do / Done / All filter chips. Each row has a colour-coded icon in an outlined tile (cash, paid, delivered) and rows are separated by hairlines. The filter works only on rows already loaded; paging and the "That's all N deliveries" footer are unchanged.
- **Today tab:** cash still to collect, a "by due hour" bar chart, figure rows and a "Today's goal" progress card. They are built only from the list the server returned. Earnings and bonuses are not shown because the API has no data for them. If not every page is loaded yet, the tab says so.
- **Detail:** slides in. A map illustration sits at the top (decorative only: the API has no coordinates). "Open in Maps" hands the address to the phone's maps app. The address is the largest text and payment is shown as one clearly coloured panel. The main action sits in a bar pinned to the bottom that rises above the keyboard on both iOS and Android; a wrong cash amount is reported in that bar, right above the button. The "Delivery complete!" screen (party popper and one confetti burst) appears only once the server has confirmed the delivery, and it shows the hook's exact message. An unconfirmed or failed update never triggers it.
- **Animation:** only React Native's built-in `Animated` on the native driver (transform and opacity), with no extra animation library. Everything becomes instant when the phone's Reduce Motion setting is on.
- **Style:** vivid orange brand, illustrations built from Views and a custom SVG icon set, compact cards with a thin 1pt outline and no shadow. There are no accent stripes (one coloured side) and no gradients. The app uses 4 font sizes and 2 weights. Main buttons are 56pt tall and every target is at least 44pt. Text scales with the phone's font setting, and layouts stack at large sizes.
- **New packages:** `react-native-svg` (custom icons), `@expo/vector-icons` (a few system glyphs) `expo-haptics` and `expo-splash-screen`, plus `expo-asset` and `expo-font`, which the icons need. All of them are in Expo Go, so no development build is needed. `expo-linear-gradient`, added in the first redesign, has been removed.

## Known limitations

- There is no offline queue: a delivery cannot be "finished offline and sent later" (see DECISIONS.md).
- No "customer not home" action: the API has no such state.
- A delivery with a status the app doesn't know (the real server sends `failed` for one) shows "Status unknown" and cannot be completed from the app.
- Due times without a time zone are assumed to be London time; this needs confirming with Kerbwise.
- There is no "Delivered" button on the list; a courier completes a delivery from its detail screen, which is deliberate.
- State-based navigation (onboarding, two tabs, detail) with no router library. The Android back button closes the detail screen, then returns to the Deliveries tab.
- No live map, earnings, login, push notifications or standalone iOS/Android build: the API has no coordinates, data or endpoint for them, and the time box rules them out. The detail screen's map is an illustration; "Open in Maps" passes the address text to the phone's maps app. The app runs in Expo Go on both platforms.

## Troubleshooting

- **"No connection to Kerbwise" on the phone:** check `EXPO_PUBLIC_API_BASE_URL` uses the LAN IP (not `localhost` or `10.0.2.2`), that both devices are on the same Wi-Fi, that the firewall allows port 4000, and restart `npx expo start` after editing `.env.local`.
- **"The app is not signed in":** the token is wrong. The default is the demo token from the API notes; override it with `EXPO_PUBLIC_API_TOKEN`.
- **Data looks stale after testing completions:** restart the mock; it keeps its data only in memory.
- **One delivery never opens in `--real` mode:** the real server never answers for one delivery's detail. The app shows "Couldn't load this delivery" after 15 seconds; this is the server's behaviour, not an app bug.
- **iOS Simulator shows old code after an edit:** don't start Metro with `CI=1`, because that turns off file watching. Restart with `npx expo start --clear`.

## Verification status

- **Run and passing:** unit tests (62), typecheck and lint on the development machine; the API contract check against the calm mock.
- **Checked on the iOS Simulator** (iPhone 16e, Expo Go 58):
  - **Against the calm mock:** the list, paging to all 60, wrong and correct cash, a paid delivery, and the outage and recovery paths. After each redesign it also covered onboarding, both tabs, the success screen, the on-screen number pad, the outage path and the largest text size.
  - **Against `--real`:** the Step 2 walkthrough. That covered the whole list, cash and paid completions, a refused wrong amount, a double tap, the API stopped, an interrupted completion, restarting the server and the app, a failed page with retry, and returning from the background. Screenshots are in `docs/screenshots/step2-real/`.
- **Android phone** (Expo Go, calm mock and `--real` over the LAN): all 28 checks pass, including the back button, keyboard, dialler, Google Maps, the largest font size, the outage and recovery paths, and the busy-day cases. The first run found three problems, all fixed and re-tested on the phone:
  - the keyboard covering the cash field;
  - a partial "X of 25" count while pages loaded;
  - the cash error sitting under the field.
- Full results are in DECISIONS.md.
