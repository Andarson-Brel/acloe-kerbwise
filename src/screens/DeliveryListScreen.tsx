import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, NativeScrollEvent, NativeSyntheticEvent, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DeliveryRow, ROW_SEPARATOR_INSET } from '../components/DeliveryRow';
import { FadeIn, haptic, PressableScale } from '../components/motion';
import { IconTone, KIcon, KIconName, ToneIcon } from '../components/Icon';
import { Banner, Button, Card, EmptyState, ProgressBar, Separator, Skeleton, useLargeText } from '../components/ui';
import { useDeliveryList } from '../hooks/useDeliveryList';
import { colors, DISPLAY_MAX_SCALE, hairline, layout, radius, size, space, tabular, type } from '../theme';
import { cashRequirement, Delivery } from '../types/delivery';
import { formatPence } from '../utils/money';

type ListApi = ReturnType<typeof useDeliveryList>;
type Filter = 'todo' | 'done' | 'all';

export function DeliveryListScreen({
  list,
  unconfirmedIds,
  onOpen,
  bottomSpace = 0,
  onHeaderUnderStatusBar,
}: {
  list: ListApi;
  unconfirmedIds: ReadonlySet<number>;
  onOpen: (id: number) => void;
  /** Room to leave for the tab bar. */
  bottomSpace?: number;
  /** Called when the orange header starts or stops being under the status bar. */
  onHeaderUnderStatusBar?: (under: boolean) => void;
}) {
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<Filter>('todo');
  const large = useLargeText();
  const heroHeight = useRef(0);
  const under = useRef(true);
  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (!onHeaderUnderStatusBar || heroHeight.current === 0) return;
      // The orange ends at the hero's rounded bottom edge; past that point the status bar sits on white.
      const next = e.nativeEvent.contentOffset.y < heroHeight.current - insets.top - radius.xl;
      if (next !== under.current) {
        under.current = next;
        onHeaderUnderStatusBar(next);
      }
    },
    [onHeaderUnderStatusBar, insets.top],
  );

  const stats = useMemo(() => summarise(list.deliveries), [list.deliveries]);
  // The list stopped short because a page or a refresh failed, so the totals are partial.
  const partialError = list.complete ? null : (list.pageError ?? list.refreshError);
  // The app loads every page up front, so an incomplete list without an error is still loading.
  const loadingRest = !list.complete && !partialError;
  const shown = useMemo(
    () =>
      filter === 'all'
        ? list.deliveries
        : list.deliveries.filter((d) => (filter === 'done' ? d.status === 'delivered' : d.status !== 'delivered')),
    [filter, list.deliveries],
  );

  const renderItem = useCallback(
    ({ item }: { item: Delivery }) => (
      <DeliveryRow delivery={item} unconfirmed={unconfirmedIds.has(item.id)} today={list.serverToday} onPress={onOpen} />
    ),
    [onOpen, unconfirmedIds, list.serverToday],
  );

  if (list.initialLoading) return <LoadingSkeleton top={insets.top} />;

  if (list.initialError && list.deliveries.length === 0) {
    return (
      <View style={styles.fill}>
        <Hero top={insets.top} title="Deliveries" />
        <EmptyState
          icon="cloud-offline-outline"
          tone="danger"
          title="Couldn't load deliveries"
          body={list.initialError}
          action={<Button label="Try again" icon="refresh" onPress={() => void list.loadMore()} />}
        />
      </View>
    );
  }

  return (
    <FlatList
      testID="delivery-list"
      style={styles.fill}
      data={shown}
      keyExtractor={(d) => String(d.id)}
      renderItem={renderItem}
      extraData={unconfirmedIds}
      onScroll={onScroll}
      scrollEventThrottle={32}
      ItemSeparatorComponent={RowSeparator}
      onEndReached={() => {
        // Never auto-retry a failed page: the courier taps "Try again" instead.
        if (!list.pageError) void list.loadMore();
      }}
      onEndReachedThreshold={0.6}
      refreshControl={
        <RefreshControl
          refreshing={list.refreshing}
          onRefresh={() => void list.refresh()}
          colors={[colors.brand]}
          tintColor={colors.onBrand}
          progressViewOffset={insets.top}
        />
      }
      contentContainerStyle={[
        { paddingBottom: bottomSpace + space.xl },
        shown.length === 0 && styles.grow,
      ]}
      ListHeaderComponent={
        <View>
          <Hero top={insets.top} title="Deliveries" onHeight={(h) => (heroHeight.current = h)}>
            {/* "X of Y delivered" only once Y is the whole round; a partial count reads as the full day. */}
            <Text maxFontSizeMultiplier={DISPLAY_MAX_SCALE} style={[type.title, styles.onHero, tabular]}>
              {list.complete
                ? `${stats.delivered} of ${stats.total} delivered`
                : partialError
                  ? `${stats.delivered} delivered, list incomplete`
                  : 'Loading your deliveries…'}
            </Text>
            <ProgressBar
              progress={list.complete && stats.total ? stats.delivered / stats.total : 0}
              color={colors.onBrand}
              track={colors.onVividMuted}
            />
          </Hero>

          <FadeIn from={12} style={styles.statsWrap}>
            <Card style={[styles.stats, large && styles.statsStacked]}>
              <Stat icon="scooter" tone="brand" value={loadingRest ? '…' : String(stats.total - stats.delivered)} label="Still to deliver" />
              <View style={large ? styles.statRuleStacked : styles.statRule} />
              <Stat icon="cash" tone="success" value={loadingRest ? '…' : formatPence(stats.cashDuePence)} label="Cash to collect" />
            </Card>
          </FadeIn>

          <View style={styles.header}>
            {partialError ? (
              // The totals above only count loaded rows. Say so where the courier reads them,
              // not only in the footer, which they may never scroll to.
              <View style={styles.partial}>
                <Banner tone="warn" title={`Only ${list.deliveries.length} deliveries loaded`} testID="partial-list-warning">
                  {`The cash total may be incomplete. ${partialError}`}
                </Banner>
                <Button label="Load the rest" variant="secondary" size="compact" icon="refresh" onPress={() => void list.loadMore()} />
              </View>
            ) : loadingRest ? (
              <View style={styles.loadingRest} accessibilityLabel={`Loading the rest of your deliveries, ${list.deliveries.length} so far`}>
                <ActivityIndicator size="small" color={colors.inkTertiary} />
                <Text style={type.subhead}>{`Loading the rest of your list… ${list.deliveries.length} so far`}</Text>
              </View>
            ) : null}
            {list.refreshError && !partialError ? <Banner tone="error">{`Couldn't refresh. ${list.refreshError}`}</Banner> : null}
            {list.skipped > 0 ? (
              <Banner tone="warn">{`${list.skipped} deliveries could not be shown because their details were incomplete. Call the office.`}</Banner>
            ) : null}

            <Chips
              value={filter}
              onChange={(f) => {
                haptic.tap();
                setFilter(f);
              }}
              options={[
                { value: 'todo', label: 'To do', count: stats.total - stats.delivered },
                { value: 'done', label: 'Done', count: stats.delivered },
                { value: 'all', label: 'All', count: stats.total },
              ]}
            />
          </View>
        </View>
      }
      ListEmptyComponent={
        list.deliveries.length === 0 ? (
          // Only claim "no deliveries" once the server has said so; while a page loads the footer shows progress.
          list.complete ? (
            <EmptyState icon="file-tray-outline" title="No deliveries today" body="Nothing is assigned to you yet. Pull down to check again." />
          ) : undefined
        ) : filter === 'todo' && list.complete ? (
          <EmptyState icon="checkmark-done" tone="success" title="All done for today" body="Every delivery on your round is recorded as delivered." />
        ) : filter === 'done' ? (
          <EmptyState icon="checkmark-done" title="Nothing delivered yet" body="Deliveries you complete show up here." />
        ) : undefined
      }
      ListFooterComponent={
        <View style={styles.footer}>
          {shown.length > 0 ? <Separator inset={ROW_SEPARATOR_INSET} /> : null}
          {list.loadingMore ? (
            <View style={styles.footerRow} accessibilityLabel="Loading more deliveries">
              <ActivityIndicator color={colors.inkTertiary} />
              <Text style={type.subhead}>Loading more…</Text>
            </View>
          ) : null}
          {list.pageError ? (
            <View style={styles.pageError}>
              <Banner tone="error">{`Couldn't load more deliveries. ${list.pageError}`}</Banner>
              <Button label="Try again" variant="secondary" icon="refresh" onPress={() => void list.loadMore()} />
            </View>
          ) : null}
          {list.complete && list.deliveries.length > 0 ? (
            <View style={styles.footerRow}>
              <Text style={[type.subhead, styles.center]}>{`That's all ${list.deliveries.length} deliveries on your list.`}</Text>
            </View>
          ) : null}
        </View>
      }
    />
  );
}

