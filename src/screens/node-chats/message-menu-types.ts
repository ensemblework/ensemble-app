import type { ReactNode } from 'react';

import type { IconName } from '@/components/icon';

/** One row of a message's long-press menu. */
export type MenuAction = {
  key: 'reply' | 'copy' | 'pin' | 'unpin' | 'trace' | 'delete';
  label: string;
  icon: IconName;
  destructive?: boolean;
  onPress: () => void;
};

export type MessageMenuProps = {
  /** The bubble the menu opens on. */
  children: ReactNode;
  actions: MenuAction[];
  /** The eight reactions, and whether I already added each. */
  reactions: { emoji: string; mine: boolean }[];
  onReact: (emoji: string) => void;
  /** What the menu shows of the message when it draws its own copy (Android, web). */
  preview: { text: string; mine: boolean };
  /** Messages still being sent, and deleted ones, have no menu. */
  disabled?: boolean;
  /** Where the bubble sits in its row. */
  align: 'left' | 'right';
};
