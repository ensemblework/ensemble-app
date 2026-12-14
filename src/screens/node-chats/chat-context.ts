import { createContext, useContext } from 'react';

import type { ChatMessage, MessageFile, MessageTool } from '@/api/node/messages-schema';

import type { MenuAction } from './message-menu-types';
import type { NodeInfo } from './timeline';

/** What the message pieces need from the chat: who I am, the room's nodes, and the actions. */
export type ChatContextValue = {
  meId: string;
  roomId: string;
  /** A crew: node rows and activity lines carry the node's name (in a direct chat the header names it). */
  crew: boolean;
  /** The chat tint: your bubbles and Send (`chatTint`). */
  tint: string;
  nodes: ReadonlyMap<string, NodeInfo>;
  nodesByHandle: ReadonlyMap<string, NodeInfo>;
  /** The long-press menu of a message: worked out when it opens. */
  menuFor: (message: ChatMessage) => { actions: MenuAction[]; reactions: { emoji: string; mine: boolean }[] };
  /** Opens the trace sheet with a reply's tools; `draftId`: a reply still being written, which the sheet follows. */
  onOpenTrace: (message: ChatMessage | null, tools: readonly MessageTool[], live: boolean, draftId?: string) => void;
  onReact: (message: ChatMessage, emoji: string) => void;
  onOpenFile: (message: ChatMessage, file: MessageFile) => void;
  onOpenImages: (message: ChatMessage, files: MessageFile[]) => void;
  onRetry: (message: ChatMessage) => void;
  /** A message that was not sent: its words, files and quote back in the composer, the failed copy gone. */
  onEdit: (message: ChatMessage) => void;
  /** Sends a message of mine again, with its files and quote, as a new message (Retry after a turn failed). */
  onSendAgain: (message: ChatMessage) => void;
  onLink: (href: string) => void;
  /** A card waiting for you that is answered on Ensemble Node's web (a secret, a sign-in…): opens it there, at the card. */
  onOpenApproval: (message: ChatMessage) => void;
  /** Scrolls the chat to a message (the card a node waits on). */
  onShowMessage: (messageId: string) => void;
};

export const ChatContext = createContext<ChatContextValue | null>(null);

export function useChat(): ChatContextValue {
  const value = useContext(ChatContext);
  if (!value) throw new Error('Message pieces need a ChatContext.');
  return value;
}
