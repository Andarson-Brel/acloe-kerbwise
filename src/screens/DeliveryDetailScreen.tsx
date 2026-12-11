import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, KeyboardAvoidingView, Linking, ScrollView, ScrollViewInstance, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fetchDeliveryDetail } from '../api/deliveries';
import { MapArt } from '../components/Art';
import { KIcon, KIconName } from '../components/Icon';
import { FadeIn, haptic, useKeyboardShown } from '../components/motion';
import { SuccessOverlay } from '../components/SuccessOverlay';
import {
  BackButton,
  Banner,
  Button,
  Card,
  EmptyState,
  FieldMessage,
  IconButton,
  Separator,
  Skeleton,
  StatusBadge,
  useLargeText,
} from '../components/ui';
import { useCompleteDelivery } from '../hooks/useCompleteDelivery';
import { colors, DISPLAY_MAX_SCALE, continuous, hairline, isIOS, layout, radius, size, space, tabular, type } from '../theme';
import { cashRequirement, Delivery, DeliveryDetail } from '../types/delivery';
import { readErrorMessage } from '../utils/errors';
import { formatPence, parseCashInput } from '../utils/money';
import { buildTelUrl } from '../utils/phone';
import { formatDay, londonTime } from '../utils/time';

/** Height of the map illustration below the status bar. */
const MAP_HEIGHT = 200;
const COMPACT_BAR = 56;
const COMPACT_FROM = MAP_HEIGHT - radius.xl - COMPACT_BAR;

type Load =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'not_found' }
  | { kind: 'ready'; delivery: DeliveryDetail };

/** One read of the delivery, as a screen state. Never throws. */
async function readDetail(id: number): Promise<Load> {
  try {
    const result = await fetchDeliveryDetail(id);
    return result.kind === 'not_found' ? { kind: 'not_found' } : { kind: 'ready', delivery: result.delivery };
  } catch (e) {
    return { kind: 'error', message: readErrorMessage(e) };
  }
}

export function DeliveryDetailScreen({
  deliveryId,
  onBack,
  onServerUpdate,
}: {
  deliveryId: number;
  onBack: () => void;
  /** Passes server-confirmed state back to the list. */
  onServerUpdate: (d: Delivery) => void;
}) {
  const insets = useSafeAreaInsets();
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [celebrate, setCelebrate] = useState<string | null>(null);
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );

  // Applies a fresh server read. The first state is already 'loading'; a retry sets it first.
  const apply = useCallback(
    (next: Load) => {
      if (!mounted.current) return;
      setLoad(next);
      if (next.kind === 'ready') onServerUpdate(next.delivery);
    },
    [onServerUpdate],
  );
  const fetchDetail = useCallback(() => readDetail(deliveryId).then(apply), [deliveryId, apply]);

  useEffect(() => {
    void readDetail(deliveryId).then(apply);
  }, [deliveryId, apply]);

  const ready = load.kind === 'ready' ? load.delivery : null;
  const req = ready ? cashRequirement(ready) : null;
  const large = useLargeText();
  // Drives the compact header that fades in once the map has scrolled away.
  const scrollY = useState(() => new Animated.Value(0))[0];

  return (
    <View style={styles.screen}>
      {/* Once loaded, the map illustration fills the top and the back button floats over it. */}
      {!ready ? (
        <>
          <View style={[styles.topBar, { paddingTop: insets.top + space.xs }]}>
            <BackButton onPress={onBack} />
            <Text style={[type.headline, styles.topTitle]} numberOfLines={1} accessibilityRole="header">
              Delivery #{deliveryId}
            </Text>
          </View>
          <Separator />
        </>
      ) : null}

      {load.kind === 'loading' ? (
        <DetailSkeleton />
      ) : load.kind === 'error' ? (
        <EmptyState
          icon="cloud-offline-outline"
          tone="danger"
          title="Couldn't load this delivery"
          body={load.message}
          action={
            <Button
              label="Try again"
              icon="refresh"
              onPress={() => {
                setLoad({ kind: 'loading' });
                void fetchDetail();
              }}
            />
          }
        />
      ) : load.kind === 'not_found' ? (
        <EmptyState
          icon="search"
          tone="danger"
          title="Delivery not found"
          body="Kerbwise no longer has this delivery. Don't hand anything over. Call the office."
          action={<Button label="Back to list" variant="secondary" onPress={onBack} />}
        />
      ) : (
        <DetailBody
          delivery={load.delivery}
          topInset={insets.top}
          large={large}
          scrollY={scrollY}
          bottomInset={insets.bottom}
          onCompleted={setCelebrate}
          onServerDetail={(d) => {
            setLoad({ kind: 'ready', delivery: d });
            onServerUpdate(d);
          }}
        />
      )}

      {ready ? (
        <Animated.View
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={[
            styles.compactBar,
            {
              paddingTop: insets.top,
              // Fully solid by the time the sheet's top edge reaches the bar (map height − overlap − bar height).
              opacity: scrollY.interpolate({ inputRange: [COMPACT_FROM - 36, COMPACT_FROM], outputRange: [0, 1], extrapolate: 'clamp' }),
            },
          ]}
        >
          <Text style={[type.headline, styles.compactTitle]} numberOfLines={1}>
            Delivery #{ready.id}
          </Text>
          <Separator style={styles.compactRule} />
        </Animated.View>
      ) : null}

      {ready ? (
        <View style={[styles.floatBack, { top: insets.top + space.xs }]}>
          <BackButton float onPress={onBack} />
        </View>
      ) : null}

      {celebrate && ready ? (
        <SuccessOverlay
          deliveryId={ready.id}
          message={celebrate}
          cashPence={req?.kind === 'cash' ? req.duePence : null}
          onBackToList={onBack}
          onDismiss={() => setCelebrate(null)}
        />
      ) : null}
    </View>
  );
}

