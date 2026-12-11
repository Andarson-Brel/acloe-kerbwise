import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { colors } from '../theme';

/**
 * Kerbwise's own icon set. One drawing style everywhere: a 24pt grid, a 1.6pt rounded outline in
 * the icon colour, and one accent shape per icon, either a soft tint (16% of the accent) or a
 * small solid detail. Icons are decorative: the text beside them always carries the meaning, so
 * they are hidden from screen readers.
 */
export type KIconName =
  | 'scooter'
  | 'cash'
  | 'card'
  | 'check'
  | 'question'
  | 'pin'
  | 'eye'
  | 'note'
  | 'phone'
  | 'clock'
  | 'parcel'
  | 'chart'
  | 'flag'
  | 'cashCheck'
  | 'clipboard'
  | 'bike'
  | 'bag'
  | 'phoneCharge'
  | 'wallet'
  | 'navigate'
  | 'close'
  | 'coins'
  | 'signal'
  | 'shield'
  | 'sync'
  | 'party'
  | 'home'
  | 'list';

type Draw = (c: string, a: string) => React.ReactNode;

/** Soft fill for the accent shape. */
const soft = (a: string) => ({ fill: a, fillOpacity: 0.16 });
/** A round dot drawn with the stroke. */
const dot = (x: number, y: number, c: string, w = 2.2) => (
  <Path d={`M${x} ${y}h.01`} stroke={c} strokeWidth={w} />
);

