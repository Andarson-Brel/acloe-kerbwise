import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, Easing, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { hasSeenOnboarding, markOnboardingSeen, resetOnboarding } from './src/api/onboardingStore';
import { listPendingIds } from './src/api/pendingStore';
import { BrandMark } from './src/components/BrandMark';
import { KIcon, KIconName } from './src/components/Icon';
import { haptic, useReduceMotion } from './src/components/motion';
import { Separator } from './src/components/ui';
import { useDeliveryList } from './src/hooks/useDeliveryList';
import { DeliveryDetailScreen } from './src/screens/DeliveryDetailScreen';
import { DeliveryListScreen } from './src/screens/DeliveryListScreen';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import { SummaryScreen } from './src/screens/SummaryScreen';
import { colors, motion, radius, size, space, type } from './src/theme';
import { Delivery } from './src/types/delivery';

// Keep the native splash up until the in-app launch screen, which looks the same, has drawn.
void SplashScreen.preventAutoHideAsync().catch(() => {});

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Root />
    </SafeAreaProvider>
  );
}

type Gate = 'checking' | 'intro' | 'app';

function Root() {
  const [gate, setGate] = useState<Gate>('checking');
  useEffect(() => {
    let alive = true;
    void hasSeenOnboarding().then((seen) => alive && setGate(seen ? 'app' : 'intro'));
    return () => {
      alive = false;
    };
  }, []);

  let content: React.ReactNode = null;
  if (gate === 'intro') {
    content = (
      <OnboardingScreen
        onDone={() => {
          void markOnboardingSeen();
          setGate('app');
        }}
      />
    );
  } else if (gate === 'app') {
    content = (
      <Main
        onReplayIntro={() => {
          void resetOnboarding();
          setGate('intro');
        }}
      />
    );
  }
  return (
    <View style={styles.root}>
      {content}
      <LaunchScreen ready={gate !== 'checking'} />
    </View>
  );
}

// Shown long enough that the mark doesn't flash past on a fast start.
const LAUNCH_MIN_MS = 600;

/**
 * The launch screen: the white K on the brand orange, the same as the native splash. Once the app
 * underneath is ready, the mark eases forward and the orange fades away, revealing the app. The app
 * is already mounted underneath, so the list starts loading during the launch screen. With Reduce
 * Motion on, it simply fades.
 */
function LaunchScreen({ ready }: { ready: boolean }) {
  const reduce = useReduceMotion();
  const [shownAt] = useState(() => Date.now());
  const [gone, setGone] = useState(false);
  const exit = useState(() => new Animated.Value(0))[0];

  useEffect(() => {
    if (!ready) return;
    const wait = Math.max(0, LAUNCH_MIN_MS - (Date.now() - shownAt));
    const t = setTimeout(() => {
      Animated.timing(exit, {
        toValue: 1,
        duration: reduce ? motion.fast : 420,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }).start(() => setGone(true));
    }, wait);
    return () => clearTimeout(t);
  }, [ready, reduce, exit, shownAt]);

  if (gone) return null;
  const markScale = reduce ? 1 : exit.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] });
  return (
    <Animated.View
      pointerEvents={ready ? 'none' : 'auto'}
      style={[styles.launch, { opacity: exit.interpolate({ inputRange: [0, 0.15, 1], outputRange: [1, 1, 0] }) }]}
      onLayout={() => void SplashScreen.hideAsync().catch(() => {})}
      accessibilityLabel="Kerbwise, loading"
    >
      <StatusBar style="light" />
      <Animated.View style={{ transform: [{ scale: markScale }] }}>
        <BrandMark size={LAUNCH_MARK} />
      </Animated.View>
    </Animated.View>
  );
}

// The native splash draws splash-icon.png 96pt wide, with the mark filling 90% of the image.
const LAUNCH_MARK = 96 * 0.9;

type Tab = 'deliveries' | 'today';

