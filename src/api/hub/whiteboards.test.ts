import { whiteboardSubtitle } from '@/screens/pages/whiteboard-row';

import { applyChange, whiteboardTitle, type Whiteboard } from './whiteboards';

const board: Whiteboard = { id: 'b1', title: 'Sketches', updatedAt: '2026-12-09T10:00:00.000Z', archivedAt: null, updatedBy: { id: 'u1', name: 'Mira Chen' }, seq: 4, elementCount: 3, thumbnailSeq: 4, background: null };

test('a change shows at once: rename, background, archive and restore', () => {
  expect(applyChange(board, { title: 'Plans' }).title).toBe('Plans');
  expect(applyChange(board, { background: '#fff9db' }).background).toBe('#fff9db');
  const archived = applyChange(board, { archived: true });
  expect(archived.archivedAt).not.toBeNull();
  expect(applyChange(archived, { archived: true }).archivedAt).toBe(archived.archivedAt);
  expect(applyChange(archived, { archived: false }).archivedAt).toBeNull();
});

test('an untitled board still has a name', () => {
  expect(whiteboardTitle({ title: '  ' })).toBe('Untitled whiteboard');
});

test('a row says when the board was last changed, and by whom', () => {
  const now = new Date('2026-12-09T12:00:00.000Z');
  expect(whiteboardSubtitle(board, now)).toBe('Edited 2h ago · Mira Chen');
  expect(whiteboardSubtitle({ ...board, updatedAt: now.toISOString(), updatedBy: null }, now)).toBe('Edited just now');
  expect(whiteboardSubtitle({ ...board, seq: 0, elementCount: 0 }, now)).toBe('Empty');
});
