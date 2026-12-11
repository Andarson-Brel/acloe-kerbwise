import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, StyleProp, StyleSheet, Text, useWindowDimensions, View, ViewStyle } from 'react-native';
import { colors, continuous, hairline, isIOS, layout, radius, size, space, type } from '../theme';
import { DeliveryStatus } from '../types/delivery';
import { IconTone, KIcon, KIconName, ToneIcon } from './Icon';
import { FadeIn, PressableScale, useLoop, useReduceMotion } from './motion';
import { londonTime } from '../utils/time';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

// Shared components. Every value comes from ../theme. Text scales with the phone's font setting:
// nothing sets allowFontScaling={false} and nothing has a fixed height that would clip large text.

// ─── Buttons ────────────────────────────────────────────────────────────────────────────────

export type ButtonVariant = 'primary' | 'secondary' | 'dark' | 'plain';
type ButtonSize = 'large' | 'regular' | 'compact';

const BUTTON: Record<ButtonVariant, { bg: string; pressed: string; fg: string }> = {
  primary: { bg: colors.brand, pressed: colors.brandPressed, fg: colors.onBrand },
  dark: { bg: colors.ink, pressed: colors.darkPressed, fg: colors.onDark },
  secondary: { bg: colors.sunken, pressed: colors.pressed, fg: colors.ink },
  plain: { bg: 'transparent', pressed: colors.sunken, fg: colors.brandText },
};

const BUTTON_HEIGHT: Record<ButtonSize, number> = {
  large: size.buttonLarge,
  regular: size.button,
  compact: size.buttonCompact,
};

/**
 * primary: the one main action on a screen. dark: a safe alternative main action that must not
 * look like "submit" (Check status). secondary: supporting actions. plain: low-emphasis links.
 */
export function Button({
  label,
  onPress,
  disabled,
  busy,
  variant = 'primary',
  size: sz = 'regular',
  icon,
  accessibilityHint,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const isDisabled = !!(disabled || busy);
  const v = BUTTON[variant];
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: !!busy }}
      disabled={isDisabled}
      onPress={onPress}
      hitSlop={sz === 'compact' ? 2 : 0}
      style={({ pressed }) => [
        styles.button,
        { minHeight: BUTTON_HEIGHT[sz], backgroundColor: pressed ? v.pressed : v.bg },
        sz === 'compact' && styles.buttonCompact,
        disabled && !busy && styles.buttonDisabled,
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={v.fg} /> : icon ? <Ionicons name={icon} size={size.icon.md} color={v.fg} /> : null}
      <Text style={[type.button, styles.buttonText, { color: v.fg }]}>{label}</Text>
    </PressableScale>
  );
}

/** A round, 48pt icon-only button. */
export function IconButton({
  icon,
  kicon,
  label,
  onPress,
  tone = 'plain',
}: {
  icon?: IconName;
  /** A Kerbwise icon instead of a system glyph. */
  kicon?: KIconName;
  label: string;
  onPress: () => void;
  /** plain: no fill. outline: white with a 1pt border (over the map, call). */
  tone?: 'plain' | 'outline';
}) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.iconButton,
        tone === 'outline' && styles.iconButtonOutline,
        pressed && { backgroundColor: colors.pressed },
      ]}
    >
      {kicon ? <KIcon name={kicon} size={size.icon.md + 2} /> : icon ? <Ionicons name={icon} size={size.icon.md + 2} color={colors.ink} /> : null}
    </PressableScale>
  );
}

/** Platform back affordance: a chevron on iOS, an arrow on Android (Material). */
export function BackButton({
  onPress,
  label = 'Back to list',
  float,
}: {
  onPress: () => void;
  label?: string;
  /** A white outlined circle, for use over the map illustration. */
  float?: boolean;
}) {
  return <IconButton icon={isIOS ? 'chevron-back' : 'arrow-back'} label={label} onPress={onPress} tone={float ? 'outline' : 'plain'} />;
}

// ─── Visual cues ────────────────────────────────────────────────────────────────────────────

/**
 * A small outlined tile holding a Kerbwise icon: the colour-coded cue at the start of a list row.
 * Decorative: the text beside it always says the same thing.
 */
export function IconTile({ name, tone = 'brand', tile = 40 }: { name: KIconName; tone?: IconTone; tile?: number }) {
  return (
    <View style={[styles.tile, { width: tile, height: tile }]}>
      <ToneIcon name={name} tone={tone} size={Math.round(tile * 0.55)} />
    </View>
  );
}

/** A group of related content: white, a 1pt outline, no shadow. */
export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

// ─── Feedback ───────────────────────────────────────────────────────────────────────────────

export type Tone = 'error' | 'warn' | 'ok' | 'info';

const TONE: Record<Tone, { tint: string; text: string; icon: string; glyph: IconName }> = {
  error: { tint: colors.dangerTint, text: colors.dangerText, icon: colors.dangerIcon, glyph: 'alert-circle' },
  warn: { tint: colors.warnTint, text: colors.warnText, icon: colors.warnIcon, glyph: 'warning' },
  ok: { tint: colors.successTint, text: colors.successText, icon: colors.successIcon, glyph: 'checkmark-circle' },
  info: { tint: colors.infoTint, text: colors.infoText, icon: colors.infoIcon, glyph: 'information-circle' },
};

