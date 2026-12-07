import type { useRouter } from 'expo-router';

/**
 * Leave Needs me and open a node's chat in the Node tab, at the card it waits
 * on (`focus`). Needs me sits over the tabs in the root stack, so `dismissTo`
 * goes back to the tabs first; the anchor keeps Chats under the chat.
 */
export function openNodeChat(router: ReturnType<typeof useRouter>, roomId: string, cardId: string | null) {
  router.dismissTo({ pathname: '/node/[roomId]', params: cardId ? { roomId, focus: cardId } : { roomId } }, { withAnchor: true });
}
