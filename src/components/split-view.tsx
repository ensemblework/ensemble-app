import { router, Stack, useNavigation, type Href } from 'expo-router';
import { StackActions, useNavigationState } from 'expo-router/react-navigation';
import { createContext, createElement, use, useCallback, useEffect, useMemo, useRef, useState, type ComponentProps, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, BackHandler, Dimensions, Easing, PanResponder, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { AccountButton } from '@/components/account-button';
import { adaptiveFor, useAdaptive } from '@/components/adaptive';
import { AppText } from '@/components/app-text';
import { GlassButton } from '@/components/glass-button';
import { headerLeftButtons, headerRightButtons } from '@/components/header-buttons';
import { accountHeaderLeft, tabStackOptions } from '@/components/tab-stack-options';
import { hrefPath, openAction, openDetailPath, splitTabOf, stackDepth, tabStack, type SplitTab, type StackStateLike, type TabsStateLike } from '@/components/split-paths';
import { setTabBarAside, TAB_BAR_ON_TOP_HERE, tabBarCrowdsDetail, useTabBarCrowdsColumn } from '@/components/top-tab-bar';
import { colors, size, space } from '@/theme';
import { haptics } from '@/utils/haptics';

/**
 * iPad and tablet list + detail, in the style of Mail and Notes on iPad
 * (docs/SYSTEM_DESIGN.md §3, "iPad and tablets").
 *
 * A tab whose root is a list (Agents, Node, Pages, More) wraps its Stack in
 * `SplitView`. When the window is at least `breakpoints.split` wide the list
 * sits in a column on the left, outside the Stack, and the Stack fills the
 * rest: its own screen (`index`) shows `SplitPlaceholder`, and every row
 * opens its detail in the Stack, so a detail keeps its native header, its
 * menus and its deeper pushes. Narrower (every iPhone, Slide Over, the narrow
 * side of Split View) there is no column and the tab is the phone's stack.
 * The Stack never moves in the tree, so resizing keeps what is open.
 */

export { hrefPath, type SplitTab } from '@/components/split-paths';

/**
 * What the list beside a detail needs: how to open a row, which row is open,
 * and whether it can be put away now (a detail is open beside it), with the
 * call that does it.
 */
type SidebarValue = { open: (href: Href) => void; selected: string | null; collapsible: boolean; collapse: () => void };
const SidebarContext = createContext<SidebarValue | null>(null);

/** How long the list takes to slide in or out (ms), about the system sidebar's pace. */
const SLIDE_MS = 280;
const SLIDE_EASING = Easing.bezier(0.2, 0.8, 0.2, 1);
/** The web preview has no native driver; there the slide runs in JavaScript. */
const NATIVE_DRIVER = process.env.EXPO_OS !== 'web';
/** The strip at the detail's left edge where a swipe to the right brings the list back (pt). */
const EDGE_STRIP = 18;
/** How far a swipe goes (pt), or how fast (pt/ms), before it shows or hides the list on release. */
const SWIPE_DISTANCE = 64;
const SWIPE_VELOCITY = 0.35;

/** The width the Stack's screens get: the window, less the list when it is docked beside them. */
type PaneValue = { width: number; split: boolean; tab: SplitTab };
const PaneContext = createContext<PaneValue | null>(null);

/**
 * Whether each tab's list shows beside an open detail, while the app runs. A
 * wide window (landscape, a 13 inch iPad) docks the list beside the detail
 * until its sidebar button hides it (`hidden`). In portrait the detail takes
 * the whole width, as in Mail and Notes: the list goes when a detail opens
 * and the sidebar button brings it back over the detail (`overNarrow`).
 */
type SidebarStore = {
  hidden: Partial<Record<SplitTab, boolean>>;
  overNarrow: Partial<Record<SplitTab, boolean>>;
  toggle: (tab: SplitTab, wide: boolean) => void;
  closeNarrow: (tab: SplitTab) => void;
};
export const useSidebarStore = create<SidebarStore>((set) => ({
  hidden: {},
  overNarrow: {},
  toggle: (tab, wide) =>
    set((state) => (wide ? { hidden: { ...state.hidden, [tab]: !state.hidden[tab] } } : { overNarrow: { ...state.overNarrow, [tab]: !state.overNarrow[tab] } })),
  closeNarrow: (tab) => set((state) => (state.overNarrow[tab] ? { overNarrow: { ...state.overNarrow, [tab]: false } } : state)),
}));

/** How the list shows: docked beside the detail, over it (portrait, after the sidebar button), or not at all. */
export function listMode(split: boolean, wide: boolean, depth: number, hidden: boolean, overNarrow: boolean): 'docked' | 'over' | 'none' {
  if (!split) return 'none';
  // With nothing open the list always shows: an empty detail on its own leads nowhere.
  if (depth <= 1) return 'docked';
  if (wide) return hidden ? 'none' : 'docked';
  return overNarrow ? 'over' : 'none';
}

type Props = {
  tab: SplitTab;
  /** The tab's own screen, where Back from a deeper detail lands before the next row opens. */
  root: Href;
  /** The tab's list, drawn beside the Stack when the window is wide enough. */
  sidebar: ReactNode;
  /** Screens that float over the list rather than open beside it (Node's Search): they don't count as an open detail. */
  overlays?: readonly string[];
  /** The tab's Stack. */
  children: ReactNode;
  /**
   * On an iPad from iPadOS 18: the floating tab bar steps aside while an open detail needs the top row (the list
   * put away, which reads as full screen, or a deeper screen's back button beside the docked list). Pages opts in.
   */
  clearsTabBar?: boolean;
};

const NO_OVERLAYS: readonly string[] = [];

export function SplitView({ tab, root, sidebar, overlays = NO_OVERLAYS, clearsTabBar = false, children }: Props) {
  const layout = useAdaptive();
  const navigation = useNavigation();
  const hidden = useSidebarStore((state) => state.hidden[tab] ?? false);
  const overNarrow = useSidebarStore((state) => state.overNarrow[tab] ?? false);
  // How deep the Stack is in details (Search over the list is not one).
  const depth = useNavigationState((state: TabsStateLike) => detailDepth(state, tab, overlays));
  const selected = useNavigationState((state: TabsStateLike) => openDetailPath(state, tab));
  const mode = listMode(layout.split, layout.wide, depth, hidden, overNarrow);
  const barAside = clearsTabBar && tabBarCrowdsDetail(TAB_BAR_ON_TOP_HERE, layout.split, layout.width, mode === 'docked' ? layout.sidebar : 0, depth, mode);
  useEffect(() => {
    setTabBarAside(tab, barAside);
  }, [tab, barAside]);
  useEffect(() => () => setTabBarAside(tab, false), [tab]);

  // Decided from the navigation state at the tap, never from the last render: two quick taps open one detail.
  const open = useCallback(
    (href: Href) => {
      const tabs = navigation.getState() as unknown as TabsStateLike;
      const action = openAction(stackDepth(tabs, tab), openDetailPath(tabs, tab), href);
      // In portrait the detail takes the whole width once a row is picked.
      useSidebarStore.getState().closeNarrow(tab);
      if (action.type === 'push') router.push(href);
      else if (action.type === 'replace') router.replace(href);
      else if (action.type === 'back-to-it') router.dismissTo(href);
      else if (action.type === 'reset') {
        // A deeper screen (a profile over a chat) is open: back to the tab's own screen first, then the new detail.
        router.dismissTo(root);
        router.push(href);
      }
    },
    [navigation, tab, root],
  );

  // The list can go only while a detail is open beside it: on its own it is the whole tab.
  const collapsible = depth > 1 && mode !== 'none';
  const collapse = useCallback(() => useSidebarStore.getState().toggle(tab, layout.wide), [tab, layout.wide]);
  const sidebarValue = useMemo(() => ({ open, selected, collapsible, collapse }), [open, selected, collapsible, collapse]);
  const pane = useMemo(() => ({ width: layout.width - (mode === 'docked' ? layout.sidebar : 0), split: layout.split, tab }), [layout.width, layout.sidebar, layout.split, mode, tab]);
  const closeOver = useCallback(() => useSidebarStore.getState().closeNarrow(tab), [tab]);

  // The list slides in and out, and the detail widens with it, instead of jumping (Notes and Mail).
  // `shown` is how far in the list is (0 put away, 1 in); `dock` how much room the detail leaves it.
  // (React Native's own Animated: the list's slide runs on the native side, the detail's margin follows in step.)
  const reduceMotion = useReduceMotion();
  const [shown] = useState(() => new Animated.Value(mode === 'none' ? 0 : 1));
  const [dock] = useState(() => new Animated.Value(mode === 'docked' ? layout.sidebar : 0));
  const [width] = useState(() => new Animated.Value(layout.sidebar));
  const widthNow = useRef(layout.sidebar);
  useEffect(() => {
    // A rotation or a resized window moves straight to the new size; only showing and hiding slide.
    const resized = widthNow.current !== layout.sidebar;
    widthNow.current = layout.sidebar;
    width.setValue(layout.sidebar);
    const toShown = mode === 'none' ? 0 : 1;
    const toDock = mode === 'docked' ? layout.sidebar : 0;
    if (resized || reduceMotion) {
      shown.setValue(toShown);
      dock.setValue(toDock);
      return;
    }
    const slide = Animated.parallel([
      Animated.timing(shown, { toValue: toShown, duration: SLIDE_MS, easing: SLIDE_EASING, useNativeDriver: NATIVE_DRIVER }),
      Animated.timing(dock, { toValue: toDock, duration: SLIDE_MS, easing: SLIDE_EASING, useNativeDriver: false }),
    ]);
    slide.start();
    return () => slide.stop();
  }, [mode, layout.sidebar, reduceMotion, shown, dock, width]);
  const sidebarStyle = useMemo(
    () => ({ transform: [{ translateX: Animated.multiply(Animated.add(shown, -1), width) }], opacity: shown.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 1, 1] }) }),
    [shown, width],
  );
  const detailStyle = useMemo(() => ({ marginLeft: dock }), [dock]);
  const scrimStyle = useMemo(() => ({ opacity: shown }), [shown]);

  // Swipe from the detail's left edge to bring the list back, and swipe the list to the left to put it away.
  // The list follows the finger; on release it settles in or out (the store decides, the effect above slides).
  const sidebarWidth = layout.sidebar;
  const swipes = useMemo(() => {
    const follow = (dx: number, from: 0 | 1) => shown.setValue(Math.min(1, Math.max(0, from + dx / sidebarWidth)));
    const back = (to: 0 | 1) => Animated.timing(shown, { toValue: to, duration: SLIDE_MS / 2, easing: SLIDE_EASING, useNativeDriver: NATIVE_DRIVER }).start();
    const settle = (from: 0 | 1, dx: number, vx: number) => {
      const goes = from === 0 ? dx > SWIPE_DISTANCE || vx > SWIPE_VELOCITY : dx < -SWIPE_DISTANCE || vx < -SWIPE_VELOCITY;
      if (goes) {
        haptics.select();
        collapse();
      } else back(from);
    };
    const sideways = (dx: number, dy: number) => Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.5;
    return {
      reveal: PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => sideways(g.dx, g.dy) && g.dx > 0,
        onPanResponderMove: (_, g) => follow(Math.max(0, g.dx), 0),
        onPanResponderRelease: (_, g) => settle(0, g.dx, g.vx),
        onPanResponderTerminate: () => back(0),
      }),
      dismiss: PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => sideways(g.dx, g.dy) && g.dx < 0,
        onPanResponderMove: (_, g) => follow(Math.min(0, g.dx), 1),
        onPanResponderRelease: (_, g) => settle(1, g.dx, g.vx),
        onPanResponderTerminate: () => back(1),
      }),
    };
  }, [collapse, shown, sidebarWidth]);
  const insets = useSafeAreaInsets();

  // Back to nothing open (Back, a delete): the list docks again, and is no longer "over" when a detail next opens.
  useEffect(() => {
    if (depth <= 1 && overNarrow) closeOver();
  }, [depth, overNarrow, closeOver]);

  // Over the detail, the list is a modal: VoiceOver starts at its top, and Android's Back puts it away.
  const focusTop = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (mode !== 'over') return;
    const target = focusTop.current;
    // (The web preview has no accessibility events.)
    if (target && process.env.EXPO_OS !== 'web') AccessibilityInfo.sendAccessibilityEvent(target, 'focus');
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      closeOver();
      return true;
    });
    return () => back.remove();
  }, [mode, closeOver]);

  // At split width the list stays mounted, docked, over the detail or put away beside it, so its scroll
  // place, filters and search survive; it always has the same place among the children, so it never remounts.
  // The list is always drawn over the left edge and slides; the detail's left margin makes room for it
  // while it is docked, so both move together.
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.bg }}>
      <PaneContext value={pane}>
        <Animated.View style={[{ flex: 1 }, layout.split ? detailStyle : null]}>{children}</Animated.View>
      </PaneContext>
      {layout.split && mode === 'none' && depth > 1 ? (
        // Below the detail's top bar, so its buttons stay pressable; the strip is narrower than the screen padding.
        <View
          {...swipes.reveal.panHandlers}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ position: 'absolute', left: 0, top: insets.top + size.iconButton + space.lg, bottom: 0, width: EDGE_STRIP, zIndex: 1 }}
        />
      ) : null}
      {layout.split && !layout.wide && depth > 1 ? (
        // In portrait the list comes over the detail: the dimming fades with it, also while a swipe moves it.
        <Animated.View pointerEvents={mode === 'over' ? 'auto' : 'none'} style={[{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 1 }, scrimStyle]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Hide the list"
            accessibilityElementsHidden={mode !== 'over'}
            importantForAccessibility={mode === 'over' ? 'auto' : 'no-hide-descendants'}
            onPress={closeOver}
            style={{ flex: 1, backgroundColor: colors.menuScrim }}
          />
        </Animated.View>
      ) : null}
      {layout.split ? (
        <SidebarContext value={sidebarValue}>
          <Animated.View
            {...(collapsible ? swipes.dismiss.panHandlers : null)}
            accessibilityViewIsModal={mode === 'over'}
            onAccessibilityEscape={mode === 'over' ? closeOver : undefined}
            accessibilityElementsHidden={mode === 'none'}
            importantForAccessibility={mode === 'none' ? 'no-hide-descendants' : 'auto'}
            pointerEvents={mode === 'none' ? 'none' : 'auto'}
            style={[
              { position: 'absolute', top: 0, bottom: 0, left: 0, zIndex: 2, width: layout.sidebar, backgroundColor: colors.bg, borderRightWidth: 1, borderRightColor: colors.line },
              mode === 'over' ? { boxShadow: `0 0 40px ${colors.shadow}` } : null,
              sidebarStyle,
            ]}>
            {mode === 'over' ? <View ref={focusTop} accessible accessibilityRole="header" accessibilityLabel="List" style={{ position: 'absolute', top: 0, left: 0, width: 1, height: 1 }} /> : null}
            {sidebar}
          </Animated.View>
        </SidebarContext>
      ) : null}
    </View>
  );
}

