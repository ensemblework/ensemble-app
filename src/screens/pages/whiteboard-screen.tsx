import { useQueryClient } from '@tanstack/react-query';
import { router, Stack, useFocusEffect, usePreventRemove } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import type { DOMProps } from 'expo/dom';
import { memo, startTransition, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, ActivityIndicator, AppState, Linking, Platform, Pressable, View } from 'react-native';

import { ApiError } from '@/api/client';
import { config } from '@/api/config';
import type { Refusal, StoredElement } from '@/api/hub/drawing';
import { SAVE_LABELS, type SaveStatus } from '@/api/hub/drawing-sync';
import { useShell } from '@/api/hub/shell';
import { watchDrawings } from '@/api/hub/drawing-notices';
import { BoardLive, liveApi, type DrawnPart, type LivePointer } from '@/api/hub/whiteboard-live';
import { BoardWatch, fullBoardLine, othersDrawingLine, postWatch } from '@/api/hub/whiteboard-watch';
import { PRESENCE_CLIENT } from '@/api/presence';
import { fetchWhiteboardPicture, refreshWhiteboards, saveWhiteboardPicture, saveWhiteboardThumbnail, useUpdateWhiteboard, useWhiteboard, whiteboardTitle, type Whiteboard } from '@/api/hub/whiteboards';
import { AppText } from '@/components/app-text';
import { ChoiceRow, ChoiceSheet } from '@/components/choice-sheet';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { headerRightButtons } from '@/components/header-buttons';
import { useHeaderOverlap } from '@/components/header-overlap';
import { useHeaderTitleWidth } from '@/components/header-title-width';
import { Icon } from '@/components/icon';
import { SegmentedControl } from '@/components/segmented-control';
import { openInTab, usePaneWidth } from '@/components/split-view';
import { ensembleHosts } from '@/components/markdown-model';
import { openRecord } from '@/components/record-card';
import { useAboveTabBar } from '@/components/tab-bar-inset';
import { thumbnailWait } from '@/dom/whiteboard/canvas-merge';
import type { LiveUpdate } from '@/dom/whiteboard/live-ink';
import WhiteboardCanvas, { type PhoneTool, type WhiteboardCanvasHandle } from '@/dom/whiteboard/whiteboard-canvas';
import { noteDevicePen, useDeviceDrawingTools } from '@/stores/drawing-tools';
import { colors, radius, space } from '@/theme';
import { DRAWING_BACKGROUND_LABELS, type DrawingBackground } from '@/vendor/shared/drawing-backgrounds';
import { goBackOr } from '@/utils/go-back';
import { haptics } from '@/utils/haptics';

import { BackgroundSheet } from './background-picker';
import { boardLinkTarget } from './board-links';
import { whiteboardHref } from './links';
import { PagesSnackbar, showPagesSnackbar } from './pages-snackbar';
import { useStructureActions } from './structure-actions';
import { useLivePush } from './live-push';
import { drawingScope, useWhiteboardSync, whenSaved } from './use-whiteboard-sync';
import { useWhiteboardPen } from './whiteboard-pen';
import { pickPicture, preparePicture, type PictureSource } from './whiteboard-picture';

/** Narrower than this, the board is a phone's: look and draw with a finger, Excalidraw's own tools hidden. */
export const PHONE_BOARD_WIDTH = 600;
/** After this long without the canvas, offer to start it again. */
const SLOW_MS = 12_000;
const PHONE_TOOLS = ['Look', 'Draw', 'Erase'] as const;
const TOOL_OF: readonly PhoneTool[] = ['look', 'draw', 'erase'];
/** The web's two erasers: Object (Excalidraw's own, whole strokes and shapes) and Pixel (only where it passes). */
const ERASER_KINDS = ['Object', 'Pixel'];

const Canvas = memo(WhiteboardCanvas);

const DOM: DOMProps = {
  scrollEnabled: false,
  bounces: false,
  contentInsetAdjustmentBehavior: 'never',
  automaticallyAdjustsScrollIndicatorInsets: false,
  hideKeyboardAccessoryView: true,
  style: { flex: 1, backgroundColor: colors.bg },
};

