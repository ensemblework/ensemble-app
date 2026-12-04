/**
 * Mock-mode fixtures (`EXPO_PUBLIC_USE_MOCKS=1`) for Node create and profiles: Create (Node, Crew), node profile, crew profile, edit crew and members.
 * Copy the content from design/04-node (11 to 14, 16 to 24). Give each fixture the type its API module
 * exports (src/api/node/{nodes,crews}*.ts), as `src/mocks/needs-me.ts` does with `Decision`.
 * Owned by the Node create and profiles area (docs/WORK_SPLIT.md). Empty until that area builds its screens.
 */
export const mockNodeCreate = {} satisfies Record<string, unknown>;
