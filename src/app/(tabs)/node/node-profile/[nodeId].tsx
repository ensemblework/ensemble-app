import { ScreenPlaceholder } from '@/components/screen-placeholder';

export default function NodeProfileRoute() {
  return (
    <ScreenPlaceholder
      title="Node profile"
      designs={["04-node/14-node-profile.png"]}
      endpoints={["GET /api/node/bootstrap  (node)", "PATCH /api/node/nodes/:id"]}
      notes="Row contents (Routines, Library, Instructions, Model) are inferred in the design; verify against live node settings. Node has no Library feature on the server yet."
    />
  );
}
