import { ScreenPlaceholder } from '@/components/screen-placeholder';

export default function RoutinesRoute() {
  return (
    <ScreenPlaceholder
      title="Routines"
      designs={["06-more/03-routines.png"]}
      endpoints={["GET /api/routines"]}
      notes=""
    />
  );
}
