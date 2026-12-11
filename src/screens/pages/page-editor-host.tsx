import { memo, startTransition, useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import type { PageEditorHandle } from '@/dom/page-editor/commands';
import PageEditor, { type PageEditorProps } from '@/dom/page-editor/page-editor';
import type { DOMProps } from 'expo/dom';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

/**
 * The page's TipTap editor (a DOM component: a web view on the phone) inside the native page.
 *
 * Why it mounts a moment after the screen: React Native mounts native views at the end of the
 * JS task that rendered them, while Expo's DOM wrapper sends the web view its props from a
 * `useEffect` (`injectJavaScript`, which finds the web view by its tag at once). When the
 * editor appears in a synchronous render (the tap that opened the page, or the page's data
 * arriving through React Query), React runs that effect in the same task, before the web view
 * exists, and the call fails: "Unable to find the 'DomWebView' view with tag …". Mounting the
 * editor on its own, in a transition started from a timer, puts its first commit in a later
 * task and its effects in the one after it, when the web view is there.
 *
 * Why it sizes itself: with `matchContents`, every change of the content's height re-renders
 * Expo's wrapper, which sends every prop (the whole page) into the web view again. Here the
 * editor reports its height (`onHeight`) and only this native box changes.
 *
 * Why the content goes in once: Expo's wrapper sends every prop through `injectJavaScript` on
 * each of its renders (three or four times while a web view starts). The content goes with a
 * new `contentKey` only; once the editor has loaded that key (`onReady`), it is left out.
 *
 * Until the editor says it is ready, lines of skeleton cover it (the web view is starting).
 * If it never starts (the web view's bundle did not load), "Try again" mounts it afresh.
 *
 * Commands go through `handleRef`, which follows this mount's own ref: a remounted editor never
 * keeps the old web view's ref, and commands before the web view is ready do nothing.
 */

/** Room for a couple of lines until the editor reports its height. */
const FIRST_HEIGHT = 120;
/** After this long without the editor, offer to start it again. */
const SLOW_MS = 10_000;

const DomEditor = memo(PageEditor);

const DOM: DOMProps = {
  scrollEnabled: false,
  bounces: false,
  // The native page scrolls and keeps the caret above the keyboard; the web view never shifts its own content.
  contentInsetAdjustmentBehavior: 'never',
  automaticallyAdjustsScrollIndicatorInsets: false,
  // The page's own toolbar sits above the keyboard instead of the web form bar (‹ › Done).
  hideKeyboardAccessoryView: true,
  style: { flex: 1, backgroundColor: colors.bg },
};

export type EditorHostProps = Omit<PageEditorProps, 'ref' | 'dom' | 'onHeight'> & {
  /** Set while this editor is mounted: the commands for the toolbar. */
  handleRef: RefObject<PageEditorHandle | null>;
  /** At least this tall (a short page fills the screen, so a tap anywhere on it writes). */
  minHeight?: number;
};

/** Mounts its children one task after the screen, outside any synchronous render (see above). */
function useMountedLater(): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => startTransition(() => setShown(true)), 0);
    return () => clearTimeout(timer);
  }, []);
  return shown;
}

export const EditorHost = memo(function EditorHost({ handleRef, minHeight = 0, content, contentKey, onReady, ...props }: EditorHostProps) {
  const shown = useMountedLater();
  const inner = useRef<PageEditorHandle>(null);
  const [height, setHeight] = useState(FIRST_HEIGHT);
  const onHeight = useCallback((next: number) => setHeight(Math.max(40, Math.ceil(next))), []);

  // This web view's start: `mount` goes up for "Try again"; `ready` once the editor is there;
  // `loadedKey` is the content it has loaded, so the content is sent only with a new key.
  const [mount, setMount] = useState(0);
  const [ready, setReady] = useState(false);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);

  const latestReady = useRef(onReady);
  useLayoutEffect(() => {
    latestReady.current = onReady;
  });
  const handleReady = useCallback((key: string, instance: string) => {
    setReady(true);
    setSlow(false);
    setLoadedKey(key);
    void latestReady.current?.(key, instance);
  }, []);

  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, [ready, mount]);

  const retry = useCallback(() => {
    haptics.tap();
    // Expo's wrapper sets its command handle only on an empty ref: the new web view needs its own.
    inner.current = null;
    setSlow(false);
    setReady(false);
    setLoadedKey(null);
    setHeight(FIRST_HEIGHT);
    setMount((value) => value + 1);
  }, []);

  // A command reaches the web view only once Expo has its handle; before that it does nothing.
  const [commands] = useState(
    () =>
      new Proxy({} as PageEditorHandle, {
        get: (_target, name) =>
          (...args: unknown[]) => {
            const method = (inner.current as Record<string | symbol, unknown> | null)?.[name];
            if (typeof method === 'function') (method as (...values: unknown[]) => void)(...args);
          },
      }),
  );
  useEffect(() => {
    handleRef.current = commands;
    return () => {
      if (handleRef.current === commands) handleRef.current = null;
    };
  }, [handleRef, commands]);

  const sendContent = loadedKey !== contentKey;
  return (
    <View style={{ height: Math.max(height, minHeight), backgroundColor: colors.bg }}>
      {shown ? (
        <DomEditor
          key={mount}
          ref={inner}
          {...props}
          contentKey={contentKey}
          content={sendContent ? content : undefined}
          onReady={handleReady}
          onHeight={onHeight}
          dom={DOM}
        />
      ) : null}
      {ready ? null : (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.bg }}>
          <EditorSkeleton slow={slow} onRetry={retry} />
        </View>
      )}
    </View>
  );
});

/**
 * Lines of text to come, where the editor will be: while the page loads, and while the
 * editor's web view starts. With `slow`, why it may not have opened and Try again.
 */
export function EditorSkeleton({ slow = false, onRetry }: { slow?: boolean; onRetry?: () => void }) {
  return (
    <View accessibilityLabel="Loading the page" style={{ paddingHorizontal: 22, gap: space.md }}>
      <LoadingSkeleton height={16} />
      <LoadingSkeleton height={16} width="92%" />
      <LoadingSkeleton height={16} width="64%" />
      {slow && onRetry ? (
        <View style={{ marginTop: space.md, gap: space.sm, alignItems: 'flex-start' }}>
          <AppText variant="caption">The editor is taking a while to open. Check the connection, then try again.</AppText>
          <Pressable
            accessibilityRole="button"
            onPress={onRetry}
            style={({ pressed }) => ({ height: 36, paddingHorizontal: 15, borderRadius: radius.capsule, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? colors.s3 : colors.s2 })}>
            <AppText variant="chipTitle">Try again</AppText>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
