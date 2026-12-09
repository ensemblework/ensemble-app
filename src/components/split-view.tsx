import { router, Stack, type Href } from 'expo-router';
import { useNavigationState } from 'expo-router/react-navigation';
import { createContext, createElement, use, useCallback, useEffect, useMemo, useRef, type ComponentProps, type ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { AccountButton } from '@/components/account-button';
import { useAdaptive } from '@/components/adaptive';
import { AppText } from '@/components/app-text';
import { GlassButton } from '@/components/glass-button';
import { accountHeaderLeft, tabStackOptions } from '@/components/tab-stack-options';
import { hrefPath, openDetailPath, stackDepth, tabStack, type SplitTab, type TabsStateLike } from '@/components/split-paths';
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

/** The width the Stack's screens get: the window, less the list when it shows. */
type PaneValue = { width: number; split: boolean; tab: SplitTab };
const PaneContext = createContext<PaneValue | null>(null);

/** Whether each tab's list is hidden by the detail's sidebar button (kept while the app runs). */
type SidebarStore = { hidden: Partial<Record<SplitTab, boolean>>; toggle: (tab: SplitTab) => void };
export const useSidebarStore = create<SidebarStore>((set) => ({
  hidden: {},
  toggle: (tab) => set((state) => ({ hidden: { ...state.hidden, [tab]: !state.hidden[tab] } })),
}));

type Props = {
  tab: SplitTab;
  /** The tab's own screen, where Back from a deeper detail lands before the next row opens. */
  root: Href;
  /** The tab's list, drawn beside the Stack when the window is wide enough. */
  sidebar: ReactNode;
  /** The tab's Stack. */
  children: ReactNode;
};

export function SplitView({ tab, root, sidebar, children }: Props) {
  const layout = useAdaptive();
  const hidden = useSidebarStore((state) => state.hidden[tab] ?? false);
  const depth = useNavigationState((state: TabsStateLike) => stackDepth(state, tab));
  const selected = useNavigationState((state: TabsStateLike) => openDetailPath(state, tab));
  // With nothing open the list always shows: an empty detail on its own leads nowhere.
  const showList = layout.split && !(hidden && depth > 1);

  // Read when a row is tapped, which may be after a sheet or a save: always the Stack as it is now.
  const current = useRef({ depth, selected });
  useEffect(() => {
    current.current = { depth, selected };
  }, [depth, selected]);

  const open = useCallback(
    (href: Href) => {
      const { depth: now, selected: openPath } = current.current;
      if (hrefPath(href) === openPath) {
        // Already open: from a deeper screen over it, go back to it.
        if (now > 2) router.dismissTo(href);
        return;
      }
      if (now <= 1) router.push(href);
      else if (now === 2) router.replace(href);
      else {
        // A deeper screen (a profile over a chat) is open: back to the tab's own screen first, then the new detail.
        router.dismissTo(root);
        router.push(href);
      }
    },
    [root],
  );

  const sidebarValue = useMemo(() => ({ open, selected }), [open, selected]);
  const pane = useMemo(() => ({ width: layout.width - (showList ? layout.sidebar : 0), split: layout.split, tab }), [layout.width, layout.sidebar, layout.split, showList, tab]);

  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.bg }}>
      {showList ? (
        <SidebarContext value={sidebarValue}>
          <View style={{ width: layout.sidebar, borderRightWidth: 1, borderRightColor: colors.line }}>{sidebar}</View>
        </SidebarContext>
      ) : null}
      <PaneContext value={pane}>
        <View style={{ flex: 1 }}>{children}</View>
      </PaneContext>
    </View>
  );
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
  const hidden = useSidebarStore((state) => state.hidden[tab] ?? false);
  const toggle = useSidebarStore((state) => state.toggle);
  return <GlassButton icon="sidebar" label={hidden ? 'Show the list' : 'Hide the list'} onPress={() => toggle(tab)} />;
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
  const firstDetailKey = useNavigationState((state: TabsStateLike) => tabStack(state, tab)?.routes[1]?.key ?? null);
  return useMemo(() => splitStackScreenOptions(tab, split, firstDetailKey), [tab, split, firstDetailKey]);
}