function initials(name: string | null): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}

function DetailBody({
  delivery,
  topInset,
  large,
  scrollY,
  bottomInset,
  onServerDetail,
  onCompleted,
}: {
  delivery: DeliveryDetail;
  topInset: number;
  large: boolean;
  scrollY: Animated.Value;
  bottomInset: number;
  onServerDetail: (d: DeliveryDetail) => void;
  onCompleted: (message: string) => void;
}) {
  const [callError, setCallError] = useState<string | null>(null);
  const [mapError, setMapError] = useState<string | null>(null);
  const { width } = useWindowDimensions();
  const telUrl = buildTelUrl(delivery.phone);
  const address = delivery.address;
  // The detail always names the day, so tomorrow's or yesterday's order is never mistaken for today's.
  const dueAt = londonTime(delivery.scheduledAt);
  const due = dueAt ? `${formatDay(dueAt.dateKey)}, ${dueAt.hhmm}` : null;
  const items = delivery.items === null ? 'Item count missing' : `${delivery.items} ${delivery.items === 1 ? 'item' : 'items'}`;

  const call = async () => {
    haptic.tap();
    setCallError(null);
    if (!telUrl) {
      setCallError("There's no valid phone number for this customer. Call the office.");
      return;
    }
    try {
      await Linking.openURL(telUrl);
    } catch {
      setCallError("This phone couldn't open the dialler. Call the office.");
    }
  };

  const placeQuery = [address?.line1, address?.area].filter(Boolean).join(', ');
  // Real navigation: hands the address to the phone's maps app. The header art is only an illustration.
  const openMaps = async () => {
    haptic.tap();
    setMapError(null);
    const q = encodeURIComponent(placeQuery);
    try {
      await Linking.openURL(isIOS ? `https://maps.apple.com/?q=${q}` : `geo:0,0?q=${q}`);
    } catch {
      setMapError("This phone couldn't open a maps app. Use the address below.");
    }
  };

  return (
    <CompletionFlow
      delivery={delivery}
      bottomInset={bottomInset}
      onServerDetail={onServerDetail}
      onCompleted={onCompleted}
      onScrollY={(y) => scrollY.setValue(y)}
    >
      <View>
        <MapArt width={width} height={MAP_HEIGHT + topInset} />
        {placeQuery && !large ? (
          <View style={styles.mapAction}>
            <Button label="Open in Maps" icon="navigate" variant="dark" size="compact" onPress={() => void openMaps()} />
          </View>
        ) : null}
      </View>

      <View style={styles.sheet}>
      {/* Where: the first thing a courier needs at the kerb. */}
      <FadeIn style={styles.section}>
        <View style={[styles.sheetHead, large && styles.sheetHeadStacked]}>
          <Text style={[type.title, !large && styles.fill]} accessibilityRole="header">
            Delivery #{delivery.id}
          </Text>
          <StatusBadge status={delivery.status} />
        </View>
        <View style={styles.metaRow}>
          <View style={styles.metaChip}>
            <KIcon name="clock" size={size.icon.sm} color={colors.inkSecondary} accent={colors.inkTertiary} strokeWidth={1.9} />
            <Text style={type.label}>{due ? `Due ${due}` : 'Due time missing'}</Text>
          </View>
          <View style={styles.metaChip}>
            <KIcon name="parcel" size={size.icon.sm} color={colors.inkSecondary} accent={colors.inkTertiary} strokeWidth={1.9} />
            <Text style={type.label}>{items}</Text>
          </View>
        </View>

        <View style={styles.addressBlock}>
          <View style={styles.addressLabel}>
            <KIcon name="pin" size={size.icon.md} />
            <Text style={type.label}>Deliver to</Text>
          </View>
          {address?.line1 || address?.area ? (
            <>
              {address.line1 ? (
                <Text maxFontSizeMultiplier={DISPLAY_MAX_SCALE} style={type.largeTitle} selectable>
                  {address.line1}
                </Text>
              ) : null}
              {address.area ? (
                <Text style={[type.body, styles.secondary]} selectable>
                  {address.area}
                </Text>
              ) : null}
            </>
          ) : (
            <Text style={type.title}>The address is missing. Call the office.</Text>
          )}
        </View>
        {/* At large text sizes the button would cover the whole map, so it moves into the sheet. */}
        {placeQuery && large ? (
          <Button label="Open in Maps" icon="navigate" variant="dark" onPress={() => void openMaps()} />
        ) : null}
        {mapError ? <Banner tone="error">{mapError}</Banner> : null}
        {address?.landmark ? <InfoRow icon="eye" label="Look for" value={address.landmark} /> : null}
        {delivery.notes ? <InfoRow icon="note" label="Note" value={delivery.notes} /> : null}
      </FadeIn>

      {/* Who, with a one-tap call. */}
      <FadeIn delay={60} style={styles.cardSection}>
        <Card style={styles.customerRow}>
          <View style={styles.avatar}>
            {/* Decorative (the name is read beside it), so it stays inside its circle at any text size. */}
            <Text
              style={[type.headline, { color: colors.brandText }]}
              maxFontSizeMultiplier={1.2}
              importantForAccessibility="no"
              accessibilityElementsHidden
            >
              {initials(delivery.customerName)}
            </Text>
          </View>
          <View style={styles.fill}>
            <Text style={type.subhead}>Customer</Text>
            <Text style={type.headline} selectable>
              {delivery.customerName ?? 'Customer name missing'}
            </Text>
          </View>
          <IconButton kicon="phone" label="Call customer" tone="outline" onPress={() => void call()} />
        </Card>
        {callError ? <Banner tone="error">{callError}</Banner> : null}
      </FadeIn>

      <FadeIn delay={120} style={styles.cardSection}>
        <PaymentSummary delivery={delivery} />
      </FadeIn>
      </View>
    </CompletionFlow>
  );
}

