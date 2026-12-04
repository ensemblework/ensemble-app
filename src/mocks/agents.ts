/**
 * Mock-mode fixtures (`EXPO_PUBLIC_USE_MOCKS=1`) for Agents: Agents home, a live and a finished thread, Changes review, the terminal and New thread.
 * Copy the content from design/02-agents. Give each fixture the type its API module
 * exports (src/api/hub/{threads,devices,code}*.ts), as `src/mocks/needs-me.ts` does with `Decision`.
 * Owned by the Agents area (docs/WORK_SPLIT.md). Empty until that area builds its screens.
 */
export const mockAgents = {} satisfies Record<string, unknown>;
