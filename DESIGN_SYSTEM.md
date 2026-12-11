# Kerbwise courier design system

A warm, energetic look for a work tool used one-handed, outdoors and in a hurry. This is the fourth visual pass. The third pass gave the app its character: the orange brand, illustrations and a celebration. This pass makes it calmer and more grown-up:

- smaller radii and padding;
- thin outlines instead of shadows;
- a custom icon set;
- no icon circles;
- smaller type;
- a quieter tab bar.

It follows four rules:

1. **The money and the address come first.** Decoration never competes with them.
2. **Orange marks the brand and "act here".** White text only ever sits on `brand` (4.56:1); `brandVivid` carries shapes and glyphs, never text. Green, amber, red and blue keep their status meanings.
3. **Group with a thin outline, not a shadow.**
   - Cards, icon tiles, chips, the payment panels and outline buttons have a 1pt border.
   - Rows are separated by hairline `View`s.
   - There are no accent stripes (one coloured side) and no shadows on UI.
   - Only the illustrations glow.
4. **Decoration is honest.** The map on the detail screen is an illustration and is hidden from screen readers. The real navigation is the "Open in Maps" button.

All tokens live in [`src/theme.ts`](src/theme.ts). The rest is split across three files:

- Shared components: [`src/components/ui.tsx`](src/components/ui.tsx).
- Icons: [`src/components/Icon.tsx`](src/components/Icon.tsx).
- Illustrations: [`src/components/Art.tsx`](src/components/Art.tsx).

Screens import tokens and components and define no colours, sizes or shadows of their own. A grep for hex colours outside `theme.ts` returns nothing.

Screenshots in [`docs/screenshots/`](docs/screenshots) were taken on the iOS Simulator (iPhone 16e) against the local mock API. Every name, address and amount in them is fictional mock data.

## Tokens

### Colour

| Role | Tokens | Use |
| --- | --- | --- |
| Brand, vivid | `brandVivid` `#F2561D` | Large fills and marks: onboarding slides, map pins and route, chart bars, icon accents, the tab indicator. No text on it. |
| Brand | `brand` `#D4430B`, `brandPressed` | Primary buttons, the Deliveries hero, the active chip's count: everything with white text on orange. |
| Brand, text and tints | `brandText` `#AD3A0D`, `brandTint` `#FFEDE4`, `brandSoft` `#FFD9C7`, `brandLine` | Orange words and amounts; the cash panel (tint with `brandLine` outline); chart tracks. |
| Ink | `ink`, `inkSecondary`, `inkTertiary`, `inkDisabled` | Text hierarchy by colour, not by extra weights. |
| Surfaces | `canvas` `#FFFFFF`, `surface` `#F5F4F2`, `sunken`, `pressed`, `separator` | White screens and cards; `sunken` input wells and idle count bubbles. |
| Outlines | `cardBorder` `#E6E4E0`, `brandLine`, `successLine` | The 1pt outline on cards, tiles, chips and outline buttons; the cash and paid panels. |
| Status | `success*`, `warn*`, `danger*`, `info*` (Text / Icon / Tint) | Delivered, uncertain, error, information. |
| Illustration only | `map*`, `onVividMuted`, `confettiYellow`, `confettiPink` | The map art, halo rings on orange, confetti. Never behind text, never a status. |

Contrast, computed with the WCAG formula from the token values:

| Pair | Ratio | Rule |
| --- | --- | --- |
| White on `brand` (buttons, hero, chip count) | 4.56 | AA at every size used (13pt and up). |
| White on `brandVivid` | 3.43 | Not used for text. |
| `brandText` on white / `brandTint` / `surface` | 6.20 / 5.46 / 5.64 | |
| `inkSecondary` on white / `surface` / `brandTint` | 6.83 / 6.21 / 6.01 | |
| `inkTertiary` on white | 4.91 | Muted (delivered) rows and inactive tab labels. On `surface` it measures 4.47, so it is not used for small text there. |
| `successText` / `warnText` on their tints | 5.80 / 6.27 | |

### Type

Four sizes and two weights (400, 600) on the system font. Every size is smaller than in the third pass, so bold text in particular is less loud.

| Token | Size / line | Weight | Use |
| --- | --- | --- | --- |
| `largeTitle`, `display` | 26 / 32 | 600 (display is tabular) | Screen titles, the street address, amounts to collect, the cash input |
| `title` | 18 / 24 | 600 | Hero progress line, stat figures, "Collect … cash" |
| `headline`, `body`, `number`, `button` | 16 | 600 / 400 / 600 tabular / 600 | Names, running text, row amounts, buttons |
| `subhead`, `label` | 13 | 400 / 600 | Secondary lines, labels, chips, tab labels |

**Dynamic Type.** Text scales with the phone's setting; the 26pt styles stop at 1.5×. From 1.3× (`useLargeText()`), layouts stack:

- list rows become one column without tiles;
- the stats card stacks;
- the detail status badge moves under the title;
- the checklist grid becomes one column;
- "Open in Maps" moves off the map into the sheet.

### Shape, outline, spacing

