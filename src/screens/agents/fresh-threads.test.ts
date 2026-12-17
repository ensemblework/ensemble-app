import { newIds } from './fresh-threads';

describe('newIds', () => {
  it('marks nothing new on the first list read', () => {
    const { added, known } = newIds(null, ['a', 'b']);
    expect(added).toEqual([]);
    expect([...known]).toEqual(['a', 'b']);
  });

  it('marks threads that appear later, once', () => {
    const first = newIds(null, ['a']);
    const second = newIds(first.known, ['a', 'b', 'c']);
    expect(second.added).toEqual(['b', 'c']);
    expect(newIds(second.known, ['a', 'b', 'c']).added).toEqual([]);
  });

  it('keeps threads that left the list as known, so they do not glow again', () => {
    const first = newIds(null, ['a', 'b']);
    const gone = newIds(first.known, ['a']);
    expect(newIds(gone.known, ['a', 'b']).added).toEqual([]);
  });
});
