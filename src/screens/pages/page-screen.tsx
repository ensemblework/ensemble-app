import { Stack, router } from 'expo-router';
import { useHeaderHeight, usePreventRemove } from 'expo-router/react-navigation';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, Alert, Keyboard, Pressable, ScrollView, Share, TextInput, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import { KeyboardStickyView, useKeyboardState } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useItemLabels } from '@/api/hub/labels';
import { meetingVersionOf, useMeeting, useRenameMeeting } from '@/api/hub/meetings';
import { projectVersionOf } from '@/api/hub/project-notes';
import { useProject, useUpdateProject } from '@/api/hub/projects';
import { fetchPageImage, mentionWebUrl, pageVersionOf, pageWebUrl, useCreatePage, useListedPage, usePage, usePrefetchPage, useRenamePage, useTaskPage, type PageTarget } from '@/api/hub/pages';
import { usePageDraft } from '@/api/hub/pages-draft';
import { useMentionEntities } from '@/api/hub/pages-mentions';
import { useTask, useTaskRuns } from '@/api/hub/pages-task';
import { ApiError } from '@/api/client';
import { config } from '@/api/config';
import { useShell } from '@/api/hub/shell';
import { useAdaptive } from '@/components/adaptive';
import { AgentGlyph } from '@/components/agent-logo';
import { AppText } from '@/components/app-text';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { GlassSurface } from '@/components/glass-surface';
import { headerRightButtons } from '@/components/header-buttons';
import { useHeaderOverlap } from '@/components/header-overlap';
import { Icon } from '@/components/icon';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { MarkdownView } from '@/components/markdown-view';
import { readableContent } from '@/components/readable-column';
import { usePaneWidth } from '@/components/split-view';
import { fingersDrawIn } from '@/dom/ink-host/pinch-zoom';
import type { PageEditorHandle, PageEditorState, PageMentionTarget, PageSuggestion } from '@/dom/page-editor/commands';
import { colors, radius, size, space, type } from '@/theme';
import { goBackOr } from '@/utils/go-back';
import { haptics } from '@/utils/haptics';
import { DRAWING_BACKGROUND_LABELS } from '@/vendor/shared/drawing-backgrounds';

import { KeyboardToolbar, StylePanel, type ToolbarPanel } from './editor-toolbar';
import { pageIcon } from './format';
import { pageHref } from './links';
import { BackgroundSheet } from './background-picker';
import { InkBar, useInkBarPlace } from './ink-bar';
import { barOrigin, titleRoom, useInkBarPlaces } from './ink-bar-place';
import { barLayout, INK_ROW_MARGIN, PageInkStatus, PILL_SIZE } from './page-ink-tools';
import { PageMenu } from './page-menu';
import { PageSheet } from './page-sheet';
import { EditorHost, EditorSkeleton } from './page-editor-host';
import { MeetingProperties } from './meeting-properties';
import { PageProperties } from './page-properties';
import { PagesSnackbar } from './pages-snackbar';
import { insertRows, mentionRows, slashRows, type SuggestionRow } from './page-suggestions';
import { SuggestionList } from './suggestion-list';
import { ZoomBadge } from './zoom-badge';
import { INK_LOAD_FAILED, usePageInk } from './use-page-ink';
import { drawingScope } from './use-whiteboard-sync';

const SIDE = 22;
const LEAVE_WAIT_MS = 6000;
/** The bottom inset is the web view's own: a tap there writes at the end (only a tap inside it raises the keyboard). */
const EDITOR_INSET = { horizontal: SIDE, bottom: 96 };
/** A page's title, at most (`PATCH /api/pages/:id`). */
const TITLE_MAX = 200;
/** The floating buttons' size while the keyboard is down. */
const FLOAT_BAR = 48;
/** The pen bar's height lying flat: a 44 pt target, the row's padding and the glass's edge. */
const BAR_HEIGHT = 54;
/** A page made with nothing in it is called this (`createStandalonePage` on the server). */
const NEW_PAGE_TITLE = 'Untitled';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * A page, or a task's page (design/05-pages-and-boards/02-page-doc.png): native title and
 * properties (each one changes from a native menu or sheet), the TipTap editor below
 * (src/dom/page-editor, mounted by `EditorHost`). The header is back, Share and ••• (`PageMenu`).
 * At the bottom right: insert a block and, on a task, assign it to an agent (the Ensemble mark,
 * opens /assign). While typing, an editing toolbar sits on the keyboard, with text styles and
 * the `@` and `/` lists above it. Edits save as they come with the revision they were made
 * from; when someone else saved first, the draft stays and the person chooses to reload or keep theirs.
 *
 * Opening is quick on purpose: the title (from the page list, if it is loaded) shows at once,
 * the properties and the text as skeletons until they arrive, and the editor's web view starts
 * under a skeleton. `focusTitle`: a page just made, so the title is ready to type.
 */
