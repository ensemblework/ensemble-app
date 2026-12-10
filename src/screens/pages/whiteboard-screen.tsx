import { useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import type { DOMProps } from 'expo/dom';
import { memo, startTransition, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { ApiError } from '@/api/client';
import { config } from '@/api/config';
import type { Refusal, StoredElement } from '@/api/hub/drawing';
import { SAVE_LABELS, type SaveStatus } from '@/api/hub/drawing-sync';
import { fetchWhiteboardPicture, saveWhiteboardThumbnail, useUpdateWhiteboard, useWhiteboard, whiteboardKeys, whiteboardTitle, type Whiteboard } from '@/api/hub/whiteboards';
import { useAuth } from '@/auth/auth-store';
import { AppText } from '@/components/app-text';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { useHeaderOverlap } from '@/components/header-overlap';
import { Icon } from '@/components/icon';
import { SegmentedControl } from '@/components/segmented-control';
import { usePaneWidth } from '@/components/split-view';
import { useAboveTabBar } from '@/components/tab-bar-inset';
import { thumbnailWait } from '@/dom/whiteboard/canvas-merge';
import WhiteboardCanvas, { type PhoneTool, type WhiteboardCanvasHandle } from '@/dom/whiteboard/whiteboard-canvas';
import { colors, radius, space } from '@/theme';
import { goBackOr } from '@/utils/go-back';
import { haptics } from '@/utils/haptics';

import { PagesSnackbar, showPagesSnackbar } from './pages-snackbar';
import { useStructureActions } from './structure-actions';
import { drawingScope, useWhiteboardSync, whenSaved } from './use-whiteboard-sync';
import { useWhiteboardPen } from './whiteboard-pen';

/** Narrower than this, the board is a phone's: look and draw with a finger, Excalidraw's own tools hidden. */
export const PHONE_BOARD_WIDTH = 600;
/** After this long without the canvas, offer to start it again. */
const SLOW_MS = 12_000;
const PHONE_TOOLS = ['Look', 'Draw', 'Erase'] as const;
const TOOL_OF: readonly PhoneTool[] = ['look', 'draw', 'erase'];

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
function HeaderTitle({ title, status, onPress }: { title: string; status: SaveStatus | null; onPress?: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityHint="Opens the whiteboard's menu" onPress={onPress} style={{ alignItems: 'center', maxWidth: 260 }}>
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
 * with Draw and Erase for a finger. Pictures already on a board show; placing new ones stays on the web.
 */
export function WhiteboardScreen({ whiteboardId }: { whiteboardId: string }) {
  const client = useQueryClient();
  const meta = useWhiteboard(whiteboardId);
  const board = meta.data;
  const token = useAuth((state) => state.token);
  const scope = config.useMocks ? 'mock' : token ? drawingScope(config.apiUrl, token) : null;
  const update = useUpdateWhiteboard();
  const actions = useStructureActions({
    onLeaving: (id) => {
      if (id === whiteboardId) goBackOr('/pages');
    },
  });
  const headerHeight = useHeaderOverlap();
  const bottom = useAboveTabBar(space.md);
  const phone = usePaneWidth() < PHONE_BOARD_WIDTH;
  const penUsed = useWhiteboardPen((state) => state.used);
  const setPenUsed = useWhiteboardPen((state) => state.setUsed);
  const [tool, setTool] = useState<PhoneTool>('look');

  const canvas = useRef<WhiteboardCanvasHandle | null>(null);
  const lastInput = useRef<'pen' | 'pointer' | undefined>(undefined);

  const onRefused = useCallback((refusals: Refusal[]) => {
    canvas.current?.remove(refusals.map((refusal) => refusal.id));
    const reason = refusals[0]?.reason ?? '';
    haptics.error();
    showPagesSnackbar(refusals.length === 1 ? `A change couldn't be saved. ${reason}`.trim() : `${refusals.length} changes couldn't be saved. ${reason}`.trim());
  }, []);
  const { sync, snapshot } = useWhiteboardSync(whiteboardId, scope, {
    onRemote: (elements) => canvas.current?.applyRemote(elements),
    onReset: (elements) => canvas.current?.reset(elements),
    onRefused,
    lastInput: () => lastInput.current,
  });

  const archived = Boolean(board?.archivedAt);
  const readOnly = archived || snapshot.stopped || snapshot.status === 'off';

  // The scene the canvas starts from: the sync's elements once it has read the board.
  const [scene, setScene] = useState<{ key: string; elements: StoredElement[] } | null>(null);
  if (snapshot.loaded && !scene) setScene({ key: whiteboardId, elements: [...snapshot.elements] });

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

  const onReady = useCallback((key: string) => {
    const { sync: current, scene: start } = latest.current;
    setReady(true);
    setSlow(false);
    setSent(true);
    const elements = current?.getSnapshot().elements ?? [];
    if (readyKeys.current.has(key)) {
      // The web view was reloaded (iOS ended its process): it shows nothing until it gets the whole board.
      canvas.current?.reset([...elements]);
      return;
    }
    readyKeys.current.add(key);
    // What arrived while the canvas started: everything whose version differs from the scene it was given.
    const given = new Map((start?.elements ?? []).map((element) => [element.id, element.version]));
    const since = elements.filter((element) => given.get(element.id) !== element.version);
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
        update.mutate({ id: whiteboardId, change: { background: color } }, { onError: (error) => showPagesSnackbar(error instanceof ApiError ? error.message : "Couldn't change the background.") });
      }, 400);
    },
    [update, whiteboardId],
  );
  useEffect(
    () => () => {
      if (backgroundTimer.current) clearTimeout(backgroundTimer.current);
    },
    [],
  );

  const onPen = useCallback(() => setPenUsed(), [setPenUsed]);
  const onPictureRefused = useCallback(() => {
    haptics.warning();
    showPagesSnackbar('Pictures are added on the web for now. Everything else saves here.');
  }, []);
  const loadPicture = useCallback((fileId: string) => fetchWhiteboardPicture(whiteboardId, fileId), [whiteboardId]);

  // The list picture: made once the board is saved, at most every 30 seconds; the board's first at once.
  const made = useRef<{ seq: number | null; at: number | null }>({ seq: null, at: null });
  const onThumbnail = useCallback(
    (seq: number, data: string | null) => {
      if (!data) return;
      void saveWhiteboardThumbnail(whiteboardId, seq, data)
        .then(() => client.invalidateQueries({ queryKey: whiteboardKeys.all }))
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

  // Leaving the board: the canvas hands over its last change; the sync sends it as the screen closes.
  useLayoutEffect(() => () => canvas.current?.settle(), []);

  /** Archive from the board: the last marks are saved first (a send after archiving would be refused). */
  const archiveHere = useCallback(async () => {
    const { sync: current, board: shownBoard } = latest.current;
    if (!shownBoard) return;
    canvas.current?.settle();
    if (current) {
      await current.flush();
      if (!(await whenSaved(current))) {
        haptics.error();
        showPagesSnackbar("Some changes aren't saved yet, so the whiteboard wasn't archived. Try again in a moment.");
        return;
      }
    }
    actions.archiveWhiteboard(shownBoard);
  }, [actions]);

  const openMenu = useCallback(() => {
    if (!board) return;
    haptics.tap();
    actions.whiteboardMenu(board, { here: true, onArchive: () => void archiveHere() });
  }, [actions, archiveHere, board]);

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
  const header = (
    <Stack.Screen
      options={{
        title,
        headerTitle: () => <HeaderTitle title={title} status={snapshot.loaded ? snapshot.status : null} onPress={board ? openMenu : undefined} />,
        headerRight: board ? () => <GlassButton icon="more" label="Whiteboard menu" onPress={openMenu} /> : undefined,
      }}
    />
  );

  if (meta.isError && !board) {
    const gone = meta.error instanceof ApiError && meta.error.status === 404;
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: headerHeight, justifyContent: 'center' }}>
        <Stack.Screen options={{ title: 'Whiteboard' }} />
        <ErrorState
          title={gone ? 'Whiteboard not available' : "Couldn't open this whiteboard"}
          body={gone ? 'It may have been removed, or it is in another space.' : undefined}
          onRetry={gone ? undefined : () => void meta.refetch()}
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
        {archived || snapshot.status === 'off' || snapshot.status === 'failed' ? (
          <Notice board={board} status={snapshot.status} reason={snapshot.reason} archived={archived} onRestore={() => actions.restoreWhiteboard({ id: whiteboardId })} />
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
              onReady={onReady}
              onSettle={onSettle}
              onBackground={onBackground}
              onPen={onPen}
              onPictureRefused={onPictureRefused}
              onThumbnail={onThumbnail}
              loadPicture={loadPicture}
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
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom, alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: 4, borderRadius: radius.xl, borderCurve: 'continuous', backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.line }}>
            <GlassButton icon="undo" label="Undo" onPress={() => canvas.current?.undo()} />
            <View style={{ width: 210 }}>
              <SegmentedControl
                values={PHONE_TOOLS}
                selectedIndex={TOOL_OF.indexOf(tool)}
                onChange={(index) => setTool(TOOL_OF[index] ?? 'look')}
              />
            </View>
            <GlassButton icon="redo" label="Redo" onPress={() => canvas.current?.redo()} />
          </View>
        </View>
      ) : null}
      <PagesSnackbar />
      {actions.element}
    </View>
  );
}

/** Why the board can only be looked at, or why saving stopped. */
function Notice({ board, status, reason, archived, onRestore }: { board: Whiteboard | undefined; status: SaveStatus; reason: string | null; archived: boolean; onRestore: () => void }) {
  const text = archived
    ? 'This whiteboard is archived. It can be read but not changed.'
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
