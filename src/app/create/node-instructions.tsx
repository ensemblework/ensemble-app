import { ScreenPlaceholder } from '@/components/screen-placeholder';

export default function CreateNodeInstructionsRoute() {
  return (
    <ScreenPlaceholder
      title="Create node: instructions"
      designs={["04-node/13-create-node-instructions.png"]}
      endpoints={["POST /api/node/nodes"]}
      notes="Instructions, chat model, Create node."
    />
  );
}
