import { ScreenPlaceholder } from '@/components/screen-placeholder';

export default function NeedsMeDetailRoute() {
  return (
    <ScreenPlaceholder
      title="Needs me detail"
      designs={["03-needs-me/02-needs-me-detail.png"]}
      endpoints={["POST /api/decisions/:id/decide {decision, scope, reason}"]}
      notes="Allow / Deny, Allow for this session."
    />
  );
}
