import { Stack } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import type { DOMProps } from 'expo/dom';
import { memo, useEffect, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import { config } from '@/api/config';
import { useDiagram, useDiagramPicture } from '@/api/hub/diagrams';
import { SAVE_LABELS, type SaveStatus } from '@/api/hub/drawing-sync';
import { useShell } from '@/api/hub/shell';
import { useAdaptive } from '@/components/adaptive';
import { AppText } from '@/components/app-text';
import { ErrorState } from '@/components/error-state';
import { GlassButton } from '@/components/glass-button';
import { headerRightButtons } from '@/components/header-buttons';
import { useHeaderOverlap } from '@/components/header-overlap';
import { useHeaderTitleWidth } from '@/components/header-title-width';
import DiagramCanvas from '@/dom/diagram/diagram-canvas';
import { ZoomBadge } from '@/screens/pages/zoom-badge';
import { useDeviceDrawingTools, useDevicePen } from '@/stores/drawing-tools';
import { colors, space } from '@/theme';
import { DRAWING_BACKGROUND_LABELS } from '@/vendor/shared/drawing-backgrounds';

import { BackgroundSheet } from '../pages/background-picker';
import { InkBar, useInkBarPlace } from '../pages/ink-bar';
import { INK_ROW_MARGIN, PageInkStatus } from '../pages/page-ink-tools';
import { PagesSnackbar } from '../pages/pages-snackbar';
import { drawingScope } from '../pages/use-whiteboard-sync';
import { useDiagramInk } from './use-diagram-ink';

const Canvas = memo(DiagramCanvas);

/** Room above the picture for a pen bar at the top (its 54 pt and its margin). */
const INK_ROW_ROOM = 54 + space.sm + space.xs;

const DOM: DOMProps = {
  // The canvas scrolls the picture itself: a pen writes, a finger scrolls (or draws, with Draw on).
  scrollEnabled: false,
  bounces: false,
  contentInsetAdjustmentBehavior: 'never',
  automaticallyAdjustsScrollIndicatorInsets: false,
  hideKeyboardAccessoryView: true,
  style: { flex: 1, backgroundColor: colors.bg },
};

/** The header's title: the diagram's name, and under it whether its ink is saved. */
function HeaderTitle({ title, status, rightButtons }: { title: string; status: SaveStatus | null; rightButtons: number }) {
  const maxWidth = useHeaderTitleWidth(rightButtons, 260);
  return (
    <View style={{ alignItems: 'center', maxWidth }}>
      <AppText variant="headline" numberOfLines={1}>
        {title}
      </AppText>
      {status && status !== 'saved' ? (
        <AppText variant="caption" color={status === 'failed' ? 'red' : 'mu'} numberOfLines={1}>
          {SAVE_LABELS[status]}
        </AppText>
      ) : null}
    </View>
  );
}

/** The diagram on the web, where its text is edited. */
export function diagramWebUrl(diagramId: string): string {
  return `${config.webUrl}/diagrams/${encodeURIComponent(diagramId)}`;
}

/**
 * A block diagram (the web's /diagrams/:id): the hub's picture of it, as its editor lays it out, with the diagram's
 * pen ink on it (docs/SYSTEM_DESIGN.md §3, "Diagrams"). A pen writes on it at once; Draw lets a finger write too. Ink
 * inside a block hangs on that block, as on the web. The diagram's text, blocks and lines are edited on the web.
 */
export function DiagramScreen({ diagramId }: { diagramId: string }) {
  const insets = useSafeAreaInsets();
  const headerOverlap = useHeaderOverlap();
  const { split } = useAdaptive();
  const diagram = useDiagram(diagramId);
  const shell = useShell();
  const accountId = shell.data?.user.id;
  const scope = config.useMocks ? 'mock' : accountId ? drawingScope(config.apiUrl, accountId) : null;
  const ink = useDiagramInk({ diagramId, scope });
  // With the drawings module off the app draws no ink: the picture has it in.
  const picture = useDiagramPicture(diagramId, !ink.drawings, diagram.data?.version);
  const [unreadable, setUnreadable] = useState(false);
  const barPlace = useInkBarPlace('diagram');
  const [paperSheet, setPaperSheet] = useState(false);
  // The eraser's way is this device's (Settings has none: the bar's eraser options choose it).
  const eraseMode = useDeviceDrawingTools((device) => device.eraseMode);
  const eraserSize = useDeviceDrawingTools((device) => device.eraserSize);
  // The picture's zoom (two fingers pinch it), for the zoom badge, and the badge's ask for 100%.
  const [zoom, setZoom] = useState(1);
  const [resetZoom, setResetZoom] = useState(0);
  // Pencil only, and whether a pen was ever used on this device.
  const { pencilOnly, penSeen } = useDevicePen();

  // Each side: the safe area (a landscape iPhone's notch), and at least the bar's margin.
  const barMargin = split ? space.lg : INK_ROW_MARGIN;
  const title = diagram.data?.title?.trim() || 'Diagram';
  const openWeb = () => void WebBrowser.openBrowserAsync(diagramWebUrl(diagramId));
  const header = (
    <Stack.Screen
      options={{
        title,
        headerTitle: () => <HeaderTitle title={title} status={ink.status} rightButtons={diagram.data ? 1 + (ink.tools ? 1 : 0) + (ink.setBackground ? 1 : 0) : 0} />,
        ...headerRightButtons(diagram.data
          ? () => (
              <View style={{ flexDirection: 'row', gap: space.sm }}>
                {ink.tools ? <GlassButton icon="draw" label="Draw" selected={ink.draw} onPress={() => ink.setDraw(!ink.draw)} /> : null}
                {/* The web's diagram More menu has Background; the app's header has no menu, so it is a button here. */}
                {ink.setBackground ? <GlassButton icon="inkBackground" label={`Background: ${DRAWING_BACKGROUND_LABELS[ink.background]}`} onPress={() => setPaperSheet(true)} /> : null}
                <GlassButton icon="openExternal" label="Edit on the web" onPress={openWeb} />
              </View>
            )
          : undefined),
      }}
    />
  );

  // Ink that isn't saved says so, as on a page (ink that is saved shows nothing).
  const inkProblem = ink.status === 'device' ? 'Ink saved on this device. It goes up when you are back online.' : ink.status === 'failed' ? `Ink couldn't be saved.${ink.statusReason ? ` ${ink.statusReason}` : ''}` : ink.status === 'off' ? 'Drawing is turned off in this space. Your ink stays on this device.' : null;
  useEffect(() => {
    if (inkProblem) AccessibilityInfo.announceForAccessibility(inkProblem);
  }, [inkProblem]);

  if (diagram.isError && !diagram.data) {
    const gone = diagram.error instanceof ApiError && diagram.error.status === 404;
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: headerOverlap, justifyContent: 'center' }}>
        <Stack.Screen options={{ title: 'Diagram' }} />
        <ErrorState
          title={gone ? 'Diagram not available' : "Couldn't open this diagram"}
          body={gone ? 'It may have been deleted, it is in another space, or diagrams are off in this space.' : undefined}
          onRetry={gone ? undefined : () => void diagram.refetch()}
        />
      </View>
    );
  }
  if ((picture.isError && !picture.data) || unreadable) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: headerOverlap, justifyContent: 'center' }}>
        {header}
        <ErrorState
          title="Couldn't draw this diagram"
          body={unreadable ? 'Its picture came back in a form the app cannot show. Open it on the web.' : undefined}
          onRetry={
            unreadable
              ? undefined
              : () => {
                  void picture.refetch();
                }
          }
        />
      </View>
    );
  }
  // The diagram's ink could not be read (offline, a server error): the picture shows, and why the pen waits.
  const inkWaiting = ink.active && !ink.ready && ink.reason ? `Ink isn't shown yet. ${ink.reason}` : null;

  // Lost marks are an edit (Show, Delete): not with drawing tools hidden here.
  const lost = ink.tools ? (ink.state?.lost ?? 0) : 0;
  const status =
    ink.ready && (lost || inkProblem) ? (
      <PageInkStatus lost={lost} problem={inkProblem} failed={ink.status === 'failed'} onShow={() => ink.send({ type: 'showLost' })} onDelete={() => ink.send({ type: 'deleteLost' })} />
    ) : inkWaiting ? (
      <PageInkStatus lost={0} problem={inkWaiting} failed onShow={() => undefined} onDelete={() => undefined} onRetry={ink.retry} />
    ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {header}
      <View style={{ flex: 1, marginTop: headerOverlap }}>
        {picture.data ? (
          <Canvas
            svg={picture.data}
            ink={ink.ink}
            mode={ink.mode}
            eraseMode={eraseMode}
            eraserSize={eraserSize}
            pencilOnly={pencilOnly}
            penSeen={penSeen}
            paper={ink.drawings ? ink.background : 'none'}
            command={ink.command}
            onInk={ink.onInk}
            onInkState={ink.onInkState}
            onInkBusy={ink.onInkBusy}
            onInkMode={ink.onInkMode}
            onUnreadable={() => setUnreadable(true)}
            onZoom={setZoom}
            resetZoom={resetZoom}
            // A bar at the top floats under the header; the picture starts below it from the start, so nothing moves.
            insetTop={ink.tools && barPlace.edge === 'top' ? INK_ROW_ROOM : 0}
            dom={DOM}
          />
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color={colors.mu} accessibilityLabel="Drawing the diagram" />
          </View>
        )}
      </View>

      {/* The pen bar: an iPad's under the header at its trailing end under Draw, a phone's at the bottom, until moved. */}
      <InkBar
        context="diagram"
        area={{ top: headerOverlap + space.sm, bottom: insets.bottom + 10, left: Math.max(insets.left, barMargin), right: Math.max(insets.right, barMargin) }}
        shown={ink.toolsShown}
        state={ink.state}
        mode={ink.mode}
        onCommand={ink.send}
        onDone={() => ink.setDraw(false)}
        status={status}
        onBackground={ink.setBackground ? () => setPaperSheet(true) : undefined}
      />
      <ZoomBadge zoom={zoom} onReset={() => setResetZoom((seq) => seq + 1)} top={headerOverlap + space.sm + (ink.tools && barPlace.edge === 'top' ? INK_ROW_ROOM : 0)} left={Math.max(insets.left, barMargin)} />
      {ink.setBackground ? <BackgroundSheet visible={paperSheet} value={ink.background} onPick={ink.setBackground} onClose={() => setPaperSheet(false)} /> : null}

      <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, height: 120, bottom: insets.bottom + 10 }}>
        <PagesSnackbar tabBar={false} />
      </View>
    </View>
  );
}
