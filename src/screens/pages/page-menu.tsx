import { useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useRef, useState } from 'react';
import { Alert } from 'react-native';

import { useBoards } from '@/api/hub/boards';
import { pageKeys, pageWebUrl, usePageDirectory, type PageOrTaskTarget } from '@/api/hub/pages';
import { useDuplicatePage, useMoveToBoard, type BoardPlace } from '@/api/hub/pages-actions';
import { undoDelete, useDeletePageOrTask } from '@/api/hub/pages-delete';
import { taskKeys, type Task } from '@/api/hub/pages-task';
import { ENSEMBLE_BOARD_ID } from '@/api/hub/pages-tree';
import { usePinToday } from '@/api/hub/today';
import { haptics } from '@/utils/haptics';

import { useFavourites } from './favourites';
import { pageHref } from './links';
import { MenuSheet, type MenuItem } from './menu-sheet';
import { showPagesSnackbar } from './pages-snackbar';

type Props = {
  target: PageOrTaskTarget;
  task?: Task;
  visible: boolean;
  onClose: () => void;
  /** Saves what is being typed first, so a copy has it; says why not when it cannot be saved now. */
  waitForSaved: () => Promise<string | null>;
  /** The page went to Trash: leave it. */
  onDeleted: () => void;
  /** The page's background and its picker (with the drawings module on and the page editable), as the web's page menu. */
  background?: { label: string; onOpen: () => void };
};

/**
 * The page's ••• menu, as the web's page and task menus (`pageMenu`, the task page's menu and
 * `PageBoardPicker` in hub-web) with what a phone needs: favourite (kept on this phone), Pin to
 * Today (tasks), Copy link, Duplicate (pages of their own), Move to board, Open on the web and
 * Delete (to Trash, with Undo). Version history, export and Convert to page stay on the web.
 */
export function PageMenu({ target, task, visible, onClose, waitForSaved, onDeleted, background }: Props) {
  const client = useQueryClient();
  const favourites = useFavourites();
  const pin = usePinToday();
  const duplicate = useDuplicatePage();
  const remove = useDeletePageOrTask();
  const deleting = useRef(false);
  const move = useMoveToBoard(target);
  // Mounted from the first Move to board on, so the menu can fade out and the boards stay loaded.
  const [moveSheet, setMoveSheet] = useState<'open' | 'closed' | null>(null);

  const isTask = target.kind === 'task';
  const noun = isTask ? 'task' : 'page';
  const favourite = favourites.ids.includes(target.id);
  const pinned = task?.todayFocus === 'keep';

  const items: MenuItem[] = [
    { key: 'favourite', label: favourite ? 'Remove from favourites' : 'Add to favourites', icon: 'star' },
    ...(isTask && task ? [{ key: 'today', label: pinned ? 'Unpin from Today' : 'Pin to Today', icon: 'pin' as const }] : []),
    { key: 'link', label: 'Copy link', icon: 'link' },
    ...(isTask ? [] : [{ key: 'duplicate', label: 'Duplicate', icon: 'duplicate' as const }]),
    { key: 'move', label: 'Move to board', icon: 'board' },
    ...(background ? [{ key: 'background', label: `Background: ${background.label}`, icon: 'inkBackground' as const }] : []),
    { key: 'web', label: 'Open on the web', icon: 'openExternal' },
    { key: 'delete', label: 'Delete', icon: 'trash', destructive: true },
  ];

  async function copyLink() {
    await Clipboard.setStringAsync(pageWebUrl(target));
    haptics.success();
    showPagesSnackbar('Link copied.');
  }

  async function makeCopy() {
    if (duplicate.isPending) return;
    const problem = await waitForSaved();
    if (problem) return Alert.alert("Couldn't duplicate it yet", problem);
    duplicate.mutate(target.id, {
      onSuccess: (copy) => {
        haptics.success();
        router.push(pageHref({ kind: 'page', id: copy.id }));
      },
      onError: (error) => {
        haptics.error();
        Alert.alert("Couldn't duplicate the page", error.message || 'Try again.');
      },
    });
  }

  /** To Trash, after the last edits have saved (Undo brings the page back as it was). */
  async function deleteIt() {
    if (deleting.current) return;
    deleting.current = true;
    // A save that can't finish now (offline, a conflict) doesn't stop the delete.
    await waitForSaved();
    try {
      // `mutateAsync`: the snackbar shows even if the screen has gone before the answer.
      const { undoEntryId } = await remove.mutateAsync(target);
      haptics.success();
      // Shown by the screen this one goes back to (the Pages screens draw the snackbar).
      showPagesSnackbar('Moved to Trash.', undoEntryId ? { label: 'Undo', run: () => void undo(undoEntryId) } : undefined);
      onDeleted();
    } catch (error) {
      deleting.current = false;
      haptics.error();
      Alert.alert(`Couldn't delete the ${noun}`, (error as Error).message || 'Try again.');
    }
  }

  async function undo(entryId: string) {
    try {
      await undoDelete(entryId);
      // The page answered 404 while it was in Trash: forget that, so opening it again loads it.
      void client.resetQueries({ queryKey: pageKeys.page(target) });
      if (isTask) void client.resetQueries({ queryKey: taskKeys.detail(target.id) });
      void client.invalidateQueries();
      haptics.success();
    } catch (error) {
      haptics.error();
      Alert.alert("Couldn't undo it", (error as Error).message || 'Restore it from Trash on the web.');
    }
  }

  function confirmDelete() {
    Alert.alert(
      isTask ? 'Delete this task?' : 'Delete this page?',
      isTask ? 'The task and its page move to Trash.' : 'The page and any pages inside it move to Trash.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => void deleteIt(),
        },
      ],
    );
  }

  return (
    <>
      <MenuSheet
        visible={visible}
        items={items}
        onClose={onClose}
        onSelect={(key) => {
          if (key === 'favourite') favourites.toggle(target.id);
          if (key === 'today')
            pin.mutate({ id: target.id, pinned: !pinned }, { onError: (error) => Alert.alert(pinned ? "Couldn't unpin it" : "Couldn't pin it", error.message || 'Try again.') });
          if (key === 'link') void copyLink();
          if (key === 'duplicate') void makeCopy();
          if (key === 'move') setMoveSheet('open');
          if (key === 'background') background?.onOpen();
          if (key === 'web') void WebBrowser.openBrowserAsync(pageWebUrl(target));
          if (key === 'delete') confirmDelete();
        }}
      />
      {moveSheet ? (
        <MoveToBoardSheet
          target={target}
          visible={moveSheet === 'open'}
          onClose={() => setMoveSheet('closed')}
          onPick={(place, boardTitle) =>
            move.mutate(place, {
              onSuccess: () => {
                haptics.success();
                showPagesSnackbar(boardTitle ? `Moved to ${boardTitle}.` : isTask ? 'Now only on the Ensemble board.' : 'Taken off its board.');
              },
              onError: (error) => {
                haptics.error();
                Alert.alert("Couldn't move it", error.message || 'Try again.');
              },
            })
          }
        />
      ) : null}
    </>
  );
}

