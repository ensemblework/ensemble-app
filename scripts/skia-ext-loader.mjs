/**
 * Lets Node import Skia's web build, which uses extensionless paths
 * (`./JsiSkPoint`, `../types`). Used only by the tab-icon export.
 */
import { existsSync } from 'node:fs';
import { dirname, join, resolve as pathResolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export async function resolve(specifier, context, next) {
  if (specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) {
    const parent = dirname(fileURLToPath(context.parentURL));
    const base = pathResolve(parent, specifier);
    const file = existsSync(`${base}.js`) ? `${base}.js` : existsSync(join(base, 'index.js')) ? join(base, 'index.js') : null;
    if (file) return next(pathToFileURL(file).href, context);
  }
  return next(specifier, context);
}