function InfoRow({ icon, label, value }: { icon: KIconName; label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <KIcon name={icon} size={size.icon.md} />
      <View style={styles.fill}>
        <Text style={type.subhead}>{label}</Text>
        <Text style={type.body} selectable>
          {value}
        </Text>
      </View>
    </View>
  );
}

/** The amount, as the most prominent financial fact on the screen. */
function PaymentSummary({ delivery }: { delivery: DeliveryDetail }) {
  const req = cashRequirement(delivery);
  const done = delivery.status === 'delivered';
  if (req.kind === 'unknown') {
    return (
      <Banner tone="warn" title="Payment unclear">{`Payment can't be checked: ${req.reason}. Don't collect cash. Call the office.`}</Banner>
    );
  }
  if (req.kind === 'paid') {
    return (
      <View style={[styles.payPanel, { backgroundColor: colors.successTint, borderColor: colors.successLine }]}>
        <View style={styles.payHead}>
          <KIcon name="card" size={size.icon.md} color={colors.successText} accent={colors.successIcon} />
          <Text style={[type.label, { color: colors.successText }]}>Payment</Text>
        </View>
        <Text style={[type.title, { color: colors.successText }]}>Already paid</Text>
        <Text style={type.body}>Do not collect any money.</Text>
      </View>
    );
  }
  return (
    <View style={[styles.payPanel, done ? { backgroundColor: colors.canvas, borderColor: colors.cardBorder } : { backgroundColor: colors.brandTint, borderColor: colors.brandLine }]}>
      <View style={styles.payHead}>
        {done ? (
          <KIcon name="check" size={size.icon.md} color={colors.successText} accent={colors.successIcon} />
        ) : (
          <KIcon name="cash" size={size.icon.md} />
        )}
        <Text style={[type.label, { color: done ? colors.inkSecondary : colors.brandText }]}>Cash on delivery</Text>
      </View>
      {done ? (
        <>
          <Text style={type.title}>{`Cash order, ${formatPence(req.duePence)}`}</Text>
          <Text style={type.body}>Kerbwise has recorded this delivery.</Text>
        </>
      ) : (
        <>
          <Text style={[type.title, styles.collectLine]} maxFontSizeMultiplier={DISPLAY_MAX_SCALE} selectable>
            {'Collect '}
            <Text maxFontSizeMultiplier={DISPLAY_MAX_SCALE} style={[type.display, { color: colors.brandText }]}>{formatPence(req.duePence)}</Text>
            {' cash'}
          </Text>
          <Text style={[type.subhead, styles.secondary]}>The customer pays at the door (GBP).</Text>
        </>
      )}
    </View>
  );
}