- **Radius:** `sm 6` (small marks, the tab indicator), `md 10` (buttons, inputs, banners, icon tiles), `lg 12` (cards and panels), `xl 20` (sheets over the hero and the map), `pill`. Always with `borderCurve: 'continuous'`.
- **Outline instead of elevation:**
  - There are no elevation tokens. Cards are white with a 1pt `cardBorder` and no shadow.
  - The pinned action bar on the detail screen has a hairline top edge instead of a shadow.
  - Only the illustrations in `Art.tsx` (onboarding discs, map pins) keep a soft glow.
- **Spacing:** 4-point grid (`space.xxs 2` … `xxxl 40`), `layout.gutter` 20, `layout.cardPad` 14 (card padding), `group` 16, `section` 32.
- **Touch targets:** 48 minimum; buttons 52 or 56; the cash input 64.

### Icons

[`Icon.tsx`](src/components/Icon.tsx) is a custom icon set drawn for Kerbwise with `react-native-svg`:

- **Grid and style:** a 24pt grid, a 1.6pt round-capped outline in ink, and a soft accent fill (orange at 16%) or a solid accent mark on each glyph.
- **The set:** about 30 glyphs, including scooter, cash, card, parcel, pin, clock, phone, wallet, bag, bike, chart, list, flag and party popper.
- **Colour:** `ToneIcon` picks outline and accent colours from a tone (brand, success, info, warn, danger, neutral), so a status icon is green, blue or amber as a whole.
- **No containers:** icons sit bare next to their text. The one exception is the list row, where a small outlined `IconTile` (40pt, radius 10) gives the column a steady left edge.
- **Accessibility:** every icon is hidden from screen readers. The meaning is always in the text next to it.

A few small system glyphs still come from `@expo/vector-icons` (Ionicons): the back chevron, button icons, status-badge dots and the checklist tick.

### Motion

React Native's built-in `Animated` on the native driver (transform and opacity only). No animation library was added. Reduce Motion makes every animation instant and removes the confetti.

- Onboarding: the hero art bobs gently, with parallax between slides; dots stretch to show the current slide; checklist ticks spring in.
- Detail: the route draws in, the pin drops and pulses, the compact header fades in as the address scrolls under the status bar.
- Today: chart bars grow from the baseline; the partial-data notice fades out (layout animation).
- Success: the party popper springs in and confetti bursts once (1.4s).

## Components

| Component | Purpose |
| --- | --- |
| `KIcon`, `ToneIcon` | The custom icon set; see Icons. |
| `IconTile` | A 40pt outlined tile holding a `ToneIcon`, used only at the start of list rows. |
| `Button` | `primary` (flat `brand` orange), `secondary`, `dark` (ink: "Check status", "Open in Maps"), `plain`. Sizes `compact 44`, `regular 52`, `large 56`. |
| `IconButton`, `BackButton` | 48pt round targets. Tones `plain` and `outline` (white with a 1pt border: the back button over the map, the call button). |
| `Card` | White, radius 12, 1pt `cardBorder`, 14pt padding. |
| `Chips` (list) | Outlined pill filters with count bubbles. Active is ink with a `brand` count. |
| `Banner` | Tinted message with an icon; an optional close button (`onDismiss`). |
| `FieldMessage`, `StatusBadge`, `Tag`, `ProgressBar`, `EmptyState`, `Skeleton` | As before. `EmptyState` shows its icon bare, without a circle. |
| `DeliveryRow` | Icon tile (cash, card, tick or question), name and address, due time and amount on the right. The status pill appears only when it adds information (out for delivery, not confirmed). |
| `HeroArt` | Onboarding illustration: halo rings, a white disc with the main glyph, three floating discs. An illustration, so it keeps its discs and glow. |
| `MapArt` | The detail header illustration: blocks, park, water, roads, an orange route, a courier dot and a destination pin. Not a real map; hidden from accessibility. |
| `Confetti` | A one-off burst on the success screen, deterministic, none under Reduce Motion. |
| `SuccessOverlay` | Shown only after the server confirms: party popper, confetti, "Delivery complete!", the hook's exact message, and an outlined receipt card. No tick badge. |

## Screens

- **Launch and app icon:**
  - The mark is a "K" made of three rounded strokes on a 100-unit grid, in the same drawing style as the icon set. It is white on `brandVivid`.
  - It is defined once in `src/components/BrandMark.tsx`. `assets/icon.png`, the Android adaptive icon (foreground inside the 66% safe zone, orange background, monochrome layer), `splash-icon.png` and the favicon are rendered from the same geometry.
  - The native splash (`expo-splash-screen`: orange background, mark 96pt wide) hands over to an identical in-app launch screen.
  - Once the app is ready (at least 0.6 s), the mark scales to 1.12 and the orange fades out over 420 ms, ease-in-out. With Reduce Motion it is a 160 ms fade.
  - The status bar is light over the orange.
- **Deliveries:**
  - An orange hero: title, scooter mark, "X of Y delivered" and progress. While pages are still loading it reads "Loading your deliveries…", the totals show "…" and the bar stays empty; after a failed page it reads "N delivered, list incomplete".
  - An outlined stats card overlapping the hero, with each figure under a small icon and label.
  - Outlined filter chips, then rows with icon tiles.