function RowSeparator() {
  const large = useLargeText();
  return <Separator inset={large ? layout.gutter : ROW_SEPARATOR_INSET} />;
}

/**
 * The orange band at the top of the tab, in `brand` so its white text meets AA (4.56:1). An extra
 * strip above it keeps the colour when the list is pulled down. Its height drives the status bar
 * colour: orange while the band is under the status bar, white once it has scrolled away.
 */
function Hero({
  top,
  title,
  children,
  onHeight,
}: {
  top: number;
  title: string;
  children?: React.ReactNode;
  onHeight?: (h: number) => void;
}) {
  return (
    <View style={[styles.hero, { paddingTop: top + space.md }]} onLayout={(e) => onHeight?.(e.nativeEvent.layout.height)}>
      <View style={styles.heroBleed} />
      <View style={styles.heroTitleRow}>
        <Text maxFontSizeMultiplier={DISPLAY_MAX_SCALE} style={[type.largeTitle, styles.onHero, styles.heroTitle]} accessibilityRole="header">
          {title}
        </Text>
        <KIcon name="scooter" size={30} color={colors.onBrand} accent={colors.onBrand} />
      </View>
      {children}
    </View>
  );
}

function Stat({ value, label, tone, icon }: { value: string; label: string; tone: IconTone; icon: KIconName }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value}`}>
      <View style={styles.statLabel}>
        <ToneIcon name={icon} tone={tone} size={size.icon.md} />
        <Text style={type.subhead}>{label}</Text>
      </View>
      <Text style={[type.title, tabular]} selectable>
        {value}
      </Text>
    </View>
  );
}

export interface DayStats {
  total: number;
  delivered: number;
  cashDuePence: number;
  cashDeliveredPence: number;
  cashDrops: number;
  paidDrops: number;
}

/** Totals from the deliveries the server has returned. Unknown amounts are left out, never guessed. */
export function summarise(deliveries: readonly Delivery[]): DayStats {
  const s: DayStats = { total: deliveries.length, delivered: 0, cashDuePence: 0, cashDeliveredPence: 0, cashDrops: 0, paidDrops: 0 };
  for (const d of deliveries) {
    const done = d.status === 'delivered';
    if (done) s.delivered += 1;
    const req = cashRequirement(d);
    if (req.kind === 'paid') s.paidDrops += 1;
    if (req.kind === 'cash') {
      s.cashDrops += 1;
      if (done) s.cashDeliveredPence += req.duePence;
      else s.cashDuePence += req.duePence;
    }
  }
  return s;
}

/** Filter pills. The selected pill is dark so it reads at a glance in sunlight. */
function Chips<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; count: number }[];
}) {
  return (
    <View style={styles.chips} accessibilityRole="tablist">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <PressableScale
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${o.label}, ${o.count}`}
            onPress={() => onChange(o.value)}
            hitSlop={4}
            style={[styles.chip, active ? styles.chipActive : styles.chipIdle]}
          >
            <Text style={[type.label, { color: active ? colors.onDark : colors.ink }]}>{o.label}</Text>
            <View style={[styles.chipCount, { backgroundColor: active ? colors.brand : colors.sunken }]}>
              <Text style={[type.label, tabular, { color: active ? colors.onBrand : colors.inkSecondary }]}>{o.count}</Text>
            </View>
          </PressableScale>
        );
      })}
    </View>
  );
}

