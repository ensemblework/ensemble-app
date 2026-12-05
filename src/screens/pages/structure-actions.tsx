import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { ApiError } from '@/api/client';
import { config } from '@/api/config';
import { ENSEMBLE_BOARD_TITLE, useBoards, useCreateBoard, useDeleteBoard, useRenameBoard, type Board } from '@/api/hub/boards';
import { useCreateNamedPage, useMovePage, usePutOnBoard, useRenameItem, useTrashItem } from '@/api/hub/folders';
import { usePageDirectory, type DirectoryPage } from '@/api/hub/pages';
import { undoDelete, type DeleteTarget } from '@/api/hub/pages-delete';
import { ENSEMBLE_BOARD_ID } from '@/api/hub/pages-tree';
import { useCreateProject, useDeleteProject, useUpdateProject, type ProjectSummary } from '@/api/hub/projects';
import { haptics } from '@/utils/haptics';

import { useFavourites } from './favourites';
import { boardHref, folderHref, pageHref, projectHref } from './links';
import { MenuSheet, type MenuItem } from './menu-sheet';
import { MoveSheet } from './move-sheet';
import { showPagesSnackbar } from './pages-snackbar';
import { TitleSheet, type TitleRequest } from './title-sheet';

type Menu = { title: string; items: MenuItem[]; onSelect: (key: string) => void };

/**
 * After a menu item: a second sheet or an alert waits for the menu to fade out first, as iOS
 * presents one modal at a time (one opened while another closes is dropped).
 */
function later(open: () => void) {
  setTimeout(open, process.env.EXPO_OS === 'ios' ? 380 : 0);
}

/** Why a change was refused, in the server's words when it gave some. */
function reason(error: unknown) {
  return error instanceof ApiError ? error.message : 'Check the connection and try again.';
}

function failed(title: string) {
  return (error: unknown) => {
    haptics.error();
    Alert.alert(title, reason(error));
  };
}

/** Asks before something goes to Trash (or away for good). The web preview has no native alert. */
export function confirmDelete(title: string, message: string, confirm: string, onConfirm: () => void) {
  haptics.warning();
  if (process.env.EXPO_OS === 'web') {
    if (globalThis.confirm?.(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: confirm, style: 'destructive', onPress: onConfirm },
  ]);
}

/**
 * Everything the Pages tab does to its structure from a long press or a + (the web's page tree
 * menus, Boards and Projects): menus for a page, a board and a project, the name prompt, the move
 * picker, confirmations, and an Undo snackbar after a delete. Render `element` once in the screen.
 */
