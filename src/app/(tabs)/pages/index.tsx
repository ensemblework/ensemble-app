import { ScreenPlaceholder } from '@/components/screen-placeholder';

export default function PagesAndBoardsRoute() {
  return (
    <ScreenPlaceholder
      title="Pages & Boards"
      designs={["05-pages-and-boards/01-pages-list.png"]}
      endpoints={["GET /api/pages?all=true", "GET /api/boards"]}
      notes="Notion-style page tree with favourites; Pages / Boards switch."
    />
  );
}
