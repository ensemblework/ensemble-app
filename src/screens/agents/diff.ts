/**
 * Unified diff (`git diff` output) to the rows the Changes review draws:
 * files, their hunks, numbered lines, and "N unmodified lines" gaps between
 * hunks. View only: nothing here edits a file.
 */

export type DiffLineKind = 'context' | 'add' | 'del';

export type DiffLine = {
  kind: DiffLineKind;
  text: string;
  /** Line number in the old file (context and deletions). */
  oldNo: number | null;
  /** Line number in the new file (context and additions). */
  newNo: number | null;
};

export type DiffHunk = {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: DiffLine[];
};

export type DiffFile = {
  /** The path after the change (the old path for a deleted file). */
  path: string;
  oldPath: string | null;
  status: 'added' | 'deleted' | 'modified' | 'renamed';
  binary: boolean;
  added: number;
  removed: number;
  hunks: DiffHunk[];
};

const HUNK = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;

function stripPrefix(path: string): string {
  const clean = path.replace(/^"(.*)"$/, '$1').trim();
  if (clean === '/dev/null') return clean;
  return clean.replace(/^[ab]\//, '');
}

function newFile(path: string): DiffFile {
  return { path, oldPath: null, status: 'modified', binary: false, added: 0, removed: 0, hunks: [] };
}

/** Parse one or more files of a unified diff. Unknown lines are skipped. */
export function parseUnifiedDiff(text: string): DiffFile[] {
  const files: DiffFile[] = [];
  let file: DiffFile | null = null;
  let hunk: DiffHunk | null = null;
  let oldNo = 0;
  let newNo = 0;

  const lines = text.replace(/\r\n/g, '\n').split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    if (line.startsWith('diff --git ')) {
      const match = /^diff --git (?:"?a\/(.+?)"?) (?:"?b\/(.+?)"?)$/.exec(line);
      file = newFile(match?.[2] ?? match?.[1] ?? '');
      if (match?.[1] && match[2] && match[1] !== match[2]) file.oldPath = match[1];
      files.push(file);
      hunk = null;
      continue;
    }
    if (line.startsWith('--- ') && !hunk) {
      const path = stripPrefix(line.slice(4));
      if (!file) {
        file = newFile(path);
        files.push(file);
      }
      if (path === '/dev/null') file.status = 'added';
      else if (!file.path) file.path = path;
      continue;
    }
    if (line.startsWith('+++ ') && !hunk && file) {
      const path = stripPrefix(line.slice(4));
      if (path === '/dev/null') file.status = 'deleted';
      else file.path = path;
      continue;
    }
    if (!file) continue;
    if (line.startsWith('new file mode')) {
      file.status = 'added';
      continue;
    }
    if (line.startsWith('deleted file mode')) {
      file.status = 'deleted';
      continue;
    }
    if (line.startsWith('rename from ')) {
      file.oldPath = line.slice('rename from '.length);
      file.status = 'renamed';
      continue;
    }
    if (line.startsWith('rename to ')) {
      file.path = line.slice('rename to '.length);
      file.status = 'renamed';
      continue;
    }
    if (line.startsWith('Binary files ') || line === 'GIT binary patch') {
      file.binary = true;
      continue;
    }
    const header = HUNK.exec(line);
    if (header) {
      hunk = {
        oldStart: Number(header[1]),
        oldLines: header[2] === undefined ? 1 : Number(header[2]),
        newStart: Number(header[3]),
        newLines: header[4] === undefined ? 1 : Number(header[4]),
        lines: [],
      };
      oldNo = hunk.oldStart;
      newNo = hunk.newStart;
      file.hunks.push(hunk);
      continue;
    }
    if (!hunk) continue;
    if (line.startsWith('\\')) continue; // "\ No newline at end of file"
    const mark = line.charAt(0);
    const body = line.slice(1);
    if (mark === '+') {
      hunk.lines.push({ kind: 'add', text: body, oldNo: null, newNo });
      newNo += 1;
      file.added += 1;
    } else if (mark === '-') {
      hunk.lines.push({ kind: 'del', text: body, oldNo, newNo: null });
      oldNo += 1;
      file.removed += 1;
    } else if (mark === ' ' || (line === '' && index < lines.length - 1)) {
      hunk.lines.push({ kind: 'context', text: body, oldNo, newNo });
      oldNo += 1;
      newNo += 1;
    }
  }
  if (file && file.status === 'modified' && file.oldPath && file.oldPath !== file.path) file.status = 'renamed';
  return files;
}

