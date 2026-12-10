import { changedHere, isBusy, mergeRemote, missingPictures, settleHeld, thumbnailWait } from './canvas-merge';

const el = (id: string, version: number, versionNonce = 1) => ({ id, version, versionNonce });

test('copies from elsewhere replace the canvas copy as given, even an older one, and count as handed', () => {
  const handed = new Map([['a', 3]]);
  const held = new Map();
  const merged = mergeRemote([el('a', 3)], [el('a', 2), el('b', 1)], new Set(), handed, held);
  expect(merged).toEqual([el('a', 2), el('b', 1)]);
  expect(handed).toEqual(new Map([['a', 2], ['b', 1]]));
  expect(held.size).toBe(0);
});

test('an element in hand or changed since the last settle keeps its local copy until the settle', () => {
  const handed = new Map([['a', 1], ['b', 1]]);
  const held = new Map();
  // a: being drawn; b: changed here (version 2, handed 1).
  const merged = mergeRemote([el('a', 1), el('b', 2)], [el('a', 5), el('b', 5)], new Set(['a']), handed, held);
  expect(merged).toEqual([el('a', 1), el('b', 2)]);
  expect([...held.keys()]).toEqual(['a', 'b']);
  // At the settle: a was not changed after all, so theirs goes on; b was, and goes out lifted above theirs.
  const { take, lift } = settleHeld([el('a', 1), el('b', 2)], new Set(), handed, held);
  expect(take.get('a')).toEqual(el('a', 5));
  expect(lift.get('b')).toBe(5);
  expect(held.size).toBe(0);
});

test('changedHere compares the version handed over', () => {
  expect(changedHere(new Map([['a', 2]]), el('a', 2))).toBe(false);
  expect(changedHere(new Map([['a', 2]]), el('a', 3))).toBe(true);
  expect(changedHere(new Map(), el('a', 1))).toBe(true);
});

test('a canvas is busy mid-gesture', () => {
  expect(isBusy({ newElement: {} })).toBe(true);
  expect(isBusy({ isResizing: true })).toBe(true);
  expect(isBusy({})).toBe(false);
});

test('pictures to fetch: live image elements whose picture the canvas does not hold, once each', () => {
  const elements = [
    { type: 'image', fileId: 'f1' },
    { type: 'image', fileId: 'f1' },
    { type: 'image', fileId: 'f2', isDeleted: true },
    { type: 'image', fileId: 'f3' },
    { type: 'freedraw' },
  ];
  expect(missingPictures(elements, new Set(['f3']))).toEqual(['f1']);
});

test('the list picture: once saved, the first at once, then at most every 30 seconds', () => {
  const base = { seq: 4, saved: true, thumbnailSeq: null, madeSeq: null, madeAt: null, now: 100_000, empty: false };
  expect(thumbnailWait(base)).toBe(1_000);
  expect(thumbnailWait({ ...base, saved: false })).toBeNull();
  expect(thumbnailWait({ ...base, thumbnailSeq: 4 })).toBeNull();
  expect(thumbnailWait({ ...base, thumbnailSeq: 2 })).toBe(4_000);
  expect(thumbnailWait({ ...base, thumbnailSeq: 2, madeSeq: 3, madeAt: 90_000 })).toBe(20_000);
  expect(thumbnailWait({ ...base, empty: true })).toBeNull();
});
