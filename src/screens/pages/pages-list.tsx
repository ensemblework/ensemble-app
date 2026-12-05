import { Link, Stack, router } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, TextInput, View } from 'react-native';

import { useBoards, type Board } from '@/api/hub/boards';
import { useCreatePage, usePageDirectory, type DirectoryPage } from '@/api/hub/pages';
import { buildPageTree, ENSEMBLE_BOARD_ID, visibleRows, type PageTreeNode } from '@/api/hub/pages-tree';
import { useShell } from '@/api/hub/shell';
import { AppText } from '@/components/app-text';
import { Avatar } from '@/components/avatar';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { Icon, type IconName } from '@/components/icon';
import { LoadingRows } from '@/components/loading-skeleton';
import { SegmentedControl } from '@/components/segmented-control';
import { colors, radius, space, type } from '@/theme';

import { useFavourites } from './favourites';
import { pageIcon } from './format';
import { boardHref, pageHref } from './links';
import { useTreeOpen } from './tree-open';

const ROW = 44;
const INDENT = 22;

/**
 * Pages & Boards: the page tree with favourites, or the list of boards
 * (design/05-pages-and-boards/01-pages-list.png). Pages on a board are grouped under it, the
 * Ensemble board first; pages nest under their parent page. Search filters titles here and asks
 * the server for pages whose text matches.
 */
export function PagesListScreen() {
  const shell = useShell();
  const initial = shell.data?.user.name.trim().charAt(0).toUpperCase() || 'A';
  const [tab, setTab] = useState(0);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const create = useCreatePage();

  function newPage() {
    if (create.isPending) return;
    create.mutate(undefined, { onSuccess: (page) => router.push(pageHref({ kind: 'page', id: page.id })) });
  }

  return (
    <>
      <Stack.Screen
        options={{
          headerLeft: () => (
            <Link href="/account" asChild>
              <Pressable accessibilityLabel="Account">
                <Avatar kind="person" initial={initial} size={40} />
              </Pressable>
            </Link>
          ),
          headerRight: () => (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <GlassButton
                icon="search"
                label={searching ? 'Close search' : 'Search pages'}
                onPress={() => {
                  setSearching((open) => !open);
                  setQuery('');
                  setTab(0);
                }}
              />
              <GlassButton icon="compose" label="New page" onPress={newPage} />
            </View>
          ),
        }}
      />
      {tab === 0 ? (
        <PagesTab query={searching ? query : ''} header={<Header tab={tab} onTab={setTab} searching={searching} query={query} onQuery={setQuery} />} />
      ) : (
        <BoardsTab header={<Header tab={tab} onTab={setTab} searching={false} query="" onQuery={setQuery} />} />
      )}
    </>
  );
}

function Header({ tab, onTab, searching, query, onQuery }: { tab: number; onTab: (tab: number) => void; searching: boolean; query: string; onQuery: (query: string) => void }) {
  return (
    <View style={{ paddingHorizontal: space.screen, gap: space.lg }}>
      <AppText variant="largeTitle" accessibilityRole="header">
        Pages
      </AppText>
      <SegmentedControl values={['Pages', 'Boards']} selectedIndex={tab} onChange={onTab} />
      {searching ? (
        <View style={{ height: 40, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, borderRadius: radius.sm, borderCurve: 'continuous', backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.line }}>
          <Icon name="search" size={16} color={colors.mu2} />
          <TextInput
            autoFocus
            value={query}
            onChangeText={onQuery}
            placeholder="Search pages"
            placeholderTextColor={colors.mu2}
            returnKeyType="search"
            clearButtonMode="while-editing"
            style={[type.treeRow, { flex: 1, paddingVertical: 0 }]}
          />
        </View>
      ) : null}
    </View>
  );
}

