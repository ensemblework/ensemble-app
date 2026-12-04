/**
 * Mock-mode fixtures (`EXPO_PUBLIC_USE_MOCKS=1`) for Settings and account: Settings, the account sheet, sign-in, sign-out and Pair a computer.
 * Copy the content from design/07-settings. Give each fixture the type its API module
 * exports (src/api/hub/settings*.ts and src/auth), as `src/mocks/needs-me.ts` does with `Decision`.
 * Owned by the More + Settings + account area (docs/WORK_SPLIT.md). Empty until that area builds its screens.
 */
export const mockSettings = {} satisfies Record<string, unknown>;
