import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, isIOS, layout, size, space, type } from '../theme';
import { cashRequirement, Delivery } from '../types/delivery';
import { formatPence } from '../utils/money';
import { IconTone, KIcon, KIconName } from './Icon';
import { IconTile, statusMeta, Tag, useLargeText } from './ui';
import { londonTime, otherDayLabel } from '../utils/time';

const BADGE_SIZE = 40;

/** Left inset for the separator under a row, so rules line up with the text column. */
export const ROW_SEPARATOR_INSET = layout.gutter + BADGE_SIZE + space.md;

/** The colour-coded cue on the left: what kind of drop this is, or that it's done. */
function rowBadge(delivery: Delivery): { icon: KIconName; tone: IconTone } {
  if (delivery.status === 'delivered') return { icon: 'check', tone: 'success' };
  const req = cashRequirement(delivery);
  if (req.kind === 'cash') return { icon: 'cash', tone: 'brand' };
  if (req.kind === 'paid') return { icon: 'card', tone: 'info' };
  return { icon: 'question', tone: 'warn' };
}

function Payment({ delivery, done, inline }: { delivery: Delivery; done: boolean; inline?: boolean }) {
  const req = cashRequirement(delivery);
  const box = inline ? styles.paymentInline : styles.payment;
  if (req.kind === 'cash') {
    return (
      <View style={box}>
        <Text style={[type.number, { color: done ? colors.inkTertiary : colors.brandText }]}>{formatPence(req.duePence)}</Text>
        <Text style={type.subhead}>Cash</Text>
      </View>
    );
  }
  if (req.kind === 'paid') {
    return (
      <View style={box}>
        <Text style={[type.label, { color: done ? colors.inkTertiary : colors.successText }]}>Paid</Text>
      </View>
    );
  }
  return (
    <View style={box}>
      <Text style={[type.label, { color: colors.warnText }]}>Check</Text>
    </View>
  );
}

function paymentWords(delivery: Delivery): string {
  const req = cashRequirement(delivery);
  if (req.kind === 'cash') return `cash ${formatPence(req.duePence)}`;
  if (req.kind === 'paid') return 'already paid';
  return 'payment unclear';
}

/**
 * One delivery in the list. Flat, compact and scannable: due time, who and where, and what to
 * collect. A status tag only appears when it differs from the default "To deliver".
 */
export const DeliveryRow = memo(function DeliveryRow({
  delivery,
  unconfirmed,
  today = null,
  onPress,
}: {
  delivery: Delivery;
  unconfirmed: boolean;
  /** Server's London date. A delivery due on another day shows that day next to its time. */
  today?: string | null;
  onPress: (id: number) => void;
}) {
  const due = londonTime(delivery.scheduledAt);
  const time = due?.hhmm ?? null;
  const otherDay = otherDayLabel(due, today);
  const place = [delivery.address?.line1, delivery.address?.area].filter(Boolean).join(', ') || 'Address missing';
  const name = delivery.customerName ?? 'Customer name missing';
  const done = delivery.status === 'delivered';
  const status = statusMeta(delivery.status, unconfirmed);
  const large = useLargeText();
  // The green tick badge marks a delivered row; a pill appears only when it adds something.
  // The large-text layout has no badge, so there the pill always shows for non-default states.
  const showStatus = large ? delivery.status !== 'assigned' || unconfirmed : delivery.status === 'out' || delivery.status === null || (unconfirmed && delivery.status !== 'delivered');
  const tag = showStatus ? (
    <View style={styles.tagRow}>
      <Tag label={status.label} tone={status.tone} icon={status.icon} />
    </View>
  ) : null;

  const badge = rowBadge(delivery);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Delivery ${delivery.id}, ${name}, ${place}. Due ${otherDay ? `${otherDay}, ` : ''}${time ?? 'time unknown'}. ${status.label}, ${paymentWords(delivery)}.`}
      accessibilityHint="Opens the delivery details"
      onPress={() => onPress(delivery.id)}
      android_ripple={{ color: colors.pressed }}
      style={({ pressed }) => [styles.row, pressed && isIOS && styles.rowPressed]}
      testID={`delivery-row-${delivery.id}`}
    >
      {large ? (
        // Large text: one column, nothing side by side, nothing truncated.
        <View style={styles.main}>
          <Text style={type.subhead}>
            <Text style={[type.number, done && styles.muted]}>{time ?? '--:--'}</Text>
            {`  #${delivery.id}`}
          </Text>
          {otherDay ? <Text style={[type.label, styles.otherDay]}>{otherDay}</Text> : null}
          <Text style={[type.headline, done && styles.muted]}>{name}</Text>
          <Text style={type.subhead}>{place}</Text>
          <Payment delivery={delivery} done={done} inline />
          {tag}
        </View>
      ) : (
        <>
          <IconTile name={badge.icon} tone={badge.tone} tile={BADGE_SIZE} />
          <View style={styles.main}>
            <Text style={[type.headline, done && styles.muted]} numberOfLines={1}>
              {name}
            </Text>
            <Text style={type.subhead} numberOfLines={2}>
              {place}
            </Text>
            {tag}
          </View>
          <View style={styles.side}>
            <View style={styles.timeLine}>
              <KIcon name="clock" size={size.icon.sm - 2} color={colors.inkSecondary} accent={colors.inkTertiary} strokeWidth={2} />
              <Text style={[type.subhead, styles.time]}>{time ?? '--:--'}</Text>
            </View>
            {otherDay ? <Text style={[type.label, styles.otherDay]}>{otherDay}</Text> : null}
            <Payment delivery={delivery} done={done} />
          </View>
        </>
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  otherDay: { color: colors.warnText, textAlign: 'right' },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
    paddingHorizontal: layout.gutter,
    paddingVertical: space.md + space.xxs,
    minHeight: size.touch + space.md,
    backgroundColor: colors.canvas,
  },
  rowPressed: { backgroundColor: colors.surface },
  main: { flex: 1, gap: space.xxs },
  side: { alignItems: 'flex-end', gap: space.xs },
  timeLine: { flexDirection: 'row', alignItems: 'center', gap: space.xxs },
  time: { fontVariant: ['tabular-nums'] },
  tagRow: { paddingTop: space.xs },
  payment: { alignItems: 'flex-end' },
  paymentInline: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm, flexWrap: 'wrap' },
  muted: { color: colors.inkTertiary },
});
