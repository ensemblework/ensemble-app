import { ScreenPlaceholder } from '@/components/screen-placeholder';

export default function NodeOrCrewChatRoute() {
  return (
    <ScreenPlaceholder
      title="Node or crew chat"
      designs={["04-node/03-chat-researcher.png", "04-node/04-chat-files.png", "04-node/05-chat-tools-expanded.png", "04-node/06-menu-node-message.png", "04-node/07-menu-own-message.png", "04-node/08-reply.png", "04-node/09-pdf-native-actions.png", "04-node/10-empty-chat.png", "04-node/15-crew-chat.png"]}
      endpoints={["GET /api/node/rooms/:id/messages?after&before&limit", "POST /api/node/rooms/:id/messages", "POST /api/node/rooms/:id/read", "POST /api/node/rooms/:id/stop", "POST /api/node/messages/:id/reactions", "GET|POST /api/node/rooms/:id/pins", "DELETE /api/node/messages/:id", "POST /api/documents  (attachments)", "node.frame / node.message events  (streaming)"]}
      notes="Long-press menu: React, Reply, Copy, Pin, Trace (+ Delete on own messages). PDFs and documents open the native share menu, never an in-app viewer."
    />
  );
}
