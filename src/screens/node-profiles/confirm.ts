import { Alert } from 'react-native';

type Confirm = { title: string; message: string; action: string; destructive?: boolean };

/**
 * Ask before something that cannot be undone (Delete crew, Remove, Delete
 * node). The native alert on the phone; the browser's confirm in the web
 * preview, where React Native's alert does nothing.
 */
export function confirmAction({ title, message, action, destructive }: Confirm): Promise<boolean> {
  if (process.env.EXPO_OS === 'web') {
    const ask = (globalThis as { confirm?: (text: string) => boolean }).confirm;
    return Promise.resolve(ask ? ask(`${title}\n\n${message}`) : true);
  }
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: action, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/** Tell the person an action failed, in the server's words. */
export function showError(title: string, error: unknown) {
  const message = error instanceof Error ? error.message : 'Something went wrong. Try again.';
  if (process.env.EXPO_OS === 'web') {
    (globalThis as { alert?: (text: string) => void }).alert?.(`${title}\n\n${message}`);
    return;
  }
  Alert.alert(title, message);
}

/** Tell the person something in a plain alert (the browser's in the web preview). */
export function showNotice(title: string, message: string) {
  if (process.env.EXPO_OS === 'web') {
    (globalThis as { alert?: (text: string) => void }).alert?.(`${title}\n\n${message}`);
    return;
  }
  Alert.alert(title, message);
}

/** Leave a form with something typed in it? Resolves true to discard it. */
export function confirmDiscard(title: string, message = 'What you typed here is not saved.'): Promise<boolean> {
  return confirmAction({ title, message, action: 'Discard', destructive: true });
}
