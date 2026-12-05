import { Stack, router } from 'expo-router';
import { useHeaderHeight, usePreventRemove } from 'expo-router/react-navigation';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Alert, Keyboard, Pressable, ScrollView, Share, TextInput, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import { KeyboardStickyView, useKeyboardState } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useItemLabels } from '@/api/hub/labels';
import { fetchPageImage, mentionWebUrl, pageVersionOf, pageWebUrl, useCreatePage, usePage, usePageDirectory, useRenamePage, useTaskPage, type PageTarget } from '@/api/hub/pages';
import { usePageDraft } from '@/api/hub/pages-draft';
import { useMentionEntities } from '@/api/hub/pages-mentions';
import { useTask, useTaskRuns } from '@/api/hub/pages-task';
import { ENSEMBLE_BOARD_ID } from '@/api/hub/pages-tree';
import { usePinToday } from '@/api/hub/today';
import { ApiError } from '@/api/client';
import { AppText } from '@/components/app-text';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { Icon, type IconName } from '@/components/icon';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import type { PageEditorHandle, PageEditorState, PageMentionTarget, PageSuggestion } from '@/dom/page-editor/commands';
import { colors, radius, space, type } from '@/theme';

import { KeyboardToolbar, StylePanel, type ToolbarPanel } from './editor-toolbar';
import { useFavourites } from './favourites';
import { pageIcon } from './format';
import { HandOffSheet } from './hand-off-sheet';
import { boardHref, pageHref } from './links';
import { MenuSheet, type MenuItem } from './menu-sheet';
import { PageSheet } from './page-sheet';
import { EditorHost } from './page-editor-host';
import { PageProperties } from './page-properties';
import { insertRows, mentionRows, slashRows, type SuggestionRow } from './page-suggestions';
import { SuggestionList } from './suggestion-list';

const SIDE = 22;
const LEAVE_WAIT_MS = 6000;
/** The bottom inset is the web view's own: a tap there writes at the end (only a tap inside it raises the keyboard). */
const EDITOR_INSET = { horizontal: SIDE, bottom: 96 };
/** A page's title, at most (`PATCH /api/pages/:id`). */
const TITLE_MAX = 200;
/** The floating bar's height while the keyboard is down. */
const FLOAT_BAR = 48;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * A page, or a task's page (design/05-pages-and-boards/02-page-doc.png): native title and
 * properties (each one changes from a native menu or sheet), the TipTap editor below
 * (src/dom/page-editor, mounted by `EditorHost`), and at the bottom + (blocks), Aa (text style)
 * and, for tasks, "Hand off to an agent". While typing, an editing toolbar sits on the keyboard,
 * with the `@` and `/` lists above it. Edits save as they come with the revision they were made
 * from; when someone else saved first, the draft stays and the person chooses to reload or keep theirs.
 */
export function PageScreen({ target }: { target: PageTarget }) {
  const isTask = target.kind === 'task';
  const page = usePage(target.id, !isTask);
  const taskPage = useTaskPage(target.id, isTask);
  const record = isTask ? taskPage : page;
  const task = useTask(target.id, isTask);

  const missing = record.error instanceof ApiError && record.error.status === 404;

  return (
    <>
      <PageHeader target={target} title={isTask ? task.data?.title : page.data?.title} />
      {record.isPending ? (
        <PageLoading />
      ) : missing ? (
        <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.bg }}>
          <EmptyState title="This page is gone" body={(record.error as ApiError).message || 'It was deleted, or it is in Trash.'} actionLabel="Back" onAction={() => router.back()} />
        </View>
      ) : record.isError ? (
        <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.bg }}>
          <ErrorState title="Couldn't load this page" onRetry={() => void record.refetch()} />
        </View>
      ) : (
        <PageBody target={target} />
      )}
    </>
  );
}