// Navigation is a piece of state plus the Android back button. Both tabs and the list stay
// mounted under the detail screen, so the courier keeps their scroll position.
function Main({ onReplayIntro }: { onReplayIntro: () => void }) {
  const list = useDeliveryList({ loadAll: true });
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reduce = useReduceMotion();
  const [tab, setTab] = useState<Tab>('deliveries');
  const [openId, setOpenId] = useState<number | null>(null);
  const [unconfirmedIds, setUnconfirmedIds] = useState<ReadonlySet<number>>(new Set());
  // True while the orange list header is behind the status bar; then the bar is orange with light
  // icons. Once the header scrolls away the bar turns white with dark icons, like the content.
  const [headerUnder, setHeaderUnder] = useState(true);
  const slide = useState(() => new Animated.Value(0))[0];

  const refreshUnconfirmed = useCallback(async () => {
    try {
      setUnconfirmedIds(new Set(await listPendingIds()));
    } catch {
      // Storage problems only hide the "Not confirmed" badge; the detail screen still reconciles.
    }
  }, []);

  useEffect(() => {
    if (openId === null) void refreshUnconfirmed();
  }, [openId, refreshUnconfirmed]);

  const open = useCallback(
    (id: number) => {
      haptic.tap();
      setOpenId(id);
      if (reduce) {
        slide.setValue(1);
        return;
      }
      slide.setValue(0);
      Animated.timing(slide, { toValue: 1, duration: motion.slow, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    },
    [reduce, slide],
  );

  const close = useCallback(() => {
    if (reduce) {
      setOpenId(null);
      return;
    }
    Animated.timing(slide, { toValue: 0, duration: motion.base, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(() =>
      setOpenId(null),
    );
  }, [reduce, slide]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (openId !== null) {
        close();
        return true;
      }
      if (tab !== 'deliveries') {
        setTab('deliveries');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [openId, tab, close]);

  const { applyServerUpdate } = list;
  const onServerUpdate = useCallback((d: Delivery) => applyServerUpdate(d), [applyServerUpdate]);
  const detailOpen = openId !== null;
  const onOrange = tab === 'deliveries' && headerUnder;

  return (
    <View style={styles.root}>
      <View style={styles.fill} importantForAccessibility={detailOpen ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={detailOpen}>
        <View style={[styles.fill, tab !== 'deliveries' && styles.hidden]}>
          <DeliveryListScreen list={list} unconfirmedIds={unconfirmedIds} onOpen={open} onHeaderUnderStatusBar={setHeaderUnder} />
        </View>
        {tab === 'today' ? (
          <View style={styles.fill}>
            <SummaryScreen list={list} bottomSpace={0} onReplayIntro={onReplayIntro} />
          </View>
        ) : null}

        {/* Keeps scrolled content from running under the clock and battery icons. It matches
            whatever is behind it: the orange header at the top of the list, white everywhere else. */}
        <View
          style={[styles.statusScrim, { height: insets.top, backgroundColor: onOrange ? colors.brand : colors.canvas }]}
          pointerEvents="none"
        />
        <StatusBar style={onOrange && !detailOpen ? 'light' : 'dark'} />

        <TabBar
          tab={tab}
          bottom={insets.bottom}
          onChange={(t) => {
            haptic.tap();
            setTab(t);
          }}
        />
      </View>

      {detailOpen ? (
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            styles.detail,
            { transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [width, 0] }) }] },
          ]}
        >
          <DeliveryDetailScreen deliveryId={openId} onBack={close} onServerUpdate={onServerUpdate} />
        </Animated.View>
      ) : null}
    </View>
  );
}

const TABS: { key: Tab; label: string; icon: KIconName }[] = [
  { key: 'deliveries', label: 'Deliveries', icon: 'list' },
  { key: 'today', label: 'Today', icon: 'chart' },
];

/**
 * Bottom tab bar: opaque white, a hairline on top, icon above label, 48pt+ targets. The active
 * tab gets a short orange indicator on the top edge and the full-colour icon.
 *
 * Bottom inset: the bar always pads by the safe-area inset (iPhone home indicator, Android's
 * three-button or gesture bar under edge-to-edge), and never by less than 8pt, so labels never
 * sit on the screen edge when a device reports no inset.
 */
function TabBar({ tab, bottom, onChange }: { tab: Tab; bottom: number; onChange: (t: Tab) => void }) {
  return (
    <View style={[styles.tabBar, { paddingBottom: Math.max(bottom, space.sm) }]} accessibilityRole="tablist">
      <Separator />
      <View style={styles.tabRow}>
        {TABS.map((t) => {
          const active = t.key === tab;
          return (
            <Pressable
              key={t.key}
              accessibilityRole="tab"
              accessibilityLabel={t.label}
              accessibilityState={{ selected: active }}
              onPress={() => onChange(t.key)}
              android_ripple={{ color: colors.pressed, borderless: true }}
              style={styles.tabItem}
            >
              <View style={[styles.tabIndicator, active && styles.tabIndicatorActive]} />
              <KIcon
                name={t.icon}
                size={size.icon.lg}
                color={active ? colors.ink : colors.inkTertiary}
                accent={active ? colors.brandVivid : colors.inkDisabled}
              />
              <Text style={[type.label, { color: active ? colors.ink : colors.inkTertiary }]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const hairlineOffset = StyleSheet.hairlineWidth;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  launch: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 100, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brandVivid },
  fill: { flex: 1 },
  hidden: { display: 'none' },
  detail: { backgroundColor: colors.canvas, zIndex: 5 },
  statusScrim: { position: 'absolute', top: 0, left: 0, right: 0 },
  tabBar: { backgroundColor: colors.canvas },
  tabRow: { flexDirection: 'row', minHeight: size.tabBar },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xxs, minHeight: size.tabBar, paddingTop: space.sm, paddingBottom: space.xs },
  // Sits on the bar's top edge, over the hairline.
  tabIndicator: { position: 'absolute', top: -hairlineOffset, width: 28, height: 3, borderBottomLeftRadius: radius.sm, borderBottomRightRadius: radius.sm },
  tabIndicatorActive: { backgroundColor: colors.brandVivid },
});
