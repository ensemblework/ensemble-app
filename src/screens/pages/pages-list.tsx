import { Stack } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';

import { ENSEMBLE_BOARD_TITLE, useBoards, type Board } from '@/api/hub/boards';
import { usePageDirectory, type DirectoryPage } from '@/api/hub/pages';
import { buildPageTree, ENSEMBLE_BOARD_ID, PAGE_SORTS, searchStructure, type PageTree } from '@/api/hub/pages-tree';
import { useProjects, type ProjectSummary } from '@/api/hub/projects';
import { useWhiteboards, useWhiteboardsOn, whiteboardTitle, type Whiteboard } from '@/api/hub/whiteboards';
import { AppText } from '@/components/app-text';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { LoadingRows } from '@/components/loading-skeleton';
import { closeOpenDetail, TabRootHeader, useDetailNav } from '@/components/split-view';
import { colors, space } from '@/theme';
import { useDeviceDrawingToolsOn } from '@/stores/drawing-tools';
import { haptics } from '@/utils/haptics';

import { useFavourites } from './favourites';
import { KINDS, KindTiles, NewKindButton, SearchField, type Kind } from './kinds';
import { boardHref, openDetailGoes, pageHref, projectHref, whiteboardHref } from './links';
import { MenuSheet } from './menu-sheet';
import { PagesSnackbar } from './pages-snackbar';
import { useStructureActions } from './structure-actions';
import { Muted, PageNodes, PageRow, SectionLabel, TreeRow, type PageRowHandlers } from './structure-rows';
import { usePagesView, useTreeOpen } from './tree-open';
import { WhiteboardRow } from './whiteboard-row';

const TABS: readonly Kind[] = ['pages', 'boards', 'projects'];
/** With the space's `drawings` module on (a preview module), a fourth kind. */
const TABS_WITH_WHITEBOARDS: readonly Kind[] = [...TABS, 'whiteboards'];

/**
 * Pages & Boards (design/05-pages-and-boards/01-pages-list.png, with the owner's tablet redesign: the four
 * kinds as tiles with their counts, a search field, and a New button in the kind's colour), with the structure the web's
 * Pages, Boards, Projects and Whiteboards have: favourites (pages, boards and projects, kept on the
 * phone), the page tree (pages on a board under their board, the Ensemble board first, then pages of
 * their own, each under the page it sits in), the boards, the projects, and the whiteboards with their
 * pictures. Search finds all four. + makes a page, a board, a project or a whiteboard, named first;
 * holding a row opens its menu (favourite, rename, a page inside, move, put on a board, delete with
 * Undo; a whiteboard's rename, archive and restore).
 */
