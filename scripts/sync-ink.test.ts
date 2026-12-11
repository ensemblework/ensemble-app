import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

/** The script is an ES module run by node (as `pnpm check` runs it): its transform, called the same way. */
function transform(text: string, where: { path: string; commit: string }): string {
  const script = `import { transform } from ${JSON.stringify(join(__dirname, 'sync-ink.mjs'))}; process.stdout.write(transform(${JSON.stringify(text)}, ${JSON.stringify(where)}));`;
  return execFileSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' });
}

test('a vendored file changes only in its import specifiers, with a header naming where it came from', () => {
  const source = [
    '"use client";',
    '',
    'import { strokeSvgPath } from "@ensemble/drawing";',
    'import { INK_CHROME } from "../../lib/undo-ui";',
    'import { BLOCK_ID_ATTR } from "@ensemble/shared-types/page-blocks";',
    'export * from "./types.js";',
    'import "./ink.css";',
    'const text = "from \\"@ensemble/drawing\\" stays in strings";',
    'import { Check } from "lucide-react";',
  ].join('\n');
  const out = transform(source, { path: 'apps/hub-web/components/ink/x.ts', commit: 'abc123' });
  expect(out.split('\n')).toEqual([
    '// Vendored from ensemblework/ensemble@abc123 apps/hub-web/components/ink/x.ts by scripts/sync-ink.mjs. Do not edit: change the web, then sync.',
    'import { strokeSvgPath } from "@/vendor/drawing";',
    'import { INK_CHROME } from "./undo-ui";',
    'import { BLOCK_ID_ATTR } from "@/dom/page-editor/block-ids";',
    'export * from "./types";',
    'import "./ink.css";',
    'const text = "from \\"@ensemble/drawing\\" stays in strings";',
    'import { Check } from "@/dom/page-editor/ink-icons";',
  ]);
  expect(transform('.ink { color: red; }', { path: 'a/ink.css', commit: 'abc123' })).toBe('/* Vendored from ensemblework/ensemble@abc123 a/ink.css by scripts/sync-ink.mjs. Do not edit: change the web, then sync. */\n.ink { color: red; }');
});

describe('the check that the vendored copies are as synced', () => {
  const { cpSync, mkdtempSync, rmSync, writeFileSync, readFileSync } = jest.requireActual<typeof import('node:fs')>('node:fs');
  const { tmpdir } = jest.requireActual<typeof import('node:os')>('node:os');
  let root = '';
  const check = () => {
    try {
      execFileSync(process.execPath, [join(root, 'scripts/sync-ink.mjs'), '--check'], { encoding: 'utf8', stdio: 'pipe' });
      return { code: 0, out: '' };
    } catch (error) {
      const failed = error as { status: number; stderr: string };
      return { code: failed.status, out: failed.stderr };
    }
  };
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'sync-ink-check-'));
    cpSync(join(__dirname, 'sync-ink.mjs'), join(root, 'scripts/sync-ink.mjs'));
    cpSync(join(__dirname, '../src/vendor'), join(root, 'src/vendor'), { recursive: true });
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  test('passes as synced, and fails on a hand edit or a file not from the web', () => {
    expect(check().code).toBe(0);
    const store = join(root, 'src/vendor/ink/store.ts');
    writeFileSync(store, `${readFileSync(store, 'utf8')}\n// a quick fix\n`);
    expect(check()).toEqual({ code: 1, out: expect.stringContaining('src/vendor/ink/store.ts was edited here') });
  });

  test('fails on a file added here, and on a file the script copies that SOURCE.json does not list', () => {
    writeFileSync(join(root, 'src/vendor/ink/extra.ts'), 'export {};\n');
    expect(check()).toEqual({ code: 1, out: expect.stringContaining('src/vendor/ink/extra.ts is not from the web') });
    rmSync(join(root, 'src/vendor/ink/extra.ts'));
    const sourcePath = join(root, 'src/vendor/SOURCE.json');
    const source = JSON.parse(readFileSync(sourcePath, 'utf8')) as { files: { to: string }[] };
    source.files = source.files.filter((file) => file.to !== 'src/vendor/ink/theme.ts');
    writeFileSync(sourcePath, JSON.stringify(source));
    expect(check().out).toContain('src/vendor/ink/theme.ts is in scripts/sync-ink.mjs but was never synced');
  });
});