const ICONS: Record<KIconName, Draw> = {
  scooter: (c, a) => (
    <>
      <Rect x={3} y={5.5} width={6.2} height={4.6} rx={1.2} fill={a} stroke={a} />
      <Path d="M3.4 14.4h9.4l3-7.3h2.4" />
      <Path d="M15.8 7.1l2.5 7.5" />
      <Path d="M3.4 14.4c0-1.7 1.3-3 3-3h3.3" {...soft(a)} />
      <Circle cx={6.3} cy={17.4} r={2.4} />
      <Circle cx={18.3} cy={17.4} r={2.4} />
    </>
  ),
  cash: (c, a) => (
    <>
      <Rect x={2.75} y={6} width={18.5} height={12} rx={2.2} {...soft(a)} />
      <Circle cx={12} cy={12} r={2.6} fill={a} stroke={a} />
      {dot(6, 12, c)}
      {dot(18, 12, c)}
    </>
  ),
  card: (c, a) => (
    <>
      <Rect x={2.75} y={5.5} width={18.5} height={13} rx={2.2} {...soft(a)} />
      <Path d="M2.75 9.75h18.5" />
      <Rect x={5.6} y={13.2} width={4.4} height={2.2} rx={0.6} fill={a} stroke="none" />
    </>
  ),
  check: (c, a) => (
    <>
      <Circle cx={12} cy={12} r={9} {...soft(a)} />
      <Path d="M8 12.3l2.7 2.7L16.2 9.4" stroke={a} strokeWidth={1.9} />
    </>
  ),
  question: (c, a) => (
    <>
      <Circle cx={12} cy={12} r={9} {...soft(a)} />
      <Path d="M9.6 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1.1.8-1.1 1.5v.4" />
      {dot(12, 16.6, c)}
    </>
  ),
  pin: (c, a) => (
    <>
      <Path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" {...soft(a)} />
      <Circle cx={12} cy={10} r={2.4} fill={a} stroke={a} />
    </>
  ),
  eye: (c, a) => (
    <>
      <Path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z" {...soft(a)} />
      <Circle cx={12} cy={12} r={2.6} fill={a} stroke={a} />
    </>
  ),
  note: (c, a) => (
    <>
      <Path
        d="M4 5.5h16A1.5 1.5 0 0 1 21.5 7v9a1.5 1.5 0 0 1-1.5 1.5H9.5l-4.5 3.5v-3.5H4A1.5 1.5 0 0 1 2.5 16V7A1.5 1.5 0 0 1 4 5.5z"
        {...soft(a)}
      />
      <Path d="M7 10h10" />
      <Path d="M7 13.5h6" stroke={a} />
    </>
  ),
  phone: (c, a) => (
    <Path
      d="M6.7 3.5h2.5l1.5 4-2 1.3a11 11 0 0 0 6.5 6.5l1.3-2 4 1.5v2.5a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 5.7a2 2 0 0 1 2.1-2.2z"
      {...soft(a)}
    />
  ),
  clock: (c, a) => (
    <>
      <Circle cx={12} cy={12} r={8.5} {...soft(a)} />
      <Path d="M12 7.5V12l3 2" />
    </>
  ),
  parcel: (c, a) => (
    <>
      <Path d="M12 3l8 4.3v9.4L12 21l-8-4.3V7.3L12 3z" {...soft(a)} />
      <Path d="M4 7.3l8 4.4 8-4.4" />
      <Path d="M12 11.7V21" />
      <Path d="M8 5.2l8 4.3" stroke={a} strokeWidth={1.9} />
    </>
  ),
  chart: (c, a) => (
    <>
      <Rect x={4} y={12} width={3.6} height={8} rx={1} {...soft(a)} />
      <Rect x={10.2} y={7.5} width={3.6} height={12.5} rx={1} {...soft(a)} />
      <Rect x={16.4} y={4} width={3.6} height={16} rx={1} fill={a} stroke={a} />
    </>
  ),
  flag: (c, a) => (
    <>
      <Path d="M5.5 21V3.5" />
      <Path d="M5.5 4.5h12l-2.4 3.7 2.4 3.8h-12" {...soft(a)} />
      <Path d="M9.5 4.5v7.5" stroke={a} />
    </>
  ),
  cashCheck: (c, a) => (
    <>
      <Rect x={2.75} y={4.5} width={15} height={10.5} rx={2} {...soft(a)} />
      <Circle cx={10.25} cy={9.75} r={2} />
      <Circle cx={17.5} cy={16.5} r={4.5} fill={a} stroke={a} />
      <Path d="M15.6 16.6l1.3 1.3 2.4-2.5" stroke={colors.onBrand} strokeWidth={1.6} />
    </>
  ),
  clipboard: (c, a) => (
    <>
      <Rect x={5} y={4.5} width={14} height={16.5} rx={2} {...soft(a)} />
      <Rect x={8.5} y={3} width={7} height={3.5} rx={1} fill={a} stroke={a} />
      <Path d="M8.5 11h7" />
      <Path d="M8.5 14.5h7" />
      <Path d="M8.5 18h4" />
    </>
  ),
  bike: (c, a) => (
    <>
      <Path d="M9.5 9h7L12 15.5z" {...soft(a)} />
      <Circle cx={5} cy={15.5} r={4} />
      <Circle cx={19} cy={15.5} r={4} />
      <Path d="M5 15.5h7L9.5 9zM9.5 9h7L12 15.5" />
      <Path d="M16.5 9l2.5 6.5M16.5 9l-.8-3.5" />
      <Path d="M9.5 9V6.5M8 6.5h3" />
      <Path d="M14.3 5.5h3" stroke={a} strokeWidth={2} />
    </>
  ),
  bag: (c, a) => (
    <>
      <Rect x={4} y={7} width={16} height={13.5} rx={2.5} {...soft(a)} />
      <Path d="M9 7V5.5a3 3 0 0 1 6 0V7" />
      <Path d="M4 12h16" />
      <Rect x={10} y={14} width={4} height={2.6} rx={0.8} fill={a} stroke="none" />
    </>
  ),
  phoneCharge: (c, a) => (
    <>
      <Rect x={6.5} y={2.75} width={11} height={18.5} rx={2.5} {...soft(a)} />
      <Path d="M13 6.8l-3.6 5.2h2.7l-1 4.9 3.7-5.6h-2.7z" fill={a} stroke={a} strokeWidth={0.8} />
      <Path d="M10.5 18.6h3" />
    </>
  ),
  wallet: (c, a) => (
    <>
      <Path d="M5.5 7.5h13a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-12a2 2 0 0 1 2-2H16v3" {...soft(a)} />
      <Path d="M20.5 11.5h-3.8a2 2 0 0 0 0 4h3.8" fill={a} stroke={a} />
      {dot(16.8, 13.5, colors.onBrand, 1.8)}
    </>
  ),
  navigate: (c, a) => <Path d="M20.5 3.5L3.5 10.6l7.3 2.6 2.6 7.3z" {...soft(a)} />,
  close: () => (
    <>
      <Path d="M6.5 6.5l11 11" />
      <Path d="M17.5 6.5l-11 11" />
    </>
  ),
  coins: (c, a) => (
    <>
      <Ellipse cx={12} cy={7} rx={6.5} ry={2.5} fill={a} stroke={a} />
      <Path d="M5.5 7v4.5c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5V7" {...soft(a)} />
      <Path d="M5.5 11.5V16c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5v-4.5" />
    </>
  ),
  signal: (c, a) => (
    <>
      <Path d="M2.5 9.2a14 14 0 0 1 19 0" />
      <Path d="M5.6 12.5a9.5 9.5 0 0 1 12.8 0" />
      <Path d="M8.8 15.8a5 5 0 0 1 6.4 0" stroke={a} />
      <Circle cx={12} cy={19} r={1.3} fill={a} stroke={a} />
    </>
  ),
  shield: (c, a) => (
    <>
      <Path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.3-7.5 9.5-4.3-1.2-7.5-4.9-7.5-9.5V6z" {...soft(a)} />
      <Path d="M8.8 12.2l2.2 2.2 4.2-4.3" stroke={a} strokeWidth={1.9} />
    </>
  ),
  sync: (c, a) => (
    <>
      <Path d="M19.5 9A8 8 0 0 0 5.2 7.4" />
      <Path d="M5 3.5v4h4" />
      <Path d="M4.5 15A8 8 0 0 0 18.8 16.6" stroke={a} />
      <Path d="M19 20.5v-4h-4" stroke={a} />
    </>
  ),
  party: (c, a) => (
    <>
      <Path d="M3.8 20.2l3.7-11.4 7.7 7.7z" fill={a} stroke={a} />
      <Path d="M7.5 8.8l7.7 7.7" stroke={c} />
      <Path d="M12.8 4.2c.9 1.5.7 3.1-.6 4.3" />
      <Path d="M19.8 11.2c-1.5-.9-3.1-.7-4.3.6" />
      <Path d="M16 3.5l.4 1.6" stroke={a} />
      <Path d="M20.5 8l-1.6.4" stroke={a} />
      {dot(19, 4.8, c)}
      {dot(20.6, 15.6, a)}
      {dot(9.6, 3.8, a)}
    </>
  ),
  home: (c, a) => (
    <Path d="M4.5 10.5L12 4l7.5 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-3.5v-5h-5v5H6A1.5 1.5 0 0 1 4.5 19z" {...soft(a)} />
  ),
  list: (c, a) => (
    <>
      <Rect x={3} y={4} width={18} height={16} rx={2.5} {...soft(a)} />
      <Path d="M7 9h10" />
      <Path d="M7 12.5h10" />
      <Path d="M7 16h6" stroke={a} />
    </>
  ),
};

