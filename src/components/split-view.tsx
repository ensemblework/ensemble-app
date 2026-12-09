import { router, Stack, useNavigation, type Href } from 'expo-router';
import { StackActions, useNavigationState } from 'expo-router/react-navigation';
import { createContext, createElement, use, useCallback, useEffect, useMemo, useRef, type ComponentProps, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, BackHandler, Dimensions, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { AccountButton } from '@/components/account-button';
import { adaptiveFor, useAdaptive } from '@/components/adaptive';
import { AppText } from '@/components/app-text';
import { GlassButton } from '@/components/glass-button';
import { accountHeaderLeft, tabStackOptions } from '@/components/tab-stack-options';
import { hrefPath, openAction, openDetailPath, splitTabOf, stackDepth, tabStack, type SplitTab, type StackStateLike, type TabsStateLike } from '@/components/split-paths';
import { colors, space } from '@/theme';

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

/** What the list beside a detail needs: how to open a row, and which row is open. */
type SidebarValue = { open: (href: Href) => void; selected: string | null };
const SidebarContext = createContext<SidebarValue | null>(null);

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
};

const NO_OVERLAYS: readonly string[] = [];

export function SplitView({ tab, root, sidebar, overlays = NO_OVERLAYS, children }: Props) {
  const layout = useAdaptive();
  const navigation = useNavigation();
  const hidden = useSidebarStore((state) => state.hidden[tab] ?? false);
  const overNarrow = useSidebarStore((state) => state.overNarrow[tab] ?? false);
  // How deep the Stack is in details (Search over the list is not one).
  const depth = useNavigationState((state: TabsStateLike) => detailDepth(state, tab, overlays));
  const selected = useNavigationState((state: TabsStateLike) => openDetailPath(state, tab));
  const mode = listMode(layout.split, layout.wide, depth, hidden, overNarrow);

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

  const sidebarValue = useMemo(() => ({ open, selected }), [open, selected]);
  const pane = useMemo(() => ({ width: layout.width - (mode === 'docked' ? layout.sidebar : 0), split: layout.split, tab }), [layout.width, layout.sidebar, layout.split, mode, tab]);
  const closeOver = useCallback(() => useSidebarStore.getState().closeNarrow(tab), [tab]);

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
  // place, filters and search survive; it is always the first child, so it never remounts.
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.bg }}>
      {layout.split ? (
        <SidebarContext value={sidebarValue}>
          <View
            accessibilityViewIsModal={mode === 'over'}
            onAccessibilityEscape={mode === 'over' ? closeOver : undefined}
            accessibilityElementsHidden={mode === 'none'}
            importantForAccessibility={mode === 'none' ? 'no-hide-descendants' : 'auto'}
            pointerEvents={mode === 'none' ? 'none' : 'auto'}
            style={[
              { width: layout.sidebar, backgroundColor: colors.bg, borderRightWidth: 1, borderRightColor: colors.line },
              mode === 'over' ? { position: 'absolute', top: 0, bottom: 0, left: 0, zIndex: 2, boxShadow: `0 0 40px ${colors.shadow}` } : null,
              mode === 'none' ? { position: 'absolute', top: 0, bottom: 0, left: 0, opacity: 0, transform: [{ translateX: -layout.sidebar }] } : null,
            ]}>
            {mode === 'over' ? <View ref={focusTop} accessible accessibilityRole="header" accessibilityLabel="List" style={{ position: 'absolute', top: 0, left: 0, width: 1, height: 1 }} /> : null}
            {sidebar}
          </View>
        </SidebarContext>
      ) : null}
      <PaneContext value={pane}>
        <View style={{ flex: 1 }}>{children}</View>
      </PaneContext>
      {mode === 'over' ? <Pressable accessibilityRole="button" accessibilityLabel="Hide the list" onPress={closeOver} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: layout.sidebar, zIndex: 1, backgroundColor: colors.menuScrim }} /> : null}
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
 */
export function TabRootHeader({ right, avatarSize }: { right?: () => ReactNode; avatarSize?: number }) {
  const inSidebar = useInSidebar();
  const insets = useSafeAreaInsets();
  if (!inSidebar) return <Stack.Screen options={{ headerLeft: avatarSize ? () => createElement(AccountButton, { size: avatarSize }) : accountHeaderLeft, headerRight: right }} />;
  return (
    <View style={{ paddingTop: insets.top + space.xs, paddingHorizontal: space.lg, paddingBottom: space.xs, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md }}>
      <AccountButton size={avatarSize} />
      {right ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>{right()}</View> : null}
    </View>
  );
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

/** The detail header's button that hides or shows the list beside it (Notes' and Mail's sidebar button). */
export function SidebarToggle({ tab }: { tab: SplitTab }) {
  const { wide } = useAdaptive();
  const shown = useSidebarStore((state) => (wide ? !state.hidden[tab] : (state.overNarrow[tab] ?? false)));
  const toggle = useSidebarStore((state) => state.toggle);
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
    if (!split) return route.name === 'index' ? { ...tabStackOptions, headerLeft: accountHeaderLeft } : tabStackOptions;
    // The empty detail draws no bar: nothing to go back to, and the list has the avatar.
    if (route.name === 'index') return { ...tabStackOptions, headerShown: false };
    if (route.key === undefined || route.key !== firstDetailKey) return tabStackOptions;
    return { ...tabStackOptions, animation: 'none', gestureEnabled: false, headerBackVisible: false, headerLeft: () => createElement(SidebarToggle, { tab }) };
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