- **Status bar:**
  - On Deliveries it is orange while the hero is under it. Once the hero scrolls away it turns white with dark icons, so an orange strip never hangs over white rows.
  - Every other screen has a white status bar.
- **Detail:**
  - A map illustration with an outlined back button and "Open in Maps". The button opens Apple Maps (iOS) or the `geo:` handler (Android) with the address. If no maps app opens, a banner says to use the address.
  - A white sheet holds, in order:
    - "Delivery #id" and status;
    - outlined due-time and item chips;
    - "Deliver to" with a pin and the address as the largest text;
    - landmark and note rows with bare icons;
    - an outlined customer card with an outline call button;
    - the payment panel (outlined orange tint for cash, green for paid).
  - Scrolling fades in a compact "Delivery #id" header.
  - The cash field and outcome states are unchanged in behaviour:
    - green when the amount matches;
    - red when it doesn't, with the error in the bottom bar right above Mark delivered, so it stays visible with the keyboard open;
    - locked while Kerbwise has not confirmed.
- **Success:** party popper and confetti, title, the hook's message, an outlined receipt card, then "Back to deliveries" and "View details". The green tick was removed.
- **Today:**
  - The title and date.
  - A notice saying the totals cover only the loaded pages: blue while the rest is still loading, amber if a page failed (with a pointer to Load the rest). It appears only while pages are still to load, closes with its X, and closes on its own after 6 seconds. Once closed it stays closed until the app restarts.
  - An outlined card with cash still to collect. "From the N loaded so far" stays under the figure, so the caveat is never lost. It also holds a "% done" pill and the chart by due hour.
  - Figure rows with bare icons, and an outlined "Today's goal" card.
- **Onboarding:**
  - Three orange hero slides with illustrations over a white sheet, and Skip as a white pill.
  - Then the "Before you start" checklist: the title and a short line of text over a 2×2 grid of outlined cards that turn green when ticked. The button stays disabled until all four are ticked.
- **Tab bar:**
  - White with a hairline top and custom list and chart icons.
  - The active tab has ink icon and label, an orange accent, and a short orange indicator on the top edge.
  - Bottom padding is the safe-area inset, or 8pt when the inset is 0. On Android (edge-to-edge) the inset is the system navigation bar's height, so the tabs sit above the gesture bar or the three-button bar.

## Screenshots

| File | Shows |
| --- | --- |
| `01-list.png` | Deliveries hero, stats card, chips, rows |
| `02-list-scrolled.png` | The list scrolled: white status bar |
| `03-detail-cash.png` | Detail with map, sheet and cash panel |
| `04-cash-mismatch.png` | Wrong amount entered: the field turns red (the error is now in the bottom bar, as in `step2-real/22-cash-error-in-bar.png`) |
| `05-success.png` | Success screen |
| `06-today.png` | Today with the partial-data notice |
| `07-today-dismissed.png` | Today after the notice closed |
| `08-onboarding.png` | First intro slide |
| `09-checklist.png` | "Before you start" checklist |
| `10-detail-delivered.png` | Detail of a delivered cash order |
| `11-offline-error.png` | Detail opened with the API stopped |
| `12-uncertain.png` | Mark delivered with the API stopped: "Not confirmed" |
| `13-not-recorded.png` | After Check status: "Not recorded yet" |
| `14-large-text-list.png` | List at the largest accessibility text size |
| `15-large-text-detail.png` | Detail at the largest accessibility text size |

The third pass's screenshots are kept in `docs/screenshots/previous-pass/`.

## Platform notes

- Back icon: chevron on iOS, arrow on Android. Ripple on Android only. Haptics on iOS only.
- `react-native-svg` (15.16.0) was added for the custom icons. It is bundled in Expo Go, so no development build is needed.
- Not adopted: `@expo/ui`, SF Symbols (iOS only, and Android needs its own set), an image-generation pipeline and a keyboard-controller library.

## Verification

**iOS Simulator** (iPhone 16e, Expo Go 58, calm mock). Passes:

- every screen above;
- the status bar turning white on scroll and orange again at the top;
- a cash completion (#13, £224.90) confirmed on the server;
- the Today notice closing by X and on its own after 6 seconds;
- the checklist;
- a delivered detail;
- the API-down and recovery paths;
- Open in Maps;
- the largest accessibility text size.

**Android phone** (Expo Go). Passes:

- the layout, with the tab bar clear of the navigation bar;
- the status bar;
- the largest system font size;
- haptics, and motion stopping with "Remove animations";
- Google Maps;
- the dialler;
- the number pad.

Three layout problems from the first Android run are fixed and re-tested on the phone:

- **Keyboard:** the detail screen now pads for the keyboard on Android too.
- **Partial count:** the hero shows a loading state until the whole list is in.
- **Cash error:** it now sits in the bottom bar, above Mark delivered (`docs/screenshots/step2-real/22-cash-error-in-bar.png`).

The app is light-only (`app.json`), so there is no dark mode.