function LoadingSkeleton({ top }: { top: number }) {
  return (
    <View style={styles.fill} accessibilityLabel="Loading today's deliveries">
      <Hero top={top} title="Deliveries">
        <Skeleton style={[styles.skelOnVivid, { width: 170, height: 24 }]} />
        <Skeleton style={[styles.skelOnVivid, { height: 8 }]} />
      </Hero>
      <View style={styles.statsWrap}>
        <Card style={styles.stats}>
          <Skeleton style={{ flex: 1, height: 44 }} />
          <Skeleton style={{ flex: 1, height: 44 }} />
        </Card>
      </View>
      <View style={[styles.header, styles.chips]}>
        {[88, 80, 72].map((w) => (
          <Skeleton key={w} style={{ width: w, height: size.buttonCompact, borderRadius: radius.pill }} />
        ))}
      </View>
      {[0, 1, 2, 3].map((i) => (
        <View key={i}>
          <View style={styles.skelRow}>
            <Skeleton style={{ width: 40, height: 40, borderRadius: radius.md }} />
            <View style={styles.skelLines}>
              <Skeleton style={{ height: 18, width: '60%' }} />
              <Skeleton style={{ height: 14, width: '85%' }} />
            </View>
            <Skeleton style={{ width: 56, height: 18 }} />
          </View>
          <Separator inset={ROW_SEPARATOR_INSET} />
        </View>
      ))}
    </View>
  );
}