/** Details in the tab's Stack: 1 with only its own screen; screens that float over the list don't count. */
function detailDepth(tabs: TabsStateLike, tab: SplitTab, overlays: readonly string[]): number {
  const routes = tabStack(tabs, tab)?.routes ?? [];
  return 1 + routes.slice(1).filter((route) => !overlays.includes(route.name)).length;
}

/** True inside the list column beside a detail. */
export function useInSidebar(): boolean {
  return use(SidebarContext) !== null;
}

/**
 * How a list opens a row: beside the list, replacing the open detail, when the
 * list is the column on the left; a normal push on a phone.
 */
export function useOpenDetail(): (href: Href) => void {
  const sidebar = use(SidebarContext);
  return sidebar?.open ?? pushHref;
}

function pushHref(href: Href) {
  router.push(href);
}

/**
 * Open a detail in its tab from outside its list: another tab (Today's links),
 * a sheet over the tabs (New thread, Assign), Needs me, Create. At split width
 * it goes back to the tab's own screen first and then opens the detail, so it
 * is the one detail beside the list, never a second one over the open one
 * (the list would mark the wrong row, and Back would lead to the old detail).
 * `phone` is how the caller opens it on a phone (a push with the tab's own
 * screen under it, or `dismissTo` from over the tabs); at split width the
 * tab's Stack is first taken back to its own screen. Narrower, or for a screen
 * outside Agents, Node, Pages and More, it is just `phone`.
 */
