/**
 * Renders the Node tab icon: Lucide's `Network` (the glyph Hub's Settings › Nodes and the Node website use for
 * Nodes, the place), white on clear, as a template image. iOS and Android tint it like the other tab icons
 * (grey, white when selected), as the Agents tab does (docs/DESIGN_SYSTEM.md, "Icons").
 *
 *   node ./scripts/export-node-tab-icon.mjs [path/to/ensemble]
 *
 * The glyph comes from the app's own `lucide-react-native`. The ensemble checkout (as for the Agents tab script)
 * lends its sharp, so the app gains no dependency.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const candidates = [process.argv[2], process.env.ENSEMBLE_REPO, resolve(root, '../ensemble'), resolve(root, '../../../../ensemble')].filter(Boolean);
const repo = candidates.find((path) => existsSync(resolve(path, 'packages/brand/index.js')));
if (!repo) throw new Error(`No ensemble checkout with packages/brand found. Tried: ${candidates.join(', ')}`);
const sharp = createRequire(resolve(repo, 'packages/brand/package.json'))('sharp');

// The icon's shapes, read from the module's data (importing it would pull in react-native-svg, which Node cannot load).
const source = readFileSync(resolve(root, 'node_modules/lucide-react-native/dist/esm/icons/network.mjs'), 'utf8');
const iconNode = new Function(`return ${source.match(/node: (\[[\s\S]*?\n  \])/)[1]}`)();
const attributes = (attrs) =>
  Object.entries(attrs)
    .filter(([name]) => name !== 'key')
    .map(([name, value]) => `${name}="${value}"`)
    .join(' ');
const shapes = iconNode.map(([tag, attrs]) => `<${tag} ${attributes(attrs)}/>`).join('');

const out = resolve(root, 'assets/images/node-tab.png');
/** 27 pt, the Agents tab icon's box. React Native picks the @2x / @3x file for the screen. */
const POINTS = 27;
/** Lucide's 24-unit box drawn at 23 pt in the middle of it, so the glyph weighs about what the Agents knot does. */
const GLYPH_POINTS = 23;
const pad = (24 * (POINTS / GLYPH_POINTS) - 24) / 2;
/** The stroke in Lucide's 24-unit box: the app's 1.8, a touch heavier so it sits with the system's tab symbols. */
const STROKE = 2;
for (const scale of [1, 2, 3]) {
  const size = POINTS * scale;
  // White on clear: a template image keeps only the shape and takes the tab bar's tint.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${-pad} ${-pad} ${24 + 2 * pad} ${24 + 2 * pad}" fill="none" stroke="#fff" stroke-width="${STROKE}" stroke-linecap="round" stroke-linejoin="round">${shapes}</svg>`;
  const bytes = await sharp(Buffer.from(svg)).png().toBuffer();
  const file = scale === 1 ? out : out.replace(/\.png$/, `@${scale}x.png`);
  writeFileSync(file, bytes);
  console.log(`wrote ${file} (${size} px, ${bytes.byteLength} bytes)`);
}