/**
 * Move to board: every custom board's columns ("Reading · Up next"), and off the custom boards
 * (an independent page; a task stays on the Ensemble board). The current place has a tick.
 */
function MoveToBoardSheet({ target, visible, onClose, onPick }: { target: PageOrTaskTarget; visible: boolean; onClose: () => void; onPick: (place: BoardPlace, boardTitle: string | null) => void }) {
  const boards = useBoards();
  const directory = usePageDirectory();
  const isTask = target.kind === 'task';

  const listed = directory.data?.find((page) => page.id === target.id && page.kind === target.kind);
  const onCustomBoard = listed?.board && listed.board.id !== ENSEMBLE_BOARD_ID ? listed.board : null;
  const currentKey = onCustomBoard ? `${onCustomBoard.id}:${listed?.columnId ?? ''}` : listed ? 'none' : null;

  const places = new Map<string, { place: BoardPlace; label: string; boardTitle: string | null }>([
    ['none', { place: { boardId: null, columnId: null }, label: isTask ? 'Ensemble board only' : 'No board', boardTitle: null }],
  ]);
  for (const board of boards.data ?? []) {
    for (const column of board.columns) {
      places.set(`${board.id}:${column.id}`, { place: { boardId: board.id, columnId: column.id }, label: `${board.title} · ${column.name}`, boardTitle: board.title });
    }
  }
  const items: MenuItem[] = [...places].map(([key, { label }]) => ({ key, label, selected: key === currentKey }));
  const title = boards.isPending ? 'Loading the boards…' : boards.isError ? "Couldn't load the boards. Close and try again." : boards.data?.length ? 'Move to' : 'No boards yet. Make one on the web.';

  return (
    <MenuSheet
      visible={visible}
      title={title}
      items={items}
      onClose={onClose}
      onSelect={(key) => {
        const chosen = places.get(key);
        if (chosen && key !== currentKey) onPick(chosen.place, chosen.boardTitle);
      }}
    />
  );
}
