import React, { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { colors, radius } from '../theme';
import { useLoop, useReduceMotion } from './motion';
import { KIcon, KIconName } from './Icon';

// Illustrations built from plain views and icon glyphs: no image files and no SVG library.
// All of them are decorative and hidden from screen readers; the text around them carries the
// meaning. Motion is transform/opacity on the native driver and stops under Reduce Motion.

const hidden = { importantForAccessibility: 'no-hide-descendants', accessibilityElementsHidden: true } as const;
const glow = { boxShadow: '0 12px 28px rgba(120, 30, 0, 0.28)' };

/** A floating white disc with an orange glyph, bobbing gently. */
function Floater({ art, size, style, period }: { art: KIconName; size: number; style: object; period: number }) {
  const v = useLoop(period);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [-6, 6] });
  return (
    <Animated.View
      style={[
        styles.disc,
        glow,
        { width: size, height: size, borderRadius: size / 2, transform: [{ translateY }] },
        style,
      ]}
    >
      <KIcon name={art} size={Math.round(size * 0.52)} />
    </Animated.View>
  );
}

/**
 * The onboarding hero: a large white disc with the main glyph, soft halo rings and three small
 * discs floating around it. Sits on brandVivid.
 */
export function HeroArt({ art, accents, diameter = 248 }: { art: KIconName; accents: [KIconName, KIconName, KIconName]; diameter?: number }) {
  const v = useLoop(2200);
  const scale = v.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1.03] });
  const core = diameter * 0.6;
  return (
    <View style={{ width: diameter, height: diameter }} {...hidden}>
      <Animated.View style={[styles.halo, { width: diameter, height: diameter, borderRadius: diameter / 2, transform: [{ scale }] }]} />
      <View style={[styles.halo2, { inset: diameter * 0.1, borderRadius: diameter }]} />
      <View
        style={[
          styles.disc,
          glow,
          { width: core, height: core, borderRadius: core / 2, top: (diameter - core) / 2, left: (diameter - core) / 2 },
        ]}
      >
        <KIcon name={art} size={Math.round(core * 0.5)} strokeWidth={1.4} />
      </View>
      <Floater art={accents[0]} size={56} period={1700} style={{ top: diameter * 0.04, left: -4 }} />
      <Floater art={accents[1]} size={48} period={2100} style={{ top: diameter * 0.16, right: -8 }} />
      <Floater art={accents[2]} size={52} period={1900} style={{ bottom: diameter * 0.02, right: diameter * 0.08 }} />
    </View>
  );
}

/**
 * A stylised street plan for the top of the delivery screen: roads, a park, water, a route that
 * draws itself in and a destination pin that drops and pulses. It is an illustration, not a
 * map of the real address; the "Open in Maps" button beside it is the real navigation.
 */
export function MapArt({ width, height }: { width: number; height: number }) {
  const reduce = useReduceMotion();
  const draw = useState(() => new Animated.Value(0))[0];
  const drop = useState(() => new Animated.Value(0))[0];
  const pulse = useLoop(1300);

  useEffect(() => {
    if (reduce) {
      draw.setValue(1);
      drop.setValue(1);
      return;
    }
    const a = Animated.sequence([
      Animated.timing(draw, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.spring(drop, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 12 }),
    ]);
    a.start();
    return () => a.stop();
  }, [reduce, draw, drop]);

  const W = width;
  const H = height;
  const ax = W * 0.26; // courier start
  const ay = H * 0.8;
  const turnY = H * 0.46;
  const bx = W * 0.7; // destination
  const ROUTE = 5;
  const PIN = 48;

  const up = draw.interpolate({ inputRange: [0, 0.55, 1], outputRange: [0, 1, 1] });
  const across = draw.interpolate({ inputRange: [0, 0.55, 1], outputRange: [0, 0, 1] });

  return (
    <View style={[styles.map, { width: W, height: H }]} {...hidden}>
      {/* Land use */}
      <View style={[styles.park, { left: W * 0.48, top: H * 0.06, width: W * 0.34, height: H * 0.28 }]} />
      <View style={[styles.water, { left: -W * 0.12, top: H * 0.56, width: W * 0.3, height: H * 0.7 }]} />
      <View style={[styles.block, { left: W * 0.06, top: H * 0.12, width: W * 0.15, height: H * 0.24 }]} />
      <View style={[styles.block, { left: W * 0.36, top: H * 0.58, width: W * 0.26, height: H * 0.16 }]} />
      <View style={[styles.block, { left: W * 0.82, top: H * 0.56, width: W * 0.22, height: H * 0.3 }]} />

      {/* Roads */}
      <View style={[styles.road, { left: 0, right: 0, top: turnY - 7, height: 14 }]} />
      <View style={[styles.road, { top: 0, bottom: 0, left: ax - 6, width: 12 }]} />
      <View style={[styles.road, { top: 0, bottom: 0, left: W * 0.86, width: 10 }]} />
      <View
        style={[
          styles.road,
          { left: W * 0.3, top: H * 0.2, width: W * 0.75, height: 9, transform: [{ rotate: '-24deg' }] },
        ]}
      />

      {/* Route: up the side street, then along to the door. */}
      <Animated.View
        style={[
          styles.route,
          {
            left: ax - ROUTE / 2,
            top: turnY - ROUTE / 2,
            width: ROUTE,
            height: ay - turnY,
            transformOrigin: 'bottom',
            transform: [{ scaleY: up }],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.route,
          {
            left: ax - ROUTE / 2,
            top: turnY - ROUTE / 2,
            width: bx - ax + ROUTE,
            height: ROUTE,
            transformOrigin: 'left',
            transform: [{ scaleX: across }],
          },
        ]}
      />

      {/* Courier */}
      <View style={[styles.me, { left: ax - 14, top: ay - 14 }]}>
        <View style={styles.meDot} />
      </View>

      {/* Destination */}
      <Animated.View
        style={[
          styles.pulse,
          {
            left: bx - PIN / 2,
            top: turnY - PIN / 2,
            width: PIN,
            height: PIN,
            borderRadius: PIN / 2,
            opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }),
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.9] }) }],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.pin,
          {
            left: bx - PIN / 2,
            top: turnY - PIN / 2,
            width: PIN,
            height: PIN,
            borderRadius: PIN / 2,
            opacity: drop,
            transform: [{ translateY: drop.interpolate({ inputRange: [0, 1], outputRange: [-28, 0] }) }, { scale: drop }],
          },
        ]}
      >
        <KIcon name="home" size={22} color={colors.onBrand} accent={colors.onBrand} strokeWidth={1.9} />
      </Animated.View>
    </View>
  );
}