function PagesTab({ query, header }: { query: string; header: ReactNode }) {
  const directory = usePageDirectory();
  const words = query.trim();
  // The server also matches the pages' text, from two letters on.
  const found = usePageDirectory(words, words.length >= 2);
  const favouriteIds = useFavourites((state) => state.ids);
  // Boards start closed; what the person opens stays open while the app runs.
  const expanded = useTreeOpen((state) => state.open);
  const toggle = useTreeOpen((state) => state.toggle);
  const [pulling, setPulling] = useState(false);

  const pages = directory.data;
  const tree = useMemo(() => (pages ? buildPageTree(pages) : null), [pages]);
  const favourites = useMemo(() => {
    const byId = new Map((pages ?? []).map((page) => [page.id, page]));
    return favouriteIds.map((id) => byId.get(id)).filter((page): page is DirectoryPage => Boolean(page));
  }, [pages, favouriteIds]);
  const results = useMemo(() => {
    if (!words) return null;
    const lower = words.toLowerCase();
    const byTitle = (pages ?? []).filter((page) => page.title.toLowerCase().includes(lower));
    const seen = new Set(byTitle.map((page) => page.id));
    return [...byTitle, ...(found.data ?? []).filter((page) => !seen.has(page.id))];
  }, [words, pages, found.data]);

  function pull() {
    setPulling(true);
    void directory.refetch().finally(() => setPulling(false));
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingBottom: 140 }}
      refreshControl={<RefreshControl refreshing={pulling} onRefresh={pull} tintColor={colors.tx2} />}>
      {header}
      <View style={{ paddingHorizontal: space.screen }}>
        {directory.isPending ? (
          <View style={{ paddingTop: space.xxl }}>
            <LoadingRows />
          </View>
        ) : directory.isError || !tree ? (
          <View style={{ paddingTop: space.xxl }}>
            <ErrorState title="Couldn't load your pages" onRetry={() => void directory.refetch()} />
          </View>
        ) : results ? (
          <>
            <SectionLabel title="Results" count={results.length} />
            {results.length ? (
              results.map((page) => <PageRow key={page.id} page={page} depth={0} subtitle={page.snippet ?? page.board?.title} />)
            ) : (
              <Muted>{found.isFetching ? 'Searching the pages’ text…' : 'No page title or text matches.'}</Muted>
            )}
          </>
        ) : (
          <>
            {favourites.length ? (
              <>
                <SectionLabel title="Favourites" />
                {favourites.map((page) => (
                  <PageRow key={page.id} page={page} depth={0} />
                ))}
              </>
            ) : null}
            <SectionLabel title="Workspace" count={tree.total} />
            {tree.total === 0 ? <Muted>No pages yet. Make one with the compose button.</Muted> : null}
            {tree.boards.map((group) => {
              const key = `board:${group.board.id}`;
              const open = expanded.has(key);
              return (
                <View key={key}>
                  <TreeRow
                    icon="board"
                    title={group.board.title}
                    count={group.count}
                    depth={0}
                    twisty={open ? 'open' : 'closed'}
                    onToggle={() => toggle(key)}
                    onPress={() => router.push(boardHref(group.board.id))}
                  />
                  {open ? <Nodes nodes={group.nodes} depth={1} expanded={expanded} onToggle={toggle} /> : null}
                </View>
              );
            })}
            <Nodes nodes={tree.independent} depth={0} expanded={expanded} onToggle={toggle} />
          </>
        )}
      </View>
    </ScrollView>
  );
}

function Nodes({ nodes, depth, expanded, onToggle }: { nodes: readonly PageTreeNode[]; depth: number; expanded: ReadonlySet<string>; onToggle: (key: string) => void }) {
  return visibleRows(nodes, expanded).map(({ node, depth: level, expanded: open }) => (
    <PageRow key={node.page.id} page={node.page} depth={depth + level} count={node.count} twisty={node.children.length ? (open ? 'open' : 'closed') : 'none'} onToggle={() => onToggle(node.page.id)} />
  ));
}

function PageRow({ page, depth, count, twisty = 'none', onToggle, subtitle }: { page: DirectoryPage; depth: number; count?: number; twisty?: Twisty; onToggle?: () => void; subtitle?: string }) {
  return (
    <TreeRow
      icon={pageIcon(page) ?? 'document'}
      title={page.title || 'Untitled'}
      subtitle={subtitle}
      count={count}
      depth={depth}
      twisty={twisty}
      onToggle={onToggle}
      onPress={() => router.push(pageHref({ kind: page.kind, id: page.id }))}
    />
  );
}

type Twisty = 'open' | 'closed' | 'none';

