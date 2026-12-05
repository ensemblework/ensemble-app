import * as Haptics from 'expo-haptics';

/**
 * Subtle haptics for the whole app (iPhone and Android). Use these instead of
 * calling expo-haptics directly, so every interaction feels the same.
 * Keep them light: a soft tick, never a strong buzz.
 *
 * - `tap`: a button, row, chip, tab or card is pressed and something happens.
 * - `select`: a choice changes (segmented control, picker, toggle, filter, menu item).
 * - `lift` / `drop`: a drag starts / a dragged item lands.
 * - `success` / `warning` / `error`: the result of an action that matters
 *   (sent, saved, assigned, deleted; refused; failed).
 *
 * Don't fire on scroll, on every keystroke, or twice for one action.
 */
const enabled = process.env.EXPO_OS === 'ios' || process.env.EXPO_OS === 'android';

function run(fire: () => Promise<void>) {
  if (!enabled) return;
  fire().catch(() => {});
}

export const haptics = {
  tap: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft)),
  select: () => run(() => Haptics.selectionAsync()),
  lift: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  drop: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft)),
  success: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warning: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  error: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
};
