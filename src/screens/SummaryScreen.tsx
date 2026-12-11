import React, { useEffect, useMemo, useState } from 'react';
import { Animated, LayoutAnimation, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconTone, KIcon, KIconName, ToneIcon } from '../components/Icon';
import { FadeIn, useEntrance, useReduceMotion } from '../components/motion';
import { Banner, Button, Card, ProgressBar, Separator, useLargeText } from '../components/ui';
import { useDeliveryList } from '../hooks/useDeliveryList';
import { colors, DISPLAY_MAX_SCALE, layout, radius, size, space, tabular, type } from '../theme';
import { Delivery } from '../types/delivery';
import { formatPence } from '../utils/money';
import { londonTime } from '../utils/time';
import { summarise } from './DeliveryListScreen';

type ListApi = ReturnType<typeof useDeliveryList>;

function londonHour(iso: string | null): number | null {
  return londonTime(iso)?.hour ?? null;
}

function byHour(deliveries: readonly Delivery[]) {
  const map = new Map<number, { done: number; total: number }>();
  for (const d of deliveries) {
    const h = londonHour(d.scheduledAt);
    if (h === null) continue;
    const e = map.get(h) ?? { done: 0, total: 0 };
    e.total += 1;
    if (d.status === 'delivered') e.done += 1;
    map.set(h, e);
  }
  return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([hour, v]) => ({ hour, ...v }));
}

const CHART_HEIGHT = 96;

/** How long the "partial totals" notice stays before it tucks itself away. */
const NOTICE_MS = 6000;
// Once dismissed (by hand or by timer) the notice stays away for the rest of the session; a short
// caption under the cash figure keeps saying the totals are partial.
let noticeDismissed = false;

function todayLabel(): string {
  try {
    return new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/London' }).format(new Date());
  } catch {
    return '';
  }
}

