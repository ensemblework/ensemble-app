import { recordOf, type RecordLink } from '@/components/markdown-model';

/**
 * Where a link on a whiteboard goes (an element's link, a link in Excalidraw's dialogs), given as it was written:
 * a whiteboard opens in the app; an Ensemble record goes where record links go (a page or a task in the app, the
 * rest on the web); another Ensemble path opens on the web; `mailto:` in the mail app; `http(s):` in the browser.
 * Null for anything else. Pure, so the routing is tested without the screen.
 */
export type BoardLink =
  | { kind: 'whiteboard'; id: string }
  | { kind: 'record'; record: RecordLink }
  | { kind: 'web'; path: string }
  | { kind: 'mail'; url: string }
  | { kind: 'browser'; url: string };

function hostOf(url: string): string | null {
  return /^https?:\/\/([^/?#:]+)/i.exec(url)?.[1]?.toLowerCase() ?? null;
}

function isEnsembleHost(host: string, hosts: readonly string[]): boolean {
  return hosts.includes(host) || host === 'ensemblework.com' || host.endsWith('.ensemblework.com');
}

export function boardLinkTarget(link: string, hosts: readonly string[]): BoardLink | null {
  const url = link.trim();
  if (!url) return null;
  if (/^mailto:/i.test(url)) return { kind: 'mail', url };
  const host = hostOf(url);
  const ours = url.startsWith('/') && !url.startsWith('//') ? true : host ? isEnsembleHost(host, hosts) : false;
  if (ours) {
    const path = url.startsWith('/') ? url : url.replace(/^https?:\/\/[^/]+/i, '') || '/';
    const board = /^\/whiteboard\/([\w-]+)\/?(?:[?#].*)?$/.exec(path)?.[1];
    if (board) return { kind: 'whiteboard', id: board };
    const record = recordOf(url, null, hosts);
    if (record) return { kind: 'record', record };
    return { kind: 'web', path };
  }
  if (host) return { kind: 'browser', url };
  return null;
}