/**
 * The completion flow owns the scrolling content and the pinned bottom bar, so the cash field
 * and the main action share one state. The bar sits in the thumb zone and rises with the
 * keyboard; an amount error sits in the bar, right above the button, so it is seen with the
 * keyboard open.
 */
function CompletionFlow({
  delivery,
  bottomInset,
  onServerDetail,
  onCompleted,
  onScrollY,
  children,
}: {
  delivery: DeliveryDetail;
  bottomInset: number;
  onServerDetail: (d: DeliveryDetail) => void;
  onCompleted: (message: string) => void;
  /** Visual only: reports the scroll offset for the compact header. */
  onScrollY?: (y: number) => void;
  children: React.ReactNode;
}) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const keyboard = useKeyboardShown();
  const [cashText, setCashText] = useState('');
  const [focused, setFocused] = useState(false);
  const [inputError, setInputError] = useState<string | null>(null);
  const { state, submit, checkStatus } = useCompleteDelivery(delivery.id, {
    onServerDetail,
    onDelivered: () => onServerDetail({ ...delivery, status: 'delivered' }),
  });
  const req = cashRequirement(delivery);

  // The hook only reaches 'delivered' after the server confirmed it (a 200, or a fresh read
  // showing delivered), so the celebration can never show for an unconfirmed update.
  const completedMessage = state.phase === 'delivered' ? state.message : null;
  useEffect(() => {
    if (completedMessage) onCompleted(completedMessage);
  }, [completedMessage, onCompleted]);

  useEffect(() => {
    if (state.phase === 'uncertain' || state.phase === 'rejected') haptic.warning();
  }, [state.phase]);

  // Once the keyboard is up, bring the cash field into view above it and the bar.
  useEffect(() => {
    if (!keyboard || !focused) return;
    const t = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
    return () => clearTimeout(t);
  }, [keyboard, focused]);

  // The amount error grows the bar; keep the field the courier has to correct in view above it.
  useEffect(() => {
    if (!inputError) return;
    const t = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
    return () => clearTimeout(t);
  }, [inputError]);

  const inFlight = state.phase === 'submitting' || state.phase === 'reconciling';
  const locked = inFlight || state.phase === 'uncertain';
  const alreadyDelivered = delivery.status === 'delivered' && state.phase === 'idle';
  const blocked = req.kind === 'unknown' || delivery.status === null;
  const showCashField = req.kind === 'cash' && state.phase !== 'delivered' && !alreadyDelivered && !blocked;

  const onSubmit = () => {
    if (req.kind === 'paid') {
      haptic.tap();
      void submit(0);
      return;
    }
    if (req.kind !== 'cash') return;
    const pence = parseCashInput(cashText);
    if (pence === null) {
      haptic.error();
      setInputError('Enter the cash you collected, like 12.50');
      return;
    }
    if (pence !== req.duePence) {
      haptic.error();
      setInputError(
        `That amount doesn't match the cash due. This delivery is ${formatPence(req.duePence)}, you entered ${formatPence(pence)}. Count the cash and correct the amount.`,
      );
      return;
    }
    haptic.tap();
    setInputError(null);
    void submit(pence);
  };

  const submitLabel =
    state.phase === 'retryable'
      ? 'Try again'
      : state.phase === 'submitting'
        ? 'Sending…'
        : state.phase === 'reconciling'
          ? 'Checking status…'
          : req.kind === 'paid'
            ? 'Mark delivered (already paid)'
            : 'Mark delivered';

  // Live, local-only hint that the typed amount matches. It never sends anything.
  const typed = req.kind === 'cash' ? parseCashInput(cashText) : null;
  const matches = req.kind === 'cash' && typed !== null && typed === req.duePence;

  let bar: React.ReactNode;
  if (state.phase === 'delivered') {
    bar = (
      <Banner tone="ok" title="Delivered" testID="completion-delivered">
        {state.message}
      </Banner>
    );
  } else if (alreadyDelivered) {
    bar = (
      <Banner tone="ok" title="Delivered" testID="completion-delivered">
        Delivered. Kerbwise has this recorded.
      </Banner>
    );
  } else if (blocked) {
    bar = (
      <Banner tone="warn">
        {"This delivery can't be marked delivered in the app because its details are incomplete. Call the office."}
      </Banner>
    );
  } else {
    bar = (
      <>
        {inputError ? (
          // Shown where the courier is looking: right above the button they just tapped, and
          // still visible with the keyboard open. The field also turns red.
          <Banner tone="error" title="Check the amount" testID="cash-input-error">
            {inputError}
          </Banner>
        ) : null}
        {state.phase === 'rejected' ? (
          <Banner tone="error" title="Not recorded" testID="completion-rejected">
            {state.message}
          </Banner>
        ) : null}
        {state.phase === 'uncertain' ? (
          <Banner tone="warn" title="Not confirmed" testID="completion-uncertain">
            {state.message}
          </Banner>
        ) : null}
        {state.phase === 'retryable' ? (
          <Banner tone="warn" title="Not recorded yet" testID="completion-retryable">
            {state.message}
          </Banner>
        ) : null}
        {state.phase === 'reconciling' ? (
          <Banner tone="info" busy>
            Checking with Kerbwise whether this delivery was recorded…
          </Banner>
        ) : null}
        {state.phase === 'uncertain' ? (
          <Button label="Check status" icon="sync" variant="dark" size="large" onPress={() => void checkStatus()} />
        ) : (
          <Button
            label={submitLabel}
            icon={state.phase === 'retryable' ? 'refresh' : 'checkmark'}
            size="large"
            onPress={onSubmit}
            busy={inFlight}
          />
        )}
      </>
    );
  }

  return (
    // 'padding' on both platforms. Android runs edge-to-edge, so the window no longer shrinks for
    // the keyboard; without padding the keyboard covers the cash field and the button.
    <KeyboardAvoidingView style={styles.fill} behavior="padding">
      <ScrollView
        ref={scrollRef}
        style={styles.fill}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        onScroll={(e) => onScrollY?.(e.nativeEvent.contentOffset.y)}
        scrollEventThrottle={16}
      >
        {children}

        {showCashField ? (
          <View style={[styles.section, styles.field, styles.fieldAfterPayment]}>
            <View style={styles.fieldHead}>
              <Text style={[type.label, styles.ink]} nativeID="cashLabel">
                Cash collected
              </Text>
              <Text style={[type.label, tabular]}>{`Due ${formatPence(req.duePence)}`}</Text>
            </View>
            <View
              style={[
                styles.inputWell,
                focused && styles.inputFocused,
                matches && !locked && styles.inputMatch,
                !!inputError && styles.inputError,
                locked && styles.inputLocked,
              ]}
            >
              <Text style={[type.title, locked ? styles.tertiary : styles.secondary]}>£</Text>
              <TextInput
                accessibilityLabel="Cash collected in pounds"
                accessibilityLabelledBy="cashLabel"
                testID="cash-input"
                value={cashText}
                onChangeText={(t) => {
                  setCashText(t);
                  setInputError(null);
                }}
                onFocus={() => {
                  setFocused(true);
                  // Keep the field in view above the keyboard and the bottom bar.
                  setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 250);
                }}
                onBlur={() => setFocused(false)}
                editable={!locked}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor={colors.inkDisabled}
                maxFontSizeMultiplier={DISPLAY_MAX_SCALE}
                style={[type.display, styles.input, locked && styles.tertiary]}
                returnKeyType="done"
                maxLength={12}
              />
              {locked ? <Ionicons name="lock-closed" size={size.icon.md} color={colors.inkTertiary} /> : null}
              {matches && !locked && !inputError ? (
                <Ionicons name="checkmark-circle" size={size.icon.lg} color={colors.successIcon} />
              ) : null}
            </View>
            {inputError ? null : matches && !locked ? (
              <FieldMessage tone="ok">Matches the amount due</FieldMessage>
            ) : (
              <Text style={type.subhead}>
                {locked
                  ? 'Locked while Kerbwise confirms this delivery.'
                  : 'Count the cash in front of the customer, then enter it.'}
              </Text>
            )}
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: keyboard ? space.md : Math.max(bottomInset, space.md) }]}>{bar}</View>
    </KeyboardAvoidingView>
  );
}

