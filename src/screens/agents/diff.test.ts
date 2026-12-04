import { diffRows, diffTotals, fileTag, parseUnifiedDiff, reviewRows, splitPath } from './diff';

const DIFF = `diff --git a/components/board/BoardColumn.tsx b/components/board/BoardColumn.tsx
index 1111111..2222222 100644
--- a/components/board/BoardColumn.tsx
+++ b/components/board/BoardColumn.tsx
@@ -34,5 +34,6 @@ export function BoardColumn({ cards }) {
 export function BoardColumn({ cards }) {
-  return <div style={{ width: 280 }}>
+  const ref = useColumnSnap()
+  return <section ref={ref} className={s.col}>
     {cards.map(renderCard)}
-  </div>
+    <ColumnFooter n={cards.length} />
+  </section>
diff --git a/hooks/useColumnSnap.ts b/hooks/useColumnSnap.ts
new file mode 100644
--- /dev/null
+++ b/hooks/useColumnSnap.ts
@@ -0,0 +1,2 @@
+export function useColumnSnap() {}
+
\\ No newline at end of file
`;

describe('parseUnifiedDiff', () => {
  it('reads files, hunks, line numbers and totals', () => {
    const files = parseUnifiedDiff(DIFF);
    expect(files).toHaveLength(2);
    const [column, hook] = files;
    expect(column.path).toBe('components/board/BoardColumn.tsx');
    expect(column.status).toBe('modified');
    expect(column.added).toBe(4);
    expect(column.removed).toBe(2);
    const lines = column.hunks[0].lines;
    expect(lines[0]).toEqual({ kind: 'context', text: 'export function BoardColumn({ cards }) {', oldNo: 34, newNo: 34 });
    expect(lines[1]).toMatchObject({ kind: 'del', oldNo: 35, newNo: null });
    expect(lines[2]).toMatchObject({ kind: 'add', oldNo: null, newNo: 35 });
    expect(lines[3]).toMatchObject({ kind: 'add', newNo: 36 });
    expect(lines[4]).toMatchObject({ kind: 'context', oldNo: 36, newNo: 37 });
    expect(hook.status).toBe('added');
    expect(hook.added).toBe(2);
    expect(hook.hunks[0].lines.at(-1)).toMatchObject({ kind: 'add', text: '' });
  });

  it('reads renames, deletions and binary files', () => {
    const files = parseUnifiedDiff(
      [
        'diff --git a/old.ts b/new.ts',
        'similarity index 90%',
        'rename from old.ts',
        'rename to new.ts',
        'diff --git a/gone.md b/gone.md',
        'deleted file mode 100644',
        '--- a/gone.md',
        '+++ /dev/null',
        '@@ -1 +0,0 @@',
        '-bye',
        'diff --git a/logo.png b/logo.png',
        'Binary files a/logo.png and b/logo.png differ',
      ].join('\n'),
    );
    expect(files.map((file) => [file.path, file.status, file.binary])).toEqual([
      ['new.ts', 'renamed', false],
      ['gone.md', 'deleted', false],
      ['logo.png', 'modified', true],
    ]);
    expect(files[0].oldPath).toBe('old.ts');
    expect(files[1].removed).toBe(1);
  });

  it('reads a diff with no git header', () => {
    const files = parseUnifiedDiff('--- a/x.txt\n+++ b/x.txt\n@@ -1,2 +1,2 @@\n a\n-b\n+c\n');
    expect(files).toHaveLength(1);
    expect(files[0]).toMatchObject({ path: 'x.txt', added: 1, removed: 1 });
  });
});

describe('diffRows', () => {
  it('folds unchanged lines and numbers each change', () => {
    const [column] = parseUnifiedDiff(DIFF);
    const { rows, changes } = diffRows(column, 75);
    expect(changes).toBe(2);
    expect(rows[0]).toEqual({ type: 'fold', key: 'f0', count: 33 });
    expect(rows.at(-1)).toEqual({ type: 'fold', key: 'end', count: 36 });
    const changed = rows.filter((row) => row.type === 'line' && row.change !== null).map((row) => (row.type === 'line' ? row.change : null));
    expect(changed).toEqual([1, 1, 1, 2, 2, 2]);
  });

  it('has no folds for a file that starts at line 1', () => {
    const [, hook] = parseUnifiedDiff(DIFF);
    expect(diffRows(hook).rows.every((row) => row.type === 'line')).toBe(true);
  });
});

describe('file labels', () => {
  it('tags and splits paths', () => {
    expect(fileTag('components/board/BoardColumn.tsx')).toBe('TSX');
    expect(fileTag('Makefile')).toBe('TXT');
    expect(splitPath('hooks/useColumnSnap.ts')).toEqual({ name: 'useColumnSnap.ts', folder: 'hooks' });
    expect(splitPath('README.md')).toEqual({ name: 'README.md', folder: '' });
    expect(diffTotals([{ added: 3, removed: 1 }, { added: 2, removed: 0 }])).toEqual({ added: 5, removed: 1 });
  });
});

describe('reviewRows', () => {
  it('folds before each hunk and puts a decision bar under it', () => {
    const rows = reviewRows([
      { key: 'h1', oldStart: 34, newStart: 34, lines: [{ type: 'context', text: 'a', oldNo: 34, newNo: 34 }, { type: 'del', text: 'b', oldNo: 35, newNo: null }, { type: 'add', text: 'c', oldNo: null, newNo: 35 }] },
      { key: 'h2', oldStart: 80, newStart: 80, lines: [{ type: 'add', text: 'd', oldNo: null, newNo: 80 }] },
    ]);
    expect(rows.map((row) => (row.type === 'fold' ? `fold ${row.count}` : row.type === 'bar' ? `bar ${row.index}/${row.of}` : row.line.kind))).toEqual([
      'fold 33',
      'context',
      'del',
      'add',
      'bar 1/2',
      'fold 44',
      'add',
      'bar 2/2',
    ]);
  });
});