export function PageScreen({ target, focusTitle = false }: { target: PageTarget; focusTitle?: boolean }) {
  const isTask = target.kind === 'task';
  const isProject = target.kind === 'project';
  const isMeeting = target.kind === 'meeting';
  // Moved to Trash from its menu: nothing more to load or save while the screen goes.
  const [deleted, setDeleted] = useState(false);
  const page = usePage(target.id, target.kind === 'page' && !deleted);
  const taskPage = useTaskPage(target.id, isTask && !deleted);
  const project = useProject(target.id, isProject && !deleted);
  const meeting = useMeeting(target.id, isMeeting && !deleted);
  const record = isMeeting ? meeting : isProject ? project : isTask ? taskPage : page;

  // An error counts once nothing is loading: a page back from Trash refetches over its old 404.
  const settled = !record.isFetching;
  const missing = settled && record.error instanceof ApiError && record.error.status === 404;

  if (deleted) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  if (missing || (settled && record.isError && !record.data)) {
    return (
      <>
        <Stack.Screen options={{ ...headerRightButtons(() => null) }} />
        <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.bg }}>
          {missing ? (
            <PageGone
              message={
                isProject
                  ? "This project's page is gone. It was deleted, or it is in another space."
                  : isMeeting
                    ? 'These meeting notes are gone. They were deleted, or they are in another space.'
                    : (record.error as ApiError).message
              }
            />
          ) : (
            <ErrorState title="Couldn't load this page" onRetry={() => void record.refetch()} />
          )}
        </View>
      </>
    );
  }
  return <PageBody target={target} focusTitle={focusTitle} onDeleted={() => setDeleted(true)} />;
}

