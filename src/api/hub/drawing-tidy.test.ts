import { isSafeLink, tidyForSave } from './drawing-tidy';

const base = { id: 'a', version: 2, versionNonce: 1, index: 'a0', x: 0, y: 0, width: 10, height: 10 };

test('fields drawings do not keep are dropped, and customData keeps only Ensemble’s namespace, whole', () => {
  const tidy = tidyForSave({ ...base, type: 'rectangle', libraryId: 'lib-1', customData: { other: 1, ensemble: { anchor: { kind: 'block', id: 'b' } } } });
  expect('libraryId' in tidy).toBe(false);
  expect(tidy.customData).toEqual({ ensemble: { anchor: { kind: 'block', id: 'b' } } });
  expect('customData' in tidyForSave({ ...base, type: 'rectangle', customData: { other: 1 } })).toBe(false);
});

test('links lose direction marks; unsafe ones are dropped, not the element', () => {
  expect(tidyForSave({ ...base, type: 'rectangle', link: '\u200ehttps://example.com\u200f' }).link).toBe('https://example.com');
  expect(tidyForSave({ ...base, type: 'rectangle', link: 'about:blank' }).link).toBeNull();
  expect(tidyForSave({ ...base, type: 'rectangle', link: 'javascript:alert(1)' }).link).toBeNull();
  expect(tidyForSave({ ...base, type: 'rectangle', link: '/pages/p1' }).link).toBe('/pages/p1');
  expect(isSafeLink('//evil.example')).toBe(false);
  expect(isSafeLink('mailto:a@example.com')).toBe(true);
});

test('an older arrow gets elbowed false; tombstones and unknown types pass as they are', () => {
  expect(tidyForSave({ ...base, type: 'arrow', points: [[0, 0], [1, 1]] }).elbowed).toBe(false);
  const stone = { id: 'b', type: 'rectangle', version: 3, versionNonce: 1, isDeleted: true, extra: 1 };
  expect(tidyForSave(stone)).toBe(stone);
  const odd = { ...base, type: 'embeddable' };
  expect(tidyForSave(odd)).toBe(odd);
});

test('an agent’s writing keeps every key Ensemble set on it, so moving or recolouring it from the phone is not refused', () => {
  // ensemblework/ensemble#559: `by`, `change` and `text` must come back exactly as stored.
  const ensemble = { anchor: { kind: 'block', id: 'Blk0Lecture1' }, w: 640, at: { x: 4, y: 8 }, by: 'agent', change: 'chg-1', text: 'Revenue grew', later: { kept: true } };
  const moved = tidyForSave({ ...base, type: 'freedraw', points: [[0, 0], [4, 4]], pressures: [], simulatePressure: true, lastCommittedPoint: null, customData: { ensemble, notOurs: 1 } });
  expect(moved.customData).toEqual({ ensemble });
});
