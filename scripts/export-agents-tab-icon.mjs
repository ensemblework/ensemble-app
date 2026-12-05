/**
 * Renders the Agents tab icon: Ensemble's own mark (the Woven Chorus "micro"
 * cut, one stroke, made for small sizes) from `@ensemble/brand` in the
 * ensemblework/ensemble checkout, as a white template image. iOS and Android
 * tint it like the other tab icons (grey, white when selected).
 *
 *   node ./scripts/export-agents-tab-icon.mjs [path/to/ensemble]
 *
 * The ensemble checkout defaults to ../ensemble next to this repo's main
 * checkout (ENSEMBLE_REPO overrides it). It uses that package's own sharp, so
 * the app gains no dependency.
 */
import { existsSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const candidates = [process.argv[2], process.env.ENSEMBLE_REPO, resolve(root, '../ensemble'), resolve(root, '../../../../ensemble')].filter(Boolean);
const repo = candidates.find((path) => existsSync(resolve(path, 'packages/brand/index.js')));
if (!repo) throw new Error(`No ensemble checkout with packages/brand found. Tried: ${candidates.join(', ')}`);

const brand = resolve(repo, 'packages/brand');
const require = createRequire(resolve(brand, 'package.json'));
const { staticSVG } = require('./index.js');
const sharp = require('sharp');

const out = resolve(root, 'assets/images/agents-tab.png');
/** 27 pt, the same box as the Node tab icon. React Native picks the @2x / @3x file for the screen. */
const POINTS = 27;
for (const scale of [1, 2, 3]) {
  const size = POINTS * scale;
  // White on clear: a template image keeps only the shape and takes the tab bar's tint.
  const svg = staticSVG(size, { tone: 'white', micro: true });
  const bytes = await sharp(Buffer.from(svg)).png().toBuffer();
  const file = scale === 1 ? out : out.replace(/\.png$/, `@${scale}x.png`);
  writeFileSync(file, bytes);
  console.log(`wrote ${file} (${size} px, ${bytes.byteLength} bytes)`);
}
