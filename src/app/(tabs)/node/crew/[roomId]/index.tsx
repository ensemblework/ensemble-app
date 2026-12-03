import { ScreenPlaceholder } from '@/components/screen-placeholder';

export default function CrewProfileRoute() {
  return (
    <ScreenPlaceholder
      title="Crew profile"
      designs={["04-node/16-crew-profile.png"]}
      endpoints={["GET /api/node/bootstrap  (room)"]}
      notes="Member cluster, name, Edit, Routines / Library / Members rows."
    />
  );
}
