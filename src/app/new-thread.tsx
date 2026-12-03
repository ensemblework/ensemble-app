import { ScreenPlaceholder } from '@/components/screen-placeholder';

export default function NewThreadRoute() {
  return (
    <ScreenPlaceholder
      title="New thread"
      designs={["02-agents/05-new-thread-sheet.png"]}
      endpoints={["POST /api/agent/threads", "POST /api/documents  (images)"]}
      notes="Prompt, image thumbnails, repository, run mode, orange send."
    />
  );
}