export function openInTab(href: Href, phone: () => void) {
  const tab = splitTabOf(href);
  const { width, height } = Dimensions.get('window');
  const stack = tab ? tabStacks.get(tab) : undefined;
  if (tab && stack && adaptiveFor(width, height).split) {
    useSidebarStore.getState().closeNarrow(tab);
    // Back to the tab's own screen first, in that tab's Stack even when another tab is in front
    // (`router.dismissTo` pops only the Stack in front); then the phone's way puts the detail above it.
    if (stack.getState().routes.length > 1) stack.dispatch(StackActions.popToTop());
  }
  phone();
}

/** Each split tab's Stack, registered by its own screen (`useTabStackHandle`), which stays at the bottom of it. */
type StackHandle = { getState: () => { routes: readonly unknown[] }; dispatch: (action: ReturnType<typeof StackActions.popToTop>) => void };
const tabStacks = new Map<SplitTab, StackHandle>();

/**
 * Close the detail open beside a tab's list when `goes(its path)` says it is gone (deleted from the
 * list). Read from the tab's Stack when called, which may be when the server answers; it never
 * switches tabs.
 */
export function closeOpenDetail(tab: SplitTab, goes: (openPath: string) => boolean) {
  const stack = tabStacks.get(tab);
  const detail = (stack?.getState() as StackStateLike | undefined)?.routes[1];
  if (!stack || !detail) return;
  if (goes(hrefPath({ pathname: `/${tab}/${detail.name}`, params: detail.params ?? {} } as Href))) stack.dispatch(StackActions.popToTop());
}

