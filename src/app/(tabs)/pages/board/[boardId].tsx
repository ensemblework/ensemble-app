import { ScreenPlaceholder } from '@/components/screen-placeholder';

export default function BoardRoute() {
  return (
    <ScreenPlaceholder
      title="Board"
      designs={["05-pages-and-boards/03-board.png"]}
      endpoints={["GET /api/boards/:id", "POST /api/tasks/:id/move", "GET /api/labels"]}
      notes="One column per swipe. Exactly one tag per card."
    />
  );
}
