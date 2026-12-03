import { ScreenPlaceholder } from '@/components/screen-placeholder';

export default function CrewMembersRoute() {
  return (
    <ScreenPlaceholder
      title="Crew members"
      designs={["04-node/18-crew-members.png", "04-node/19-crew-members-full.png", "04-node/20-crew-member-actions.png"]}
      endpoints={["POST /api/node/rooms/:id/nodes", "DELETE /api/node/rooms/:id/members/:memberId", "PATCH /api/node/rooms/:id {leadNodeIds}", "GET /api/node/rooms/:id/export", "DELETE /api/node/rooms/:id"]}
      notes="Make lead / Remove from a member's menu. Export as Markdown goes to the share sheet."
    />
  );
}
