/**
 * Mock-mode fixtures (`EXPO_PUBLIC_USE_MOCKS=1`) for Pages and Boards: the page tree and favourites, a page with its properties and TipTap body, and a board.
 * Copy the content from design/05-pages-and-boards. Give each fixture the type its API module
 * exports (src/api/hub/{pages,boards,labels}*.ts), as `src/mocks/needs-me.ts` does with `Decision`.
 * Owned by the Pages and Boards area (docs/WORK_SPLIT.md). Empty until that area builds its screens.
 */
export const mockPages = {} satisfies Record<string, unknown>;