/** Mounts its children one task after the screen (see page-editor-host.tsx: the web view must exist first). */
function useMountedLater(): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => startTransition(() => setShown(true)), 0);
    return () => clearTimeout(timer);
  }, []);
  return shown;
}

function SaveState({ status }: { status: SaveStatus }) {
  const trouble = status === 'failed' || status === 'off' || status === 'device';
  return (
    <View accessibilityRole="text" accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      {trouble ? <Icon name="failed" size={11} color={status === 'device' ? colors.mu : colors.red} /> : null}
      <AppText variant="time" numberOfLines={1} style={{ color: trouble && status !== 'device' ? colors.red : colors.mu2 }}>
        {SAVE_LABELS[status]}
      </AppText>
    </View>
  );
}

/** The header's title: the board's name, and under it whether what was drawn is saved. */
function HeaderTitle({ title, status, drawing, onPress, rightButtons }: { title: string; status: SaveStatus | null; drawing: string | null; onPress?: () => void; rightButtons: number }) {
  const maxWidth = useHeaderTitleWidth(rightButtons, 260);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens the whiteboard's menu"
      // Who else is drawing, for VoiceOver: the cursors over the board are not read out.
      accessibilityValue={drawing ? { text: drawing } : undefined}
      onPress={onPress}
      style={{ alignItems: 'center', maxWidth }}>
      <AppText variant="headline" numberOfLines={1}>
        {title}
      </AppText>
      {status ? <SaveState status={status} /> : null}
    </Pressable>
  );
}

/**
 * A whiteboard (the web's /whiteboard/:id): Excalidraw in a DOM component (src/dom/whiteboard), the board's
 * ink kept by its `DrawingSync` on the phone (outbox, sending, `drawing.changed` catch-up). On an iPad (a pane
 * 600 pt wide or more) it is the whole editor, Apple Pencil included; on a phone it is the board to look at,
 * with Draw and Erase for a finger, until a pen (a Galaxy's S Pen) is used on this device: then the whole editor. Pictures already on a board show; placing new ones stays on the web.
 */