/** "Today" tab: totals from the deliveries the server returned. Nothing is invented or estimated. */
export function SummaryScreen({ list, bottomSpace, onReplayIntro }: { list: ListApi; bottomSpace: number; onReplayIntro: () => void }) {
  const insets = useSafeAreaInsets();
  const large = useLargeText();
  const stats = useMemo(() => summarise(list.deliveries), [list.deliveries]);
  const hours = useMemo(() => byHour(list.deliveries), [list.deliveries]);
  const max = Math.max(1, ...hours.map((h) => h.total));
  const grow = useEntrance(list.deliveries.length > 0, { duration: 600, delay: 150 });
  const pct = stats.total ? Math.round((stats.delivered / stats.total) * 100) : 0;
  const left = stats.total - stats.delivered;
  const partial = !list.complete && list.deliveries.length > 0;
  const loadFailed = partial && !!(list.pageError ?? list.refreshError);
  const reduce = useReduceMotion();
  const [noticeGone, setNoticeGone] = useState(noticeDismissed);
  const dismissNotice = () => {
    noticeDismissed = true;
    if (!reduce) LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setNoticeGone(true);
  };
  useEffect(() => {
    if (!partial || noticeGone) return;
    const t = setTimeout(dismissNotice, NOTICE_MS);
    return () => clearTimeout(t);
    // dismissNotice only reads stable values; the timer restarts only when the notice appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partial, noticeGone]);

  return (
    <ScrollView
      style={styles.fill}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + space.lg, paddingBottom: bottomSpace + space.xl }]}
    >
      <View style={styles.titleBlock}>
        <Text maxFontSizeMultiplier={DISPLAY_MAX_SCALE} style={type.largeTitle} accessibilityRole="header">
          Today
        </Text>
        <Text style={type.subhead}>{todayLabel()}</Text>
      </View>

      {partial && !noticeGone ? (
        <Banner tone={loadFailed ? 'warn' : 'info'} onDismiss={dismissNotice}>
          {loadFailed
            ? `These totals cover only the ${list.deliveries.length} deliveries that loaded. The rest of your list didn't load: open Deliveries and tap Load the rest.`
            : `Still loading your list. These totals cover the ${list.deliveries.length} deliveries loaded so far.`}
        </Banner>
      ) : null}

      {/* Headline figure and the shape of the day, together. */}
      <FadeIn>
        <Card style={styles.hero}>
          <View style={[styles.heroHead, large && styles.heroHeadStacked]}>
            <View style={styles.heroFigure}>
              <Text style={type.subhead}>Cash still to collect</Text>
              <Text maxFontSizeMultiplier={DISPLAY_MAX_SCALE} style={type.display} selectable>
                {formatPence(stats.cashDuePence)}
              </Text>
              {partial ? <Text style={type.subhead}>{`From the ${list.deliveries.length} loaded so far`}</Text> : null}
            </View>
            <View style={styles.pctPill} accessible accessibilityLabel={`${pct} percent delivered`}>
              <Text style={[type.label, tabular, { color: colors.brandText }]}>{pct}% done</Text>
            </View>
          </View>

          {hours.length === 0 ? (
            <Text style={type.subhead}>No due times to show yet.</Text>
          ) : (
            <View
              style={styles.chart}
              accessible
              accessibilityLabel={`Deliveries by due hour. ${hours.map((h) => `${h.hour}:00, ${h.done} of ${h.total} delivered`).join('. ')}`}
            >
              {hours.map((h) => (
                <View key={h.hour} style={styles.barCol}>
                  <View style={styles.barTrack}>
                    <Animated.View
                      style={[
                        styles.barFill,
                        { height: Math.max(8, (h.total / max) * CHART_HEIGHT), transformOrigin: 'bottom', transform: [{ scaleY: grow }] },
                      ]}
                    >
                      <View style={{ flex: h.total - h.done }} />
                      <View style={[styles.barDone, { flex: h.done }]} />
                    </Animated.View>
                  </View>
                  <Text style={[type.subhead, tabular]}>{String(h.hour).padStart(2, '0')}</Text>
                </View>
              ))}
            </View>
          )}
          <View style={styles.legend}>
            <View style={[styles.legendDot, { backgroundColor: colors.brandVivid }]} />
            <Text style={type.subhead}>Delivered</Text>
            <View style={[styles.legendDot, styles.legendGap, { backgroundColor: colors.brandSoft }]} />
            <Text style={type.subhead}>To go, by due hour</Text>
          </View>
        </Card>
      </FadeIn>

      <FadeIn delay={80}>
        <StatRow icon="check" tone="success" label="Delivered" value={String(stats.delivered)} />
        <Separator inset={STAT_INSET} />
        <StatRow icon="scooter" tone="brand" label="Still to deliver" value={String(left)} />
        <Separator inset={STAT_INSET} />
        <StatRow icon="cash" tone="brand" label="Cash at the door" value={`${stats.cashDrops} drops`} />
        <Separator inset={STAT_INSET} />
        <StatRow icon="card" tone="info" label="Paid in advance" value={`${stats.paidDrops} drops`} />
        <Separator inset={STAT_INSET} />
        <StatRow icon="cashCheck" tone="success" label="Cash on delivered orders" value={formatPence(stats.cashDeliveredPence)} />
      </FadeIn>

      {/* The day's one goal, from real data: deliver everything on the list. */}
      <FadeIn delay={160}>
        <Card style={styles.goal}>
          <View style={styles.goalHead}>
            <KIcon name="flag" size={size.icon.xl} />
            <View style={styles.fill}>
              <Text style={type.headline}>{"Today's goal"}</Text>
              <Text style={type.subhead}>{left === 0 && stats.total > 0 ? 'Every drop delivered. Great work!' : `Deliver all ${stats.total} drops`}</Text>
            </View>
            <Text style={[type.number, { color: colors.brandText }]}>
              {stats.delivered}/{stats.total}
            </Text>
          </View>
          <ProgressBar progress={pct / 100} height={6} />
        </Card>
      </FadeIn>

      <Text style={type.subhead}>
        {"Figures come only from today's delivery list. Earnings and bonuses aren't shown because Kerbwise doesn't send them to the app."}
      </Text>

      <Button label="Replay the intro" variant="secondary" icon="play-circle-outline" onPress={onReplayIntro} />
    </ScrollView>
  );
}

const STAT_ICON = 24;
const STAT_INSET = STAT_ICON + space.md;

function StatRow({ label, value, tone, icon }: { label: string; value: string; tone: IconTone; icon: KIconName }) {
  return (
    <View style={styles.statRow} accessible accessibilityLabel={`${label}: ${value}`}>
      <ToneIcon name={icon} tone={tone} size={STAT_ICON} />
      <Text style={[type.body, styles.fill]}>{label}</Text>
      <Text style={[type.number, tabular]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: 'transparent' },
  content: { paddingHorizontal: layout.gutter, gap: layout.section - space.sm, backgroundColor: colors.canvas, flexGrow: 1 },
  titleBlock: { gap: space.xs },
  hero: { gap: space.md },
  heroHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: space.md },
  heroHeadStacked: { flexDirection: 'column' },
  heroFigure: { flexShrink: 1, gap: space.xxs },
  pctPill: { backgroundColor: colors.brandTint, borderRadius: radius.pill, paddingHorizontal: space.sm + space.xxs, paddingVertical: space.xxs },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  barCol: { flex: 1, alignItems: 'center', gap: space.xs },
  barTrack: { height: CHART_HEIGHT, width: '100%', maxWidth: 22, justifyContent: 'flex-end' },
  barFill: { width: '100%', borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.brandSoft },
  barDone: { backgroundColor: colors.brandVivid },
  legend: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.xs },
  legendDot: { width: space.sm, height: space.sm, borderRadius: space.xs },
  legendGap: { marginLeft: space.sm },
  statRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: size.touch, paddingVertical: space.sm },
  goal: { gap: space.md },
  goalHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
