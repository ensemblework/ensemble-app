import { ScreenPlaceholder } from '@/components/screen-placeholder';

export default function PageRoute() {
  return (
    <ScreenPlaceholder
      title="Page"
      designs={["05-pages-and-boards/02-page-doc.png"]}
      endpoints={["GET /api/pages/:id", "PUT /api/pages/:id  (TipTap JSON, send _base; 409 SAVE_CONFLICT on overlap)"]}
      notes="Editable. Properties are native; the document body is a TipTap editor in an Expo DOM component. Hand off to an agent button."
    />
  );
}
