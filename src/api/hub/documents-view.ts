import type { FileRecord } from './documents';

/**
 * How Files sorts and labels a file (design/06-more/07-files.png). Pure, so
 * it is tested without a server.
 *
 * Product rule: Markdown, text and code open the in-app view-only sheet;
 * everything else (PDF, Office, sheets, images, media) opens only through the
 * native menu. The server has no "made by an agent" origin, so the view-only
 * group is decided by the file's kind and extension.
 */

export type FileGroup = 'view' | 'document';
export type FileFilter = 'all' | 'documents' | 'view';
export type BadgeTone = 'red' | 'orange' | 'green' | 'blue' | 'purple' | 'grey';

const MARKDOWN = new Set(['md', 'markdown', 'mdx']);
const PLAIN = new Set(['txt', 'text', 'log']);
const PATCH = new Set(['patch', 'diff']);
const CODE = new Set([
  'ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs', 'json', 'py', 'rb', 'go', 'rs', 'java', 'kt', 'swift', 'c', 'h', 'cc', 'cpp', 'hpp', 'cs', 'php',
  'sh', 'bash', 'zsh', 'yaml', 'yml', 'toml', 'ini', 'sql', 'css', 'scss', 'html', 'xml', 'vue', 'svelte', 'lua', 'dart', 'r', 'scala',
  ...PATCH,
]);

/** The extension, from the record or the name, in lower case. */
export function fileExtension(file: Pick<FileRecord, 'format' | 'filename'>): string {
  const fromName = /\.([A-Za-z0-9]+)$/.exec(file.filename)?.[1] ?? '';
  return (file.format || fromName).replace(/^\./, '').toLowerCase();
}

export function fileGroup(file: Pick<FileRecord, 'format' | 'filename' | 'kind' | 'mediaType'>): FileGroup {
  const ext = fileExtension(file);
  if (MARKDOWN.has(ext) || PLAIN.has(ext) || CODE.has(ext)) return 'view';
  if (file.kind === 'code' || (file.kind === 'text' && !/(csv|tab-separated)/.test(file.mediaType))) return 'view';
  return 'document';
}

/** How the view-only sheet draws it: rendered Markdown, or code with a language for highlighting. */
export function viewerMode(file: Pick<FileRecord, 'format' | 'filename'>): { mode: 'markdown' } | { mode: 'code'; language?: string } {
  const ext = fileExtension(file);
  if (MARKDOWN.has(ext)) return { mode: 'markdown' };
  if (PLAIN.has(ext) || PATCH.has(ext) || !ext) return { mode: 'code' };
  return { mode: 'code', language: ext };
}

/** The letters on the file's square ("PDF", "PPTX", "MD", "PATCH") and their colour. */
export function fileBadge(file: Pick<FileRecord, 'format' | 'filename' | 'kind'>): { label: string; tone: BadgeTone } {
  const ext = fileExtension(file);
  const label = (ext || file.kind || 'file').toUpperCase().slice(0, 5);
  if (ext === 'pdf' || file.kind === 'pdf') return { label, tone: 'red' };
  if (['ppt', 'pptx', 'key', 'odp'].includes(ext) || file.kind === 'slides') return { label, tone: 'orange' };
  if (['csv', 'tsv', 'xls', 'xlsx', 'numbers', 'ods'].includes(ext) || file.kind === 'sheet') return { label, tone: 'green' };
  if (PATCH.has(ext)) return { label, tone: 'purple' };
  if (MARKDOWN.has(ext) || PLAIN.has(ext)) return { label, tone: 'grey' };
  if (CODE.has(ext) || file.kind === 'code') return { label, tone: 'blue' };
  return { label, tone: 'grey' };
}

/** "512 B", "1.4 KB", "48 KB", "2.4 MB": one decimal under 10. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const shown = value < 10 ? Math.round(value * 10) / 10 : Math.round(value);
  return `${shown} ${units[unit]}`;
}

/** "today", "yesterday", "28 Nov". */
export function dayWord(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((start(now) - start(date)) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/** The line under a file's name. */
export function fileMeta(file: FileRecord, now: Date = new Date()): string {
  const size = formatBytes(file.byteSize);
  if (fileGroup(file) === 'view') return [fileExtension(file).toUpperCase() || null, size, file.source?.label ?? dayWord(file.createdAt, now)].filter(Boolean).join(' · ');
  return [size, file.source?.label ?? null, dayWord(file.createdAt, now)].filter(Boolean).join(' · ');
}

export function matchesFile(file: FileRecord, filter: FileFilter, query: string): boolean {
  const group = fileGroup(file);
  if (filter === 'documents' && group !== 'document') return false;
  if (filter === 'view' && group !== 'view') return false;
  const q = query.trim().toLowerCase();
  return !q || file.filename.toLowerCase().includes(q);
}

/** Newest first, split into the two groups. */
export function groupFiles(files: FileRecord[]): { documents: FileRecord[]; view: FileRecord[] } {
  const sorted = [...files].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { documents: sorted.filter((f) => fileGroup(f) === 'document'), view: sorted.filter((f) => fileGroup(f) === 'view') };
}
