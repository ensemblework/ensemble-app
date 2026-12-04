/**
 * Renders the Node tab icon with the same painter as the app.
 * Spark, coral, dot eyes, idle, at a time when the eyes are open.
 *
 *   node --experimental-loader ./scripts/skia-ext-loader.mjs ./scripts/export-node-tab-icon.mjs
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const built = '/tmp/node-face';
const wasm = require.resolve('canvaskit-wasm/bin/canvaskit.wasm');
const out = resolve(root, 'assets/images/node-tab.png');

mkdirSync(built, { recursive: true });
for (const name of ['node-face-model.ts', 'node-face-paint.ts']) {
  const source = readFileSync(resolve(root, 'src/components', name), 'utf8');
  const js = ts
    .transpileModule(source, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
      fileName: name,
    })
    .outputText.replaceAll("from './node-face-model'", "from './node-face-model.js'");
  writeFileSync(resolve(built, name.replace(/\.ts$/, '.js')), js);
}

const { paintNodeFace } = await import(pathToFileURL(resolve(built, 'node-face-paint.js')).href);
const { default: CanvasKitInit } = await import('canvaskit-wasm');
const { JsiSkApi } = await import('@shopify/react-native-skia/lib/module/skia/web/JsiSkia.js');

const CanvasKit = await CanvasKitInit({ locateFile: () => wasm });
const Skia = JsiSkApi(CanvasKit);
/** 27 pt, as in the tab bar mockup. React Native picks the @2x / @3x file for the screen. */
const POINTS = 27;
for (const scale of [1, 2, 3]) {
  const size = POINTS * scale;
  const surface = Skia.Surface.Make(size, size);
  if (!surface) throw new Error('CanvasKit could not make a surface');
  const canvas = surface.getCanvas();
  paintNodeFace(Skia, canvas, size, size, {
    shape: 'spark',
    color: '#E07A5F',
    eyes: 'dot',
    state: 'idle',
    time: 0.4,
    intensity: 0.7,
  });
  surface.flush();
  const bytes = surface.makeImageSnapshot().encodeToBytes(4);
  const file = scale === 1 ? out : out.replace(/\.png$/, `@${scale}x.png`);
  writeFileSync(file, bytes);
  console.log(`wrote ${file} (${size} px, ${bytes.byteLength} bytes)`);
}
