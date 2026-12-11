import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import React, { useRef, useState } from 'react';
import { Animated, FlatList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HeroArt } from '../components/Art';
import { FadeIn, haptic, PressableScale, useReduceMotion } from '../components/motion';
import { KIcon, KIconName } from '../components/Icon';
import { Button, useLargeText } from '../components/ui';
import { colors, DISPLAY_MAX_SCALE, continuous, layout, radius, size, space, type } from '../theme';

type Slide = { key: string; art: KIconName; accents: [KIconName, KIconName, KIconName]; title: string; body: string };

const SLIDES: Slide[] = [
  {
    key: 'round',
    art: 'scooter',
    accents: ['parcel', 'pin', 'clock'],
    title: 'Your whole round, in one place',
    body: "Every drop for today in one list. Tap one to see the address, what to collect and the customer's number.",
  },
  {
    key: 'cash',
    art: 'cash',
    accents: ['coins', 'wallet', 'check'],
    title: 'Cash, counted right',
    body: 'For cash drops, type what you collected. The app checks it against the amount due before anything is sent.',
  },
  {
    key: 'signal',
    art: 'phoneCharge',
    accents: ['signal', 'shield', 'sync'],
    title: "Patchy signal? You're covered",
    body: "If the signal drops mid-update, the app tells you plainly and checks with Kerbwise before you try again. Don't collect cash twice.",
  },
];

const CHECKS: { key: string; icon: KIconName; title: string; body: string }[] = [
  { key: 'vehicle', icon: 'bike', title: 'Vehicle checked', body: 'Brakes, lights and tyres' },
  { key: 'bag', icon: 'bag', title: 'Insulated bag', body: 'Clean, closed and ready' },
  { key: 'phone', icon: 'phoneCharge', title: 'Phone charged', body: 'Enough for the round' },
  { key: 'change', icon: 'wallet', title: 'Change for cash', body: 'Coins and notes' },
];

export function OnboardingScreen({ onDone }: { onDone: () => void }) {
  const [phase, setPhase] = useState<'intro' | 'checklist'>('intro');
  return phase === 'intro' ? <Intro onFinish={() => setPhase('checklist')} /> : <Checklist onDone={onDone} />;
}

function Intro({ onFinish }: { onFinish: () => void }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const scrollX = useState(() => new Animated.Value(0))[0];
  const listRef = useRef<FlatList<Slide>>(null);
  const [index, setIndex] = useState(0);
  const last = index === SLIDES.length - 1;

  const next = () => {
    haptic.tap();
    if (last) onFinish();
    else listRef.current?.scrollToIndex({ index: index + 1, animated: true });
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <Animated.FlatList
        ref={listRef}
        data={SLIDES}
        keyExtractor={(s) => s.key}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: true })}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        renderItem={({ item, index: i }) => <SlideView slide={item} i={i} width={width} top={insets.top} scrollX={scrollX} />}
      />

      {/* White pill so the label keeps full contrast on the orange. */}
      {!last ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Skip the intro"
          onPress={onFinish}
          hitSlop={4}
          style={[styles.skip, { top: insets.top + space.sm }]}
        >
          <Text style={[type.label, { color: colors.brandText }]}>Skip</Text>
        </PressableScale>
      ) : null}

      <View style={[styles.footer, { paddingBottom: insets.bottom + space.lg }]}>
        <View style={styles.dots} accessibilityLabel={`Page ${index + 1} of ${SLIDES.length}`}>
          {SLIDES.map((s, i) => {
            const inputRange = [(i - 1) * width, i * width, (i + 1) * width];
            return (
              <View key={s.key} style={styles.dotSlot}>
                <View style={styles.dot} />
                <Animated.View
                  style={[
                    styles.dotActive,
                    {
                      opacity: scrollX.interpolate({ inputRange, outputRange: [0, 1, 0], extrapolate: 'clamp' }),
                      transform: [{ scaleX: scrollX.interpolate({ inputRange, outputRange: [0.3, 1, 0.3], extrapolate: 'clamp' }) }],
                    },
                  ]}
                />
              </View>
            );
          })}
        </View>
        <Button label={last ? 'Get started' : 'Next'} size="large" icon={last ? 'arrow-forward' : undefined} onPress={next} />
      </View>
    </View>
  );
}

function SlideView({ slide, i, width, top, scrollX }: { slide: Slide; i: number; width: number; top: number; scrollX: Animated.Value }) {
  const inputRange = [(i - 1) * width, i * width, (i + 1) * width];
  const art = {
    opacity: scrollX.interpolate({ inputRange, outputRange: [0, 1, 0], extrapolate: 'clamp' }),
    transform: [
      { translateX: scrollX.interpolate({ inputRange, outputRange: [width * 0.35, 0, -width * 0.35], extrapolate: 'clamp' }) },
      { scale: scrollX.interpolate({ inputRange, outputRange: [0.7, 1, 0.7], extrapolate: 'clamp' }) },
    ],
  };
  const copy = {
    opacity: scrollX.interpolate({ inputRange, outputRange: [0, 1, 0], extrapolate: 'clamp' }),
    transform: [{ translateX: scrollX.interpolate({ inputRange, outputRange: [width * 0.15, 0, -width * 0.15], extrapolate: 'clamp' }) }],
  };
  return (
    <View style={[styles.slide, { width }]}>
      <View style={[styles.slideHero, { paddingTop: top + size.touch }]}>
        <Animated.View style={art}>
          <HeroArt art={slide.art} accents={slide.accents} diameter={Math.min(240, width * 0.62)} />
        </Animated.View>
      </View>
      <View style={styles.sheet}>
        <Animated.View style={[styles.copy, copy]}>
          <Text maxFontSizeMultiplier={DISPLAY_MAX_SCALE} style={type.largeTitle} accessibilityRole="header">
            {slide.title}
          </Text>
          <Text style={[type.body, styles.secondary]}>{slide.body}</Text>
        </Animated.View>
      </View>
    </View>
  );
}