/** A row of the diff view: a code line, or a fold of unchanged lines. */
export type DiffRow =
  | { type: 'line'; key: string; line: DiffLine; change: number | null }
  | { type: 'fold'; key: string; count: number };

/**
 * One file's rows: a fold for the unchanged lines before, between and after
 * hunks (when the file's length is known), then each hunk's lines. `change`
 * numbers each run of added or removed lines, so "Change 1 of 2" can follow.
 */
export function diffRows(file: DiffFile, totalNewLines?: number): { rows: DiffRow[]; changes: number } {
  const rows: DiffRow[] = [];
  let changes = 0;
  let nextNew = 1;
  file.hunks.forEach((hunk, hunkIndex) => {
    const gap = hunk.newStart - nextNew;
    if (gap > 0) rows.push({ type: 'fold', key: `f${hunkIndex}`, count: gap });
    let inChange = false;
    hunk.lines.forEach((line, lineIndex) => {
      const changed = line.kind !== 'context';
      if (changed && !inChange) changes += 1;
      inChange = changed;
      rows.push({ type: 'line', key: `${hunkIndex}:${lineIndex}`, line, change: changed ? changes : null });
    });
    nextNew = hunk.newStart + hunk.newLines;
  });
  if (totalNewLines !== undefined && totalNewLines >= nextNew) {
    rows.push({ type: 'fold', key: 'end', count: totalNewLines - nextNew + 1 });
  }
  return { rows, changes };
}

/** The extension tag on a file row ("TSX", "CSS"), at most four letters. */
export function fileTag(path: string): string {
  const name = path.split('/').pop() ?? path;
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return 'TXT';
  return name.slice(dot + 1).slice(0, 4).toUpperCase();
}

/** "components/board/BoardColumn.tsx" → name and folder, as the file rows show them. */
export function splitPath(path: string): { name: string; folder: string } {
  const at = path.lastIndexOf('/');
  return at < 0 ? { name: path, folder: '' } : { name: path.slice(at + 1), folder: path.slice(0, at) };
}

/** Lines added and removed across files, for the "+312 −48" summaries. */
export function diffTotals(files: readonly Pick<DiffFile, 'added' | 'removed'>[]): { added: number; removed: number } {
  return files.reduce((sum, file) => ({ added: sum.added + file.added, removed: sum.removed + file.removed }), { added: 0, removed: 0 });
}

/** A hunk as the computer's Code API sends it (`GET /api/code/diff`): its key, starts and numbered lines. */
export type KeyedHunk = { key: string; oldStart: number; newStart: number; lines: readonly { type: DiffLineKind; text: string; oldNo: number | null; newNo: number | null }[] };

/** A row of Changes review for one file: folds, lines, and the Reject / Accept bar under each hunk. */
export type ReviewRow =
  | { type: 'fold'; key: string; count: number }
  | { type: 'line'; key: string; line: DiffLine }
  | { type: 'bar'; key: string; hunkKey: string; index: number; of: number };

/**
 * One file's hunks as rows: the unchanged lines before each hunk fold into
 * "N unmodified lines", then the hunk's lines, then its decision bar
 * ("Change 1 of 2").
 */
export function reviewRows(hunks: readonly KeyedHunk[]): ReviewRow[] {
  const rows: ReviewRow[] = [];
  let nextNew = 1;
  hunks.forEach((hunk, index) => {
    const gap = hunk.newStart - nextNew;
    if (gap > 0) rows.push({ type: 'fold', key: `${hunk.key}:fold`, count: gap });
    let newLines = 0;
    hunk.lines.forEach((line, lineIndex) => {
      if (line.type !== 'del') newLines += 1;
      rows.push({ type: 'line', key: `${hunk.key}:${lineIndex}`, line: { kind: line.type, text: line.text, oldNo: line.oldNo, newNo: line.newNo } });
    });
    nextNew = Math.max(nextNew, hunk.newStart + newLines);
    rows.push({ type: 'bar', key: `${hunk.key}:bar`, hunkKey: hunk.key, index: index + 1, of: hunks.length });
  });
  return rows;
}
