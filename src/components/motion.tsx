import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Keyboard, Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
import { isIOS, motion } from '../theme';

// Motion helpers. Every animation runs on the native driver (transform/opacity only), so it stays
// smooth on 2–3 GB Android phones, and everything collapses to an instant change when the phone's
// "Reduce motion" setting is on.

export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => alive && setReduce(!!v))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v: boolean) => setReduce(!!v));
    return () => {
      alive = false;
      sub?.remove?.();
    };
  }, []);
  return reduce;
}

/** Fades and lifts its children in once, after `delay` ms. */
export function FadeIn({
  children,
  delay = 0,
  from = 8,
  duration = motion.base,
  style,
}: {
  children: React.ReactNode;
  delay?: number;
  from?: number;
  duration?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const reduce = useReduceMotion();
  const v = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    if (reduce) {
      v.setValue(1);
      return;
    }
    const a = Animated.timing(v, {
      toValue: 1,
      duration,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    a.start();
    return () => a.stop();
  }, [reduce, delay, duration, v]);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [from, 0] });
  return <Animated.View style={[style, { opacity: v, transform: [{ translateY }] }]}>{children}</Animated.View>;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * A Pressable that eases down slightly while held, so a tap registers before the result arrives.
 * `style` can be a function of the pressed state, for pressed colours.
 */
export function PressableScale({
  style,
  children,
  scaleTo = motion.pressScale,
  disabled,
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle> | ((state: { pressed: boolean }) => StyleProp<ViewStyle>);
  children: React.ReactNode;
  scaleTo?: number;
}) {
  const s = useState(() => new Animated.Value(1))[0];
  const [pressed, setPressed] = useState(false);
  const to = (value: number) =>
    Animated.timing(s, { toValue: value, duration: motion.fast / 2, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  const resolved = typeof style === 'function' ? style({ pressed }) : style;
  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        if (!disabled) {
          setPressed(true);
          to(scaleTo);
        }
        rest.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        setPressed(false);
        to(1);
        rest.onPressOut?.(e);
      }}
      style={[resolved, { transform: [{ scale: s }] }]}
    >
      {children}
    </AnimatedPressable>
  );
}

/** A looping 0→1→0 value for shimmer, pulses and floating shapes. */
export function useLoop(duration = 1400, enabled = true): Animated.Value {
  const reduce = useReduceMotion();
  const v = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    if (reduce || !enabled) {
      v.setValue(0.5);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduce, enabled, duration, v]);
  return v;
}

/** Animates 0→1 whenever `trigger` changes (or once on mount). */
export function useEntrance(trigger: unknown, { duration = 700, delay = 0 } = {}): Animated.Value {
  const reduce = useReduceMotion();
  const v = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    if (reduce) {
      v.setValue(1);
      return;
    }
    v.setValue(0);
    const a = Animated.timing(v, {
      toValue: 1,
      duration,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    a.start();
    return () => a.stop();
  }, [trigger, reduce, duration, delay, v]);
  return v;
}

// Haptics are a nicety: never let them throw.
function safe(run: () => Promise<unknown>) {
  try {
    void run().catch(() => {});
  } catch {
    // Not available on this device.
  }
}
// Selection ticks are an iOS convention; Android keeps notification-type feedback only.
export const haptic = {
  tap: () => isIOS && safe(() => Haptics.selectionAsync()),
  success: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warning: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  error: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
};

/**
 * True while the software keyboard is up. Only a flag for layout (dropping the home-indicator
 * inset under a bar that now sits on the keyboard); no animation is driven from it.
 */
export function useKeyboardShown(): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const a = Keyboard.addListener(isIOS ? 'keyboardWillShow' : 'keyboardDidShow', () => setShown(true));
    const b = Keyboard.addListener(isIOS ? 'keyboardWillHide' : 'keyboardDidHide', () => setShown(false));
    return () => {
      a.remove();
      b.remove();
    };
  }, []);
  return shown;
}
