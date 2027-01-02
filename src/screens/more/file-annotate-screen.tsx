import { useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import type { DOMProps } from 'expo/dom';
import { memo, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, ActivityIndicator, View } from 'react-native';

import { config } from '@/api/config';
import { useDocument, type FileRecord } from '@/api/hub/documents';
import { annotationKind, fileBase64, fileDrawApi, FILE_INK_PAGES_MAX } from '@/api/hub/file-ink';
import { useModuleOn, useShell } from '@/api/hub/shell';
import { AppText } from '@/components/app-text';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { headerRightButtons } from '@/components/header-buttons';
import { useHeaderOverlap } from '@/components/header-overlap';
import type { InkModeName, PageInkState } from '@/dom/page-editor/commands';
import FileAnnotate, { type FileAnnotateHandle } from '@/dom/file-annotate/file-annotate';
import { base64Parts } from '@/dom/file-annotate/file-pages';
import { noteDevicePen, useDeviceDrawingTools, useDeviceDrawingToolsOn, useDevicePen } from '@/stores/drawing-tools';
import { colors, radius, space } from '@/theme';

import { InkBar } from '../pages/ink-bar';
import { PageInkStatus } from '../pages/page-ink-tools';
import { PagesSnackbar } from '../pages/pages-snackbar';
import { ZoomBadge } from '../pages/zoom-badge';
import { drawingScope } from '../pages/use-whiteboard-sync';
import { useFileInk, type FileInkSummary } from './use-file-ink';

/**
 * A PDF or a picture with pen ink on it, on a tablet (docs/SYSTEM_DESIGN.md §3, "File annotation"; the web's
 * annotation on a file's screen). Annotate in the file's sheet (src/screens/more/open-file.ts) opens it. The file
 * downloads to the cache and its bytes go into the web view (src/dom/file-annotate), which draws the pages and the
 * ink; each page's ink is the file's drawing on the hub (`/api/drawings/file/:id`), saved through a `DrawingSync`
 * per page (use-file-ink.ts). A pen draws at once; Draw lets a finger draw too. The original file is never changed.
 */

const Annotate = memo(FileAnnotate);
const DOM: DOMProps = { scrollEnabled: false, bounces: false, contentInsetAdjustmentBehavior: 'never' };
/** The most of the file one message into the web view carries (base64 characters). */
const FILE_PART_CHARS = 1_000_000;

export function FileAnnotateScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const fileId = String(id ?? '');
  const file = useDocument(fileId);
  const title = file.data?.filename ?? 'File';
  const header = <Stack.Screen options={{ title, headerTitle: title }} />;
  const headerHeight = useHeaderOverlap();
  const kind = file.data ? annotationKind(file.data) : null;

  if (file.isError || (file.data && !kind)) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: headerHeight, justifyContent: 'center' }}>
        {header}
        <ErrorState
          title={file.isError ? "Couldn't open this file" : "This file can't be annotated"}
          body={file.isError ? 'Check the connection and try again.' : 'PDFs, slides and pictures can be annotated.'}
          onRetry={file.isError ? () => void file.refetch() : undefined}
        />
      </View>
    );
  }
  if (!file.data || !kind) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: headerHeight, justifyContent: 'center' }}>
        {header}
        <ActivityIndicator color={colors.mu} accessibilityLabel="Opening the file" />
      </View>
    );
  }
  // Another file in this screen starts afresh: a new web view, its own bytes, sizes and ink.
  return <Annotation key={file.data.id} file={file.data} kind={kind} />;
}

