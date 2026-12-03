import { ScreenPlaceholder } from '@/components/screen-placeholder';

export default function RunsRoute() {
  return (
    <ScreenPlaceholder
      title="Runs"
      designs={["06-more/02-runs.png"]}
      endpoints={["GET /api/runs", "GET /api/workspace?live=1"]}
      notes=""
    />
  );
}
