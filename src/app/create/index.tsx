import { ScreenPlaceholder } from '@/components/screen-placeholder';

export default function CreateRoute() {
  return (
    <ScreenPlaceholder
      title="Create"
      designs={["04-node/11-create-node-templates.png", "04-node/21-create-crew.png", "04-node/22-create-crew-nodes.png", "04-node/23-create-crew-full.png", "04-node/24-create-crew-templates.png"]}
      endpoints={["GET /api/node/bootstrap  (templates)", "POST /api/node/crews {title, nodeIds, leadNodeId}"]}
      notes="Node / Crew only (no Room in v1)."
    />
  );
}