export function PagesListScreen() {
  // With drawing tools hidden on this device the Whiteboards view leaves the list's switch (the web keeps the
  // Whiteboard out of its main row then): More lists it instead (`/pages/whiteboards`), and search still finds boards.
  const whiteboardsOn = useWhiteboardsOn();
  const drawingTools = useDeviceDrawingToolsOn();
  const whiteboardsShown = whiteboardsOn && drawingTools;
  const tabs = whiteboardsShown ? TABS_WITH_WHITEBOARDS : TABS;
  // A remembered Whiteboards switch shows Pages while the space has no whiteboards (kept for when it has).
  const stored = usePagesView((state) => state.tab);
  const tab = stored < tabs.length ? stored : 0;
  const setTab = usePagesView((state) => state.setTab);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const directory = usePageDirectory();
  const boards = useBoards();
  const projects = useProjects();
  const whiteboards = useWhiteboards(false, { enabled: whiteboardsShown });
  const sort = usePagesView((state) => state.sort);
  const pageTotal = useMemo(() => (directory.data ? buildPageTree(directory.data, sort).total : undefined), [directory.data, sort]);
  // On an iPad, deleting what is open beside the list (or a page it sits inside) closes it.
  const actions = useStructureActions({
    onLeaving: (id) => {
      const parentOf = (pageId: string) => directory.data?.find((page) => page.id === pageId)?.parentId;
      closeOpenDetail('pages', (openPath) => openDetailGoes(openPath, id, parentOf));
    },
  });
  const kind = tabs[tab];
  // Each tile's count is what its list shows: pages in the tree, boards with the Ensemble board, active projects.
  const counts = {
    pages: pageTotal,
    boards: boards.data ? boards.data.length + 1 : undefined,
    projects: projects.data?.filter((project) => project.status === 'active').length,
    whiteboards: whiteboards.data?.length,
  };
  // New opens the name sheet for the kind on show, with no menu in between.
  const make: Record<Kind, () => void> = { pages: () => actions.newPage(null), boards: actions.newBoard, projects: actions.newProject, whiteboards: actions.newWhiteboard };
  const searchLabel = whiteboardsOn ? 'Search pages, boards, projects and whiteboards' : 'Search pages, boards and projects';

  const header = (
    <View style={{ paddingHorizontal: space.screen, gap: space.lg }}>
      <AppText variant="largeTitle" accessibilityRole="header">
        Pages
      </AppText>
      <SearchField
        searching={searching}
        query={query}
        placeholder={searchLabel}
        onStart={() => setSearching(true)}
        onChange={setQuery}
        onCancel={() => {
          setSearching(false);
          setQuery('');
        }}
      />
      {searching ? null : (
        <>
          <KindTiles kinds={tabs} selected={kind} counts={counts} onChange={(next) => setTab(tabs.indexOf(next))} />
          <NewKindButton kind={kind} onPress={make[kind]} />
        </>
      )}
    </View>
  );

  return (
    <>
      <TabRootHeader right={() => <GlassButton icon="add" label={whiteboardsOn ? 'New page, board, project or whiteboard' : 'New page, board or project'} onPress={actions.newMenu} />} />
      {searching ? (
        <SearchResults query={query} header={header} actions={actions} whiteboardsOn={whiteboardsOn} />
      ) : kind === 'pages' ? (
        <PagesTab header={header} actions={actions} />
      ) : kind === 'boards' ? (
        <BoardsTab header={header} actions={actions} />
      ) : kind === 'projects' ? (
        <ProjectsTab header={header} actions={actions} />
      ) : (
        <WhiteboardsTab header={header} actions={actions} />
      )}
      <PagesSnackbar />
      {actions.element}
    </>
  );
}

type Actions = ReturnType<typeof useStructureActions>;

function usePageHandlers(actions: Actions): PageRowHandlers {
  const nav = useDetailNav();
  const favourites = useFavourites((state) => state.ids);
  return {
    open: (page: DirectoryPage) => nav.open(pageHref({ kind: page.kind, id: page.id })),
    isOpen: (page: DirectoryPage) => nav.isOpen(pageHref({ kind: page.kind, id: page.id })),
    menu: (page: DirectoryPage) => actions.pageMenu(page),
    isFavourite: (id: string) => favourites.includes(id),
  };
}

/** A list that pulls to refresh, with the screen's header at its top. */
function List({ header, refresh, children }: { header: ReactNode; refresh: () => Promise<unknown>; children: ReactNode }) {
  const [pulling, setPulling] = useState(false);
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingBottom: 140 }}
      refreshControl={
        <RefreshControl
          refreshing={pulling}
          onRefresh={() => {
            setPulling(true);
            void refresh().finally(() => setPulling(false));
          }}
          tintColor={colors.tx2}
        />
      }>
      {header}
      <View style={{ paddingHorizontal: space.screen }}>{children}</View>
    </ScrollView>
  );
}

function Loading() {
  return (
    <View style={{ paddingTop: space.xxl }}>
      <LoadingRows />
    </View>
  );
}

