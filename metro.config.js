const fs = require('fs');
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

/**
 * Agent sessions keep their own git worktrees (each with node_modules) under
 * .claude/worktrees. Metro in the main checkout must not crawl or watch them.
 */
const worktrees = new RegExp(`^${path.join(__dirname, '.claude').replace(/[/\\.]/g, '\\$&')}[/\\\\].*`);
const existing = config.resolver.blockList;
config.resolver.blockList = existing ? [].concat(existing, worktrees) : worktrees;

/**
 * Skia's web preview fetches canvaskit.wasm. Metro would otherwise answer
 * that URL with the HTML app, so the wasm comes from the installed package.
 * The phone uses native Skia and never requests this file.
 */
const wasm = path.join(__dirname, 'node_modules/canvaskit-wasm/bin/full/canvaskit.wasm');
const enhance = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (middleware, server) => {
  const base = enhance(middleware, server);
  return (req, res, next) => {
    const url = (req.url ?? '').split('?')[0];
    if (url === '/canvaskit.wasm') {
      fs.createReadStream(wasm)
        .on('error', () => {
          // canvaskit-wasm missing: answer 404 instead of crashing Metro.
          if (!res.headersSent) res.statusCode = 404;
          res.end();
        })
        .once('open', () => res.setHeader('Content-Type', 'application/wasm'))
        .pipe(res);
      return;
    }
    return base(req, res, next);
  };
};

module.exports = config;
