/** What the node settings pages say, pure (tested in `profiles.test.ts`). */

/** Helpers a node may have working at once: 4 unless its owner changes it; 0 is no limit (the web's list). */
export const HELPER_COUNTS: readonly number[] = [1, 2, 4, 6, 8, 12, 16];

/** "4 (the default)", "No limit". */
export function helperLabel(count: number): string {
  if (count === 0) return 'No limit';
  return count === 4 ? '4 (the default)' : String(count);
}

/** The counts to offer: the usual ones, the node's own when it is another, then No limit. */
export function helperChoices(current: number): number[] {
  return [...[...new Set([...HELPER_COUNTS, ...(current > 0 ? [current] : [])])].sort((a, b) => a - b), 0];
}