export function WhiteboardScreen({ whiteboardId }: { whiteboardId: string }) {
  const client = useQueryClient();
  const meta = useWhiteboard(whiteboardId);
  const board = meta.data;
  const shell = useShell();
  const accountId = shell.data?.user.id;
  const scope = config.useMocks ? 'mock' : accountId ? drawingScope(config.apiUrl, accountId) : null;
  const update = useUpdateWhiteboard();
  // The mutation object is new on every render: kept in a ref, so the canvas's callbacks stay the same and its memo holds.
  const updateRef = useRef(update.mutate);
  useLayoutEffect(() => {
    updateRef.current = update.mutate;
  });
  const actions = useStructureActions({
    onLeaving: (id) => {
      if (id === whiteboardId) goBackOr('/pages');
    },
  });
  const headerHeight = useHeaderOverlap();
  const bottom = useAboveTabBar(space.md);
  const penUsed = useWhiteboardPen((state) => state.used);
  // A phone with a pen (a Galaxy's S Pen) gets the whole editor, as an iPad does: Pencil only and the eraser's circle
  // there too. A pen seen anywhere on this device counts.
  const devicePen = useDeviceDrawingTools((device) => device.penSeen);
  const phone = usePaneWidth() < PHONE_BOARD_WIDTH && !penUsed && !devicePen;
  const setPenUsed = useWhiteboardPen((state) => state.setUsed);
  const [tool, setTool] = useState<PhoneTool>('look');
  // The eraser this device uses on whiteboards (the web's Object and Pixel), remembered here.
  const boardEraser = useDeviceDrawingTools((device) => device.boardEraser);
  const setBoardEraser = useDeviceDrawingTools((device) => device.setBoardEraser);
  const onEraser = useCallback((kind: 'object' | 'pixel') => setBoardEraser(kind), [setBoardEraser]);

  const canvas = useRef<WhiteboardCanvasHandle | null>(null);
  const lastInput = useRef<'pen' | 'pointer' | undefined>(undefined);

  const archived = Boolean(board?.archivedAt);
  // Up to five people draw on a board at once: this screen holds a place while it is in front (whiteboard-watch.ts).
  // It asks to edit from the first watch, before the board is read (a board opened from a link is in no list yet).
  const wantsEdit = !archived;
  const [watcher] = useState(() => new BoardWatch({ boardId: whiteboardId, post: postWatch(whiteboardId), wantsEdit }));
  const watch = useSyncExternalStore(watcher.subscribe, watcher.getState, watcher.getState);
  useEffect(() => watcher.setWantsEdit(wantsEdit), [wantsEdit, watcher]);
  // Other people's pointers and strokes in progress, and this person's going out while another screen is on the
  // board (whiteboard-live.ts). They run with the watch: only while the screen is in front.
  const [live] = useState(() => new BoardLive({ boardId: whiteboardId, client: PRESENCE_CLIENT, api: liveApi(whiteboardId), watch: watcher }));
  useEffect(() => live.setMe(accountId ?? null), [accountId, live]);
  const liveSignedOut = useSyncExternalStore(live.subscribe, () => live.getState().signedOut, () => false);

  const onRefused = useCallback((refusals: Refusal[]) => {
    canvas.current?.remove(refusals.map((refusal) => refusal.id));
    const reason = refusals[0]?.reason ?? '';
    haptics.error();
    showPagesSnackbar(refusals.length === 1 ? `A change couldn't be saved. ${reason}`.trim() : `${refusals.length} changes couldn't be saved. ${reason}`.trim());
  }, []);
  const { sync, snapshot } = useWhiteboardSync(whiteboardId, scope, {
    // A finished element takes the place of its stroke in progress over the canvas.
    onRemote: (elements) => {
      canvas.current?.applyRemote(elements);
      live.arrived(elements);
    },
    onReset: (elements) => {
      canvas.current?.reset(elements);
      live.arrived(elements);
    },
    onRefused,
    lastInput: () => lastInput.current,
  });

  // Someone joined or left the board (`whiteboard.live` on the hub stream): who may draw is asked at once. The board's
  // own frames (who is on it, pointers, strokes in progress) go to the live state.
  useEffect(
    () => watchDrawings({ notice: () => undefined, resume: () => undefined, live: (id) => id === whiteboardId && watcher.renew(), frame: (event, data) => live.frame(event, data) }),
    [live, watcher, whiteboardId],
  );
  const full = watch.joined && !watch.editing && wantsEdit;
  const readOnly = archived || snapshot.stopped || snapshot.status === 'off' || full;
  // This person's pointer and stroke go out only while another screen is on the board to see them.
  const shareLive = !readOnly && watch.editing && watch.screens > 1 && !liveSignedOut;
  const onPointer = useCallback((pointer: LivePointer) => live.pointer(pointer), [live]);
  const onDrawing = useCallback((part: DrawnPart | null) => live.drawing(part), [live]);
  // VoiceOver hears when every place is taken, and when one frees (the notice over the board is not read out on iOS).
  const wasFull = useRef(false);
  useEffect(() => {
    if (full === wasFull.current) return;
    wasFull.current = full;
    AccessibilityInfo.announceForAccessibility(full ? fullBoardLine(watch) : 'A place is free. You can draw on this whiteboard now.');
  }, [full, watch]);
  // A place was given (someone left): what waited in the outbox goes now.
  const wasEditing = useRef(false);
  useEffect(() => {
    if (watch.editing && !wasEditing.current) sync?.resume();
    wasEditing.current = watch.editing;
  }, [watch.editing, sync]);
  // A save refused for want of a place (the server restarted, the watch lapsed): ask for one again (at most every 5 s).
  useEffect(() => {
    if (snapshot.status === 'device' && wantsEdit) watcher.askAgain();
  }, [snapshot.status, snapshot.reason, wantsEdit, watcher]);

  // The scene the canvas starts from: the sync's elements once it has read the board.
  const [scene, setScene] = useState<{ key: string; elements: StoredElement[] } | null>(null);
  // Deleted elements are left out: nothing shows them, and the first scene is sent whole into the web view.
  if (snapshot.loaded && !scene) setScene({ key: whiteboardId, elements: snapshot.elements.filter((element) => !element.isDeleted) });

  // The canvas's web view: `mount` goes up for "Try again"; `readyKeys` holds the scenes it has shown.
  const shown = useMountedLater();
  const [mount, setMount] = useState(0);
  const [ready, setReady] = useState(false);
  const readyKeys = useRef(new Set<string>());
  const [sent, setSent] = useState(false);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (ready || !scene) return;
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, [ready, scene, mount]);

  const latest = useRef({ sync, scene, board, readOnly });
  useLayoutEffect(() => {
    latest.current = { sync, scene, board, readOnly };
  });

  // Other people on the board, drawn over the canvas once it is ready (its handle exists only then): only what
  // changed goes over. A web view reloaded by iOS starts empty, so `liveEpoch` sends it all again.
  const [liveEpoch, setLiveEpoch] = useState(0);
  const sendLive = useCallback((update: LiveUpdate) => {
    const handle = canvas.current;
    if (typeof handle?.live !== 'function') return false;
    handle.live(update);
    return true;
  }, []);
  useLivePush({ ready, epoch: liveEpoch, live, watch: watcher, me: accountId ?? null, send: sendLive });

  const onReady = useCallback((key: string) => {
    const { sync: current, scene: start } = latest.current;
    setReady(true);
    setSlow(false);
    setSent(true);
    const elements = current?.getSnapshot().elements ?? [];
    if (readyKeys.current.has(key)) {
      // The web view was reloaded (iOS ended its process): it shows nothing until it gets the whole board.
      canvas.current?.reset([...elements]);
      setLiveEpoch((epoch) => epoch + 1);
      return;
    }
    readyKeys.current.add(key);
    // What arrived while the canvas started: every element whose version differs from the scene it was given
    // (a deletion of an element it never had is left out).
    const given = new Map((start?.elements ?? []).map((element) => [element.id, element.version]));
    const since = elements.filter((element) => (given.has(element.id) ? given.get(element.id) !== element.version : !element.isDeleted));
    if (since.length) canvas.current?.applyRemote(since);
  }, []);

  const onSettle = useCallback((elements: StoredElement[], input: 'pen' | 'pointer') => {
    const { sync: current, readOnly: viewOnly } = latest.current;
    lastInput.current = input;
    if (!viewOnly) current?.update(elements);
  }, []);

  // The background is shared: a pick here is saved for everyone.
  const backgroundTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onBackground = useCallback(
    (color: string) => {
      if (backgroundTimer.current) clearTimeout(backgroundTimer.current);
      backgroundTimer.current = setTimeout(() => {
        updateRef.current({ id: whiteboardId, change: { background: color } }, { onError: (error) => showPagesSnackbar(error instanceof ApiError ? error.message : "Couldn't change the background.") });
      }, 400);
    },
    [whiteboardId],
  );
  useEffect(
    () => () => {
      if (backgroundTimer.current) clearTimeout(backgroundTimer.current);
    },
    [],
  );

  const onPen = useCallback(() => {
    setPenUsed();
    noteDevicePen(true);
  }, [setPenUsed]);
  // Pencil only, this device's (the pen bar's switch on pages; Excalidraw's own pen mode switch here sets it too).
  const pencilOnly = useDeviceDrawingTools((device) => device.pencilOnly);
  const setPencilOnly = useDeviceDrawingTools((device) => device.setPencilOnly);
  const onPictureRefused = useCallback(() => {
    haptics.warning();
    showPagesSnackbar("A pasted picture isn't added here. Use Add picture at the top.");
  }, []);

  // Add picture: Photos or the camera; the picture is stored on the board first, then placed in the middle of the view.
  const [pictureSheet, setPictureSheet] = useState(false);
  const [adding, setAdding] = useState(false);
  const addPicture = useCallback(
    async (source: PictureSource) => {
      setPictureSheet(false);
      let picked;
      try {
        picked = await pickPicture(source);
      } catch (error) {
        showPagesSnackbar(error instanceof Error ? error.message : "Couldn't open the camera.");
        return;
      }
      if (!picked) return;
      setAdding(true);
      try {
        const picture = await preparePicture(picked);
        await saveWhiteboardPicture(whiteboardId, picture.fileId, picture.base64);
        canvas.current?.placePicture({ fileId: picture.fileId, dataURL: `data:${picture.mimeType};base64,${picture.base64}`, mimeType: picture.mimeType, width: picture.width, height: picture.height });
        haptics.success();
        AccessibilityInfo.announceForAccessibility('Picture added.');
      } catch (error) {
        haptics.error();
        // A request that never reached the server (offline) fails as a TypeError: say what to do, not the browser's words.
        const reason = error instanceof ApiError ? error.message : error instanceof TypeError ? 'Check the connection and try again.' : error instanceof Error ? error.message : '';
        showPagesSnackbar(`That picture couldn't be added. ${reason}`.trim());
      } finally {
        setAdding(false);
      }
    },
    [whiteboardId],
  );
  // The web preview has no camera: Add picture opens the library straight away.
  const openPictures = useCallback(() => {
    haptics.tap();
    if (Platform.OS === 'web') void addPicture('library');
    else setPictureSheet(true);
  }, [addPicture]);
  const loadPicture = useCallback((fileId: string) => fetchWhiteboardPicture(whiteboardId, fileId), [whiteboardId]);

  // The list picture: made once the board is saved, at most every 30 seconds; the board's first at once.
  const made = useRef<{ seq: number | null; at: number | null }>({ seq: null, at: null });
  const onThumbnail = useCallback(
    (seq: number, data: string | null) => {
      if (!data) return;
      void saveWhiteboardThumbnail(whiteboardId, seq, data)
        .then(() => refreshWhiteboards(client))
        .catch(() => undefined);
    },
    [client, whiteboardId],
  );
  useEffect(() => {
    if (!board || readOnly || !ready) return;
    const wait = thumbnailWait({
      seq: snapshot.seq,
      saved: snapshot.status === 'saved',
      thumbnailSeq: board.thumbnailSeq,
      madeSeq: made.current.seq,
      madeAt: made.current.at,
      now: Date.now(),
      empty: snapshot.elements.every((element) => element.isDeleted),
    });
    if (wait === null) return;
    const seq = snapshot.seq;
    const timer = setTimeout(() => {
      const current = latest.current.sync?.getSnapshot();
      if (!current || current.seq !== seq || current.status !== 'saved') return;
      made.current = { seq, at: Date.now() };
      canvas.current?.thumbnail(seq);
    }, wait);
    return () => clearTimeout(timer);
  }, [board, readOnly, ready, snapshot.seq, snapshot.status, snapshot.elements]);

  // `settleNow`: the canvas hands over its last change (a nudge, a colour, a step undone in the idle wait) and
  // says so; the answer comes after any `onSettle`, so the change is in the sync, and its outbox, by then.
  const acks = useRef(new Map<number, () => void>());
  const nextAck = useRef(0);
  const onSettled = useCallback((ack: number) => acks.current.get(ack)?.(), []);
  const settleNow = useCallback(
    (ms = 1_500) =>
      new Promise<void>((resolve) => {
        const handle = canvas.current;
        if (!handle) return resolve();
        nextAck.current += 1;
        const ack = nextAck.current;
        const done = () => {
          clearTimeout(timer);
          acks.current.delete(ack);
          resolve();
        };
        const timer = setTimeout(done, ms);
        acks.current.set(ack, done);
        handle.settle(ack);
      }),
    [],
  );

  // Leaving the board (back, another board beside the list): its last change is in the outbox first, then sent,
  // then the navigation goes on. Not in the web preview, where holding a screen also holds the browser's page.
  const [leave, setLeave] = useState<(() => void) | null>(null);
  usePreventRemove(Platform.OS !== 'web' && ready && leave === null, ({ repeat }) => {
    void settleNow()
      .then(() => latest.current.sync?.flush())
      .catch(() => undefined)
      .finally(() => setLeave(() => repeat));
  });
  useEffect(() => leave?.(), [leave]);
  // The board is on the board's place only while the screen is in front: focused, and the app not in the background.
  // Going away (another tab, a record opened from a link, the app to the background), its last change goes to the
  // outbox and is sent first, then the place is given back (a write after the leave would be refused).
  const focused = useRef(false);
  const away = useCallback(() => {
    live.stop();
    void settleNow()
      .then(() => latest.current.sync?.flush())
      .catch(() => undefined)
      .finally(() => watcher.stop());
  }, [live, settleNow, watcher]);
  const open = useCallback(() => {
    watcher.start();
    live.start();
  }, [live, watcher]);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      if (AppState.currentState !== 'background') open();
      return () => {
        focused.current = false;
        away();
      };
    }, [away, open]),
  );
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') away();
      else if (state === 'active' && focused.current) open();
    });
    return () => {
      subscription.remove();
      live.stop();
      watcher.stop();
    };
  }, [away, live, open, watcher]);
  // A screen torn down some other way (a tab reset): best effort.
  useLayoutEffect(() => () => canvas.current?.settle(), []);

  /** Archive from the board: the last marks are saved first (a send after archiving would be refused). */
  const archiveHere = useCallback(async () => {
    const { sync: current, board: shownBoard } = latest.current;
    if (!shownBoard) return;
    await settleNow();
    if (current) {
      await current.flush();
      if (!(await whenSaved(current))) {
        haptics.error();
        showPagesSnackbar("Some changes aren't saved yet, so the whiteboard wasn't archived. Try again in a moment.");
        return;
      }
    }
    actions.archiveWhiteboard(shownBoard);
  }, [actions, settleNow]);

  /**
   * A link on the board: an Ensemble record opens in the app where it can (a page, a task, a file, a whiteboard)
   * or in Ensemble on the web; anything else in the browser. The canvas never navigates itself.
   */
  const onOpenLink = useCallback((url: string) => {
    const target = boardLinkTarget(url, ensembleHosts(config.webUrl, config.apiUrl));
    if (!target) return;
    if (target.kind === 'whiteboard') {
      const href = whiteboardHref(target.id);
      openInTab(href, () => router.push(href));
    } else if (target.kind === 'record') openRecord(target.record);
    else if (target.kind === 'web') void WebBrowser.openBrowserAsync(`${config.webUrl}${target.path}`).catch(() => undefined);
    else if (target.kind === 'mail') void Linking.openURL(target.url).catch(() => undefined);
    else void WebBrowser.openBrowserAsync(target.url).catch(() => undefined);
  }, []);

  const [paperSheet, setPaperSheet] = useState(false);
  const openMenu = useCallback(() => {
    if (!board) return;
    haptics.tap();
    // While every place is taken, archiving is the drawers' (it would end their drawing): no Archive here.
    actions.whiteboardMenu(board, {
      here: true,
      canArchive: !full,
      onArchive: () => void archiveHere(),
      background: readOnly || !sync ? undefined : { label: DRAWING_BACKGROUND_LABELS[snapshot.background], onOpen: () => setPaperSheet(true) },
    });
  }, [actions, archiveHere, board, full, readOnly, sync, snapshot.background]);
  // The Background picker: set for everyone at once (`PATCH`), put back and said when refused.
  const pickBackground = useCallback(
    (kind: DrawingBackground) => {
      sync?.setBackground(kind).catch((error: unknown) => {
        haptics.error();
        showPagesSnackbar(`Couldn't change the background.${error instanceof Error && error.message ? ` ${error.message}` : ''}`);
      });
    },
    [sync],
  );

  const retry = useCallback(() => {
    haptics.tap();
    canvas.current = null;
    readyKeys.current.clear();
    setReady(false);
    setSent(false);
    setSlow(false);
    setMount((value) => value + 1);
  }, []);

  const title = board ? whiteboardTitle(board) : '';
  const canAddPicture = Boolean(board) && !readOnly && ready;
  const header = (
    <Stack.Screen
      options={{
        title,
        headerTitle: () => <HeaderTitle title={title} status={snapshot.loaded ? snapshot.status : null} drawing={othersDrawingLine(watch.people, accountId ?? null)} onPress={board ? openMenu : undefined} rightButtons={board ? (canAddPicture ? 2 : 1) : 0} />,
        ...headerRightButtons(board
          ? () => (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {canAddPicture ? <GlassButton icon="photo" label={adding ? 'Adding the picture' : 'Add picture'} disabled={adding} onPress={openPictures} /> : null}
                <GlassButton icon="more" label="Whiteboard menu" onPress={openMenu} />
              </View>
            )
          : undefined),
      }}
    />
  );

  // The board's ink could not be read (offline, a server error, drawing turned off): say why, with Try again. The
  // sync keeps retrying on its own meanwhile.
  const loadFailed = !scene && !snapshot.loaded && Boolean(snapshot.reason);
  const shellFailed = !config.useMocks && !scope && shell.isError;
  if (board && (loadFailed || shellFailed)) {
    const off = snapshot.status === 'off';
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: headerHeight, justifyContent: 'center' }}>
        {header}
        <ErrorState
          title={off ? 'Whiteboards are off in this space' : "Couldn't open this whiteboard"}
          body={off ? 'Drawing is a preview in Ensemble. It can be turned on for this space on the web.' : (snapshot.reason ?? 'Check the connection and try again.')}
          onRetry={off ? undefined : () => void (shellFailed ? shell.refetch() : sync?.load())}
        />
      </View>
    );
  }

  if (meta.isError && !board) {
    const off = meta.error instanceof ApiError && meta.error.status === 404 && meta.error.message === 'Not part of this template.';
    const gone = !off && meta.error instanceof ApiError && meta.error.status === 404;
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: headerHeight, justifyContent: 'center' }}>
        <Stack.Screen options={{ title: 'Whiteboard' }} />
        <ErrorState
          title={off ? 'Whiteboards are off in this space' : gone ? 'Whiteboard not available' : "Couldn't open this whiteboard"}
          body={off ? 'Drawing is a preview in Ensemble. It can be turned on for this space on the web.' : gone ? 'It may have been removed, or it is in another space.' : undefined}
          onRetry={off || gone ? undefined : () => void meta.refetch()}
        />
      </View>
    );
  }

  const showTools = phone && !readOnly && ready;
  const empty = snapshot.loaded && snapshot.elements.every((element) => element.isDeleted);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {header}
      <View style={{ flex: 1, marginTop: headerHeight }}>
        {archived || snapshot.status === 'off' || snapshot.status === 'failed' || full ? (
          <Notice board={board} status={snapshot.status} reason={snapshot.reason} archived={archived} full={full ? fullBoardLine(watch) : null} onRestore={() => actions.restoreWhiteboard({ id: whiteboardId })} />
        ) : null}
        <View style={{ flex: 1 }}>
          {shown && scene && board ? (
            <Canvas
              key={mount}
              ref={canvas}
              sceneKey={scene.key}
              elements={sent ? undefined : scene.elements}
              background={board.background}
              readOnly={readOnly}
              phone={phone}
              tool={readOnly ? 'look' : tool}
              penFirst={penUsed && !phone}
              paper={snapshot.background}
              eraser={boardEraser}
              onEraser={onEraser}
              pencilOnly={pencilOnly}
              onPencilOnly={setPencilOnly}
              onReady={onReady}
              onSettle={onSettle}
              onBackground={onBackground}
              onPen={onPen}
              onPictureRefused={onPictureRefused}
              onThumbnail={onThumbnail}
              loadPicture={loadPicture}
              onSettled={onSettled}
              onOpenLink={onOpenLink}
              shareLive={shareLive}
              onPointer={onPointer}
              onDrawing={onDrawing}
              dom={DOM}
            />
          ) : null}
          {ready && phone && empty ? (
            <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xxl }}>
              <AppText variant="callout" style={{ color: colors.mu, textAlign: 'center' }}>
                {readOnly ? 'Nothing on this whiteboard.' : 'Nothing here yet. Choose Draw and write with a finger.'}
              </AppText>
            </View>
          ) : null}
          {ready ? null : <Starting slow={slow} onRetry={retry} />}
        </View>
      </View>
      {showTools ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom, alignItems: 'center', gap: space.sm }}>
          {/* Erase on a phone: which eraser, as the web's chooser beside Excalidraw's eraser (remembered on this device). */}
          {tool === 'erase' ? (
            <View accessibilityLabel="Eraser" style={{ width: 200, padding: 4, borderRadius: radius.xl, borderCurve: 'continuous', backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.line }}>
              <SegmentedControl values={ERASER_KINDS} selectedIndex={boardEraser === 'pixel' ? 1 : 0} onChange={(index) => setBoardEraser(index === 1 ? 'pixel' : 'object')} />
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: 4, borderRadius: radius.xl, borderCurve: 'continuous', backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.line }}>
            {/* Excalidraw takes no undo while it only shows the board (Look): the buttons wait for Draw or Erase. */}
            <GlassButton icon="undo" label="Undo" disabled={tool === 'look'} onPress={() => canvas.current?.undo()} />
            <View style={{ width: 210 }}>
              <SegmentedControl
                values={PHONE_TOOLS}
                selectedIndex={TOOL_OF.indexOf(tool)}
                onChange={(index) => setTool(TOOL_OF[index] ?? 'look')}
              />
            </View>
            <GlassButton icon="redo" label="Redo" disabled={tool === 'look'} onPress={() => canvas.current?.redo()} />
          </View>
        </View>
      ) : null}
      <PagesSnackbar />
      {actions.element}
      <BackgroundSheet visible={paperSheet} value={snapshot.background} onPick={pickBackground} onClose={() => setPaperSheet(false)} />
      <ChoiceSheet visible={pictureSheet} title="Add picture" subtitle="It goes in the middle of what you see." onClose={() => setPictureSheet(false)}>
        <ChoiceRow first title="Photos" leading={<Icon name="photo" size={20} color={colors.tx2} />} onPress={() => void addPicture('library')} />
        <ChoiceRow title="Take photo" leading={<Icon name="camera" size={20} color={colors.tx2} />} onPress={() => void addPicture('camera')} />
      </ChoiceSheet>
    </View>
  );
}

