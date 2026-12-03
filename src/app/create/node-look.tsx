import { ScreenPlaceholder } from '@/components/screen-placeholder';

export default function CreateNodeNameAndLookRoute() {
  return (
    <ScreenPlaceholder
      title="Create node: name and look"
      designs={["04-node/12-create-node-appearance.png"]}
      endpoints={[]}
      notes="Name, handle, role, appearance (shapes, colours, eyes) with a live NodeFace preview. Check the server's accepted avatar values first (docs/SYSTEM_DESIGN.md, open issues)."
    />
  );
}
