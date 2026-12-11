import { StyleSheet, TextStyle } from 'react-native';

// Design tokens. Screens and components take every colour, size, radius and shadow from here.
// DESIGN_SYSTEM.md explains the choices. The app is light-only (app.json userInterfaceStyle).

/** Contrast ratios are against white unless noted. */
export const colors = {
  // Brand. Two oranges with one job each:
  // - brandVivid fills large areas and marks (onboarding, map pins, charts, icon accents, the tab
  //   indicator). White on it is 3.4:1, so no text sits on it, only white glyphs.
  // - brand sits behind every piece of white text (buttons, the list hero, the active chip
  //   count): 4.56:1, AA at 13pt and up.
  brandVivid: '#F2561D',
  brand: '#D4430B',
  brandPressed: '#B23808',
  brandText: '#AD3A0D', // ≈6.2:1, orange words on white
  brandTint: '#FFEDE4',
  brandSoft: '#FFD9C7', // chart tracks and illustration accents

  // Text.
  ink: '#14161A', // ≈18:1, headings and values
  inkSecondary: '#555B66', // ≈6.9:1, supporting text
  inkTertiary: '#6B717C', // ≈5:1, the faintest text allowed
  inkDisabled: '#A3A8B0', // placeholders and decorative icons only, never essential text
  onBrand: '#FFFFFF',
  onDark: '#FFFFFF',

  // Surfaces, back to front.
  canvas: '#FFFFFF',
  surface: '#F5F4F2', // cards that group content
  sunken: '#F2F2EF', // input wells, segmented track, skeletons, secondary buttons
  pressed: '#E8E8E4', // highlight while a row or plain button is held
  separator: '#E2E2DE', // hairline rules between rows and sections
  cardBorder: '#E6E4E0', // the 1pt outline on cards and tiles
  brandLine: '#F8D2BF', // outline of the orange cash panel
  successLine: '#CFE6D7', // outline of the green paid panel
  darkPressed: '#2B2E35',

  // Status: text (AA on white and on its tint), icon, tint background.
  successText: '#146C3D',
  successIcon: '#1E874B',
  successTint: '#EAF5EE',
  warnText: '#8A4B00',
  warnIcon: '#C27803',
  warnTint: '#FFF5DE',
  dangerText: '#B42318',
  dangerIcon: '#D92D20',
  dangerTint: '#FDEEEC',
  infoText: '#2D4AB3',
  infoIcon: '#3B5BDB',
  infoTint: '#EEF2FF',

  // Map illustration on the detail screen (decorative, not a real map).
  mapLand: '#EEF0EB',
  mapBlock: '#E3E6DF',
  mapPark: '#D5EBCF',
  mapWater: '#D3E5F3',
  mapRoad: '#FFFFFF',
  onVividMuted: 'rgba(255, 255, 255, 0.22)', // translucent white on brandVivid, never behind text
  confettiYellow: '#FFB020', // decorative confetti only, never text or status
  confettiPink: '#FF7A9A', // decorative confetti only, never text or status
} as const;

/** 4-point grid. Use these names, never raw numbers, for padding, margins and gaps. */
export const space = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 40,
} as const;

export const layout = {
  gutter: 20, // left and right screen margin
  section: space.xxl, // between unrelated sections
  group: space.lg, // between related blocks inside a section
  cardPad: 14, // inner padding of cards
  timeColumn: 52, // list rows: width of the due-time column
} as const;

/** Radii, small to large, plus pill. `continuous` gives iOS's smoother corner curve; Android ignores it. */
export const radius = {
  sm: 6, // small marks, icon tiles
  md: 10, // buttons, inputs, banners
  lg: 12, // cards and panels
  xl: 20, // sheets over the hero and the map
  pill: 999,
} as const;
export const continuous = { borderCurve: 'continuous' } as const;

/** Touch targets are never below 48pt: couriers often wear gloves. */
export const size = {
  touch: 48,
  buttonCompact: 44, // only with hitSlop to reach 48
  button: 52,
  buttonLarge: 56,
  input: 64,
  tabBar: 56,
  icon: { sm: 16, md: 20, lg: 24, xl: 28 },
} as const;

const tabular: TextStyle = { fontVariant: ['tabular-nums'] };

/**
 * Four sizes (26, 18, 16, 13) and two weights (400 regular, 600 semibold) in the system font
 * (SF Pro on iOS, Roboto on Android). Hierarchy comes from size, weight and colour together,
 * not from size alone. Every size scales with the phone's text-size setting.
 */
export const type = {
  largeTitle: { fontSize: 26, lineHeight: 32, fontWeight: '600', letterSpacing: -0.4, color: colors.ink },
  title: { fontSize: 18, lineHeight: 24, fontWeight: '600', letterSpacing: -0.2, color: colors.ink },
  headline: { fontSize: 16, lineHeight: 21, fontWeight: '600', letterSpacing: -0.1, color: colors.ink },
  body: { fontSize: 16, lineHeight: 22, fontWeight: '400', color: colors.ink },
  subhead: { fontSize: 13, lineHeight: 18, fontWeight: '400', color: colors.inkSecondary },
  label: { fontSize: 13, lineHeight: 17, fontWeight: '600', color: colors.inkSecondary },
  // Numbers use tabular figures so times and amounts line up down a list.
  display: { fontSize: 26, lineHeight: 32, fontWeight: '600', letterSpacing: -0.4, color: colors.ink, ...tabular },
  number: { fontSize: 16, lineHeight: 21, fontWeight: '600', color: colors.ink, ...tabular },
  button: { fontSize: 16, lineHeight: 21, fontWeight: '600', letterSpacing: -0.1 },
} satisfies Record<string, TextStyle>;

export { tabular };

// No elevation tokens: cards and floating controls use a 1pt outline (colors.cardBorder), not
// shadows. Only the illustrations in Art.tsx cast a soft glow.

/** Hairline rule thickness, for row separators and the pinned bar's top edge. */
export const hairline = StyleSheet.hairlineWidth;

/**
 * The 26pt display sizes still grow with Dynamic Type, but stop at 1.5x (39pt) so a street name
 * or amount never breaks mid-word. Every other text size scales without a cap.
 */
export const DISPLAY_MAX_SCALE = 1.5;

export const motion = {
  fast: 160, // presses, fades of small things
  base: 240, // banners, tab switches
  slow: 320, // screen transitions
  pressScale: 0.98,
} as const;

export const isIOS = process.env.EXPO_OS === 'ios';
