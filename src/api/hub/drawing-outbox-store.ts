import Storage from 'expo-sqlite/kv-store';

import { keyValueOutbox, type Outbox } from './drawing-outbox';

/** This device's drawing outbox, in expo-sqlite's key-value store (it outlives the app being closed). */
export const deviceOutbox: Outbox = keyValueOutbox(Storage);
