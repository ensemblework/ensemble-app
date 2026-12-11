import type { StoredElement } from './drawing-merge';

/**
 * The cleaning half of the server's `sanitizeForSave` (ensemblework/ensemble, packages/drawing/src/validate.ts),
 * run before an element enters the outbox: fields drawings don't keep are dropped (a library item carries some),
 * `customData` keeps only Ensemble's own namespace, whole (the keys Ensemble sets on an agent's writing, `by`,
 * `change` and `text`, must come back exactly as stored or the write is refused, and a key the server stored is
 * one it knows; nothing but Ensemble writes that namespace), a link loses direction marks and is dropped when it is not safe
 * (Excalidraw's `about:blank`, other schemes), and an older arrow gets `elbowed: false`. The server stays strict:
 * what it still refuses comes back as a refusal and is put back. No imports at run time: the canvas uses it too.
 */

const BASE_KEYS = [
  'id', 'type', 'x', 'y', 'strokeColor', 'backgroundColor', 'fillStyle', 'strokeWidth', 'strokeStyle', 'roundness', 'roughness',
  'opacity', 'width', 'height', 'angle', 'seed', 'version', 'versionNonce', 'index', 'isDeleted', 'groupIds', 'frameId',
  'boundElements', 'updated', 'link', 'locked', 'customData',
] as const;
const LINEAR_KEYS = ['points', 'lastCommittedPoint', 'startBinding', 'endBinding', 'startArrowhead', 'endArrowhead'] as const;
const TEXT_KEYS = ['fontSize', 'fontFamily', 'text', 'textAlign', 'verticalAlign', 'containerId', 'originalText', 'autoResize', 'lineHeight'] as const;
const FREEDRAW_KEYS = ['points', 'pressures', 'simulatePressure', 'lastCommittedPoint'] as const;
const IMAGE_KEYS = ['fileId', 'status', 'scale', 'crop'] as const;

/** The fields each element type may carry, as Excalidraw 0.18.1 writes them (the server's ELEMENT_KEYS). */
export const ELEMENT_KEYS: Readonly<Record<string, ReadonlySet<string>>> = {
  rectangle: new Set(BASE_KEYS),
  ellipse: new Set(BASE_KEYS),
  diamond: new Set(BASE_KEYS),
  frame: new Set([...BASE_KEYS, 'name']),
  text: new Set([...BASE_KEYS, ...TEXT_KEYS]),
  line: new Set([...BASE_KEYS, ...LINEAR_KEYS]),
  arrow: new Set([...BASE_KEYS, ...LINEAR_KEYS, 'elbowed', 'fixedSegments', 'startIsSpecial', 'endIsSpecial']),
  freedraw: new Set([...BASE_KEYS, ...FREEDRAW_KEYS]),
  image: new Set([...BASE_KEYS, ...IMAGE_KEYS]),
};

const LINK_MAX = 2_048;
const LINK_HIDDEN_RE = /[\u0000-\u001f\u007f-\u009f\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/;
const LINK_DIRECTION_RE = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** A string the database can store: no NUL and no lone surrogate. */
function isStorableString(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code === 0) return false;
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(i + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
      i += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) return false;
  }
  return true;
}

/** `https:`, `http:`, `mailto:` or an Ensemble path (`/…`, not `//…`), with no hidden or reordering characters. */
export function isSafeLink(link: string): boolean {
  if (link.length === 0 || link.length > LINK_MAX || LINK_HIDDEN_RE.test(link) || !isStorableString(link)) return false;
  if (link.trim() !== link) return false;
  if (link.startsWith('/')) return !link.startsWith('//') && !link.startsWith('/\\');
  const scheme = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(link)?.[1]?.toLowerCase();
  return scheme === 'https' || scheme === 'http' || scheme === 'mailto';
}

/** The element as the server would keep it. A tombstone or an unknown type is returned as it is (the server decides). */
export function tidyForSave(element: StoredElement): StoredElement {
  const allowed = ELEMENT_KEYS[element.type];
  if (!allowed || element.isDeleted === true) return element;
  const copy: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(element)) if (allowed.has(key)) copy[key] = value;
  if (element.type === 'arrow' && copy.elbowed === undefined) copy.elbowed = false;
  if (typeof copy.link === 'string') {
    const link = copy.link.replace(LINK_DIRECTION_RE, '').trim();
    copy.link = link && isSafeLink(link) ? link : null;
  }
  if (copy.customData !== undefined) {
    const ensemble = isRecord(copy.customData) && isRecord(copy.customData.ensemble) ? copy.customData.ensemble : undefined;
    if (ensemble && Object.keys(ensemble).length > 0) copy.customData = { ensemble: { ...ensemble } };
    else delete copy.customData;
  }
  return copy as StoredElement;
}
