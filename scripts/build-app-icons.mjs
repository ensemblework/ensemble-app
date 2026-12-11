// Renders the app icons and splash from Ensemble's brand mark (Woven Chorus, Satin Gold on Deep Petrol),
// the same artwork and tile as the web and desktop icons (ensemblework/ensemble, scripts/build-ensemble-brand.mjs).
// Usage: SHARP=<path to a sharp install> node scripts/build-app-icons.mjs <ensemble>/packages/brand/artwork.json assets/images
import { createRequire } from 'node:module';
import { Buffer } from 'node:buffer';
import { readFileSync, writeFileSync } from 'node:fs';
// sharp is not a dependency of this app: point SHARP at any sharp install (the ensemble repo has one).
const require = createRequire(process.env.SHARP ? `${process.env.SHARP.replace(/\/$/, '')}/` : import.meta.url);
const sharp = require('sharp');
const [artworkPath, out] = process.argv.slice(2);
const art = JSON.parse(readFileSync(artworkPath, 'utf8'));
const gold = (id) => art.body.replaceAll('wc-d-', `${id}-`);
const white = art.body.replace(/<defs>.*?<\/defs>/s, '').replace(/url\(#wc-d-[abc]\)/g, '#FFFFFF');
const grad = '<linearGradient id="tile" x2="1" y2="1"><stop stop-color="#213E42"/><stop offset="1" stop-color="#10282B"/></linearGradient>';
const svg = (inner, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><defs>${defs}</defs>${inner}</svg>`;
// The brand's own placement of the mark on a 1024 tile (scripts/build-ensemble-brand.mjs `tile`).
const markAt = (body, box = 704, x = 164, y = 156) => `<svg x="${x}" y="${y}" width="${box}" height="${box}" viewBox="0 0 320 320">${body}</svg>`;
// Android adaptive icons show a 66/108 circle of the canvas: the mark is drawn smaller, keeping the brand's offset ratio.
const adaptive = (body) => { const box = 540; const s = box / 704; return markAt(body, box, 512 - (512 - 164) * s, 512 - (512 - 156) * s); };
const png = async (s, size, opaque) => { let img = sharp(Buffer.from(s)).resize(size, size); if (opaque) img = img.flatten({ background: '#10282B' }).removeAlpha(); return img.png({ compressionLevel: 9 }).toBuffer(); };
const files = {
  // iPhone and iPad (and Expo's generic icon): full bleed and opaque; iOS rounds the corners itself.
  'icon.png': [svg(`<rect width="1024" height="1024" fill="url(#tile)"/>${markAt(gold('app'))}`, grad), 1024, true],
  'android-icon-foreground.png': [svg(adaptive(gold('fg'))), 1024],
  'android-icon-background.png': [svg('<rect width="1024" height="1024" fill="url(#tile)"/>', grad), 1024, true],
  'android-icon-monochrome.png': [svg(adaptive(white)), 1024],
  // The splash shows the gold mark alone on the app's black (expo-splash-screen, imageWidth 76).
  'splash-icon.png': [`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="40 34 256 256">${gold('splash')}</svg>`, 512],
  'favicon.png': [svg(`<rect width="1024" height="1024" rx="216" fill="url(#tile)"/>${markAt(gold('fav'))}`, grad), 48],
};
for (const [name, [s, size, opaque]] of Object.entries(files)) writeFileSync(`${out}/${name}`, await png(s, size, opaque));
console.log('wrote', Object.keys(files).join(', '));
