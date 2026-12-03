import { ScreenPlaceholder } from '@/components/screen-placeholder';

export default function WeeklyRecapRoute() {
  return (
    <ScreenPlaceholder
      title="Weekly recap"
      designs={["06-more/06-weekly-recap.png"]}
      endpoints={["GET /api/recap/week?date="]}
      notes="Optional in v1."
    />
  );
}
