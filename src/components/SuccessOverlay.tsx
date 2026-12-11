import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, DISPLAY_MAX_SCALE, hairline, layout, motion, space, tabular, type } from '../theme';
import { formatPence } from '../utils/money';
import { Confetti } from './Art';
import { KIcon } from './Icon';
import { FadeIn, haptic, useLoop, useReduceMotion } from './motion';
import { Button, Card } from './ui';

/**
 * Confirmation shown only after Kerbwise has confirmed the delivery: the peak moment of the
 * round, so it gets the app's one celebration (a party popper springs in, confetti bursts once).
 * It never appears for an uncertain or pending update.
 */
export function SuccessOverlay({
  deliveryId,
  message,
  cashPence,
  onBackToList,
  onDismiss,
}: {
  deliveryId: number;
  /** The server-derived confirmation message from the completion hook. */
  message: string;
  /** Cash on the order in pence, or null for an already-paid delivery. */
  cashPence: number | null;
  onBackToList: () => void;
  onDismiss: () => void;
}) {
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const bg = useState(() => new Animated.Value(0))[0];
  const pop = useState(() => new Animated.Value(0))[0];
  const bob = useLoop(1800);

  useEffect(() => {
    haptic.success();
    AccessibilityInfo.announceForAccessibility?.(message);
    if (reduce) {
      bg.setValue(1);
      pop.setValue(1);
      return;
    }
    const a = Animated.parallel([
      Animated.timing(bg, { toValue: 1, duration: motion.fast, useNativeDriver: true }),
      Animated.sequence([Animated.delay(60), Animated.spring(pop, { toValue: 1, useNativeDriver: true, speed: 12, bounciness: 12 })]),
    ]);
    a.start();
    return () => a.stop();
  }, [reduce, message, bg, pop]);

  return (
    <Animated.View
      style={[styles.overlay, { opacity: bg, paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.lg }]}
      accessibilityViewIsModal
    >
      <View style={styles.center}>
        <View style={styles.art} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Confetti />
          <Animated.View
            style={[
              styles.popper,
              {
                transform: [
                  { scale: pop },
                  { rotate: pop.interpolate({ inputRange: [0, 1], outputRange: ['-30deg', '0deg'] }) },
                  { translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [-3, 3] }) },
                ],
              },
            ]}
          >
            <KIcon name="party" size={88} strokeWidth={1.3} />
          </Animated.View>
        </View>

        <FadeIn delay={200} style={styles.copy}>
          <Text maxFontSizeMultiplier={DISPLAY_MAX_SCALE} style={[type.largeTitle, styles.centerText]} accessibilityRole="header">
            Delivery complete!
          </Text>
          <Text style={[type.body, styles.message]} testID="completion-delivered">
            {message}
          </Text>
        </FadeIn>

        <FadeIn delay={300} style={styles.stretch}>
          <Card style={styles.stats}>
            <View style={styles.stat} accessible accessibilityLabel={`Delivery ${deliveryId}`}>
              <Text style={type.subhead}>Delivery</Text>
              <Text style={[type.headline, tabular]}>#{deliveryId}</Text>
            </View>
            <View style={styles.rule} />
            {cashPence === null ? (
              <View style={styles.stat} accessible accessibilityLabel="Payment: already paid">
                <Text style={type.subhead}>Payment</Text>
                <Text style={[type.headline, { color: colors.successText }]}>Already paid</Text>
              </View>
            ) : (
              <View style={styles.stat} accessible accessibilityLabel={`Cash on this order: ${formatPence(cashPence)}`}>
                <Text style={type.subhead}>Cash on this order</Text>
                <Text style={[type.headline, tabular, { color: colors.brandText }]}>{formatPence(cashPence)}</Text>
              </View>
            )}
          </Card>
        </FadeIn>
      </View>

      <FadeIn delay={380} style={styles.actions}>
        <Button label="Back to deliveries" size="large" onPress={onBackToList} />
        <Button label="View details" variant="plain" onPress={onDismiss} />
      </FadeIn>
    </Animated.View>
  );
}

const ART = 180;

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.canvas,
    paddingHorizontal: layout.gutter,
    justifyContent: 'space-between',
    zIndex: 10,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg },
  art: { width: ART, height: ART, alignItems: 'center', justifyContent: 'center' },
  popper: { alignItems: 'center', justifyContent: 'center' },
  copy: { alignItems: 'center', gap: space.sm, maxWidth: 340 },
  centerText: { textAlign: 'center' },
  message: { textAlign: 'center', color: colors.inkSecondary },
  stretch: { alignSelf: 'stretch' },
  stats: { flexDirection: 'row', alignItems: 'stretch', gap: space.md, flexWrap: 'wrap' },
  stat: { flex: 1, minWidth: 120, alignItems: 'center', gap: space.xxs },
  rule: { width: hairline, backgroundColor: colors.separator },
  actions: { gap: space.xs },
});