export function useStructureActions({ onDeleted }: { onDeleted?: (id: string) => void } = {}) {
  const client = useQueryClient();
  const directory = usePageDirectory();
  const boards = useBoards();
  const favourites = useFavourites();
  const [menu, setMenu] = useState<Menu | null>(null);
  const [ask, setAsk] = useState<TitleRequest | null>(null);
  const [moving, setMoving] = useState<DirectoryPage | null>(null);

  const createPage = useCreateNamedPage();
  const rename = useRenameItem();
  const move = useMovePage();
  const putOnBoard = usePutOnBoard();
  const trash = useTrashItem();
  const createBoard = useCreateBoard();
  const renameBoard = useRenameBoard();
  const deleteBoard = useDeleteBoard();
  const createProject = useCreateProject();
  const updateProject = useUpdateProject();
  const deleteProject = useDeleteProject();

  const pages = directory.data ?? [];
  const hasPagesInside = (id: string) => pages.some((page) => page.parentId === id);

  function undo(entryId: string | null) {
    return {
      label: 'Undo',
      run: () => {
        if (!entryId && !config.useMocks) return;
        void (entryId ? undoDelete(entryId) : Promise.resolve())
          .then(() => {
            haptics.success();
            showPagesSnackbar('Restored.');
            return client.invalidateQueries();
          })
          .catch(failed("Couldn't undo"));
      },
    };
  }

  // Making things ------------------------------------------------------------------------------

  /** A new page, named first: at the top level, or inside `parent` (its folder). */
  function newPage(parent?: { id: string; title: string } | null, { open = true }: { open?: boolean } = {}) {
    setAsk({
      title: parent ? 'New page inside' : 'New page',
      subtitle: parent ? `In “${parent.title || 'Untitled'}”.` : undefined,
      placeholder: 'Page title',
      confirm: 'Create',
      onSubmit: (title) =>
        createPage.mutate(
          { title, parentId: parent?.id ?? null },
          {
            onSuccess: (page) => {
              haptics.success();
              if (open) router.push(pageHref({ kind: 'page', id: page.id }));
              else showPagesSnackbar(`“${title}” made.`, { label: 'Open', run: () => router.push(pageHref({ kind: 'page', id: page.id })) });
            },
            onError: failed("Couldn't make the page"),
          },
        ),
    });
  }

  function newBoard() {
    setAsk({
      title: 'New board',
      subtitle: 'It starts with To do, In progress and Done.',
      placeholder: 'Board name',
      confirm: 'Create',
      onSubmit: (title) =>
        createBoard.mutate(title, {
          onSuccess: (board) => {
            haptics.success();
            router.push(boardHref(board.id));
          },
          onError: failed("Couldn't make the board"),
        }),
    });
  }

  function newProject() {
    setAsk({
      title: 'New project',
      placeholder: 'Project name',
      confirm: 'Create',
      onSubmit: (name) =>
        createProject.mutate(name, {
          onSuccess: (project) => {
            haptics.success();
            router.push(projectHref(project.id));
          },
          onError: failed("Couldn't make the project"),
        }),
    });
  }

  /** The header's +: what to make. */
  function newMenu() {
    setMenu({
      title: 'New',
      items: [
        { key: 'page', label: 'Page', icon: 'document' },
        { key: 'board', label: 'Board', icon: 'board' },
        { key: 'project', label: 'Project', icon: 'project' },
      ],
      onSelect: (key) => later(() => (key === 'page' ? newPage(null) : key === 'board' ? newBoard() : newProject())),
    });
  }

  // Pages --------------------------------------------------------------------------------------

  /**
   * Asks, then sends a page (and the pages inside it) or a task to Trash, with Undo. `confirmed`
   * runs as soon as the person says yes (the board takes the card off at once); `failed` if the
   * server refuses.
   */
  function trashPage(page: Pick<DirectoryPage, 'id' | 'kind' | 'title'>, hooks: { confirmed?: () => void; failed?: () => void } = {}) {
    const target: DeleteTarget = { kind: page.kind, id: page.id };
    const inside = page.kind === 'page' && hasPagesInside(page.id);
    confirmDelete(
      page.kind === 'task' ? 'Delete this task?' : 'Delete this page?',
      page.kind === 'task'
        ? `“${page.title || 'Untitled'}” and its page go to Trash. You can undo this.`
        : inside
          ? `“${page.title || 'Untitled'}” and the pages inside it go to Trash. You can undo this.`
          : `“${page.title || 'Untitled'}” goes to Trash. You can undo this.`,
      'Delete',
      () => {
        hooks.confirmed?.();
        trash.mutate(target, {
          onSuccess: ({ undoEntryId }) => {
            haptics.success();
            favourites.forget(page.id);
            onDeleted?.(page.id);
            showPagesSnackbar(page.kind === 'task' ? 'Task moved to Trash.' : 'Page moved to Trash.', undo(undoEntryId));
          },
          onError: (error) => {
            hooks.failed?.();
            failed("Couldn't delete it")(error);
          },
        });
      },
    );
  }

  function boardMenuFor(page: DirectoryPage) {
    const custom = (boards.data ?? []).filter((board) => board.id !== page.board?.id && board.columns.length > 0);
    const onCustom = page.board && page.board.id !== ENSEMBLE_BOARD_ID;
    const items: MenuItem[] = [
      ...custom.map((board) => ({ key: board.id, label: board.title, icon: 'board' as const })),
      ...(onCustom ? [{ key: '', label: page.kind === 'task' ? 'Back to the Ensemble board' : 'Take it off the board' }] : []),
    ];
    if (!items.length) {
      Alert.alert('No other board', 'Make a board first: + then Board.');
      return;
    }
    setMenu({
      title: page.board && page.board.id !== ENSEMBLE_BOARD_ID ? `On ${page.board.title}` : 'Put it on a board',
      items,
      onSelect: (key) => {
        const board = custom.find((each) => each.id === key);
        putOnBoard.mutate(
          { target: { kind: page.kind, id: page.id }, board: board ? { id: board.id, title: board.title, columnId: board.columns[0]!.id } : null },
          {
            onSuccess: () => {
              haptics.success();
              showPagesSnackbar(board ? `On ${board.title}, in ${board.columns[0]!.name}.` : page.kind === 'task' ? 'Back on the Ensemble board.' : 'Off the board.');
            },
            onError: failed("Couldn't move it"),
          },
        );
      },
    });
  }

  function pageMenu(page: DirectoryPage) {
    const favourite = favourites.ids.includes(page.id);
    const own = page.kind === 'page';
    const items: MenuItem[] = [
      ...(hasPagesInside(page.id) ? [{ key: 'folder', label: 'Show the pages inside', icon: 'folder' as const }] : []),
      { key: 'favourite', label: favourite ? 'Remove from favourites' : 'Add to favourites', icon: favourite ? 'starFill' : 'star' },
      { key: 'rename', label: 'Rename', icon: 'rename' },
      ...(own ? [{ key: 'inside', label: 'New page inside', icon: 'add' as const }] : []),
      ...(own ? [{ key: 'move', label: 'Move to another page', icon: 'move' as const }] : []),
      { key: 'board', label: page.board && page.board.id !== ENSEMBLE_BOARD_ID ? 'Move to another board' : 'Put on a board', icon: 'board' },
      { key: 'delete', label: own ? 'Delete page' : 'Delete task', destructive: true },
    ];
    setMenu({
      title: page.title || 'Untitled',
      items,
      onSelect: (key) => {
        if (key === 'folder') router.push(folderHref(page.id));
        else if (key === 'favourite') {
          haptics.select();
          favourites.toggle(page.id);
        } else if (key === 'rename')
          later(() =>
            setAsk({
            title: own ? 'Rename page' : 'Rename task',
            placeholder: 'Title',
            initial: page.title,
            confirm: 'Rename',
            onSubmit: (title) => rename.mutate({ target: { kind: page.kind, id: page.id }, title }, { onSuccess: () => haptics.success(), onError: failed("Couldn't rename it") }),
            }),
          );
        else if (key === 'inside') later(() => newPage(page, { open: false }));
        else if (key === 'move') later(() => setMoving(page));
        else if (key === 'board') later(() => boardMenuFor(page));
        else if (key === 'delete') later(() => trashPage(page));
      },
    });
  }

  // Boards -------------------------------------------------------------------------------------

  /** A board's menu: the Ensemble board (`board` undefined) can only be a favourite. */
  function boardMenu(boardId: string, board?: Board) {
    const favourite = favourites.boards.includes(boardId);
    const title = board?.title ?? ENSEMBLE_BOARD_TITLE;
    setMenu({
      title,
      items: [
        { key: 'open', label: 'Open board', icon: 'board' },
        { key: 'favourite', label: favourite ? 'Remove from favourites' : 'Add to favourites', icon: favourite ? 'starFill' : 'star' },
        ...(board
          ? [
              { key: 'rename', label: 'Rename', icon: 'rename' as const },
              { key: 'delete', label: 'Delete board', destructive: true },
            ]
          : []),
      ],
      onSelect: (key) => {
        if (key === 'open') router.push(boardHref(boardId));
        else if (key === 'favourite') {
          haptics.select();
          favourites.toggleBoard(boardId);
        } else if (key === 'rename' && board)
          later(() =>
            setAsk({
              title: 'Rename board',
              placeholder: 'Board name',
              initial: board.title,
              confirm: 'Rename',
              onSubmit: (name) => renameBoard.mutate({ board, title: name }, { onSuccess: () => haptics.success(), onError: failed("Couldn't rename the board") }),
            }),
          );
        else if (key === 'delete' && board)
          later(() => confirmDelete('Delete this board?', `“${board.title}” is deleted for good. The pages on it stay in Pages.`, 'Delete', () =>
            deleteBoard.mutate(board.id, {
              onSuccess: () => {
                haptics.success();
                favourites.forget(board.id);
                onDeleted?.(board.id);
                showPagesSnackbar('Board deleted. Its pages are still in Pages.');
              },
              onError: failed("Couldn't delete the board"),
            }),
          ));
      },
    });
  }

  // Projects -----------------------------------------------------------------------------------

  function renameProject(project: { id: string; name: string }) {
    setAsk({
      title: 'Rename project',
      placeholder: 'Project name',
      initial: project.name,
      confirm: 'Rename',
      onSubmit: (name) => updateProject.mutate({ id: project.id, change: { name } }, { onSuccess: () => haptics.success(), onError: failed("Couldn't rename the project") }),
    });
  }

  function setProjectDone(project: { id: string; status: 'active' | 'done' }) {
    const status = project.status === 'active' ? 'done' : 'active';
    updateProject.mutate(
      { id: project.id, change: { status } },
      {
        onSuccess: () => {
          haptics.success();
          showPagesSnackbar(status === 'done' ? 'Project marked done.' : 'Project reopened.');
        },
        onError: failed("Couldn't change the project"),
      },
    );
  }

  function trashProject(project: { id: string; name: string }) {
    confirmDelete('Delete this project?', `“${project.name}” goes to Trash. Its tasks stay on the board. You can undo this.`, 'Delete', () =>
      deleteProject.mutate(project.id, {
        onSuccess: ({ undoEntryId }) => {
          haptics.success();
          favourites.forget(project.id);
          onDeleted?.(project.id);
          showPagesSnackbar('Project moved to Trash.', undo(undoEntryId));
        },
        onError: failed("Couldn't delete the project"),
      }),
    );
  }

  function projectMenu(project: Pick<ProjectSummary, 'id' | 'name' | 'status'>, { open = true }: { open?: boolean } = {}) {
    const favourite = favourites.projects.includes(project.id);
    setMenu({
      title: project.name,
      items: [
        ...(open ? [{ key: 'open', label: 'Open project', icon: 'project' as const }] : []),
        { key: 'favourite', label: favourite ? 'Remove from favourites' : 'Add to favourites', icon: favourite ? 'starFill' : 'star' },
        { key: 'rename', label: 'Rename', icon: 'rename' },
        { key: 'status', label: project.status === 'active' ? 'Mark done' : 'Reopen', icon: project.status === 'active' ? 'check' : 'sync' },
        { key: 'delete', label: 'Delete project', destructive: true },
      ],
      onSelect: (key) => {
        if (key === 'open') router.push(projectHref(project.id));
        else if (key === 'favourite') {
          haptics.select();
          favourites.toggleProject(project.id);
        } else if (key === 'rename') later(() => renameProject(project));
        else if (key === 'status') setProjectDone(project);
        else if (key === 'delete') later(() => trashProject(project));
      },
    });
  }

  const element = (
    <>
      <MenuSheet visible={menu !== null} title={menu?.title} items={menu?.items ?? []} onClose={() => setMenu(null)} onSelect={(key) => menu?.onSelect(key)} />
      <TitleSheet request={ask} onClose={() => setAsk(null)} />
      <MoveSheet
        page={moving}
        pages={pages}
        onClose={() => setMoving(null)}
        onMove={(parent) => {
          const page = moving;
          if (!page) return;
          move.mutate(
            { pageId: page.id, parentId: parent?.id ?? null },
            {
              onSuccess: () => {
                haptics.success();
                showPagesSnackbar(parent ? `Moved into “${parent.title || 'Untitled'}”.` : 'Moved to the top level.');
              },
              onError: failed("Couldn't move the page"),
            },
          );
        }}
      />
    </>
  );

  return { element, ask: setAsk, newMenu, newPage, newBoard, newProject, pageMenu, boardMenu, projectMenu, trashPage, renameProject, trashProject, setProjectDone, busy: createPage.isPending };
}