/** Why the board can only be looked at, or why saving stopped. */
function Notice({ board, status, reason, archived, full, onRestore }: { board: Whiteboard | undefined; status: SaveStatus; reason: string | null; archived: boolean; full: string | null; onRestore: () => void }) {
  const text = archived
    ? 'This whiteboard is archived. It can be read but not changed.'
    : full
      ? full
    : status === 'off'
      ? 'Drawing is turned off in this space. Your changes stay on this device.'
      : `Your changes couldn't be saved.${reason ? ` ${reason}` : ''} They stay on this device.`;
  return (
    <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, marginHorizontal: space.screen, marginBottom: space.sm, paddingVertical: space.sm, paddingHorizontal: space.md, borderRadius: radius.sm, borderCurve: 'continuous', backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.line }}>
      <AppText variant="callout" style={{ flex: 1, color: colors.tx2 }}>
        {text}
      </AppText>
      {archived && board ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            haptics.tap();
            onRestore();
          }}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: space.md, borderRadius: radius.sm, backgroundColor: pressed ? colors.s3 : colors.s2 })}>
          <Icon name="unarchive" size={15} color={colors.tx} />
          <AppText variant="callout" style={{ color: colors.tx, fontWeight: '600' }}>
            Restore
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Over the canvas while its web view starts; "Try again" if it never does. */
function Starting({ slow, onRetry }: { slow: boolean; onRetry: () => void }) {
  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: space.md, backgroundColor: colors.bg }}>
      {slow ? (
        <>
          <AppText variant="callout" style={{ color: colors.mu }}>
            The whiteboard is taking a while to open.
          </AppText>
          <Pressable accessibilityRole="button" onPress={onRetry} style={({ pressed }) => ({ paddingVertical: space.sm, paddingHorizontal: space.lg, borderRadius: radius.sm, backgroundColor: pressed ? colors.s3 : colors.s2 })}>
            <AppText variant="callout" style={{ color: colors.tx, fontWeight: '600' }}>
              Try again
            </AppText>
          </Pressable>
        </>
      ) : (
        <ActivityIndicator color={colors.mu} accessibilityLabel="Opening the whiteboard" />
      )}
    </View>
  );
}
