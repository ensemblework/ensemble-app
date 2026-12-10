/**
 * Excalidraw's globals, set before its module is first evaluated (whiteboard-canvas.tsx imports this first):
 * fonts load from the app's own copy of them (public/excalidraw-assets, scripts/excalidraw-assets.mjs), which
 * Expo copies into the app and Metro serves in development, never from a CDN. Exported files name Ensemble.
 */
const base = process.env.EXPO_BASE_URL || '/';

const host = window as Window & { EXCALIDRAW_ASSET_PATH?: string; EXCALIDRAW_EXPORT_SOURCE?: string };
host.EXCALIDRAW_ASSET_PATH = `${base.endsWith('/') ? base : `${base}/`}excalidraw-assets/`;
host.EXCALIDRAW_EXPORT_SOURCE = 'https://app.ensemblework.com';

export {};
