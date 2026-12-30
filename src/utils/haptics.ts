import * as Haptics from 'expo-haptics';

/**
 * Haptics for the whole app (iPhone and Android). Use these instead of calling
 * expo-haptics directly, so every interaction feels the same. Keep them light:
 * a crisp tick, never a long buzz.
 *
 * - `tap`: a button, row, chip, tab or card is pressed and something happens.
 * - `select`: a choice changes (segmented control, picker, toggle, filter, menu item).
 * - `tick`: a gesture crosses the point where letting go acts (a swipe far enough
 *   to pin or delete, a pull far enough to refresh).
 * - `lift` / `drop`: a drag or a long press starts / a dragged item lands.
 * - `toggleOn` / `toggleOff`: a switch or a toggle button turns on / off.
 * - `success` / `warning` / `error`: the result of an action that matters
 *   (sent, saved, assigned, deleted; refused; failed).
 *
 * iPhone: the Taptic Engine's impact, selection and notification feedback.
 * Android: the system's own haptic constants (`performAndroidHapticsAsync`),
 * the short, crisp clicks Android's own controls give, rather than a timed
 * vibration, which feels like a buzz and needs no VIBRATE permission.
 *
 * Don't fire on scroll, on every keystroke, or twice for one action.
 */
const os = process.env.EXPO_OS;

function run(fire: () => Promise<void>) {
  if (os !== 'ios' && os !== 'android') return;
  fire().catch(() => {});
}

/** Each kind: what the iPhone plays, and what Android plays. */
function kind(ios: () => Promise<void>, android: Haptics.AndroidHaptics): () => void {
  return () => run(os === 'android' ? () => Haptics.performAndroidHapticsAsync(android) : ios);
}

const A = Haptics.AndroidHaptics;

export const haptics = {
  tap: kind(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft), A.Virtual_Key),
  select: kind(() => Haptics.selectionAsync(), A.Segment_Tick),
  tick: kind(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid), A.Clock_Tick),
  lift: kind(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light), A.Long_Press),
  drop: kind(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft), A.Gesture_End),
  toggleOn: kind(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light), A.Toggle_On),
  toggleOff: kind(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft), A.Toggle_Off),
  success: kind(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success), A.Confirm),
  warning: kind(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning), A.Reject),
  error: kind(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error), A.Reject),
};

/**
 * A switch's `onValueChange` with its haptic. On Android a switch is silent,
 * so it clicks on and off as the system's own switches do; the iPhone's
 * switch plays its own, so nothing is added there.
 */
export function withToggleHaptic<T extends (value: boolean) => void>(onValueChange: T | undefined): ((value: boolean) => void) | undefined {
  if (!onValueChange) return undefined;
  return (value: boolean) => {
    if (os === 'android') (value ? haptics.toggleOn : haptics.toggleOff)();
    onValueChange(value);
  };
}