function TreeRow({ icon, title, subtitle, count, depth, twisty, onToggle, onPress }: { icon: IconName; title: string; subtitle?: string; count?: number; depth: number; twisty: Twisty; onToggle?: () => void; onPress: () => void }) {
  return (
    <View style={{ minHeight: ROW, flexDirection: 'row', alignItems: 'center', paddingLeft: 4 + depth * INDENT }}>
      {/* The twisty and the row are separate buttons: one shows the pages inside, the other opens it.
          The twisty is a full row high and 32 pt wide (44 pt with its slop), its chevron where the mockup draws it. */}
      <Pressable
        accessibilityRole={twisty === 'none' ? undefined : 'button'}
        accessibilityLabel={twisty === 'none' ? undefined : twisty === 'open' ? `Hide pages in ${title}` : `Show pages in ${title}`}
        accessibilityState={twisty === 'none' ? undefined : { expanded: twisty === 'open' }}
        accessibilityElementsHidden={twisty === 'none'}
        importantForAccessibility={twisty === 'none' ? 'no-hide-descendants' : 'auto'}
        disabled={twisty === 'none'}
        onPress={onToggle}
        hitSlop={{ left: 8, right: 4 }}
        style={({ pressed }) => ({ width: 32, height: ROW, marginLeft: -8, marginRight: 1, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, backgroundColor: pressed ? colors.s1 : 'transparent' })}>
        {twisty === 'none' ? null : <Icon name={twisty === 'open' ? 'chevronDown' : 'chevronRight'} size={13} color={colors.mu2} />}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={count ? `${title}, ${count} pages inside` : title}
        onPress={onPress}
        style={({ pressed }) => ({
          flex: 1,
          minHeight: ROW,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 9,
          paddingRight: 4,
          borderRadius: radius.sm,
          backgroundColor: pressed ? colors.s1 : 'transparent',
        })}>
        <View style={{ width: 24, alignItems: 'center' }}>
          <Icon name={icon} size={19} color={colors.mu} />
        </View>
        <View style={{ flex: 1, paddingVertical: subtitle ? 6 : 0 }}>
          <AppText variant="treeRow" numberOfLines={1}>
            {title}
          </AppText>
          {subtitle ? (
            <AppText variant="caption" numberOfLines={1}>
              {subtitle}
            </AppText>
          ) : null}
        </View>
        {count ? <AppText variant="caption" style={{ color: colors.mu2 }}>{count}</AppText> : null}
      </Pressable>
    </View>
  );
}

function BoardsTab({ header }: { header: ReactNode }) {
  const boards = useBoards();
  const directory = usePageDirectory();
  const ensembleCount = useMemo(() => (directory.data ? buildPageTree(directory.data).boards.find((group) => group.board.id === ENSEMBLE_BOARD_ID)?.count ?? 0 : undefined), [directory.data]);
  const [pulling, setPulling] = useState(false);

  function pull() {
    setPulling(true);
    void Promise.allSettled([boards.refetch(), directory.refetch()]).finally(() => setPulling(false));
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingBottom: 140 }}
      refreshControl={<RefreshControl refreshing={pulling} onRefresh={pull} tintColor={colors.tx2} />}>
      {header}
      <View style={{ paddingHorizontal: space.screen }}>
        <SectionLabel title="Boards" count={boards.data ? boards.data.length + 1 : undefined} />
        <TreeRow icon="board" title="Ensemble board" count={ensembleCount} depth={0} twisty="none" onPress={() => router.push(boardHref(ENSEMBLE_BOARD_ID))} />
        {boards.isPending ? (
          <LoadingRows />
        ) : boards.isError ? (
          <ErrorState title="Couldn't load your boards" onRetry={() => void boards.refetch()} />
        ) : (
          boards.data.map((board: Board) => <TreeRow key={board.id} icon="board" title={board.title} count={board.pageCount} depth={0} twisty="none" onPress={() => router.push(boardHref(board.id))} />)
        )}
      </View>
    </ScrollView>
  );
}

function SectionLabel({ title, count }: { title: string; count?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.xxl, marginBottom: 10, paddingHorizontal: 2 }}>
      <AppText variant="section" accessibilityRole="header">
        {title}
      </AppText>
      {count !== undefined ? (
        <AppText variant="caption" style={{ color: colors.mu2, fontWeight: '500' }}>
          {count}
        </AppText>
      ) : null}
    </View>
  );
}

function Muted({ children }: { children: string }) {
  return (
    <AppText variant="callout" style={{ color: colors.mu, paddingVertical: space.md }}>
      {children}
    </AppText>
  );
}