function PageBody({ target, focusTitle, onDeleted }: { target: PageTarget; focusTitle: boolean; onDeleted: () => void }) {
  const isTask = target.kind === 'task';
  // A project's page or a meeting's notes, as the web edits them: no labels, no menu, no pages inside them. A
  // meeting shows when it was and who was there where a page has its properties.
  const isProject = target.kind === 'project';
  const isMeeting = target.kind === 'meeting';
  const isNotes = isProject || isMeeting;
  const insets = useSafeAreaInsets();
  // iPad: the page keeps a readable width, and its buttons sit in the bar at the top, away from
  // the bottom right corner where a hand rests to write (Apple Pencil ink comes to this screen).
  const { split } = useAdaptive();
  const page = usePage(target.id, target.kind === 'page');
  const taskPage = useTaskPage(target.id, isTask);
  const project = useProject(target.id, isProject);
  const meeting = useMeeting(target.id, isMeeting);
  const task = useTask(target.id, isTask);
  const runs = useTaskRuns(target.id, isTask);
  const labels = useItemLabels({ kind: isTask ? 'task' : 'page', id: target.id }, !isNotes);
  const listed = useListedPage(target);
  // A project is renamed with the project (`useUpdateProject`), so this one only ever renames a page or a task.
  const rename = useRenamePage({ kind: isTask ? 'task' : 'page', id: target.id });
  const updateProject = useUpdateProject();
  const renameMeeting = useRenameMeeting();
  const createPage = useCreatePage();
  const prefetch = usePrefetchPage();
  const [menu, setMenu] = useState(false);

  const editor = useRef<PageEditorHandle | null>(null);
  const [ui, setUi] = useState<PageEditorState | null>(null);
  const typing = Boolean(ui?.focused || ui?.pending);

  const data = isTask ? taskPage.data : page.data;
  const projectData = project.data;
  const meetingSession = meeting.data?.session;
  const version = useMemo(() => {
    if (isMeeting) return meetingSession ? meetingVersionOf(meetingSession) : null;
    if (isProject) return projectData ? projectVersionOf(projectData) : null;
    return data ? pageVersionOf(data) : null;
  }, [isMeeting, meetingSession, isProject, projectData, data]);
  const { state, edit, reload, overwrite, retry, remounted } = usePageDraft(target, version, { hold: typing });

  // The title from the page list shows until the page (or the task) itself arrives.
  const loadedTitle = isMeeting ? meetingSession?.title : isProject ? project.data?.name : isTask ? task.data?.title : page.data?.title;
  const savedTitle = loadedTitle ?? listed?.title ?? '';
  const titleKnown = loadedTitle !== undefined || listed !== undefined;
  // The title being typed; the saved one shows otherwise. A new page's "Untitled" shows as the
  // placeholder, so naming it is typing, not deleting a word first.
  const [typedTitle, setTypedTitle] = useState<string | null>(null);
  const title = typedTitle ?? (savedTitle === NEW_PAGE_TITLE ? '' : savedTitle);
  const titleDirty = typedTitle !== null && typedTitle.trim() !== '' && typedTitle.trim() !== savedTitle;
  const icon = isNotes ? null : data ? pageIcon(data) : listed ? pageIcon(listed) : null;
  // Only notes (older pages), or a page the phone cannot read: shown read-only. Never while there are edits to
  // keep (a newer version like that came in while typing): the editor stays until they are saved or dropped.
  const notesOnly = Boolean(version?.fromNotes) && !state.draft && !state.saving;
  const editable = !notesOnly;

  // Pen ink on the page (the drawings module on): the page's sync natively, the ink in the editor's web view.
  const shell = useShell();
  const accountId = shell.data?.user.id;
  const inkScope = config.useMocks ? 'mock' : accountId ? drawingScope(config.apiUrl, accountId) : null;
  const pageInk = usePageInk({ target, editable, hasEditor: editable && state.ready, scope: inkScope, editor });
  // The Background picker (the page's ••• menu and the pen bar's More drawing options).
  const [paperSheet, setPaperSheet] = useState(false);
  const emptyPage = Boolean(version && !version.fromNotes && isEmptyDoc(version.content));

  // A page just made, or one still untitled and empty: the title is ready to type.
  const titleInput = useRef<ComponentRef<typeof TextInput>>(null);
  const titleFocused = useRef(false);
  const wantsTitle = focusTitle || (emptyPage && (savedTitle === NEW_PAGE_TITLE || savedTitle === ''));
  useEffect(() => {
    if (!wantsTitle || !titleKnown || titleFocused.current) return;
    // After the push animation, as Notes does for a new note.
    const timer = setTimeout(() => {
      titleFocused.current = true;
      titleInput.current?.focus();
    }, 350);
    return () => clearTimeout(timer);
  }, [wantsTitle, titleKnown]);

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

  // Putting the keyboard away closes the open panel.
  const [wasEditing, setWasEditing] = useState(editing);
  if (editing !== wasEditing) {
    setWasEditing(editing);
    if (!editing) setPanel(null);
  }

  const typed = editing && suggestion && suggestion.from !== closedAt ? suggestion : null;
  // Writing spaces are offered with drawings on (as the web offers them), and not with drawing tools hidden here.
  const spaces = pageInk.tools;
  const entities = useMentionEntities(suggestion?.kind === 'mention');
  const list = useMemo((): { title: string; rows: SuggestionRow[]; status: string | null } | null => {
    if (!typed) return null;
    if (typed.kind === 'slash') {
      const rows = slashRows(typed.query, { pages: !isNotes, spaces });
      // `/` followed by something that is no command (a path, a date): no list.
      return rows.length ? { title: 'Blocks', rows, status: null } : null;
    }
    if (entities.isPending) return { title: 'Mention', rows: [], status: 'Loading…' };
    if (entities.isError) return { title: 'Mention', rows: [], status: "Couldn't load what you can mention. Check the connection." };
    const rows = mentionRows(typed.query, entities.data ?? []);
    if (rows.length) return { title: 'Mention', rows, status: null };
    // Typing on after `@name` with no match: the list steps aside.
    return /\s/.test(typed.query) ? null : { title: 'Mention', rows, status: 'No matches. Keep typing, or close this list.' };
  }, [typed, entities.isPending, entities.isError, entities.data, isNotes, spaces]);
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
  // Where the screen's own content meets the header: under it on iOS (see-through), below it elsewhere.
  const headerOverlap = useHeaderOverlap();
  useEffect(() => {
    if (process.env.EXPO_OS !== 'ios') return;
    metrics.current.insetTop = headerHeight;
    if (!metrics.current.scrolled) metrics.current.scrollY = -headerHeight;
  }, [headerHeight]);
  // Zoom (docs/SYSTEM_DESIGN.md §3, "Zoom"): two fingers pinch the page's text and ink while a pen writes. The
  // editor zooms itself across; down, it asks this scroll to move so the point under the fingers stays there.
  const [zoom, setZoom] = useState(1);
  const [resetZoom, setResetZoom] = useState(0);
  const [pinching, setPinching] = useState(false);
  // A pinch whose end never arrived (the web view went away under it) gives scrolling back.
  useEffect(() => {
    if (!pinching) return;
    const timer = setTimeout(() => setPinching(false), 4000);
    return () => clearTimeout(timer);
  }, [pinching]);
  const onZoom = useCallback((next: number, scrollBy: number) => {
    setZoom(next);
    const from = metrics.current.scrollY;
    // After the editor's new height has reached the scroll (its box grows or shrinks with the zoom).
    setTimeout(() => scroll.current?.scrollTo({ y: Math.max(-metrics.current.insetTop, from + scrollBy), animated: false }), 60);
  }, []);
  const backTo100 = useCallback(() => {
    const at = metrics.current.scrollY;
    setResetZoom((seq) => seq + 1);
    setTimeout(() => scroll.current?.scrollTo({ y: Math.max(-metrics.current.insetTop, at / Math.max(1, zoom)), animated: false }), 60);
    setZoom(1);
  }, [zoom]);
  // The screen's height and where the text starts: a short page's editor fills the rest.
  const [viewport, setViewport] = useState(0);
  const [editorTop, setEditorTop] = useState(0);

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
  const { onEditorReady } = pageInk;
  const onReady = useCallback(
    (key: string, instance: string) => {
      if (started.current.has(key)) remounted();
      else started.current.add(key);
      // Its handle exists now: the page's ink goes in whole to an editor that started afresh.
      onEditorReady(instance);
    },
    [remounted, onEditorReady],
  );

  const openRecord = useCallback(
    (next: PageTarget) => {
      haptics.tap();
      // A meeting's notes load with their screen.
      if (next.kind === 'page' || next.kind === 'task') prefetch({ kind: next.kind, id: next.id });
      router.push(pageHref(next));
    },
    [prefetch],
  );
  const openPage = useCallback((pageId: string) => openRecord({ kind: 'page', id: pageId }), [openRecord]);
  const openMention = useCallback((mention: PageMentionTarget) => {
    if (mention.kind === 'page' || mention.kind === 'task' || mention.kind === 'meeting') return openRecord({ kind: mention.kind, id: mention.id });
    if (mention.kind === 'file') return router.push({ pathname: '/file/[id]', params: { id: mention.id } });
    if (mention.kind === 'diagram') return router.push({ pathname: '/pages/diagram/[diagramId]', params: { diagramId: mention.id } });
    // A person, project…: the phone has no screen for it, the web does.
    const url = mentionWebUrl(mention);
    if (url) void WebBrowser.openBrowserAsync(url);
  }, [openRecord]);
  const onSuggest = useCallback((next: PageSuggestion | null) => setSuggestion(next), []);

  /** `/` Page and + Page: a page inside this one, linked where the caret is, then opened. */
  function newSubPage(from: 'suggestion' | 'insert') {
    // A project's page and a meeting's notes have no pages inside them (`/` offers no Page there).
    if (createPage.isPending || target.kind === 'project' || target.kind === 'meeting') return;
    createPage.mutate({ kind: target.kind, id: target.id }, {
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

  /**
   * Insert, from the toolbar or (keyboard down) the sheet: the keyboard cannot be raised from
   * native (iOS shows it only for a tap inside the web view). A block goes after the caret's
   * block, or at the end of a page not yet touched; a tap on it then starts writing.
   */
  function pickInsert(row: SuggestionRow) {
    setPanel(null);
    if (!row.choice) return;
    if (row.choice.type === 'newPage') return newSubPage('insert');
    if (row.choice.type === 'block') command('insertBlock', row.choice.block);
    if (row.choice.type === 'removeSpace') command('removeSpace');
  }

  // Moved to Trash: nothing more is saved (the title field blurs as the screen goes).
  const gone = useRef(false);

  function saveTitle() {
    if (gone.current) return;
    const next = title.trim();
    if (!next || next === savedTitle) return setTypedTitle(null);
    const done = { onSettled: () => setTypedTitle(null), onError: (error: Error) => Alert.alert("Couldn't rename it", error.message || 'Try again.') };
    // A project's page is titled with the project's name.
    if (isProject) updateProject.mutate({ id: target.id, change: { name: next } }, done);
    else if (isMeeting) renameMeeting.mutate({ id: target.id, title: next }, done);
    else rename.mutate(next, done);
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

  const [deleted, setDeleted] = useState(false);
  const disablePrevention = usePreventRemove((busy || unsaved || titleDirty) && !exit && !deleted, ({ repeat }) => {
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

  // A copy (Duplicate) reads the saved page: save the last edits first.
  const busyNow = useRef(busy);
  const pendingNow = useRef(Boolean(ui?.pending));
  const unsavedNow = useRef(unsaved);
  useEffect(() => {
    busyNow.current = busy;
    pendingNow.current = Boolean(ui?.pending);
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
    if (unsavedNow.current) return "Your last edits aren't saved. Save them first, then try again.";
    if (busyNow.current) return 'Still saving the page. Try again in a moment.';
    return null;
  }, [command]);

  /** Moved to Trash: leave at once, whatever was still being typed. */
  function leaveDeleted() {
    gone.current = true;
    Keyboard.dismiss();
    setDeleted(true);
    disablePrevention();
    goBackOr('/pages');
    onDeleted();
  }

  /** The Ensemble mark: assign this task to an agent (run profiles, or a setup of its own). */
  function assign() {
    command('flush');
    router.push({ pathname: '/assign', params: { taskId: target.id } });
  }

  // A save that needs the person (failed, or someone else saved first): a light warning.
  const needsYou = state.status === 'failed' || state.status === 'conflict';
  useEffect(() => {
    if (needsYou) haptics.warning();
  }, [needsYou]);

  // Ink that isn't saved yet says so, as the web's status line does (a page whose ink is saved shows nothing).
  const inkProblem = pageInk.loadFailed
    ? INK_LOAD_FAILED
    : pageInk.status === 'device' ? 'Ink saved on this device. It goes up when you are back online.' : pageInk.status === 'failed' ? `Ink couldn't be saved.${pageInk.reason ? ` ${pageInk.reason}` : ''}` : pageInk.status === 'off' ? 'Drawing is turned off in this space. Your ink stays on this device.' : null;

  // The ink's status floats beside the bar (on its side towards the middle), so it never moves the text. Lost marks
  // are an edit (Show, Delete): not with drawing tools hidden here.
  const lost = pageInk.tools ? (pageInk.state?.lost ?? 0) : 0;
  const inkStatus =
    pageInk.active && editable && (lost || inkProblem) ? (
      <PageInkStatus
        lost={lost}
        problem={inkProblem}
        failed={pageInk.loadFailed || pageInk.status === 'failed'}
        onShow={() => pageInk.command({ type: 'showLost' })}
        onDelete={() => pageInk.command({ type: 'deleteLost' })}
        onRetry={pageInk.loadFailed ? pageInk.retryLoad : undefined}
      />
    ) : null;
  // The pen bar's free area: under the header, clear of the sides, over the home indicator, the floating buttons and
  // the save banner (a phone), and over the keyboard and its toolbar while typing.
  const paneWidth = usePaneWidth();
  const column = Math.min(paneWidth, size.readable);
  const [bannerHeight, setBannerHeight] = useState(0);
  // Each side: the safe area (a landscape iPhone's notch), and at least the bar's margin.
  const barMargin = split ? space.lg : INK_ROW_MARGIN;
  const barArea = {
    top: headerOverlap + space.sm,
    left: Math.max(insets.left, barMargin),
    right: Math.max(insets.right, barMargin),
    bottom: editing ? keyboardHeight + overlayHeight + space.sm : insets.bottom + 10 + (split ? 0 : FLOAT_BAR + space.sm) + (bannerHeight ? bannerHeight + space.sm : 0),
  };
  // A bar at the top floats on the title's line; while the page can take ink the title makes way for it (from the
  // start, so nothing moves when the first stroke brings the bar): it stops short of the bar, or moves below it.
  const barPlace = useInkBarPlace('page');
  const barFolded = useInkBarPlaces((store) => store.folded.page ?? false);
  const titleSpace = (() => {
    if (!pageInk.tools || barPlace.edge !== 'top') return { left: 0, right: 0, top: 0 };
    const room = paneWidth - barArea.left - barArea.right;
    const bar = barFolded ? PILL_SIZE : { width: barLayout({ room, vertical: false, draw: true, inlineAllowed: false, eraserModes: 2, pencilSwitch: Boolean(pageInk.state?.penSeen) }).length, height: BAR_HEIGHT };
    const at = barOrigin(barPlace, { width: paneWidth, height: 1000 }, { ...barArea, bottom: 0 }, bar);
    const titleStart = (paneWidth - column) / 2 + SIDE;
    return titleRoom({ start: titleStart, end: titleStart + column - 2 * SIDE }, { start: at.x, end: at.x + bar.width }, bar.height);
  })();
  // VoiceOver hears when ink isn't saved (an alert role is not read out on iOS).
  useEffect(() => {
    if (inkProblem) AccessibilityInfo.announceForAccessibility(inkProblem);
  }, [inkProblem]);

  // Room under the text: for the bar while the keyboard is down, for the keyboard and its toolbar while typing.
  const restingBottom = FLOAT_BAR + insets.bottom + space.lg;
  const bottomSpace = editing ? keyboardHeight + overlayHeight + space.xl : restingBottom;
  // A short page's editor reaches the bottom of the screen: a tap anywhere below the text writes.
  // (On iOS the scroll view's insets add the header and the home indicator.)
  const fill = Math.max(0, Math.floor(viewport - editorTop - restingBottom - (process.env.EXPO_OS === 'ios' ? headerHeight + insets.bottom : 0)));
  // Once that room is there, the caret's line can scroll up above the keyboard and the list on it.
  useEffect(() => {
    if (editing) keepCaretVisible();
  }, [editing, bottomSpace, keepCaretVisible]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Stack.Screen
        options={{
          ...headerRightButtons(() => (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {split && isTask ? (
                <FloatingButton label="Assign to an agent" hint="Choose a run profile or an agent for this task" onPress={assign} diameter={size.iconButton}>
                  <AgentGlyph engine="ensemble" size={22} />
                </FloatingButton>
              ) : null}
              {split && editable && state.ready ? <GlassButton icon="insertBlock" label="Insert a block" onPress={() => setPanel('insert')} /> : null}
              {/* Draw: a finger draws too (a pen draws without it). One quiet control, only with ink on and drawing tools shown here. */}
              {pageInk.tools && state.ready ? (
                <GlassButton
                  icon="draw"
                  label="Draw"
                  selected={pageInk.draw}
                  onPress={() => {
                    // Drawing with a finger, not typing: the keyboard goes, so the tools and Done show.
                    if (!pageInk.draw) {
                      command('blur');
                      Keyboard.dismiss();
                    }
                    pageInk.setDraw(!pageInk.draw);
                  }}
                />
              ) : null}
              <GlassButton icon="share" label="Share" onPress={() => void Share.share({ message: `${savedTitle || 'Page'}: ${pageWebUrl(target)}`, url: pageWebUrl(target) })} />
              {isNotes ? null : <GlassButton icon="more" label="More" onPress={() => setMenu(true)} />}
            </View>
          )),
        }}
      />
      <ScrollView
        ref={scroll}
        // A stroke in progress holds the page still (a pen drag never scrolls it; the device check confirms the default),
        // and Draw holds it for the whole session: a finger then draws, and Done gives scrolling back.
        // Two fingers pinching hold it still too (the editor zooms and pans under them).
        scrollEnabled={pageInk.scrollable && !pinching}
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
          setViewport(event.nativeEvent.layout.height);
        }}
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={readableContent}>
        <View style={{ paddingHorizontal: SIDE, paddingTop: space.sm + titleSpace.top }}>
          {icon ? <Icon name={icon} size={40} color={colors.tx2} /> : null}
          {isNotes ? (
            <AppText variant="caption" style={{ marginBottom: space.xs }}>
              {isMeeting ? 'Meeting notes' : 'Project'}
            </AppText>
          ) : null}
          {titleKnown ? (
            <TextInput
              ref={titleInput}
              value={title}
              onChangeText={setTypedTitle}
              onBlur={saveTitle}
              onSubmitEditing={() => Keyboard.dismiss()}
              editable={!(isMeeting ? meeting.isPending : isProject ? project.isPending : isTask ? task.isPending : page.isPending)}
              multiline
              scrollEnabled={false}
              submitBehavior="blurAndSubmit"
              returnKeyType="done"
              maxLength={TITLE_MAX}
              placeholder={NEW_PAGE_TITLE}
              placeholderTextColor={colors.mu2}
              accessibilityLabel={isProject ? 'Project name' : isMeeting ? 'Meeting title' : 'Title'}
              style={[type.pageTitle, { marginTop: icon ? space.md : 0, marginBottom: 14, marginLeft: titleSpace.left, marginRight: titleSpace.right, padding: 0 }]}
            />
          ) : (
            <View style={{ marginTop: icon ? space.md : 0, marginBottom: 14, marginLeft: titleSpace.left, marginRight: titleSpace.right, height: type.pageTitle.lineHeight, justifyContent: 'center' }}>
              <LoadingSkeleton height={26} width="70%" />
            </View>
          )}
          {isMeeting ? (
            meeting.data ? <MeetingProperties meeting={meeting.data} /> : <PropertiesSkeleton rows={3} />
          ) : target.kind === 'project' ? null : (isTask ? task.data : page.data) ? (
            <PageProperties target={{ kind: target.kind, id: target.id }} task={task.data} runs={runs.data} pageLabels={page.data?.labels} labels={labels} />
          ) : (
            <PropertiesSkeleton rows={isTask ? 4 : 1} />
          )}
          <View style={{ height: 1, backgroundColor: colors.line, marginTop: space.md, marginBottom: space.lg }} />
          {notesOnly ? (
            <View style={{ marginBottom: space.md, gap: space.sm, alignItems: 'flex-start' }}>
              <AppText variant="caption">
                {version?.unreadable
                  ? "The phone can't read this project's page, so its notes show here. Edit it on the web."
                  : `${isProject ? 'This project has notes but no page yet.' : 'This task has notes but no page yet.'} Edit it on the web, which turns the notes into a page.`}
              </AppText>
              <BannerButton label="Open on the web" onPress={() => void WebBrowser.openBrowserAsync(pageWebUrl(target))} />
            </View>
          ) : null}
        </View>
        <View
          onLayout={(event) => {
            metrics.current.editorTop = event.nativeEvent.layout.y;
            setEditorTop(event.nativeEvent.layout.y);
          }}>
          {notesOnly ? (
            <View style={{ paddingHorizontal: SIDE }}>
              <MarkdownView source={(isProject ? project.data?.notes : taskPage.data?.notes) ?? ''} />
            </View>
          ) : state.ready ? (
            <EditorHost
              handleRef={editor}
              content={state.loaded}
              contentKey={`${target.kind}:${target.id}:${state.loads}`}
              editable={editable}
              placeholder="Type / for blocks, @ to mention"
              emptyPlaceholder="Start writing, or type / for blocks"
              inset={EDITOR_INSET}
              minHeight={fill}
              onChange={edit}
              onStateChange={onEditorState}
              onReady={onReady}
              onSuggest={onSuggest}
              onOpenPage={openPage}
              onOpenMention={openMention}
              loadImage={fetchPageImage}
              ink={pageInk.ink}
              onInk={pageInk.onInk}
              onInkState={pageInk.onInkState}
              onInkBusy={pageInk.onInkBusy}
              onInkMode={pageInk.onInkMode}
              onInkLoaded={pageInk.onInkLoaded}
              // Two fingers zoom unless a finger draws (Draw with Pencil only off, or no pen seen yet).
              zoomable={!(pageInk.ink && fingersDrawIn(pageInk.ink.mode, pageInk.ink.pencilOnly, pageInk.ink.penSeen))}
              resetZoom={resetZoom}
              onZoom={onZoom}
              onPinch={setPinching}
            />
          ) : (
            <EditorSkeleton />
          )}
        </View>
        {/* Room to scroll the last line above the bar, or the keyboard and its toolbar. */}
        <View style={{ height: bottomSpace }} />
      </ScrollView>

      {editing ? (
        <KeyboardStickyView offset={{ closed: 0, opened: 0 }} style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
          <View ref={overlayRef} onLayout={onOverlayLayout}>
            <SaveBanner status={state.status} error={state.error} onRetry={retry} onReload={() => void reload()} onKeep={() => void overwrite()} />
            {panel === 'insert' ? <SuggestionList title="Add a block" rows={insertRows({ pages: !isNotes, spaces, inSpace: ui?.inSpace, spaceHasText: ui?.spaceHasText })} onPick={pickInsert} onClose={() => setPanel(null)} /> : null}
            {panel === 'style' ? <StylePanel
                ui={ui}
                onMark={(mark) => command('toggleMark', mark)}
                onBlock={(block) => command('setBlock', block)}
                onHighlight={(color) => command('setHighlight', color)}
                onRemoveHighlight={() => command('unsetHighlight')}
              /> : null}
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
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 10 }}>
          <View pointerEvents="box-none" onLayout={(event) => setBannerHeight(Math.round(event.nativeEvent.layout.height))}>
            <SaveBanner status={state.status} error={state.error} onRetry={retry} onReload={() => void reload()} onKeep={() => void overwrite()} />
          </View>
          <View pointerEvents="box-none" style={{ flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: space.sm + 2, paddingHorizontal: space.screen }}>
            {isTask && !split ? (
              <FloatingButton label="Assign to an agent" hint="Choose a run profile or an agent for this task" onPress={assign}>
                <AgentGlyph engine="ensemble" size={24} />
              </FloatingButton>
            ) : null}
            {editable && state.ready && !split ? (
              <FloatingButton label="Insert a block" onPress={() => setPanel('insert')}>
                <Icon name="insertBlock" size={20} />
              </FloatingButton>
            ) : null}
          </View>
        </View>
      )}

      <PageSheet visible={!editing && panel === 'insert'} title="Insert a block" subtitle={ui?.inSpace ? 'Add a block after the line you were on, or remove this writing space.' : 'It goes after the line you were on. Tap it to write.'} onClose={() => setPanel(null)} closeButton>
        <SuggestionList title="Blocks" rows={insertRows({ pages: !isNotes, spaces, inSpace: ui?.inSpace, spaceHasText: ui?.spaceHasText })} onPick={pickInsert} onClose={() => setPanel(null)} bare />
      </PageSheet>

      {/* The pen bar: an iPad's under the header at its trailing end under Draw, a phone's at the bottom where the hand
          is, until it is dragged elsewhere. It floats and takes no room from the page. */}
      <InkBar
        context="page"
        area={barArea}
        shown={pageInk.toolsShown}
        state={pageInk.state}
        mode={pageInk.mode}
        onCommand={pageInk.command}
        onDone={() => pageInk.setDraw(false)}
        status={inkStatus}
        onBackground={pageInk.setBackground ? () => setPaperSheet(true) : undefined}
      />
      <ZoomBadge zoom={zoom} onReset={backTo100} top={headerOverlap + space.sm} left={Math.max(insets.left, space.md)} />
      {pageInk.setBackground ? <BackgroundSheet visible={paperSheet} value={pageInk.background} onPick={pageInk.setBackground} onClose={() => setPaperSheet(false)} /> : null}

      {target.kind === 'project' || target.kind === 'meeting' ? null : (
        <PageMenu
          target={{ kind: target.kind, id: target.id }}
          task={task.data}
          visible={menu}
          onClose={() => setMenu(false)}
          waitForSaved={waitForSaved}
          onDeleted={leaveDeleted}
          background={pageInk.setBackground ? { label: DRAWING_BACKGROUND_LABELS[pageInk.background], onOpen: () => setPaperSheet(true) } : undefined}
        />
      )}

      {/* "Link copied.", "Moved to Reading.": just above the buttons at the bottom right. */}
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, height: 120, bottom: insets.bottom + 10 + FLOAT_BAR + space.sm - space.xl }}>
        <PagesSnackbar tabBar={false} />
      </View>
    </View>
  );
}

