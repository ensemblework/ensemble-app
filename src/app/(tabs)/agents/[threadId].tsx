import { ScreenPlaceholder } from '@/components/screen-placeholder';

export default function AgentThreadRoute() {
  return (
    <ScreenPlaceholder
      title="Agent thread"
      designs={["02-agents/02-thread-live.png", "02-agents/03-thread-artifacts.png", "02-agents/04-changes-review.png", "02-agents/06-thread-terminal-advanced.png"]}
      endpoints={["GET /api/agent/threads/:id", "POST /api/agent/threads/:id/steer", "POST /api/agent/jobs/:id/stop", "POST /api/decisions/:id/decide", "POST /api/devices/:id/code  (reviews, diff, accept, discard, commit, push; phone keys allowed since ensemblework/ensemble#489)"]}
      notes="Chat / Changes segmented control in the header. Changes are review only: Accept, Reject, Commit & push. Terminal tab only when Settings > Show terminal in threads is on."
    />
  );
}