/** Pages: favourites, then the tree. */
function PagesTab({ header, actions }: { header: ReactNode; actions: Actions }) {
  const directory = usePageDirectory();
  const boards = useBoards();
  const projects = useProjects();
  const sort = usePagesView((state) => state.sort);
  const setSort = usePagesView((state) => state.setSort);
  const [sorting, setSorting] = useState(false);
  // Boards start closed; what the person opens stays open while the app runs.
  const expanded = useTreeOpen((state) => state.open);
  const toggle = useTreeOpen((state) => state.toggle);
  const handlers = usePageHandlers(actions);

  const pages = directory.data;
  const tree = useMemo(() => (pages ? buildPageTree(pages, sort) : null), [pages, sort]);

  return (
    <List header={header} refresh={() => Promise.allSettled([directory.refetch(), boards.refetch(), projects.refetch()])}>
      {directory.isPending ? (
        <Loading />
      ) : directory.isError || !tree ? (
        <View style={{ paddingTop: space.xxl }}>
          <ErrorState title="Couldn't load your pages" onRetry={() => void directory.refetch()} />
        </View>
      ) : (
        <>
          <Favourites pages={pages ?? []} boards={boards.data} projects={projects.data} actions={actions} handlers={handlers} />
          <SectionLabel
            title="Workspace"
            count={tree.total}
            action={{ label: PAGE_SORTS.find((each) => each.id === sort)?.label ?? 'Sort', icon: 'chevronUpDown', accessibilityLabel: 'Sort pages', onPress: () => setSorting(true) }}
          />
          {tree.total === 0 ? <Muted>No pages yet. Make one with New page.</Muted> : null}
          <BoardGroups tree={tree} expanded={expanded} toggle={toggle} actions={actions} handlers={handlers} boards={boards.data} />
          <PageNodes nodes={tree.independent} depth={0} expanded={expanded} onToggle={toggle} handlers={handlers} />
        </>
      )}
      <MenuSheet
        visible={sorting}
        title="Sort pages"
        items={PAGE_SORTS.map((each) => ({ key: each.id, label: each.label, selected: each.id === sort }))}
        onClose={() => setSorting(false)}
        onSelect={(key) => {
          haptics.select();
          setSort(key as (typeof PAGE_SORTS)[number]['id']);
        }}
      />
    </List>
  );
}

function BoardGroups({ tree, expanded, toggle, actions, handlers, boards }: { tree: PageTree; expanded: ReadonlySet<string>; toggle: (key: string) => void; actions: Actions; handlers: PageRowHandlers; boards: Board[] | undefined }) {
  const nav = useDetailNav();
  const favouriteBoards = useFavourites((state) => state.boards);
  return tree.boards.map((group) => {
    const key = `board:${group.board.id}`;
    const open = expanded.has(key);
    const board = boards?.find((each) => each.id === group.board.id);
    return (
      <View key={key}>
        <TreeRow
          icon="board"
          tone={KINDS.boards}
          tinted
          title={group.board.title}
          count={group.count}
          depth={0}
          twisty={open ? 'open' : 'closed'}
          starred={favouriteBoards.includes(group.board.id)}
          onToggle={() => toggle(key)}
          selected={nav.isOpen(boardHref(group.board.id))}
          onPress={() => nav.open(boardHref(group.board.id))}
          onLongPress={() => actions.boardMenu(group.board.id, board)}
        />
        {open ? <PageNodes nodes={group.nodes} depth={1} expanded={expanded} onToggle={toggle} handlers={handlers} /> : null}
      </View>
    );
  });
}