function Annotation({ file, kind }: { file: FileRecord; kind: 'pdf' | 'image' | 'slides' }) {
  const headerHeight = useHeaderOverlap();
  const shell = useShell();
  const accountId = shell.data?.user.id;
  const scope = config.useMocks ? 'mock' : accountId ? drawingScope(config.apiUrl, accountId) : null;
  // Ink needs the drawings module, as everywhere; without it the file only shows.
  const drawings = useModuleOn('drawings');
  const bytes = useQuery({
    queryKey: ['documents', 'annotate-bytes', file.id, file.byteSize],
    queryFn: () => fileBase64(file),
    // The bytes cross into the web view once; they are not kept after the screen closes.
    staleTime: Infinity,
    gcTime: 0,
    retry: 1,
  });

  const editor = useRef<FileAnnotateHandle | null>(null);
  const [api] = useState(fileDrawApi);
  const fileInk = useFileInk({ fileId: file.id, scope, on: drawings, api, editor });
  const [instance, setInstance] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [shownPage, setShownPage] = useState(0);
  // The pages' zoom (two fingers pinch them), for the zoom badge, and the badge's ask for 100%.
  const [zoom, setZoom] = useState(1);
  const [resetZoom, setResetZoom] = useState(0);
  const [inkState, setInkState] = useState<PageInkState | null>(null);
  const [draw, setDraw] = useState(false);
  // Drawing tools hidden on this device (from the bar's menu, say): the marks still show, and nothing draws.
  const tools = useDeviceDrawingToolsOn();
  const eraseMode = useDeviceDrawingTools((device) => device.eraseMode);
  const eraserSize = useDeviceDrawingTools((device) => device.eraserSize);
  // Pencil only, and whether a pen was ever used on this device (a pen seen on a page counts here too).
  const { pencilOnly, penSeen } = useDevicePen();
  const onInkState = useCallback((next: PageInkState) => {
    noteDevicePen(next.penSeen);
    setInkState(next);
  }, []);
  const inkOn = drawings && pageCount <= FILE_INK_PAGES_MAX;
  const mode: InkModeName = inkOn && tools ? (draw ? 'draw' : 'pen') : 'off';

  const { ready: inkReady, opened: inkOpened } = fileInk;
  const onReady = useCallback(
    (next: string) => {
      inkReady(next);
      setInstance(next);
    },
    [inkReady],
  );
  const onOpened = useCallback(
    (pages: { width: number; height: number }[]) => {
      inkOpened(pages);
      setPageCount(pages.length);
      setFailed(null);
    },
    [inkOpened],
  );
  const onFailed = useCallback((message: string) => setFailed(message), []);
  const onInkMode = useCallback((next: InkModeName) => setDraw(next === 'draw'), []);

  // The web view started (again) and the bytes are here: the file goes in, in parts.
  useEffect(() => {
    if (!instance || !bytes.data) return;
    const parts = base64Parts(bytes.data, FILE_PART_CHARS);
    const transfer = `${instance}-${Date.now()}`;
    parts.forEach((part, index) => editor.current?.filePart(transfer, index, parts.length, part));
  }, [instance, bytes.data]);

  const toolsShown = Boolean(inkOn && tools && inkState && (inkState.penSeen || mode === 'draw'));
  const problem = inkProblem(fileInk.summary);
  useEffect(() => {
    if (problem) AccessibilityInfo.announceForAccessibility(problem);
  }, [problem]);

  const command = useCallback((next: Parameters<FileAnnotateHandle['inkCommand']>[0]) => editor.current?.inkCommand(next), []);

  // Draw: a finger draws too (a pen draws without it). Shown once the file is open and takes ink.
  const headerRight = inkOn && tools && pageCount > 0 ? () => <GlassButton icon="draw" label="Draw" selected={draw} onPress={() => setDraw((on) => !on)} /> : undefined;
  const header: ReactNode = <Stack.Screen options={{ title: file.filename, headerTitle: file.filename, ...headerRightButtons(headerRight) }} />;

  const loadError = bytes.isError ? (bytes.error instanceof Error ? bytes.error.message : "The file couldn't be downloaded.") : null;
  if (loadError || failed) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: headerHeight, justifyContent: 'center' }}>
        {header}
        <ErrorState title="Couldn't open this file" body={loadError ?? failed ?? undefined} onRetry={loadError ? () => void bytes.refetch() : undefined} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {header}
      <View style={{ flex: 1, marginTop: headerHeight }}>
        <Annotate
          ref={editor}
          fileId={file.id}
          kind={kind}
          mediaType={file.mediaType}
          mode={mode}
          eraseMode={eraseMode}
          eraserSize={eraserSize}
          pencilOnly={pencilOnly}
          penSeen={penSeen}
          inkPagesMax={FILE_INK_PAGES_MAX}
          onReady={onReady}
          onOpened={onOpened}
          onFailed={onFailed}
          onPageNear={fileInk.pageNear}
          onPageShown={setShownPage}
          onInk={fileInk.ink}
          onInkState={onInkState}
          onInkMode={onInkMode}
          onZoom={setZoom}
          resetZoom={resetZoom}
          dom={DOM}
        />
      </View>

      {/* The pen bar floats under the header at its trailing end, under Draw, until moved, and takes no room from the pages. */}
      <InkBar
        context="file"
        area={{ top: headerHeight + space.sm, bottom: space.xl + 40, left: space.lg, right: space.lg }}
        shown={toolsShown}
        state={inkState}
        mode={mode}
        onCommand={command}
        onDone={() => setDraw(false)}
        paper="light"
        status={problem ? <PageInkStatus lost={0} problem={problem} failed={fileInk.summary.loadFailed || fileInk.summary.status === 'failed'} onShow={() => undefined} onDelete={() => undefined} onRetry={fileInk.summary.loadFailed ? fileInk.retryLoad : undefined} /> : null}
      />

      <ZoomBadge zoom={zoom} onReset={() => setResetZoom((seq) => seq + 1)} top={headerHeight + space.sm} left={space.lg} />

      {pageCount > 1 ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: space.xl, alignItems: 'center' }}>
          <View style={{ paddingHorizontal: space.md, paddingVertical: space.xs, borderRadius: radius.capsule, backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.line }}>
            <AppText variant="caption" style={{ color: colors.tx2 }}>
              {kind === 'slides' ? 'Slide' : 'Page'} {Math.min(shownPage + 1, pageCount)} of {pageCount}
            </AppText>
          </View>
        </View>
      ) : null}
      {pageCount > FILE_INK_PAGES_MAX ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: headerHeight + space.sm, alignItems: 'center' }}>
          <AppText variant="caption" style={{ color: colors.mu }}>
            This PDF has more than {FILE_INK_PAGES_MAX.toLocaleString('en-GB')} pages, so it can&apos;t be annotated.
          </AppText>
        </View>
      ) : null}

      <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, height: 120, bottom: space.xl + 40 }}>
        <PagesSnackbar tabBar={false} />
      </View>
    </View>
  );
}

/** The web's note when the file changed after its marks were made. */
export const FILE_CHANGED = 'This file changed after these marks were made, so they may not line up.';

/**
 * What the screen says about the file's ink: why it isn't saved (a file whose ink is saved shows nothing), or that
 * the file changed after its marks were made.
 */
export function inkProblem(summary: FileInkSummary): string | null {
  const unsaved = unsavedInk(summary);
  if (unsaved && summary.changed) return `${unsaved} ${FILE_CHANGED}`;
  return unsaved ?? (summary.changed ? FILE_CHANGED : null);
}

function unsavedInk(summary: FileInkSummary): string | null {
  if (summary.loadFailed) return "The file's ink couldn't be loaded.";
  if (summary.status === 'device') return 'Ink saved on this device. It goes up when you are back online.';
  if (summary.status === 'failed') return `Ink couldn't be saved.${summary.reason ? ` ${summary.reason}` : ''}`;
  if (summary.status === 'off') return 'Drawing is turned off in this space. Your ink stays on this device.';
  return null;
}
