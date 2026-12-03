import { ScreenPlaceholder } from '@/components/screen-placeholder';

export default function FileViewOnlyRoute() {
  return (
    <ScreenPlaceholder
      title="File (view only)"
      designs={["06-more/08-file-viewer-md.png", "06-more/09-file-viewer-code.png"]}
      endpoints={["GET /api/documents/:id", "GET /api/documents/:id/original"]}
      notes="Markdown and code only. Share, no editor."
    />
  );
}