/**
 * A tinted message for outcomes the courier must read: a failed page, an unconfirmed delivery.
 * `testID` sits on the message text itself.
 */
export function Banner({
  tone,
  children,
  testID,
  title,
  busy,
  onDismiss,
}: {
  tone: Tone;
  children: React.ReactNode;
  testID?: string;
  title?: string;
  /** Shows a spinner in place of the icon while something is in progress. */
  busy?: boolean;
  /** Adds a close button. Only for information the courier can do without. */
  onDismiss?: () => void;
}) {
  const t = TONE[tone];
  return (
    <FadeIn from={4}>
      <View style={[styles.banner, { backgroundColor: t.tint }]} accessibilityLiveRegion="polite">
        <View style={styles.bannerIcon}>
          {busy ? (
            <ActivityIndicator size="small" color={t.icon} />
          ) : (
            <Ionicons name={t.glyph} size={size.icon.md} color={t.icon} />
          )}
        </View>
        <View style={styles.bannerBody}>
          {title ? <Text style={[type.headline, { color: t.text }]}>{title}</Text> : null}
          <Text style={[type.subhead, styles.bannerText]} testID={testID} selectable>
            {children}
          </Text>
        </View>
        {onDismiss ? (
          <Pressable
            onPress={onDismiss}
            accessibilityRole="button"
            accessibilityLabel="Dismiss"
            hitSlop={12}
            style={({ pressed }) => [styles.bannerClose, pressed && { opacity: 0.5 }]}
          >
            <KIcon name="close" size={size.icon.md} color={t.text} />
          </Pressable>
        ) : null}
      </View>
    </FadeIn>
  );
}

/** One line of feedback directly under a form field. */
export function FieldMessage({ tone, children, testID }: { tone: 'error' | 'ok'; children: string; testID?: string }) {
  const t = TONE[tone];
  return (
    <View style={styles.fieldMessage} accessibilityLiveRegion="polite">
      <Ionicons name={t.glyph} size={size.icon.sm} color={t.icon} style={styles.fieldMessageIcon} />
      <Text style={[type.subhead, styles.fieldMessageText, { color: t.text }]} testID={testID} selectable>
        {children}
      </Text>
    </View>
  );
}

/** Full-area state for load failures and empty lists: an icon, a line of copy, an action. */
export function EmptyState({
  title,
  body,
  action,
  icon,
  tone = 'neutral',
}: {
  title: string;
  body?: string;
  action?: React.ReactNode;
  icon?: IconName;
  tone?: 'neutral' | 'danger' | 'success';
}) {
  const fg = tone === 'danger' ? colors.dangerIcon : tone === 'success' ? colors.successIcon : colors.inkSecondary;
  return (
    <FadeIn style={styles.empty}>
      {icon ? <Ionicons name={icon} size={40} color={fg} /> : null}
      <View style={styles.emptyText}>
        <Text style={[type.title, styles.center]} accessibilityRole="header">
          {title}
        </Text>
        {body ? (
          <Text style={[type.subhead, styles.center]} selectable>
            {body}
          </Text>
        ) : null}
      </View>
      {action ? <View style={styles.emptyAction}>{action}</View> : null}
    </FadeIn>
  );
}

// ─── Structure ──────────────────────────────────────────────────────────────────────────────

/** A hairline rule. `inset` indents it from the left, like platform list separators. */
/**
 * True when the courier has chosen a large text size (iOS "XXXL" and the accessibility sizes,
 * or the Android equivalent). Layouts that sit side by side switch to a stacked layout so
 * nothing wraps mid-word or truncates.
 */
export function useLargeText(): boolean {
  return useWindowDimensions().fontScale >= 1.3;
}

export function Separator({ inset = 0, style }: { inset?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.separator, { marginLeft: inset }, style]} />;
}

/** Small sentence-case label that names a section. */
export function SectionHeader({ title, accessory }: { title: string; accessory?: React.ReactNode }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={type.label} accessibilityRole="header">
        {title}
      </Text>
      {accessory}
    </View>
  );
}

/** Label on the left, value on the right. For summaries and receipts. */
export function KeyValueRow({ label, value, tone }: { label: string; value: string; tone?: 'brand' | 'success' }) {
  const color = tone === 'brand' ? colors.brandText : tone === 'success' ? colors.successText : colors.ink;
  return (
    <View style={styles.kvRow} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={[type.body, styles.kvLabel]}>{label}</Text>
      <Text style={[type.number, { color }]}>{value}</Text>
    </View>
  );
}

// ─── Status ─────────────────────────────────────────────────────────────────────────────────

const STATUS_LABEL: Record<DeliveryStatus, string> = {
  assigned: 'To deliver',
  out: 'Out for delivery',
  delivered: 'Delivered',
};