const CONFETTI_COLORS = [colors.brandVivid, colors.confettiYellow, colors.successIcon, colors.infoIcon, colors.confettiPink, colors.brandSoft];

/** Deterministic pseudo-random so the burst looks the same on every render. */
function rand(i: number, salt: number) {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/** A one-off burst of paper confetti from the centre of its box. Nothing under Reduce Motion. */
export function Confetti({ pieces = 22, spread = 150 }: { pieces?: number; spread?: number }) {
  const reduce = useReduceMotion();
  const t = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    if (reduce) return;
    const a = Animated.timing(t, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [reduce, t]);
  if (reduce) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" {...hidden}>
      {Array.from({ length: pieces }, (_, i) => {
        const angle = (i / pieces) * Math.PI * 2 + rand(i, 1) * 0.5;
        const dist = spread * (0.55 + rand(i, 2) * 0.45);
        const dx = Math.cos(angle) * dist;
        const dy = Math.sin(angle) * dist;
        const spin = `${Math.round((rand(i, 3) - 0.5) * 720)}deg`;
        const w = 6 + Math.round(rand(i, 4) * 5);
        return (
          <Animated.View
            key={i}
            style={[
              styles.confetti,
              {
                width: w,
                height: w * (rand(i, 5) > 0.5 ? 1.8 : 1),
                borderRadius: rand(i, 6) > 0.7 ? w : 2,
                backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                opacity: t.interpolate({ inputRange: [0, 0.08, 0.7, 1], outputRange: [0, 1, 1, 0] }),
                transform: [
                  { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, dx] }) },
                  // Out fast, then drift down a little as if falling.
                  { translateY: t.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, dy * 0.9, dy + 40] }) },
                  { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', spin] }) },
                ],
              },
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  disc: { position: 'absolute', backgroundColor: colors.canvas, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', backgroundColor: colors.onVividMuted, opacity: 0.55 },
  halo2: { position: 'absolute', backgroundColor: colors.onVividMuted },
  map: { backgroundColor: colors.mapLand, overflow: 'hidden' },
  park: { position: 'absolute', backgroundColor: colors.mapPark, borderRadius: radius.lg },
  water: { position: 'absolute', backgroundColor: colors.mapWater, borderRadius: 999 },
  block: { position: 'absolute', backgroundColor: colors.mapBlock, borderRadius: radius.sm },
  road: { position: 'absolute', backgroundColor: colors.mapRoad, borderRadius: 999 },
  route: { position: 'absolute', backgroundColor: colors.brandVivid, borderRadius: 999 },
  me: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 2px 6px rgba(20, 22, 26, 0.25)',
  },
  meDot: { width: 14, height: 14, borderRadius: 7, backgroundColor: colors.infoIcon },
  pulse: { position: 'absolute', backgroundColor: colors.brandVivid },
  pin: {
    position: 'absolute',
    backgroundColor: colors.brandVivid,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 8px 18px rgba(212, 67, 11, 0.4)',
  },
  confetti: { position: 'absolute', left: '50%', top: '50%' },
});