/** Favourite boards, projects and pages, in that order. Ones that are gone are left out. */
function Favourites({ pages, boards, projects, actions, handlers }: { pages: DirectoryPage[]; boards: Board[] | undefined; projects: ProjectSummary[] | undefined; actions: Actions; handlers: PageRowHandlers }) {
  const nav = useDetailNav();
  const ids = useFavourites((state) => state.ids);
  const boardIds = useFavourites((state) => state.boards);
  const projectIds = useFavourites((state) => state.projects);
  const pageRows = useMemo(() => {
    const byId = new Map(pages.map((page) => [page.id, page]));
    return ids.map((id) => byId.get(id)).filter((page): page is DirectoryPage => Boolean(page));
  }, [pages, ids]);
  const boardRows = boardIds.flatMap((id): { id: string; title: string; board?: Board }[] =>
    id === ENSEMBLE_BOARD_ID ? [{ id, title: ENSEMBLE_BOARD_TITLE }] : (boards ?? []).filter((board) => board.id === id).map((board) => ({ id, title: board.title, board })),
  );
  const projectRows = projectIds.flatMap((id) => (projects ?? []).filter((project) => project.id === id));
  if (!pageRows.length && !boardRows.length && !projectRows.length) return null;
  return (
    <>
      <SectionLabel title="Favourites" />
      {boardRows.map((row) => (
        <TreeRow key={`b:${row.id}`} icon="board" tone={KINDS.boards} tinted title={row.title} depth={0} twisty="none" chevron selected={nav.isOpen(boardHref(row.id))} onPress={() => nav.open(boardHref(row.id))} onLongPress={() => actions.boardMenu(row.id, row.board)} />
      ))}
      {projectRows.map((project) => (
        <TreeRow key={`p:${project.id}`} icon="project" tone={KINDS.projects} tinted title={project.name} depth={0} twisty="none" chevron dimmed={project.status === 'done'} selected={nav.isOpen(projectHref(project.id))} onPress={() => nav.open(projectHref(project.id))} onLongPress={() => actions.projectMenu(project)} />
      ))}
      {pageRows.map((page) => (
        <PageRow key={page.id} page={page} depth={0} handlers={{ ...handlers, isFavourite: () => false }} />
      ))}
    </>
  );
}