export type TagTone = 'neutral' | 'brand' | 'success' | 'warn';
const TAG: Record<TagTone, { bg: string; fg: string }> = {
  neutral: { bg: colors.sunken, fg: colors.inkSecondary },
  brand: { bg: colors.brandTint, fg: colors.brandText },
  success: { bg: colors.successTint, fg: colors.successText },
  warn: { bg: colors.warnTint, fg: colors.warnText },
};
export const tagText = (tone: TagTone) => TAG[tone].fg;

/** A small status label. Used once per row or screen at most, never as decoration. */
export function Tag({ label, tone, icon }: { label: string; tone: TagTone; icon?: IconName }) {
  const t = TAG[tone];
  return (
    <View style={[styles.tag, { backgroundColor: t.bg }]}>
      {icon ? <Ionicons name={icon} size={size.icon.sm - 2} color={t.fg} /> : null}
      <Text style={[type.label, { color: t.fg }]}>{label}</Text>
    </View>
  );
}

export function statusMeta(
  status: DeliveryStatus | null,
  unconfirmed?: boolean,
): { label: string; tone: TagTone; icon: IconName } {
  if (unconfirmed && status !== 'delivered') return { label: 'Not confirmed', tone: 'warn', icon: 'time' };
  if (!status) return { label: 'Status unknown', tone: 'warn', icon: 'help-circle' };
  if (status === 'delivered') return { label: STATUS_LABEL.delivered, tone: 'success', icon: 'checkmark-circle' };
  if (status === 'out') return { label: STATUS_LABEL.out, tone: 'brand', icon: 'navigate' };
  return { label: STATUS_LABEL.assigned, tone: 'neutral', icon: 'ellipse-outline' };
}

export function StatusBadge({ status, unconfirmed }: { status: DeliveryStatus | null; unconfirmed?: boolean }) {
  const m = statusMeta(status, unconfirmed);
  return <Tag label={m.label} tone={m.tone} icon={m.icon} />;
}

// ─── Loading ────────────────────────────────────────────────────────────────────────────────

/** A placeholder block that breathes gently while content loads. */
export function Skeleton({ style }: { style?: StyleProp<ViewStyle> }) {
  const v = useLoop(900);
  return (
    <Animated.View
      style={[styles.skeleton, style, { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }]}
    />
  );
}

/** A thin bar that grows to `progress` (0–1). */
export function ProgressBar({
  progress,
  color = colors.brandVivid,
  track = colors.sunken,
  height = 8,
}: {
  progress: number;
  color?: string;
  track?: string;
  height?: number;
}) {
  const reduce = useReduceMotion();
  const v = useState(() => new Animated.Value(0))[0];
  const target = Math.max(0, Math.min(1, progress));
  useEffect(() => {
    if (reduce) {
      v.setValue(target);
      return;
    }
    const a = Animated.timing(v, { toValue: target, duration: 600, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [target, reduce, v]);
  return (
    <View
      style={[styles.track, { backgroundColor: track, height, borderRadius: height / 2 }]}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(target * 100) }}
    >
      <Animated.View
        style={[styles.trackFill, { backgroundColor: color, height, borderRadius: height / 2, transform: [{ scaleX: v }] }]}
      />
    </View>
  );
}

/** HH:MM in London time (see utils/time.ts for timestamps without a zone). */
export function formatTime(iso: string | null): string | null {
  return londonTime(iso)?.hhmm ?? null;
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    borderRadius: radius.md,
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
    ...continuous,
  },
  buttonCompact: { paddingHorizontal: space.lg, paddingVertical: space.sm },
  buttonDisabled: { opacity: 0.4 },
  buttonText: { textAlign: 'center', flexShrink: 1 },
  iconButton: {
    width: size.touch,
    height: size.touch,
    borderRadius: size.touch / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonOutline: { backgroundColor: colors.canvas, borderWidth: 1, borderColor: colors.cardBorder },
  banner: { flexDirection: 'row', gap: space.md, borderRadius: radius.md, padding: space.lg, ...continuous },
  bannerIcon: { width: size.icon.md, minHeight: 20, alignItems: 'center' },
  bannerBody: { flex: 1, gap: space.xxs },
  bannerText: { color: colors.ink },
  bannerClose: { width: size.icon.md, alignItems: 'center', paddingTop: space.xxs },
  fieldMessage: { flexDirection: 'row', gap: space.sm },
  fieldMessageIcon: { marginTop: space.xxs },
  fieldMessageText: { flex: 1 },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: layout.gutter,
    paddingVertical: space.xxxl,
    gap: space.lg,
  },
  emptyText: { gap: space.sm, maxWidth: 320 },
  emptyAction: { alignSelf: 'stretch', paddingTop: space.sm },
  center: { textAlign: 'center' },
  separator: { height: hairline, backgroundColor: colors.separator },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: space.sm,
  },
  kvRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.lg,
    minHeight: size.touch,
    paddingVertical: space.md,
  },
  kvLabel: { flex: 1, color: colors.inkSecondary },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
  },
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.canvas,
    ...continuous,
  },
  card: {
    backgroundColor: colors.canvas,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: layout.cardPad,
    ...continuous,
  },
  skeleton: { backgroundColor: colors.sunken, borderRadius: radius.sm },
  track: { overflow: 'hidden', width: '100%' },
  trackFill: { width: '100%', transformOrigin: 'left' },
});
