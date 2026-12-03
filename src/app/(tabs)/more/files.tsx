import { ScreenPlaceholder } from '@/components/screen-placeholder';

export default function FilesRoute() {
  return (
    <ScreenPlaceholder
      title="Files"
      designs={["06-more/07-files.png", "06-more/10-files-native-action-sheet.png"]}
      endpoints={["GET /api/documents", "GET /api/documents/:id/original"]}
      notes="Documents open the native menu (Quick Look, Open in Files, Save to Files, Share). Code and Markdown open /file/[id], view only."
    />
  );
}
