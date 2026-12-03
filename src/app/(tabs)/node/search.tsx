import { ScreenPlaceholder } from '@/components/screen-placeholder';

export default function SearchChatsRoute() {
  return (
    <ScreenPlaceholder
      title="Search chats"
      designs={["04-node/02-search.png"]}
      endpoints={["GET /api/node/search?q=&roomId=&author=&limit="]}
      notes="All / People / Nodes segmented control."
    />
  );
}
