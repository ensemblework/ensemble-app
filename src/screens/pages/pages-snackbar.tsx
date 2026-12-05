import { useEffect } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { create } from 'zustand';

import { AppText } from '@/components/app-text';
import { useAboveTabBar } from '@/components/tab-bar-inset';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

/**
 * The Pages tab's snackbar: one line at the bottom after a change, with one action (Undo after a
 * delete, Open after a new card). It stays 5 seconds, or until the next one replaces it. Any
 * screen of the Pages tab can show one (`showPagesSnackbar`), also just before going back (the
 * page screen after a delete): the screen under it draws it.
 */
export type PagesSnackbarAction = { label: string; run: () => void };
type Snackbar = { id: number; message: string; action?: PagesSnackbarAction };

const useSnackbar = create<{ current: Snackbar | null }>()(() => ({ current: null }));

let next = 0;

export function showPagesSnackbar(message: string, action?: PagesSnackbarAction) {
  next += 1;
  useSnackbar.setState({ current: { id: next, message, action } });
  // VoiceOver has no live regions (Android reads `accessibilityLiveRegion`).
  if (process.env.EXPO_OS === 'ios') AccessibilityInfo.announceForAccessibility(action ? `${message} ${action.label} is available.` : message);
}

export function hidePagesSnackbar() {
  useSnackbar.setState({ current: null });
}

const SHOWN_MS = 5000;

/** Draw once per screen, last, so it floats over the content; `tabBar`: the screen shows the tab bar under it. */
export function PagesSnackbar({ tabBar = true }: { tabBar?: boolean }) {
  const current = useSnackbar((state) => state.current);
  const aboveBar = useAboveTabBar(space.md);
  const bottom = tabBar ? aboveBar : space.xl;

  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(() => {
      if (useSnackbar.getState().current?.id === current.id) hidePagesSnackbar();
    }, SHOWN_MS);
    return () => clearTimeout(timer);
  }, [current]);

  if (!current) return null;
  return (
    <Animated.View
      key={current.id}
      entering={FadeInDown.duration(180)}
      exiting={FadeOutDown.duration(160)}
      accessibilityLiveRegion="polite"
      style={{ position: 'absolute', left: space.md, right: space.md, bottom, pointerEvents: 'box-none' }}>
      <View
        style={{
          minHeight: 48,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.md,
          paddingLeft: space.lg,
          paddingRight: current.action ? space.xs : space.lg,
          borderRadius: radius.md,
          borderCurve: 'continuous',
          backgroundColor: colors.s3,
          borderWidth: 1,
          borderColor: colors.glassLine,
          boxShadow: [{ offsetX: 0, offsetY: 8, blurRadius: 24, spreadDistance: -8, color: colors.shadow }],
        }}>
        <AppText variant="callout" numberOfLines={2} style={{ flex: 1, color: colors.tx, paddingVertical: space.sm }}>
          {current.message}
        </AppText>
        {current.action ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              const action = current.action!;
              hidePagesSnackbar();
              haptics.tap();
              action.run();
            }}
            hitSlop={6}
            style={({ pressed }) => ({ minHeight: 40, paddingHorizontal: space.md, justifyContent: 'center', borderRadius: radius.sm, backgroundColor: pressed ? colors.s2 : 'transparent' })}>
            <AppText variant="button" style={{ color: colors.blue }}>
              {current.action.label}
            </AppText>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
}