function DetailSkeleton() {
  return (
    <View style={styles.scroll} accessibilityLabel="Loading delivery">
      <View style={styles.section}>
        <Skeleton style={{ width: 160, height: 16 }} />
        <Skeleton style={{ width: '80%', height: 34 }} />
        <Skeleton style={{ width: '40%', height: 20 }} />
      </View>
      <Separator />
      <View style={[styles.section, styles.customerRow]}>
        <Skeleton style={{ width: size.touch, height: size.touch, borderRadius: size.touch / 2 }} />
        <View style={[styles.fill, { gap: space.sm }]}>
          <Skeleton style={{ width: 80, height: 14 }} />
          <Skeleton style={{ width: '60%', height: 18 }} />
        </View>
      </View>
      <Separator />
      <View style={styles.section}>
        <Skeleton style={{ height: 120, borderRadius: radius.lg }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  fill: { flex: 1 },
  ink: { color: colors.ink },
  secondary: { color: colors.inkSecondary },
  tertiary: { color: colors.inkTertiary },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.sm,
    paddingBottom: space.xs,
  },
  topTitle: { flex: 1 },
  floatBack: { position: 'absolute', left: space.md, zIndex: 2 },
  compactBar: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.canvas, zIndex: 1 },
  compactTitle: { textAlign: 'center', paddingHorizontal: size.touch + space.xl, paddingVertical: (COMPACT_BAR - 22) / 2 },
  compactRule: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  mapAction: { position: 'absolute', right: layout.gutter, bottom: radius.xl + space.md },
  sheet: {
    marginTop: -radius.xl,
    backgroundColor: colors.canvas,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    ...continuous,
  },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  sheetHeadStacked: { flexDirection: 'column', alignItems: 'flex-start', gap: space.sm },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.sm + space.xxs,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  addressLabel: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingBottom: space.xs },
  cardSection: { paddingHorizontal: layout.gutter, paddingBottom: space.md, gap: space.md },
  scroll: { paddingBottom: space.xl },
  section: { paddingHorizontal: layout.gutter, paddingVertical: space.lg, gap: space.md },
  metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.sm },
  addressBlock: { gap: space.xs },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  customerRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.brandTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payPanel: { borderRadius: radius.lg, borderWidth: 1, padding: layout.cardPad, gap: space.xs, ...continuous },
  payHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  field: { gap: space.sm },
  // The field continues the payment section above it, so it does not repeat that section's padding.
  fieldAfterPayment: { paddingTop: 0 },
  // The sentence holds the large amount, so it takes the amount's line height to avoid clipping.
  collectLine: { lineHeight: type.display.lineHeight },
  fieldHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space.md },
  inputWell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: size.input,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    backgroundColor: colors.sunken,
    ...continuous,
  },
  inputFocused: { backgroundColor: colors.brandTint },
  inputMatch: { backgroundColor: colors.successTint },
  inputError: { backgroundColor: colors.dangerTint },
  inputLocked: { backgroundColor: colors.sunken },
  input: { flex: 1, paddingVertical: space.md },
  bar: {
    paddingHorizontal: layout.gutter,
    paddingTop: space.md,
    gap: space.md,
    backgroundColor: colors.canvas,
    borderTopWidth: hairline,
    borderTopColor: colors.separator,
  },
});
