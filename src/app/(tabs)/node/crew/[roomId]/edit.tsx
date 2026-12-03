import { ScreenPlaceholder } from '@/components/screen-placeholder';

export default function EditCrewRoute() {
  return (
    <ScreenPlaceholder
      title="Edit crew"
      designs={["04-node/17-crew-edit.png"]}
      endpoints={["PATCH /api/node/rooms/:id {title, mode}"]}
      notes="Group answers: Coordinated / Independent."
    />
  );
}