const HERO_OVERLAP = 32;

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.canvas },
  grow: { flexGrow: 1 },
  center: { textAlign: 'center' },
  onHero: { color: colors.onBrand },
  hero: {
    backgroundColor: colors.brand,
    paddingHorizontal: layout.gutter,
    paddingBottom: HERO_OVERLAP + space.lg,
    gap: space.md,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
  },
  heroBleed: { position: 'absolute', left: 0, right: 0, top: -1000, height: 1000, backgroundColor: colors.brand },
  heroTitleRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  heroTitle: { flex: 1 },
  statsWrap: { paddingHorizontal: layout.gutter, marginTop: -HERO_OVERLAP },
  stats: { flexDirection: 'row', alignItems: 'stretch', gap: space.lg },
  statsStacked: { flexDirection: 'column', alignItems: 'stretch', gap: space.md },
  stat: { flex: 1, gap: space.xs },
  statLabel: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  statRule: { width: hairline, alignSelf: 'stretch', backgroundColor: colors.separator },
  statRuleStacked: { height: hairline, backgroundColor: colors.separator },
  header: { paddingHorizontal: layout.gutter, paddingTop: space.xl, paddingBottom: space.sm, gap: layout.group },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: size.buttonCompact,
    paddingLeft: space.lg,
    paddingRight: space.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  chipActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipIdle: { backgroundColor: colors.canvas, borderColor: colors.cardBorder },
  chipCount: { minWidth: 28, paddingHorizontal: space.sm, paddingVertical: space.xxs, borderRadius: radius.pill, alignItems: 'center' },
  footer: { gap: space.md },
  footerRow: {
    flexDirection: 'row',
    gap: space.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: layout.gutter,
    paddingVertical: space.lg,
  },
  pageError: { gap: space.md, paddingHorizontal: layout.gutter, paddingTop: space.sm },
  partial: { gap: space.sm },
  loadingRest: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  skelOnVivid: { backgroundColor: colors.onVividMuted },
  skelRow: {
    flexDirection: 'row',
    gap: space.md,
    paddingHorizontal: layout.gutter,
    paddingVertical: space.lg,
    alignItems: 'center',
  },
  skelLines: { flex: 1, gap: space.sm },
});
