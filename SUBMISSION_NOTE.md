# Submission note

## 1. Steps completed

- **Step 1: build and device check.**
  - **Built:** a React Native (Expo SDK 58) and TypeScript app.
  - **Tested on my Android phone** in Expo Go: all 28 checks pass, covering Android behaviour, the main flows, no signal, the busy day and leaving the app.
    - The first run found three problems: the keyboard covering the cash field, a partial "X of 25" count, and the cash error under the field.
    - I fixed all three and re-tested them on the phone; they pass.
  - **Tested on the iOS Simulator** in Expo Go: the same flows pass.
- **Step 2: real conditions.** All 10 walkthrough items pass against `node courier-server.js --real`, on the iOS Simulator and the Android phone.
  - **Fixes:**
    - amounts sent as strings;
    - due times with no time zone;
    - a label for deliveries due on another day;
    - a clearer `409 reassigned` message;
    - a warning at the top when the list is only partly loaded;
    - the whole list loads up front, so the totals are never partial without saying so.
  - **Write-up:** findings, decisions, trade-offs, open questions and remaining risks are in `DECISIONS.md`. Screenshots are in `docs/screenshots/step2-real/`.
- **Step 3: review and reply.**
  - `REVIEW.md`: the five main problems in the PR, four of them merge blockers.
  - `REPLY.md`: the reply to Hannah, 120 words by `wc -w`.
- **Checks (2026-12-11):**
  - `npm test`: 5 suites, 62/62 passed.
  - `npx tsc --noEmit`: clean.
  - `npx expo lint`: clean.
  - `git diff --check`: clean.

## 2. Deliberately left out, and why

- **No offline queue for completions.** The brief asks for "finish offline, send later", but replaying a delivery or cash record silently could duplicate it or confirm it falsely. Instead the app shows "Not confirmed" and checks with the server, and any retry is the courier's own tap, reusing the same key.
- **No "customer not home" action, map route, push notifications or iPhone watch view.** The API has no state, coordinates or endpoint for them.
- **The `failed` status (seen in `--real`) is not completable from the app** until Kerbwise says what it means.
- **The 20-second write timeout was not raised** to cover the server's 25-second answer. The automatic status check already gives the right result, without keeping a courier waiting at the door.

## 3. Next, with more time

1. **Build and test a standalone APK** with the `apk-test` profile, and try an older, low-memory Android phone.
2. **Get answers to the open questions in `DECISIONS.md`:**
   - the time zone of times sent without one;
   - string amounts;
   - what `failed` means;
   - how long idempotency keys last;
   - the delivery that never opens.
3. **Check unconfirmed attempts in the background when the app opens,** instead of only when that delivery is opened.
4. **Sort the list by due time,** and agree the order with operations.

## 4. Use of AI

I used Claude (Anthropic) as a coding agent. It wrote most of the code.

