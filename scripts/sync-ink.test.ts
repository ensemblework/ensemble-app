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
  ]);
  expect(transform('.ink { color: red; }', { path: 'a/ink.css', commit: 'abc123' })).toBe('/* Vendored from ensemblework/ensemble@abc123 a/ink.css by scripts/sync-ink.mjs. Do not edit: change the web, then sync. */\n.ink { color: red; }');
});