function Checklist({ onDone }: { onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const large = useLargeText();
  const [done, setDone] = useState<Record<string, boolean>>({});
  const count = CHECKS.filter((c) => done[c.key]).length;
  const ready = count === CHECKS.length;
  const cardWidth = large ? width - layout.gutter * 2 : (width - layout.gutter * 2 - space.md) / 2;

  return (
    <View style={[styles.screen, { paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.lg }]}>
      <StatusBar style="dark" />
      <FadeIn style={styles.checkHead}>
        <Text maxFontSizeMultiplier={DISPLAY_MAX_SCALE} style={type.largeTitle} accessibilityRole="header">
          Before you start
        </Text>
        <Text style={[type.body, styles.secondary]}>A quick self-check before your first drop. Nothing here is sent to Kerbwise.</Text>
      </FadeIn>
      <View style={styles.grid}>
        {CHECKS.map((c, i) => (
          <FadeIn key={c.key} delay={80 + i * 60} style={{ width: cardWidth }}>
            <CheckCard
              icon={c.icon}
              title={c.title}
              body={c.body}
              checked={!!done[c.key]}
              onToggle={() => {
                haptic.tap();
                setDone((d) => ({ ...d, [c.key]: !d[c.key] }));
              }}
            />
          </FadeIn>
        ))}
      </View>
      <View style={styles.checkFooter}>
        <Text style={[type.subhead, styles.centerText]}>{ready ? "You're all set" : `${count} of ${CHECKS.length} ready`}</Text>
        <Button
          label="I'm ready to deliver"
          size="large"
          disabled={!ready}
          onPress={() => {
            haptic.success();
            onDone();
          }}
        />
      </View>
    </View>
  );
}

function CheckCard({
  icon,
  title,
  body,
  checked,
  onToggle,
}: {
  icon: KIconName;
  title: string;
  body: string;
  checked: boolean;
  onToggle: () => void;
}) {
  const reduce = useReduceMotion();
  const v = useState(() => new Animated.Value(checked ? 1 : 0))[0];
  React.useEffect(() => {
    const to = checked ? 1 : 0;
    if (reduce) v.setValue(to);
    else Animated.spring(v, { toValue: to, useNativeDriver: true, speed: 20, bounciness: 10 }).start();
  }, [checked, reduce, v]);

  return (
    <PressableScale
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={title}
      accessibilityHint={body}
      onPress={onToggle}
      style={[styles.card, checked ? { backgroundColor: colors.successTint, borderColor: colors.successLine } : { backgroundColor: colors.canvas, borderColor: colors.cardBorder }]}
    >
      <View style={styles.cardTop}>
        <KIcon name={icon} size={28} color={checked ? colors.successText : colors.ink} accent={checked ? colors.successIcon : colors.brandVivid} />
        <View style={styles.tick}>
          <Animated.View style={[styles.tickFill, { opacity: v, transform: [{ scale: v }] }]}>
            <Ionicons name="checkmark" size={size.icon.sm} color={colors.onBrand} />
          </Animated.View>
        </View>
      </View>
      <View style={styles.cardText}>
        <Text style={type.headline}>{title}</Text>
        <Text style={type.subhead}>{body}</Text>
      </View>
    </PressableScale>
  );
}

const TICK = 24;
const SHEET_LIFT = 32;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  secondary: { color: colors.inkSecondary },
  centerText: { textAlign: 'center' },
  skip: {
    position: 'absolute',
    right: layout.gutter,
    minHeight: size.buttonCompact - space.sm,
    paddingHorizontal: space.lg,
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.canvas,
  },
  slide: { flex: 1 },
  slideHero: {
    flex: 1,
    backgroundColor: colors.brandVivid,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: SHEET_LIFT,
    overflow: 'hidden',
  },
  sheet: {
    marginTop: -SHEET_LIFT,
    backgroundColor: colors.canvas,
    borderTopLeftRadius: radius.xl + space.xs,
    borderTopRightRadius: radius.xl + space.xs,
    paddingHorizontal: layout.gutter,
    paddingTop: space.xxl,
    paddingBottom: space.lg,
    // Same height on every slide (room for a two-line title), so the art doesn't jump between pages.
    minHeight: 236,
    ...continuous,
  },
  copy: { gap: space.md },
  footer: { paddingHorizontal: layout.gutter, gap: space.lg, backgroundColor: colors.canvas },
  dots: { flexDirection: 'row', gap: space.xs, paddingVertical: space.sm },
  dotSlot: { width: 24, height: 8, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.separator },
  dotActive: { position: 'absolute', width: 24, height: 8, borderRadius: 4, backgroundColor: colors.brandVivid },
  checkHead: { paddingHorizontal: layout.gutter, gap: space.md, paddingBottom: space.xl },
  grid: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'flex-start', gap: space.md, paddingHorizontal: layout.gutter },
  card: { borderRadius: radius.lg, borderWidth: 1, padding: layout.cardPad, gap: space.md, minHeight: 128, ...continuous },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  cardText: { gap: space.xxs },
  tick: { width: TICK, height: TICK, borderRadius: TICK / 2, backgroundColor: colors.canvas, borderWidth: 1, borderColor: colors.cardBorder, overflow: 'hidden' },
  tickFill: {
    width: TICK,
    height: TICK,
    borderRadius: TICK / 2,
    backgroundColor: colors.successIcon,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkFooter: { paddingHorizontal: layout.gutter, gap: space.lg },
});
