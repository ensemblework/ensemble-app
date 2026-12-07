import { sendWatch, usePresence } from '../presence';

/**
 * The Node chat is open in front of the person: `POST /api/node/rooms/:id/watch
 * { open, client }` (hub-api, server change S13). While the mark lasts, what a
 * node asks in this chat (a computer question, a run's question, a card) waits
 * here for a minute before it goes to Needs me; `open: false` lets it go there
 * (after a short grace). `client` is this launch's id, so the web's mark for
 * the same chat stays. Best effort: an error, or a 404 from a server without
 * the route, changes nothing on the phone.
 */
export function watchRoom(roomId: string, open: boolean, now = false): void {
  sendWatch(`/api/node/rooms/${encodeURIComponent(roomId)}/watch`, open, now);
}

/** Keeps the room's mark while its chat is focused and the app is active (`usePresence`). */
export function useWatchRoom(roomId: string) {
  usePresence(roomId, watchRoom);
}
