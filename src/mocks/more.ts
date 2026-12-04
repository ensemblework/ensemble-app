/**
 * Mock-mode fixtures (`EXPO_PUBLIC_USE_MOCKS=1`) for More: Runs, Routines, Metrics, Weekly recap and Files.
 * Copy the content from design/06-more. Give each fixture the type its API module
 * exports (src/api/hub/{runs,routines,metrics,recap,documents}*.ts), as `src/mocks/needs-me.ts` does with `Decision`.
 * Owned by the More + Settings + account area (docs/WORK_SPLIT.md). Empty until that area builds its screens.
 */
export const mockMore = {} satisfies Record<string, unknown>;
