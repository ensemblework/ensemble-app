/**
 * A folder's path as one key, so two spellings of the same folder match (the web's `folderKey`, hub-web
 * lib/code-agent.ts). On Windows git answers `C:/x` where a thread keeps `C:\x`, and the case of a path does not
 * matter there: a Windows path (a drive letter, or a share that starts with two slashes) has its slashes made `/`
 * and its letters made lowercase. Any trailing slash goes, bar a root's own.
 */
export function folderKey(path: string): string {
  const windows = /^[A-Za-z]:([\\/]|$)/.test(path) || /^[\\/]{2}[^\\/]/.test(path);
  const plain = windows ? path.replace(/\\/g, '/').toLowerCase() : path;
  const trimmed = plain.replace(/\/+$/, '');
  return !trimmed ? (plain ? '/' : '') : /^[a-z]:$/.test(trimmed) ? `${trimmed}/` : trimmed;
}

/** Whether two folder paths are the same folder (`folderKey`). */
export const sameFolder = (a: string | null | undefined, b: string | null | undefined): boolean => (a ? (b ? folderKey(a) === folderKey(b) : false) : !b);
