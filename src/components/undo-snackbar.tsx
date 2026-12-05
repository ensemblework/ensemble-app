import { useEffect } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { AppText } from '@/components/app-text';
import { colors, radius, size, space } from '@/theme';
import { haptics } from '@/utils/haptics';

/**
 * A short note at the bottom of the screen after an action, with Undo when it can be undone
 * ("Moved to Trash. Undo"), as the web's toast. One at a time: a new one replaces the last.
 * It stays a few seconds, above the tab bar, and outlives the screen that showed it (Delete
 * goes back to the list). Mount `<UndoSnackbar />` once, in the root layout; call `showUndo`
 * or `showSnackbar` from anywhere.
 */

type Snack = { id: number; text: string; action?: { label: string; onPress: () => void } };

const SHOWN_MS = 5000;

const useSnackbar = create<{ current: Snack | null }>(() => ({ current: null }));
let nextId = 1;

/** A note with an optional action button (a short verb). */
export function showSnackbar(snack: Omit<Snack, 'id'>) {
  useSnackbar.setState({ current: { ...snack, id: nextId++ } });
  if (process.env.EXPO_OS !== 'web') AccessibilityInfo.announceForAccessibility(snack.text);
}

/** "Moved to Trash." with Undo; without `onUndo`, the note alone. */
export function showUndo({ text, onUndo }: { text: string; onUndo?: () => void }) {
  showSnackbar({ text, action: onUndo ? { label: 'Undo', onPress: onUndo } : undefined });
}

export function hideSnackbar() {
  useSnackbar.setState({ current: null });
}

/** The host: mounted once at the root, above every screen. */
export function UndoSnackbar() {
  const current = useSnackbar((state) => state.current);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(() => {
      if (useSnackbar.getState().current?.id === current.id) hideSnackbar();
    }, SHOWN_MS);
    return () => clearTimeout(timer);
  }, [current]);

  // The holder stays, so a card that goes can fade out.
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + size.tabBar + space.sm, alignItems: 'center' }}>
      {current ? <SnackbarCard key={current.id} snack={current} /> : null}
    </View>
  );
}

/** The card itself (also shown in /dev/gallery). */
export function SnackbarCard({ snack, onDone = hideSnackbar }: { snack: Omit<Snack, 'id'>; onDone?: () => void }) {
  return (
    <Animated.View
      entering={FadeInDown.duration(180)}
      exiting={FadeOutDown.duration(160)}
      accessibilityLiveRegion="polite"
      style={{
        minHeight: 48,
        maxWidth: 420,
        marginHorizontal: space.md,
        paddingLeft: space.lg,
        paddingRight: snack.action ? space.xs : space.lg,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        borderRadius: radius.capsule,
        borderCurve: 'continuous',
        backgroundColor: colors.s3,
        borderWidth: 1,
        borderColor: colors.glassLine,
      }}>
      <AppText variant="property" numberOfLines={2} style={{ flexShrink: 1, paddingVertical: space.sm }}>
        {snack.text}
      </AppText>
      {snack.action ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={6}
          onPress={() => {
            haptics.tap();
            onDone();
            snack.action?.onPress();
          }}
          style={({ pressed }) => ({ height: 40, paddingHorizontal: space.md, borderRadius: radius.capsule, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? colors.s2 : 'transparent' })}>
          <AppText variant="button" style={{ color: colors.blue }}>
            {snack.action.label}
          </AppText>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}
