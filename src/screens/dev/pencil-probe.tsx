import { router } from 'expo-router';
import type { DOMProps } from 'expo/dom';
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Share, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { SegmentedControl } from '@/components/segmented-control';
import PencilProbe from '@/dom/dev/pencil-probe';
import { colors, radius, space } from '@/theme';

import { answers, describe, tally, type ProbeEvent, type ProbeLayout, type ScrollSample } from './pencil-probe-tally';

/**
 * Development only (`/dev/pencil-probe`, redirected home in a release build, linked from nowhere): milestone 0 of
 * the app's page ink. The page editor's own TipTap setup in a web view, with a bare pen probe over it, in the two
 * layouts the page could take:
 * - Native scroll: the page as it is today, a web view that does not scroll inside a native ScrollView;
 * - Web view scrolls: the web view fills the screen and scrolls itself.
 * The owner writes, drags with the pen and with a finger, and taps with the pen in each, with the stylus touch
 * blocked or not, and screenshots (or shares) the four answers and the log.
 */

const LAYOUTS: readonly ProbeLayout[] = ['native', 'web'];
const LAYOUT_NAMES = ['Native scroll', 'Web view scrolls'] as const;
const BLOCK_NAMES = ['Stylus blocked', 'Not blocked'] as const;
const LOG_LINES = 60;
const EVENTS_MAX = 600;
const SCROLLS_MAX = 5_000;
/** Native content below the web view, so the native layout has room to scroll past it. */
const BELOW = 420;

const Probe = memo(PencilProbe);

const FIXED: DOMProps = { scrollEnabled: false, bounces: false, contentInsetAdjustmentBehavior: 'never', style: { flex: 1, backgroundColor: colors.bg } };
const SCROLLING: DOMProps = { scrollEnabled: true, bounces: true, contentInsetAdjustmentBehavior: 'never', style: { flex: 1, backgroundColor: colors.bg } };

export function PencilProbeScreen() {
  const insets = useSafeAreaInsets();
  const wide = useWindowDimensions().width >= 700;
  const [layoutIndex, setLayoutIndex] = useState(0);
  const [blockIndex, setBlockIndex] = useState(0);
  const layout = LAYOUTS[layoutIndex] ?? 'native';
  const blockScribble = blockIndex === 0;
  // What the web view reported, with the native page's scroll offsets as they were when each report came.
  const [record, setRecord] = useState<{ events: ProbeEvent[]; scrolls: ScrollSample[] }>({ events: [], scrolls: [] });
  const scrolls = useRef<ScrollSample[]>([]);
  const [height, setHeight] = useState(1_600);

  const onProbe = useCallback((event: ProbeEvent) => {
    const taken = scrolls.current.slice();
    setRecord((now) => ({ events: [...now.events.slice(-(EVENTS_MAX - 1)), event], scrolls: taken }));
  }, []);
  const onHeight = useCallback((next: number) => setHeight(Math.max(400, next)), []);
  const onScroll = useCallback((y: number) => {
    const list = scrolls.current;
    list.push({ at: Date.now(), y });
    if (list.length > SCROLLS_MAX) list.splice(0, list.length - SCROLLS_MAX);
  }, []);

  const summary = useMemo(() => tally(record.events, record.scrolls), [record]);
  const log = useMemo(() => record.events.slice(-LOG_LINES).reverse().map((event) => describe(event, record.scrolls)), [record]);

  const clear = () => {
    scrolls.current = [];
    setRecord({ events: [], scrolls: [] });
  };
  // Another layout starts at the top: its scroll offsets start again.
  const pickLayout = (index: number) => {
    scrolls.current = [];
    setLayoutIndex(index);
  };
  const share = () => void Share.share({ message: [...answers(summary), '', ...record.events.map((event) => describe(event, record.scrolls))].join('\n') }).catch(() => undefined);

  const panel = (
    <View style={{ gap: space.sm, padding: space.md, backgroundColor: colors.s1, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, ...(wide ? { width: 360, alignSelf: 'stretch' } : null) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <AppText variant="headline">Pencil probe</AppText>
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Button label="Clear" onPress={clear} />
          <Button label="Share" onPress={share} />
          <Button label="Close" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        </View>
      </View>
      <SegmentedControl values={LAYOUT_NAMES} selectedIndex={layoutIndex} onChange={pickLayout} />
      <SegmentedControl values={BLOCK_NAMES} selectedIndex={blockIndex} onChange={setBlockIndex} />
      {answers(summary).map((line) => (
        <AppText key={line.slice(0, 2)} variant="caption" style={{ color: colors.tx2 }}>
          {line}
        </AppText>
      ))}
      <ScrollView style={{ flex: wide ? 1 : undefined, maxHeight: wide ? undefined : 90 }} contentContainerStyle={{ gap: 2 }}>
        {log.map((line, index) => (
          <AppText key={`${index}-${line}`} variant="time" selectable>
            {line}
          </AppText>
        ))}
      </ScrollView>
    </View>
  );

  const probe =
    layout === 'native' ? (
      <ScrollView key="native" style={{ flex: 1 }} scrollEventThrottle={16} onScroll={(event) => onScroll(event.nativeEvent.contentOffset.y)} keyboardDismissMode="interactive">
        <View style={{ paddingHorizontal: space.screen, paddingVertical: space.md }}>
          <AppText variant="pageTitle">A native title above the web view</AppText>
          <AppText variant="callout">The page scrolls natively here, as the page editor does today.</AppText>
        </View>
        <View style={{ height }}>
          <Probe layout="native" blockScribble={blockScribble} onProbe={onProbe} onHeight={onHeight} dom={FIXED} />
        </View>
        <View style={{ height: BELOW, padding: space.screen }}>
          <AppText variant="callout">Native content below the web view.</AppText>
        </View>
      </ScrollView>
    ) : (
      <View key="web" style={{ flex: 1 }}>
        <Probe layout="web" blockScribble={blockScribble} onProbe={onProbe} dom={SCROLLING} />
      </View>
    );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top, paddingBottom: insets.bottom, flexDirection: wide ? 'row' : 'column', gap: space.sm, paddingHorizontal: wide ? space.sm : 0 }}>
      {wide ? (
        <>
          <View style={{ flex: 1 }}>{probe}</View>
          {panel}
        </>
      ) : (
        <>
          <View style={{ paddingHorizontal: space.sm }}>{panel}</View>
          <View style={{ flex: 1 }}>{probe}</View>
        </>
      )}
    </View>
  );
}

function Button({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ paddingVertical: 6, paddingHorizontal: space.md, borderRadius: radius.sm, backgroundColor: pressed ? colors.s3 : colors.s2 })}>
      <AppText variant="chipTitle">{label}</AppText>
    </Pressable>
  );
}
