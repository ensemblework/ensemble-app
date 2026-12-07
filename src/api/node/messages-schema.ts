import { z } from 'zod';

/**
 * One Ensemble Node message as the API sends it (`wireMessage` in
 * `apps/hub-api/src/node/store.ts`), with only the fields the phone reads.
 * `data` holds files, tools, replies, reactions and card fields by kind; the
 * readers below take what they need from it and ignore the rest.
 * Web mirror: `Message` in `apps/node-web/lib/types.ts` (ensemble-node).
 */
export const NodeMessageSchema = z
  .object({
    id: z.string(),
    roomId: z.string(),
    seq: z.number(),
    authorKind: z.enum(['human', 'node', 'system']),
    authorAccountId: z.string(),
    authorNodeId: z.string().nullable(),
    kind: z.string(),
    body: z.string(),
    data: z.unknown().transform((value): Record<string, unknown> => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {})),
    private: z.boolean().optional().default(false),
    clientId: z.string().nullable().optional(),
    planId: z.string().nullable().optional(),
    createdAt: z.string(),
  })
  .loose();
export type NodeMessage = z.infer<typeof NodeMessageSchema>;

/** A message in the chat: the server's copy, or one this phone is still sending (`local`). */
export type ChatMessage = NodeMessage & {
  local?: boolean;
  sending?: boolean;
  /** Why the send failed; the message stays with Retry. */
  failed?: string;
};

export type MessageFile = { id: string; name: string; kind: string; size: number };
export type MessageTool = { id: string; name: string; state: string; summary: string | null };
export type ReplyTo = { id: string; handle: string | null; excerpt: string; authorKind: string };

const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value : null);

/** Files on a message (`data.files`): references to documents in the sender's Files. */
export function messageFiles(message: Pick<NodeMessage, 'data'>): MessageFile[] {
  const raw = message.data.files;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((row: unknown) => {
    if (!row || typeof row !== 'object') return [];
    const file = row as Record<string, unknown>;
    if (typeof file.id !== 'string' || typeof file.name !== 'string') return [];
    return [{ id: file.id, name: file.name, kind: typeof file.kind === 'string' ? file.kind : 'file', size: typeof file.size === 'number' ? file.size : 0 }];
  });
}

/** Tools a node's reply used (`data.tools`, shown to the node's owner only). */
export function messageTools(message: Pick<NodeMessage, 'data'>): MessageTool[] {
  const raw = message.data.tools;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((row: unknown, index) => {
    if (!row || typeof row !== 'object') return [];
    const tool = row as Record<string, unknown>;
    if (typeof tool.name !== 'string') return [];
    return [{ id: typeof tool.id === 'string' ? tool.id : `tool-${index}`, name: tool.name, state: typeof tool.state === 'string' ? tool.state : 'ok', summary: text(tool.summary) }];
  });
}

/** The message this one quotes (`data.replyTo`). */
export function replyOf(message: Pick<NodeMessage, 'data'>): ReplyTo | null {
  const raw = message.data.replyTo;
  if (!raw || typeof raw !== 'object') return null;
  const reply = raw as Record<string, unknown>;
  if (typeof reply.id !== 'string') return null;
  return { id: reply.id, handle: text(reply.handle), excerpt: typeof reply.excerpt === 'string' ? reply.excerpt : '', authorKind: typeof reply.authorKind === 'string' ? reply.authorKind : 'human' };
}

/** Reactions: emoji → the accounts that added it. */
export function reactionsOf(message: Pick<NodeMessage, 'data'>): { emoji: string; count: number; accounts: string[] }[] {
  const raw = message.data.reactions;
  if (!raw || typeof raw !== 'object') return [];
  return Object.entries(raw as Record<string, unknown>).flatMap(([emoji, who]) => {
    const accounts = Array.isArray(who) ? who.filter((id): id is string => typeof id === 'string') : [];
    return accounts.length ? [{ emoji, count: accounts.length, accounts }] : [];
  });
}

export const isDeleted = (message: Pick<NodeMessage, 'data'>): boolean => Boolean(message.data.deleted);

/** The node turn that posted a message (`data.turnId`), for its owner's trace. */
export const turnOf = (message: Pick<NodeMessage, 'data'>): string | null => text(message.data.turnId);

/** Card statuses still waiting on its owner, or being carried out (`applying`, `working`, `saving`). */
const WAITING = new Set(['pending', 'needs_code', 'working', 'saving', 'applying']);
/** Card statuses where the owner said yes (the web's checkpoint states: applied, posted, released…). */
const SAID_YES = new Set(['approved', 'allowed', 'done', 'applied', 'partial', 'posted', 'released', 'saved', 'signed_in', 'passed']);

/**
 * An approval card's state: waiting for its owner, allowed, or not allowed (discarded, declined,
 * expired, closed). A run's question says `answered` either way: its `decision` tells which.
 */
export function approvalState(message: Pick<NodeMessage, 'kind' | 'data'>): 'pending' | 'allowed' | 'denied' | null {
  if (message.kind !== 'approval') return null;
  const status = typeof message.data.status === 'string' ? message.data.status : 'pending';
  if (WAITING.has(status)) return 'pending';
  if (SAID_YES.has(status)) return 'allowed';
  if (status === 'answered' || status === 'decided') return message.data.decision === 'deny' ? 'denied' : 'allowed';
  return 'denied';
}

/** How a two-answer card reads once answered: approved cards say what came of them (applied, posted…), others discarded or declined. */
export function settledStatus(type: unknown, decision: 'approve' | 'discard'): string {
  if (decision === 'discard') return type === 'disclosure' ? 'declined' : 'discarded';
  return type === 'post' ? 'posted' : type === 'plan_decision' || type === 'crew_add' || type === 'disclosure' ? 'approved' : 'applied';
}

/** The one line a chat list shows for a message. */
export function messagePreview(message: Pick<NodeMessage, 'body' | 'data'>): string {
  if (isDeleted(message)) return 'Message deleted';
  const line = message.body
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^\s*(?:[-+]|\d+\.)\s+/gm, '')
    .replace(/[#>*_`~]+/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  if (line) return line;
  const files = messageFiles(message);
  if (files.length === 1) return files[0]!.name;
  if (files.length > 1) return `${files.length} files`;
  return '';
}

/** "PDF · 375 KB" for a file chip. */
export function fileMeta(file: Pick<MessageFile, 'name' | 'kind' | 'size'>): string {
  const extension = file.name.includes('.') ? file.name.split('.').pop()!.toUpperCase() : file.kind.toUpperCase();
  return file.size > 0 ? `${extension} · ${sizeLabel(file.size)}` : extension;
}

export function sizeLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')} MB`;
}

export const isPdf = (file: Pick<MessageFile, 'name' | 'kind'>) => file.kind === 'pdf' || /\.pdf$/i.test(file.name);
export const isImage = (file: Pick<MessageFile, 'name' | 'kind'>) => file.kind === 'image' || /\.(png|jpe?g|gif|webp|heic|heif)$/i.test(file.name);