/** Boards: the Ensemble board, then the custom boards by name. */
function BoardsTab({ header, actions }: { header: ReactNode; actions: Actions }) {
  const nav = useDetailNav();
  const boards = useBoards();
  const directory = usePageDirectory();
  const favouriteBoards = useFavourites((state) => state.boards);
  const counts = useMemo(() => {
    const byBoard = new Map<string, number>();
    for (const page of directory.data ?? []) if (page.board) byBoard.set(page.board.id, (byBoard.get(page.board.id) ?? 0) + 1);
    return byBoard;
  }, [directory.data]);
  const sorted = useMemo(() => [...(boards.data ?? [])].sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base', numeric: true })), [boards.data]);

  return (
    <List header={header} refresh={() => Promise.allSettled([boards.refetch(), directory.refetch()])}>
      <SectionLabel title="Boards" count={boards.data ? boards.data.length + 1 : undefined} />
      <TreeRow
        icon="board"
          tone={KINDS.boards}
          tinted
        title={ENSEMBLE_BOARD_TITLE}
        subtitle="Your tasks, by status"
        count={directory.data ? counts.get(ENSEMBLE_BOARD_ID) : undefined}
        countLabel="cards"
        depth={0}
        twisty="none"
        chevron
        starred={favouriteBoards.includes(ENSEMBLE_BOARD_ID)}
        selected={nav.isOpen(boardHref(ENSEMBLE_BOARD_ID))}
        onPress={() => nav.open(boardHref(ENSEMBLE_BOARD_ID))}
        onLongPress={() => actions.boardMenu(ENSEMBLE_BOARD_ID)}
      />
      {boards.isPending ? (
        <LoadingRows />
      ) : boards.isError ? (
        <ErrorState title="Couldn't load your boards" onRetry={() => void boards.refetch()} />
      ) : (
        sorted.map((board) => (
          <TreeRow
            key={board.id}
            icon="board"
          tone={KINDS.boards}
          tinted
            title={board.title}
            subtitle={board.columns.map((column) => column.name).join(' · ')}
            count={board.pageCount}
            countLabel="cards"
            depth={0}
            twisty="none"
            chevron
            starred={favouriteBoards.includes(board.id)}
            selected={nav.isOpen(boardHref(board.id))}
            onPress={() => nav.open(boardHref(board.id))}
            onLongPress={() => actions.boardMenu(board.id, board)}
          />
        ))
      )}
      {boards.isSuccess && boards.data.length === 0 ? <Muted>Make a board for anything you track in columns: reading, hiring, a launch.</Muted> : null}
    </List>
  );
}

/** Projects: the active ones, then the done ones (folded until opened). */
function ProjectsTab({ header, actions }: { header: ReactNode; actions: Actions }) {
  const nav = useDetailNav();
  const projects = useProjects();
  const favouriteProjects = useFavourites((state) => state.projects);
  const [showDone, setShowDone] = useState(false);
  const active = (projects.data ?? []).filter((project) => project.status === 'active');
  const done = (projects.data ?? []).filter((project) => project.status === 'done');

  const row = (project: ProjectSummary) => (
    <TreeRow
      key={project.id}
      icon="project"
      tone={KINDS.projects}
      tinted
      title={project.name}
      subtitle={project.summary || plural(project.taskCount, 'task')}
      count={project.taskCount || undefined}
      countLabel="tasks"
      depth={0}
      twisty="none"
      chevron
      dimmed={project.status === 'done'}
      starred={favouriteProjects.includes(project.id)}
      selected={nav.isOpen(projectHref(project.id))}
      onPress={() => nav.open(projectHref(project.id))}
      onLongPress={() => actions.projectMenu(project)}
    />
  );

  return (
    <List header={header} refresh={() => projects.refetch()}>
      {projects.isPending ? (
        <Loading />
      ) : projects.isError ? (
        <View style={{ paddingTop: space.xxl }}>
          <ErrorState title="Couldn't load your projects" onRetry={() => void projects.refetch()} />
        </View>
      ) : (
        <>
          <SectionLabel title="Active" count={active.length} />
          {active.length === 0 ? <Muted>No active projects. A project holds its tasks, deliverables and people.</Muted> : active.map(row)}
          {done.length ? (
            <>
              <SectionLabel title="Done" count={done.length} action={{ label: showDone ? 'Hide' : 'Show', onPress: () => setShowDone((open) => !open) }} />
              {showDone ? done.map(row) : null}
            </>
          ) : null}
        </>
      )}
    </List>
  );
}

/**
 * `/pages/whiteboards`: the whiteboards on their own, for a device with drawing tools hidden (More's Whiteboards
 * row; the list's switch has no Whiteboards view there). The boards still open and draw.
 */
export function WhiteboardsScreen() {
  const actions = useStructureActions({});
  return (
    <>
      <Stack.Screen options={{ title: 'Whiteboards' }} />
      <WhiteboardsTab header={null} actions={actions} />
      <PagesSnackbar tabBar={false} />
      {actions.element}
    </>
  );
}

/** Whiteboards: newest change first, each with its picture; the archived ones folded until opened. */
function WhiteboardsTab({ header, actions }: { header: ReactNode; actions: Actions }) {
  const nav = useDetailNav();
  const boards = useWhiteboards();
  const [showArchived, setShowArchived] = useState(false);
  const archived = useWhiteboards(true, { enabled: showArchived });

  const row = (board: Whiteboard) => (
    <WhiteboardRow
      key={board.id}
      board={board}
      selected={nav.isOpen(whiteboardHref(board.id))}
      onPress={() => nav.open(whiteboardHref(board.id))}
      onLongPress={() => actions.whiteboardMenu(board)}
    />
  );

  return (
    <List header={header} refresh={() => Promise.allSettled([boards.refetch(), ...(showArchived ? [archived.refetch()] : [])])}>
      {boards.isPending ? (
        <Loading />
      ) : boards.isError ? (
        <View style={{ paddingTop: space.xxl }}>
          <ErrorState title="Couldn't load your whiteboards" onRetry={() => void boards.refetch()} />
        </View>
      ) : (
        <>
          <SectionLabel title="Whiteboards" count={boards.data.length} />
          {boards.data.length === 0 ? <Muted>Sketch, plan and write by hand. A whiteboard saves as you draw, here and on the web.</Muted> : boards.data.map(row)}
          <SectionLabel title="Archived" action={{ label: showArchived ? 'Hide' : 'Show', onPress: () => setShowArchived((open) => !open) }} />
          {showArchived ? (
            archived.isPending ? (
              <LoadingRows />
            ) : archived.isError ? (
              <ErrorState title="Couldn't load archived whiteboards" onRetry={() => void archived.refetch()} />
            ) : archived.data.length === 0 ? (
              <Muted>No archived whiteboards.</Muted>
            ) : (
              archived.data.map(row)
            )
          ) : null}
        </>
      )}
    </List>
  );
}

/** Search: titles here at once; the server adds pages whose text matches, from two letters on. */
function SearchResults({ query, header, actions, whiteboardsOn }: { query: string; header: ReactNode; actions: Actions; whiteboardsOn: boolean }) {
  const nav = useDetailNav();
  const directory = usePageDirectory();
  const words = query.trim();
  const found = usePageDirectory(words, words.length >= 2);
  const boards = useBoards();
  const projects = useProjects();
  const whiteboards = useWhiteboards(false, { enabled: whiteboardsOn });
  const handlers = usePageHandlers(actions);
  const boardHits = useMemo(() => {
    if (!whiteboardsOn) return [];
    const needle = words.toLocaleLowerCase();
    return needle ? (whiteboards.data ?? []).filter((board) => whiteboardTitle(board).toLocaleLowerCase().includes(needle)) : [];
  }, [words, whiteboards.data, whiteboardsOn]);
  const hits = useMemo(
    () =>
      searchStructure(
        words,
        directory.data ?? [],
        found.data ?? [],
        [{ id: ENSEMBLE_BOARD_ID, title: ENSEMBLE_BOARD_TITLE }, ...(boards.data ?? [])],
        projects.data ?? [],
      ),
    [words, directory.data, found.data, boards.data, projects.data],
  );

  return (
    <List header={header} refresh={() => Promise.allSettled([directory.refetch(), found.refetch(), boards.refetch(), projects.refetch(), ...(whiteboardsOn ? [whiteboards.refetch()] : [])])}>
      {!words ? (
        <Muted>{whiteboardsOn ? 'Type to find a page, a board, a project or a whiteboard. Page text is searched too.' : 'Type to find a page, a board or a project. Page text is searched too.'}</Muted>
      ) : (
        <>
          <SectionLabel title="Results" count={hits.length + boardHits.length} />
          {hits.map((hit) =>
            hit.kind === 'page' ? (
              <PageRow key={`pg:${hit.page.id}`} page={hit.page} depth={0} subtitle={hit.page.snippet ?? (hit.trail ? `In ${hit.trail}` : hit.page.board?.title)} handlers={handlers} />
            ) : hit.kind === 'board' ? (
              <TreeRow
                key={`b:${hit.id}`}
                icon="board"
          tone={KINDS.boards}
          tinted
                title={hit.title}
                subtitle="Board"
                depth={0}
                twisty="none"
                chevron
                selected={nav.isOpen(boardHref(hit.id))}
                onPress={() => nav.open(boardHref(hit.id))}
                onLongPress={() => actions.boardMenu(hit.id, boards.data?.find((board) => board.id === hit.id))}
              />
            ) : (
              <TreeRow
                key={`p:${hit.id}`}
                icon="project"
      tone={KINDS.projects}
      tinted
                title={hit.title}
                subtitle={hit.summary || 'Project'}
                depth={0}
                twisty="none"
                chevron
                selected={nav.isOpen(projectHref(hit.id))}
                onPress={() => nav.open(projectHref(hit.id))}
                onLongPress={() => {
                  const project = projects.data?.find((each) => each.id === hit.id);
                  if (project) actions.projectMenu(project);
                }}
              />
            ),
          )}
          {boardHits.map((board) => (
            <WhiteboardRow key={`w:${board.id}`} board={board} selected={nav.isOpen(whiteboardHref(board.id))} onPress={() => nav.open(whiteboardHref(board.id))} onLongPress={() => actions.whiteboardMenu(board)} />
          ))}
          {hits.length === 0 && boardHits.length === 0 ? <Muted>{found.isFetching ? 'Searching the pages’ text…' : 'Nothing matches. Try another word.'}</Muted> : null}
        </>
      )}
    </List>
  );
}

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}
