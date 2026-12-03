import { ScreenPlaceholder } from '@/components/screen-placeholder';

export default function ChatsRoute() {
  return (
    <ScreenPlaceholder
      title="Chats"
      designs={["04-node/01-chats.png"]}
      endpoints={["GET /api/node/bootstrap", "GET /api/node/events  (live)"]}
      notes="Tap a row to open that chat. + opens /create. No generic new-chat page. Search capsule opens /node/search."
    />
  );
}