/** Call in a split tab's own screen (`index`), so `openInTab` can reach the tab's Stack from anywhere. */
export function useTabStackHandle(tab: SplitTab) {
  const navigation = useNavigation() as unknown as StackHandle;
  useEffect(() => {
    tabStacks.set(tab, navigation);
    return () => {
      if (tabStacks.get(tab) === navigation) tabStacks.delete(tab);
    };
  }, [tab, navigation]);
}

/** The path of the detail open beside the list (`/node/r1`), or null on a phone and with nothing open. */
export function useSidebarSelection(): string | null {
  return use(SidebarContext)?.selected ?? null;
}

/** True when `href` is the detail open beside the list (its row is marked). Always false on a phone. */
export function useIsOpenBeside(href: Href): boolean {
  const selected = useSidebarSelection();
  return selected !== null && selected === hrefPath(href);
}

/** `open` and `isOpen` together, for a list with several kinds of row (Pages: pages, boards, projects). */
export function useDetailNav(): { open: (href: Href) => void; isOpen: (href: Href) => boolean } {
  const open = useOpenDetail();
  const selected = useSidebarSelection();
  return useMemo(() => ({ open, isOpen: (href: Href) => selected !== null && selected === hrefPath(href) }), [open, selected]);
}

/** The width a screen has to draw in: the pane beside the list on an iPad, else the window. */
export function usePaneWidth(): number {
  const pane = use(PaneContext);
  const { width } = useAdaptive();
  return pane?.width ?? width;
}

