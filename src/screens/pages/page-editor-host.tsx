import { memo, startTransition, useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { View } from 'react-native';

import type { PageEditorHandle } from '@/dom/page-editor/commands';
import PageEditor, { type PageEditorProps } from '@/dom/page-editor/page-editor';
import type { DOMProps } from 'expo/dom';
import { colors } from '@/theme';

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
 * Commands go through `handleRef`, which follows this mount's own ref: a remounted editor never
 * keeps the old web view's ref, and commands before the web view is ready do nothing.
 */

/** Room for a couple of lines until the editor reports its height. */
const FIRST_HEIGHT = 120;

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

export const EditorHost = memo(function EditorHost({ handleRef, ...props }: EditorHostProps) {
  const shown = useMountedLater();
  const inner = useRef<PageEditorHandle>(null);
  const [height, setHeight] = useState(FIRST_HEIGHT);
  const onHeight = useCallback((next: number) => setHeight(Math.max(40, Math.ceil(next))), []);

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

  return <View style={{ height, backgroundColor: colors.bg }}>{shown ? <DomEditor ref={inner} {...props} onHeight={onHeight} dom={DOM} /> : null}</View>;
});