export function KIcon({
  name,
  size = 24,
  color = colors.ink,
  accent = colors.brandVivid,
  strokeWidth = 1.6,
}: {
  name: KIconName;
  size?: number;
  /** Outline colour. */
  color?: string;
  /** Colour of the tinted or solid accent shape. */
  accent?: string;
  strokeWidth?: number;
}) {
  return (
    <View
      style={{ width: size, height: size }}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      pointerEvents="none"
    >
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <G stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" fill="none">
          {ICONS[name](color, accent)}
        </G>
      </Svg>
    </View>
  );
}

/** Outline and accent colours for an icon that carries a status hue. */
export type IconTone = 'brand' | 'success' | 'info' | 'warn' | 'danger' | 'neutral';
export const ICON_TONE: Record<IconTone, { color: string; accent: string }> = {
  brand: { color: colors.ink, accent: colors.brandVivid },
  success: { color: colors.successText, accent: colors.successIcon },
  info: { color: colors.infoText, accent: colors.infoIcon },
  warn: { color: colors.warnText, accent: colors.warnIcon },
  danger: { color: colors.dangerText, accent: colors.dangerIcon },
  neutral: { color: colors.inkSecondary, accent: colors.inkTertiary },
};

export function ToneIcon({ name, tone = 'brand', size }: { name: KIconName; tone?: IconTone; size?: number }) {
  const t = ICON_TONE[tone];
  return <KIcon name={name} size={size} color={t.color} accent={t.accent} />;
}