/**
 * The top bar of a tab's own list: the person's avatar on the left and the
 * list's buttons on the right. On a phone (and in a narrow window) they go in
 * the native header, as before; in the column beside a detail they are drawn
 * in the column, above the list, since the native header belongs to the detail.
 *
 * In the column, while a detail is open, the button that puts the list away
 * sits at its top left corner, before the avatar (Notes' and Mail's sidebar
 * button). Where iPadOS's floating tab bar crosses the column's top row
 * (`useTabBarCrowdsColumn`: every iPad in portrait, smaller ones in
 * landscape) the list's own buttons leave that row: in a row of their own
 * under it, or, with `actionsInTitle`, drawn by the screen beside its large
 * title (`useColumnActionsInTitle`).
 */
export function TabRootHeader({ right, avatarSize, actionsInTitle = false }: { right?: () => ReactNode; avatarSize?: number; actionsInTitle?: boolean }) {
  const inSidebar = useInSidebar();
  const insets = useSafeAreaInsets();
  const crowded = useTabBarCrowdsColumn();
  if (!inSidebar) return <Stack.Screen options={{ ...headerLeftButtons(avatarSize ? () => createElement(AccountButton, { size: avatarSize }) : accountHeaderLeft), ...headerRightButtons(right) }} />;
  const below = crowded && right && !actionsInTitle;
  return (
    <View style={{ paddingTop: insets.top + space.xs, paddingHorizontal: space.lg, paddingBottom: space.xs, gap: space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, minHeight: size.iconButton }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <SidebarCollapseButton />
          <AccountButton size={avatarSize} />
        </View>
        {right && !crowded ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>{right()}</View> : null}
      </View>
      {below ? <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 10 }}>{right()}</View> : null}
    </View>
  );
}

/**
 * True in the list column when the floating tab bar takes its top row, for a
 * screen that passes `actionsInTitle` to `TabRootHeader` and draws its
 * buttons beside its large title instead.
 */
export function useColumnActionsInTitle(): boolean {
  const inSidebar = useInSidebar();
  const crowded = useTabBarCrowdsColumn();
  return inSidebar && crowded;
}