/** Back, the breadcrumb (the board or parent page), Share and •••. */
function PageHeader({ target, title }: { target: PageTarget; title?: string }) {
  const page = usePage(target.id, target.kind === 'page');
  const task = useTask(target.id, target.kind === 'task');
  const directory = usePageDirectory();
  const favourites = useFavourites();
  const pin = usePinToday();
  const [menu, setMenu] = useState(false);
  const favourite = favourites.ids.includes(target.id);
  // A task can be pinned to Today, as on the web's task page; a page of its own cannot.
  const pinnedToday = task.data?.todayFocus === 'keep';

  const crumb = useMemo((): { label: string; icon: IconName; href: ReturnType<typeof boardHref> } | null => {
    const parent = page.data?.ancestors?.at(-1);
    if (parent) return { label: parent.title || 'Untitled', icon: 'document', href: pageHref(parent.taskId ? { kind: 'task', id: parent.taskId } : { kind: 'page', id: parent.id }) };
    const listed = directory.data?.find((each) => each.id === target.id);
    if (listed?.board) return { label: listed.board.title, icon: 'board', href: boardHref(listed.board.id) };
    if (target.kind === 'task') return { label: 'Ensemble board', icon: 'board', href: boardHref(ENSEMBLE_BOARD_ID) };
    return null;
  }, [page.data, directory.data, target]);

  const items: MenuItem[] = [
    { key: 'favourite', label: favourite ? 'Remove from favourites' : 'Add to favourites', icon: 'star' },
    ...(target.kind === 'task' && task.data ? [{ key: 'today', label: pinnedToday ? 'Unpin from Today' : 'Pin to Today', icon: 'pin' as const }] : []),
    { key: 'web', label: 'Open on the web', icon: 'openExternal' },
  ];

  return (
    <>
      <Stack.Screen
        options={{
          headerTitle: () =>
            crumb ? (
              <Pressable accessibilityRole="link" accessibilityLabel={`Open ${crumb.label}`} onPress={() => router.push(crumb.href)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: 200 }}>
                <Icon name={crumb.icon} size={15} color={colors.mu} />
                <AppText variant="meta" numberOfLines={1} style={{ color: colors.mu, flexShrink: 1 }}>
                  {crumb.label}
                </AppText>
                <AppText variant="meta" style={{ color: colors.mu2 }}>
                  /
                </AppText>
              </Pressable>
            ) : null,
          headerRight: () => (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <GlassButton icon="share" label="Share" onPress={() => void Share.share({ message: `${title ?? 'Page'}: ${pageWebUrl(target)}`, url: pageWebUrl(target) })} />
              <GlassButton icon="more" label="More" onPress={() => setMenu(true)} />
            </View>
          ),
        }}
      />
      <MenuSheet
        visible={menu}
        items={items}
        onClose={() => setMenu(false)}
        onSelect={(key) => {
          if (key === 'favourite') favourites.toggle(target.id);
          if (key === 'today') pin.mutate({ id: target.id, pinned: !pinnedToday }, { onError: (error) => Alert.alert(pinnedToday ? "Couldn't unpin it" : "Couldn't pin it", error.message || 'Try again.') });
          if (key === 'web') void WebBrowser.openBrowserAsync(pageWebUrl(target));
        }}
      />
    </>
  );
}

