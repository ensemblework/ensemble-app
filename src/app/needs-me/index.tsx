import { ScreenPlaceholder } from '@/components/screen-placeholder';

export default function NeedsMeRoute() {
  return (
    <ScreenPlaceholder
      title="Needs me"
      designs={["03-needs-me/01-needs-me.png", "03-needs-me/03-needs-me-clear.png"]}
      endpoints={["GET /api/decisions?surface=hub", "POST /api/decisions/:id/decide", "POST /api/assistant/apply", "GET /api/node/approvals"]}
      notes="Not a tab. Opened from the Agents badge / Needs you group and Today's banner. usePendingDecisions() and useDecide() in src/api/hub/decisions.ts are ready."
    />
  );
}
