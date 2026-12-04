import { dayWord, fileBadge, fileExtension, fileGroup, fileMeta, formatBytes, groupFiles, matchesFile, viewerMode } from './documents-view';
import type { FileRecord } from './documents';

function file(filename: string, extra: Partial<FileRecord> = {}): FileRecord {
  const format = /\.([^.]+)$/.exec(filename)?.[1] ?? '';
  return { id: filename, filename, mediaType: 'application/octet-stream', byteSize: 1000, format, kind: 'other', textStatus: 'ready', source: null, createdAt: '2026-12-04T09:00:00.000Z', ...extra };
}

describe('file kind', () => {
  it('opens Markdown, text and code in the view-only sheet', () => {
    expect(fileGroup(file('SUMMARY.md'))).toBe('view');
    expect(fileGroup(file('snap_test.py'))).toBe('view');
    expect(fileGroup(file('board-columns.patch'))).toBe('view');
    expect(fileGroup(file('notes.txt'))).toBe('view');
    expect(fileGroup(file('Makefile', { kind: 'code' }))).toBe('view');
  });

  it('sends documents, sheets, images and media to the native menu', () => {
    expect(fileGroup(file('Q4-roadmap.pdf', { kind: 'pdf' }))).toBe('document');
    expect(fileGroup(file('Investor-update.pptx', { kind: 'slides' }))).toBe('document');
    expect(fileGroup(file('agent-usage-nov.csv', { kind: 'text', mediaType: 'text/csv' }))).toBe('document');
    expect(fileGroup(file('photo.heic', { kind: 'image' }))).toBe('document');
  });

  it('reads the extension from the record, then the name', () => {
    expect(fileExtension({ format: '', filename: 'a.TSX' })).toBe('tsx');
    expect(fileExtension({ format: '.MD', filename: 'x' })).toBe('md');
    expect(fileExtension({ format: '', filename: 'README' })).toBe('');
  });

  it('renders Markdown, and highlights code by its extension', () => {
    expect(viewerMode(file('a.md'))).toEqual({ mode: 'markdown' });
    expect(viewerMode(file('a.py'))).toEqual({ mode: 'code', language: 'py' });
    expect(viewerMode(file('a.patch'))).toEqual({ mode: 'code' });
    expect(viewerMode(file('a.txt'))).toEqual({ mode: 'code' });
  });

  it('labels the file square and picks its colour', () => {
    expect(fileBadge(file('a.pdf'))).toEqual({ label: 'PDF', tone: 'red' });
    expect(fileBadge(file('a.pptx'))).toEqual({ label: 'PPTX', tone: 'orange' });
    expect(fileBadge(file('a.csv'))).toEqual({ label: 'CSV', tone: 'green' });
    expect(fileBadge(file('a.md'))).toEqual({ label: 'MD', tone: 'grey' });
    expect(fileBadge(file('a.py'))).toEqual({ label: 'PY', tone: 'blue' });
    expect(fileBadge(file('a.patch'))).toEqual({ label: 'PATCH', tone: 'purple' });
    expect(fileBadge(file('a.markdown')).label).toBe('MARKD');
  });
});

describe('sizes and dates', () => {
  it('formats sizes like the mockup', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1434)).toBe('1.4 KB');
    expect(formatBytes(2253)).toBe('2.2 KB');
    expect(formatBytes(49_152)).toBe('48 KB');
    expect(formatBytes(2_516_582)).toBe('2.4 MB');
    expect(formatBytes(8_493_465)).toBe('8.1 MB');
    expect(formatBytes(-1)).toBe('');
  });

  it('says today, yesterday, then a date', () => {
    const now = new Date('2026-12-04T18:00:00');
    expect(dayWord('2026-12-04T01:00:00', now)).toBe('today');
    expect(dayWord('2026-12-03T23:00:00', now)).toBe('yesterday');
    expect(dayWord('2026-11-28T10:00:00', now)).toBe('28 Nov');
  });

  it('writes the line under a file', () => {
    const now = new Date('2026-12-04T18:00:00');
    expect(fileMeta(file('Q4-roadmap.pdf', { byteSize: 2_516_582, kind: 'pdf', source: { app: 'drive', label: 'Google Drive' }, createdAt: '2026-12-04T09:00:00' }), now)).toBe('2.4 MB · Google Drive · today');
    expect(fileMeta(file('SUMMARY.md', { byteSize: 2253, createdAt: '2026-12-03T09:00:00' }), now)).toBe('MD · 2.2 KB · yesterday');
  });
});

describe('filter and group', () => {
  const files = [file('b.pdf', { createdAt: '2026-12-01T00:00:00Z' }), file('a.md', { createdAt: '2026-12-03T00:00:00Z' }), file('c.pdf', { createdAt: '2026-12-02T00:00:00Z' })];

  it('filters by group and name', () => {
    expect(files.filter((f) => matchesFile(f, 'documents', '')).map((f) => f.filename)).toEqual(['b.pdf', 'c.pdf']);
    expect(files.filter((f) => matchesFile(f, 'view', '')).map((f) => f.filename)).toEqual(['a.md']);
    expect(files.filter((f) => matchesFile(f, 'all', 'C.P')).map((f) => f.filename)).toEqual(['c.pdf']);
  });

  it('groups newest first', () => {
    const { documents, view } = groupFiles(files);
    expect(documents.map((f) => f.filename)).toEqual(['c.pdf', 'b.pdf']);
    expect(view.map((f) => f.filename)).toEqual(['a.md']);
  });
});