/**
 * The list column's own button that puts it away while a detail is open
 * beside it, at the top left corner of the column. Once the list is away the
 * detail's header shows the button that brings it back (`SidebarToggle`) in
 * that same corner, so one spot toggles the list both ways. A swipe does the
 * same.
 */
export function SidebarCollapseButton() {
  const sidebar = use(SidebarContext);
  if (!sidebar?.collapsible) return null;
  return (
    <FadeInView>
      <GlassButton icon="sidebar" label="Hide the list" onPress={sidebar.collapse} />
    </FadeInView>
  );
}

/** Fades its children in once, as they appear (still under Reduce Motion). */
function FadeInView({ children }: { children: ReactNode }) {
  const reduceMotion = useReduceMotion();
  const [opacity] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduceMotion) {
      opacity.setValue(1);
      return;
    }
    const fade = Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: NATIVE_DRIVER });
    fade.start();
    return () => fade.stop();
  }, [opacity, reduceMotion]);
  return <Animated.View style={{ opacity }}>{children}</Animated.View>;
}

/** The system's Reduce Motion setting, kept current. */
function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((on) => {
      if (live) setReduce(on);
    });
    const change = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      live = false;
      change.remove();
    };
  }, []);
  return reduce;
}

/** The detail side with nothing open yet, as Mail's "No Message Selected". */
export function SplitPlaceholder({ title, body }: { title: string; body: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xxl * 2, gap: space.xs, backgroundColor: colors.bg }}>
      <AppText variant="headline" style={{ color: colors.mu, textAlign: 'center' }}>
        {title}
      </AppText>
      <AppText variant="callout" style={{ color: colors.mu2, textAlign: 'center' }}>
        {body}
      </AppText>
    </View>
  );
}

/**
 * The detail header's button that brings the list back (Notes' and Mail's
 * sidebar button). While the list is docked beside the detail it has its own
 * button in its corner (`SidebarCollapseButton`), so this one steps aside and
 * there is never more than one.
 */
export function SidebarToggle({ tab }: { tab: SplitTab }) {
  const { wide } = useAdaptive();
  const shown = useSidebarStore((state) => (wide ? !state.hidden[tab] : (state.overNarrow[tab] ?? false)));
  const toggle = useSidebarStore((state) => state.toggle);
  if (shown && wide) return null;
  return <GlassButton icon="sidebar" label={shown ? 'Hide the list' : 'Show the list'} onPress={() => toggle(tab, wide)} />;
}

type StackScreenOptions = NonNullable<Exclude<ComponentProps<typeof Stack>['screenOptions'], (...args: never[]) => unknown>>;
type OptionsArgs = { route: { key?: string; name: string } };

/**
 * `screenOptions` for a tab's Stack that can sit beside its list. On a phone
 * it is `tabStackScreenOptions` (the avatar on the tab's own screen). Beside
 * the list: the empty detail has no bar (the list has the avatar); the first detail
 * swaps in place without a slide, has no back button (the list is right
 * there) and gets the sidebar button instead; deeper screens push as usual,
 * with the native back button.
 */
export function splitStackScreenOptions(tab: SplitTab, split: boolean, firstDetailKey: string | null) {
  return ({ route }: OptionsArgs): StackScreenOptions => {
    if (!split) return route.name === 'index' ? { ...tabStackOptions, ...headerLeftButtons(accountHeaderLeft) } : tabStackOptions;
    // The empty detail draws no bar: nothing to go back to, and the list has the avatar.
    if (route.name === 'index') return { ...tabStackOptions, headerShown: false };
    if (route.key === undefined || route.key !== firstDetailKey) return tabStackOptions;
    return { ...tabStackOptions, animation: 'none', gestureEnabled: false, headerBackVisible: false, ...headerLeftButtons(() => createElement(SidebarToggle, { tab })) };
  };
}

/**
 * The `screenOptions` of a tab's Stack that can sit beside its list, for the
 * window as it is now. The first detail is read here, from the tabs' state,
 * so the options never read the Stack's state while it renders.
 */
export function useSplitStackOptions(tab: SplitTab) {
  const { split } = useAdaptive();
  // Read only at split width: on a phone the options never change with the Stack.
  const firstDetailKey = useNavigationState((state: TabsStateLike) => (split ? (tabStack(state, tab)?.routes[1]?.key ?? null) : null));
  return useMemo(() => splitStackScreenOptions(tab, split, firstDetailKey), [tab, split, firstDetailKey]);
}
