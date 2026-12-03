import { ScreenPlaceholder } from '@/components/screen-placeholder';

export default function AgentsRoute() {
  return (
    <ScreenPlaceholder
      title="Agents"
      designs={["02-agents/01-agents-home.png"]}
      endpoints={["GET /api/agent/threads", "GET /api/decisions?surface=hub", "GET /api/shell"]}
      notes="Hero tab. Needs you group (Allow / Reply / Apply inline), Pinned, Active. Computer picker capsule. Composer above the tab bar starts a thread (opens /new-thread). Avatar opens /account."
    />
  );
}
