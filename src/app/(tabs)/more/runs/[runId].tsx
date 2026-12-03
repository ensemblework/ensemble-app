import { ScreenPlaceholder } from '@/components/screen-placeholder';

export default function RunRoute() {
  return (
    <ScreenPlaceholder
      title="Run"
      designs={["06-more/02-runs.png"]}
      endpoints={["GET /api/runs/:id", "GET /api/agent/jobs/:id/logs"]}
      notes="No design yet: reuse the Agents thread layout."
    />
  );
}
