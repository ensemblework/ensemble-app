import { ScreenPlaceholder } from '@/components/screen-placeholder';

export default function RoutineRoute() {
  return (
    <ScreenPlaceholder
      title="Routine"
      designs={["06-more/04-routine-detail.png"]}
      endpoints={["GET /api/routines/:id", "POST /api/routines/:id/run"]}
      notes="Run now, Apply queue, latest result."
    />
  );
}
