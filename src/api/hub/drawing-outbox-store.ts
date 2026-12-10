import Storage from 'expo-sqlite/kv-store';

import { clearOutbox, keyValueOutbox, type KeyValueStore, type Outbox } from './drawing-outbox';

const store: KeyValueStore = Storage;

/** This device's drawing outbox, in expo-sqlite's key-value store (it outlives the app being closed). */
export const deviceOutbox: Outbox = keyValueOutbox(store);

/**
 * Forgets every unsent drawing change on this device. A deliberate sign-out calls it (src/auth/sign-out.ts); a
 * sign-out because the key stopped working (a 401) keeps them, scoped by account, for that account's next sign-in.
 */
export function forgetUnsentDrawings(): Promise<void> {
  return clearOutbox(store).catch(() => undefined);
}
