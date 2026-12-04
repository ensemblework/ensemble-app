import * as WebBrowser from 'expo-web-browser';
import { ActionSheetIOS, Alert } from 'react-native';

import { config } from '@/api/config';

/**
 * Pages of the Ensemble web app the phone hands off to, for things the phone
 * does not edit (no design for them on the phone). Paths are the web app's
 * own (`apps/hub-web`, `components/settings/url-state.ts`).
 */
export const WEB = {
  account: '/settings?tab=account',
  appearance: '/settings?tab=appearance',
  notifications: '/settings?tab=notifications#quiet-hours',
  assistant: '/settings?tab=assistant#models',
  agents: '/settings?tab=agents',
  /** Connected computers: rename and unpair live only on the web. */
  computers: '/settings#devices',
  connections: '/settings?tab=connections',
  spaces: '/settings?tab=spaces',
  routines: '/routines',
  routine: (id: string) => `/routines?routine=${encodeURIComponent(id)}`,
  runs: '/runs',
} as const;

/** Open a web app page in the in-app browser. */
export function openWeb(path: string): void {
  void WebBrowser.openBrowserAsync(`${config.webUrl}${path}`).catch(() => undefined);
}

/** Open any https link (a pull request, a result) in the in-app browser. */
export function openLink(url: string): void {
  if (!/^https?:\/\//i.test(url)) return;
  void WebBrowser.openBrowserAsync(url).catch(() => undefined);
}

export type SheetAction = { label: string; onPress: () => void; destructive?: boolean };

/**
 * The native action sheet: iOS's own sheet with Cancel; elsewhere an alert.
 * An Android alert holds at most three buttons, so with three actions it has
 * no Cancel button and closes with Back or a tap outside. Keep to three.
 */
export function showActionSheet({ title, message, actions }: { title?: string; message?: string; actions: SheetAction[] }): void {
  if (process.env.EXPO_OS === 'ios') {
    const labels = [...actions.map((a) => a.label), 'Cancel'];
    const destructive = actions.findIndex((a) => a.destructive);
    ActionSheetIOS.showActionSheetWithOptions(
      { title, message, options: labels, cancelButtonIndex: labels.length - 1, destructiveButtonIndex: destructive >= 0 ? destructive : undefined, userInterfaceStyle: 'dark' },
      (index) => actions[index]?.onPress(),
    );
    return;
  }
  const buttons = actions.slice(0, 3).map((a) => ({ text: a.label, onPress: a.onPress, style: a.destructive ? ('destructive' as const) : ('default' as const) }));
  Alert.alert(title ?? '', message, buttons.length < 3 ? [...buttons, { text: 'Cancel', style: 'cancel' as const }] : buttons, { cancelable: true });
}