function PageBody({ target }: { target: PageTarget }) {
  const isTask = target.kind === 'task';
  const insets = useSafeAreaInsets();
  const page = usePage(target.id, !isTask);
  const taskPage = useTaskPage(target.id, isTask);
  const task = useTask(target.id, isTask);
  const runs = useTaskRuns(target.id, isTask);
  const labels = useItemLabels(target);
  const rename = useRenamePage(target);
  const createPage = useCreatePage();

  const editor = useRef<PageEditorHandle | null>(null);
  const [ui, setUi] = useState<PageEditorState | null>(null);
  const typing = Boolean(ui?.focused || ui?.pending);

  const data = isTask ? taskPage.data : page.data;
  const version = useMemo(() => (data ? pageVersionOf(data) : null), [data]);
  const { state, edit, reload, overwrite, retry, remounted } = usePageDraft(target, version, { hold: typing });

  const savedTitle = (isTask ? task.data?.title : page.data?.title) ?? '';
  // The title being typed; the saved one shows otherwise.
  const [typedTitle, setTypedTitle] = useState<string | null>(null);
  const title = typedTitle ?? savedTitle;
  const titleDirty = typedTitle !== null && typedTitle.trim() !== '' && typedTitle.trim() !== savedTitle;
  const icon = data ? pageIcon(data) : null;
  const editable = !version?.fromNotes;

  /** A command for the editor. Before its web view is ready, nothing happens. */
  const command = useCallback(<K extends keyof PageEditorHandle>(name: K, ...args: Parameters<PageEditorHandle[K]>) => {
    const method = editor.current?.[name] as ((...values: unknown[]) => void) | undefined;
    method?.(...args);
  }, []);

  // The keyboard, and what sits on it: the toolbar, and a panel or list above the toolbar.
  // The web preview has no software keyboard: there the toolbar shows while the editor has focus.
  const keyboardShown = useKeyboardState((s) => s.isVisible);
  const keyboardVisible = process.env.EXPO_OS === 'web' ? Boolean(ui?.focused) : keyboardShown;
  const keyboardHeight = useKeyboardState((s) => s.height);
  const editing = editable && Boolean(ui?.focused) && keyboardVisible;
  const [panel, setPanel] = useState<ToolbarPanel>(null);
  const [suggestion, setSuggestion] = useState<PageSuggestion | null>(null);
  // A list closed by hand stays closed until a new `@` or `/` is typed.
  const [closedAt, setClosedAt] = useState<number | null>(null);
  const [handOffOpen, setHandOffOpen] = useState(false);

  // Putting the keyboard away closes the open panel.
  const [wasEditing, setWasEditing] = useState(editing);
  if (editing !== wasEditing) {
    setWasEditing(editing);
    if (!editing) setPanel(null);
  }

  const typed = editing && suggestion && suggestion.from !== closedAt ? suggestion : null;
  const entities = useMentionEntities(suggestion?.kind === 'mention');
  const list = useMemo((): { title: string; rows: SuggestionRow[]; status: string | null } | null => {
    if (!typed) return null;
    if (typed.kind === 'slash') {
      const rows = slashRows(typed.query);
      // `/` followed by something that is no command (a path, a date): no list.
      return rows.length ? { title: 'Blocks', rows, status: null } : null;
    }
    if (entities.isPending) return { title: 'Mention', rows: [], status: 'Loading…' };
    if (entities.isError) return { title: 'Mention', rows: [], status: "Couldn't load what you can mention. Check the connection." };
    const rows = mentionRows(typed.query, entities.data ?? []);
    if (rows.length) return { title: 'Mention', rows, status: null };
    // Typing on after `@name` with no match: the list steps aside.
    return /\s/.test(typed.query) ? null : { title: 'Mention', rows, status: 'No matches. Keep typing, or close this list.' };
  }, [typed, entities.isPending, entities.isError, entities.data]);
  const showList = Boolean(list) && panel === null;

  // Keep the caret above the keyboard and whatever sits on it: the editor does not scroll itself.
  const scroll = useRef<ScrollViewInstance>(null);
  const metrics = useRef({ editorTop: 0, scrollY: 0, insetTop: 0, scrolled: false, viewport: 0, keyboard: 0, overlay: 0, caret: null as PageEditorState['caret'] });
  useEffect(() => {
    metrics.current.keyboard = keyboardVisible ? keyboardHeight : 0;
  }, [keyboardVisible, keyboardHeight]);
  // On iOS the page sits under the see-through header, inset by its height (scroll events report
  // the unadjusted inset, 0), and starts scrolled up by it.
  const headerHeight = useHeaderHeight();
  useEffect(() => {
    if (process.env.EXPO_OS !== 'ios') return;
    metrics.current.insetTop = headerHeight;
    if (!metrics.current.scrolled) metrics.current.scrollY = -headerHeight;
  }, [headerHeight]);

  const keepCaretVisible = useCallback(() => {
    const m = metrics.current;
    if (!m.caret) return;
    const bottomEdge = m.scrollY + m.viewport - m.keyboard - m.overlay - space.sm;
    const topEdge = m.scrollY + m.insetTop;
    const bottom = m.editorTop + m.caret.bottom + space.md;
    const top = m.editorTop + m.caret.top - space.md;
    if (bottom > bottomEdge) scroll.current?.scrollTo({ y: m.scrollY + (bottom - bottomEdge), animated: true });
    // (React Native's scrollTo stops at 0: the very top stays a manual scroll.)
    else if (top < topEdge) scroll.current?.scrollTo({ y: Math.max(0, top - m.insetTop), animated: true });
  }, []);

  const onEditorState = useCallback(
    (next: PageEditorState) => {
      setUi(next);
      if (!next.focused) return;
      metrics.current.caret = next.caret;
      keepCaretVisible();
    },
    [keepCaretVisible],
  );

  // In the web preview a click outside the editor would take its focus (and close the list
  // before the click lands). On the phone a tap on a native view leaves the web view's focus alone.
  const overlayRef = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    const node = overlayRef.current as unknown as HTMLElement | null;
    if (process.env.EXPO_OS !== 'web' || !editing || typeof node?.addEventListener !== 'function') return;
    const keepFocus = (event: Event) => event.preventDefault();
    node.addEventListener('mousedown', keepFocus);
    return () => node.removeEventListener('mousedown', keepFocus);
  }, [editing]);

  const [overlayHeight, setOverlayHeight] = useState(0);
  const onOverlayLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const height = event.nativeEvent.layout.height;
      metrics.current.overlay = height;
      setOverlayHeight(height);
      keepCaretVisible();
    },
    [keepCaretVisible],
  );
  useEffect(() => {
    if (!editing) metrics.current.overlay = FLOAT_BAR + space.md;
  }, [editing]);

  // The editor reports each start. The same content key twice: its web view was reloaded and
  // shows the text it first opened with, so hand it the newest text.
  const started = useRef(new Set<string>());
  const onReady = useCallback(
    (key: string) => {
      if (started.current.has(key)) remounted();
      else started.current.add(key);
    },
    [remounted],
  );

  const openPage = useCallback((pageId: string) => router.push(pageHref({ kind: 'page', id: pageId })), []);
  const openMention = useCallback((mention: PageMentionTarget) => {
    if (mention.kind === 'page') return router.push(pageHref({ kind: 'page', id: mention.id }));
    if (mention.kind === 'task') return router.push(pageHref({ kind: 'task', id: mention.id }));
    if (mention.kind === 'file') return router.push({ pathname: '/file/[id]', params: { id: mention.id } });
    // A person, project, meeting…: the phone has no screen for it, the web does.
    const url = mentionWebUrl(mention);
    if (url) void WebBrowser.openBrowserAsync(url);
  }, []);
  const onSuggest = useCallback((next: PageSuggestion | null) => setSuggestion(next), []);

  /** `/` Page and + Page: a page inside this one, linked where the caret is, then opened. */
  function newSubPage(from: 'suggestion' | 'insert') {
    if (createPage.isPending) return;
    createPage.mutate(target, {
      onSuccess: (child) => {
        const link = { pageId: child.id, label: child.title || 'Untitled' };
        if (from === 'suggestion') command('applySuggestion', { type: 'pageLink', ...link });
        else command('insertPageLink', link);
        command('flush');
        router.push(pageHref({ kind: 'page', id: child.id }));
      },
      onError: (error) => Alert.alert("Couldn't make the page", error.message || 'Try again.'),
    });
  }

  function pickSuggestion(row: SuggestionRow) {
    if (!row.choice) return;
    if (row.choice.type === 'newPage') return newSubPage('suggestion');
    command('applySuggestion', row.choice);
  }

  function pickInsert(row: SuggestionRow) {
    setPanel(null);
    if (!row.choice) return;
    if (row.choice.type === 'newPage') return newSubPage('insert');
    if (row.choice.type === 'block') command('insertBlock', row.choice.block);
  }

  /**
   * + and Aa while the keyboard is down open as sheets: the keyboard cannot be raised from native
   * (iOS shows it only for a tap inside the web view). A block goes after the caret's block, or at
   * the end of a page not yet touched; a tap on it then starts writing.
   */
  function openPanel(next: Exclude<ToolbarPanel, null>) {
    setPanel(next);
  }

  function saveTitle() {
    const next = title.trim();
    if (!next || next === savedTitle) return setTypedTitle(null);
    rename.mutate(next, {
      onSettled: () => setTypedTitle(null),
      onError: (error) => Alert.alert("Couldn't rename it", error.message || 'Try again.'),
    });
  }

  // Leaving waits for the last edit to save. Edits that could not be saved (offline, or someone
  // else saved first) are never dropped without asking.
  const busy = Boolean(ui?.pending) || state.status === 'unsaved' || state.status === 'saving';
  const unsaved = (state.status === 'failed' || state.status === 'conflict') && state.draft !== null;
  const [exit, setExit] = useState<{ repeat: () => void; at: number; anyway?: boolean } | null>(null);

  function askToLeave(repeat: () => void, heading: string, body: string) {
    Alert.alert(heading, body, [
      { text: 'Stay', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: () => setExit({ repeat, at: Date.now(), anyway: true }) },
    ]);
  }

  usePreventRemove((busy || unsaved || titleDirty) && !exit, ({ repeat }) => {
    if (titleDirty) saveTitle();
    command('flush');
    if (unsaved) askToLeave(repeat, "Your edits aren't saved", 'Stay to save them, or leave and lose them.');
    else setExit({ repeat, at: Date.now() });
  });
  useEffect(() => {
    if (!exit) return;
    if (exit.anyway || (!busy && !unsaved)) return exit.repeat();
    // The save failed while leaving, or is still going after a few seconds: ask.
    const wait = unsaved ? 0 : Math.max(0, LEAVE_WAIT_MS - (Date.now() - exit.at));
    const timer = setTimeout(() => {
      setExit(null);
      if (unsaved) askToLeave(exit.repeat, "Your edits aren't saved", 'Stay to save them, or leave and lose them.');
      else askToLeave(exit.repeat, 'Still saving', 'Leave now and the last edits may be lost.');
    }, wait);
    return () => clearTimeout(timer);
  }, [exit, busy, unsaved]);

  // Hand off once the last edit is saved, so the agent reads the page as it is now.
  const busyNow = useRef(busy);
  const pendingNow = useRef(Boolean(ui?.pending));
  useEffect(() => {
    busyNow.current = busy;
    pendingNow.current = Boolean(ui?.pending);
  });
  const unsavedNow = useRef(unsaved);
  useEffect(() => {
    unsavedNow.current = unsaved;
  });
  /** Saves the last edits first; says why not when they cannot be saved now. */
  const waitForSaved = useCallback(async (): Promise<string | null> => {
    const waiting = pendingNow.current;
    command('flush');
    const start = Date.now();
    // The flushed edit comes back over the bridge before it shows as saving.
    if (waiting) await sleep(300);
    while (busyNow.current && !unsavedNow.current && Date.now() - start < LEAVE_WAIT_MS) await sleep(150);
    if (unsavedNow.current) return "Your last edits aren't saved. Save them first, so the agent reads the page as it is.";
    if (busyNow.current) return 'Still saving the page. Try again in a moment.';
    return null;
  }, [command]);

  // Room under the text: for the bar while the keyboard is down, for the keyboard and its toolbar while typing.
  const bottomSpace = editing ? keyboardHeight + overlayHeight + space.xl : FLOAT_BAR + insets.bottom + space.lg;
  // Once that room is there, the caret's line can scroll up above the keyboard and the list on it.
  useEffect(() => {
    if (editing) keepCaretVisible();
  }, [editing, bottomSpace, keepCaretVisible]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        ref={scroll}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        scrollEventThrottle={32}
        onScroll={(event: NativeSyntheticEvent<NativeScrollEvent>) => {
          metrics.current.scrolled = true;
          metrics.current.scrollY = event.nativeEvent.contentOffset.y;
        }}
        onLayout={(event) => {
          metrics.current.viewport = event.nativeEvent.layout.height;
        }}
        style={{ backgroundColor: colors.bg }}>
        <View style={{ paddingHorizontal: SIDE, paddingTop: space.sm }}>
          {icon ? <Icon name={icon} size={40} color={colors.tx2} /> : null}
          <TextInput
            value={title}
            onChangeText={setTypedTitle}
            onBlur={saveTitle}
            onSubmitEditing={() => Keyboard.dismiss()}
            editable={!(isTask ? task.isPending : false)}
            multiline
            scrollEnabled={false}
            submitBehavior="blurAndSubmit"
            returnKeyType="done"
            maxLength={TITLE_MAX}
            placeholder="Untitled"
            placeholderTextColor={colors.mu2}
            accessibilityLabel="Title"
            style={[type.pageTitle, { marginTop: icon ? space.md : 0, marginBottom: 14, padding: 0 }]}
          />
          <PageProperties target={target} task={task.data} runs={runs.data} pageLabels={page.data?.labels} labels={labels} />
          <View style={{ height: 1, backgroundColor: colors.line, marginTop: space.md, marginBottom: space.lg }} />
          {version?.fromNotes ? (
            <AppText variant="caption" style={{ marginBottom: space.md }}>
              This task has notes but no page yet. Edit it on the web, which turns the notes into a page.
            </AppText>
          ) : null}
        </View>
        <View
          onLayout={(event) => {
            metrics.current.editorTop = event.nativeEvent.layout.y;
          }}>
          {state.ready ? (
            <EditorHost
              handleRef={editor}
              content={state.loaded}
              contentKey={`${target.kind}:${target.id}:${state.loads}`}
              editable={editable}
              placeholder="Type / for blocks, @ to mention…"
              inset={EDITOR_INSET}
              onChange={edit}
              onStateChange={onEditorState}
              onReady={onReady}
              onSuggest={onSuggest}
              onOpenPage={openPage}
              onOpenMention={openMention}
              loadImage={fetchPageImage}
            />
          ) : null}
        </View>
        {/* Room to scroll the last line above the bar, or the keyboard and its toolbar. */}
        <View style={{ height: bottomSpace }} />
      </ScrollView>

      {editing ? (
        <KeyboardStickyView offset={{ closed: 0, opened: 0 }} style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
          <View ref={overlayRef} onLayout={onOverlayLayout}>
            <SaveBanner status={state.status} error={state.error} onRetry={retry} onReload={() => void reload()} onKeep={() => void overwrite()} />
            {panel === 'insert' ? <SuggestionList title="Add a block" rows={insertRows()} onPick={pickInsert} onClose={() => setPanel(null)} /> : null}
            {panel === 'style' ? <StylePanel ui={ui} onMark={(mark) => command('toggleMark', mark)} onBlock={(block) => command('setBlock', block)} /> : null}
            {showList && list ? <SuggestionList title={list.title} rows={list.rows} status={list.status} onPick={pickSuggestion} onClose={() => setClosedAt(typed?.from ?? null)} /> : null}
            <KeyboardToolbar
              ui={ui}
              panel={panel}
              onPanel={setPanel}
              onChecklist={() => command('setBlock', ui?.block === 'taskList' ? 'paragraph' : 'taskList')}
              onMention={() => {
                setPanel(null);
                command('startMention');
              }}
              onIndent={() => command('indent')}
              onOutdent={() => command('outdent')}
              onUndo={() => command('undo')}
              onRedo={() => command('redo')}
              onDone={() => {
                command('blur');
                Keyboard.dismiss();
              }}
            />
          </View>
        </KeyboardStickyView>
      ) : keyboardVisible ? null : (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 10 }}>
          <SaveBanner status={state.status} error={state.error} onRetry={retry} onReload={() => void reload()} onKeep={() => void overwrite()} />
          <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: space.sm + 2, paddingHorizontal: space.screen }}>
            {editable ? (
              <>
                <BarButton icon="add" label="Add a block" onPress={() => openPanel('insert')} />
                <BarButton icon="textFormat" label="Text style" onPress={() => openPanel('style')} />
              </>
            ) : null}
            {isTask ? (
              <Pressable
                accessibilityRole="button"
                accessibilityHint="Choose the computer and agent, then hand this task off"
                onPress={() => setHandOffOpen(true)}
                style={({ pressed }) => ({
                  height: FLOAT_BAR,
                  flexShrink: 1,
                  paddingHorizontal: 22,
                  borderRadius: radius.capsule,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: space.sm,
                  backgroundColor: colors.buttonLight,
                  opacity: pressed ? 0.8 : 1,
                })}>
                <Icon name="terminal" size={17} color={colors.buttonLightText} />
                <AppText variant="callout" numberOfLines={1} style={{ color: colors.buttonLightText, fontWeight: '600' }}>
                  Hand off to an agent
                </AppText>
              </Pressable>
            ) : null}
          </View>
        </View>
      )}

      <PageSheet visible={!editing && panel === 'insert'} title="Add a block" subtitle="It goes after the line you were on. Tap it to write." onClose={() => setPanel(null)} closeButton>
        <SuggestionList title="Blocks" rows={insertRows()} onPick={pickInsert} onClose={() => setPanel(null)} bare />
      </PageSheet>
      <PageSheet visible={!editing && panel === 'style'} title="Text style" subtitle="For the line you were on." onClose={() => setPanel(null)} closeButton>
        <StylePanel ui={ui} onMark={(mark) => command('toggleMark', mark)} onBlock={(block) => command('setBlock', block)} />
      </PageSheet>

      {isTask ? <HandOffSheet visible={handOffOpen} taskId={target.id} onClose={() => setHandOffOpen(false)} beforeSend={waitForSaved} /> : null}
    </View>
  );
}

function BarButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: FLOAT_BAR,
        height: FLOAT_BAR,
        borderRadius: FLOAT_BAR / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? colors.s3 : colors.s2,
        borderWidth: 1,
        borderColor: colors.glassLine,
      })}>
      <Icon name={icon} size={19} />
    </Pressable>
  );
}

/** Saving only shows when it needs the person: a failed save, or someone else's newer version. */
function SaveBanner({ status, error, onRetry, onReload, onKeep }: { status: string; error: string | null; onRetry: () => void; onReload: () => void; onKeep: () => void }) {
  if (status !== 'failed' && status !== 'conflict') return null;
  const conflict = status === 'conflict';
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ marginHorizontal: space.sm, marginBottom: space.sm, padding: space.lg, gap: space.md, borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.line }}>
      <View style={{ gap: 2 }}>
        <AppText variant="capsuleTitle">{conflict ? 'This page changed in another place' : "Couldn't save"}</AppText>
        <AppText variant="caption">{conflict ? 'Your edits are kept here. Reload to see the other version, or keep yours and save over it.' : (error ?? 'Check the connection.')}</AppText>
      </View>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        {conflict ? (
          <>
            <BannerButton label="Reload" onPress={onReload} />
            <BannerButton label="Keep mine" onPress={onKeep} primary />
          </>
        ) : (
          <BannerButton label="Try again" onPress={onRetry} primary />
        )}
      </View>
    </View>
  );
}

function BannerButton({ label, onPress, primary = false }: { label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        height: 36,
        paddingHorizontal: 15,
        borderRadius: radius.capsule,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: primary ? colors.buttonLight : pressed ? colors.s3 : colors.s2,
      })}>
      <AppText variant="chipTitle" style={{ color: primary ? colors.buttonLightText : colors.tx }}>
        {label}
      </AppText>
    </Pressable>
  );
}

function PageLoading() {
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: colors.bg }} contentContainerStyle={{ paddingHorizontal: SIDE, gap: space.md, paddingTop: space.sm }}>
      <LoadingSkeleton height={30} width="80%" />
      <View style={{ height: space.sm }} />
      {[0, 1, 2, 3].map((row) => (
        <LoadingSkeleton key={row} height={18} width="60%" />
      ))}
      <View style={{ height: space.lg }} />
      <LoadingSkeleton height={16} />
      <LoadingSkeleton height={16} width="90%" />
      <LoadingSkeleton height={16} width="70%" />
    </ScrollView>
  );
}