/** A page with nothing in it: no blocks, or empty paragraphs only. */
function isEmptyDoc(doc: { content?: readonly { type: string; content?: readonly unknown[] }[] } | null): boolean {
  return !doc?.content?.length || doc.content.every((block) => block.type === 'paragraph' && !block.content?.length);
}

/** A round glass button at the bottom right while the keyboard is down. */
function FloatingButton({ label, hint, onPress, children, diameter = FLOAT_BAR }: { label: string; hint?: string; onPress: () => void; children: ReactNode; diameter?: number }) {
  return (
    <GlassSurface interactive fill="glass" style={{ width: diameter, height: diameter, borderRadius: diameter / 2 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={hint}
        hitSlop={4}
        onPress={() => {
          haptics.tap();
          onPress();
        }}
        style={({ pressed }) => ({ flex: 1, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
        {children}
      </Pressable>
    </GlassSurface>
  );
}

/** Property rows to come: a label and a value each. */
function PropertiesSkeleton({ rows }: { rows: number }) {
  return (
    <View style={{ gap: 0 }}>
      {Array.from({ length: rows }, (_, row) => (
        <View key={row} style={{ minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 9 }}>
          <View style={{ width: 120 }}>
            <LoadingSkeleton height={14} width={78} />
          </View>
          <LoadingSkeleton height={14} width={row % 2 ? '38%' : '30%'} />
        </View>
      ))}
    </View>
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

/** The page was deleted (or is in Trash): a plain note and Back, not the green "all clear" mark. */
function PageGone({ message }: { message?: string }) {
  return (
    <View style={{ alignItems: 'center', paddingHorizontal: 40, gap: 10 }}>
      <View style={{ width: 96, height: 96, borderRadius: 48, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.s1, alignItems: 'center', justifyContent: 'center', marginBottom: space.lg }}>
        <Icon name="document" size={40} color={colors.mu} />
      </View>
      <AppText variant="emptyTitle" style={{ textAlign: 'center' }}>
        This page is gone
      </AppText>
      <AppText variant="nodeBubble" style={{ color: colors.mu, textAlign: 'center' }}>
        {message || 'It was deleted, or it is in Trash.'}
      </AppText>
      <Pressable
        accessibilityRole="button"
        onPress={() => goBackOr('/pages')}
        style={({ pressed }) => ({ marginTop: space.md, height: 44, paddingHorizontal: 18, borderRadius: radius.capsule, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? colors.s3 : colors.s2 })}>
        <AppText variant="callout" style={{ fontWeight: '600', color: colors.tx }}>
          Back
        </AppText>
      </Pressable>
    </View>
  );
}
