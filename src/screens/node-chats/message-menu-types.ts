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
  /**
   * The menu's actions and the eight reactions (and whether I already added
   * each). Worked out when the menu opens, not for every row on screen.
   */
  items: () => { actions: MenuAction[]; reactions: { emoji: string; mine: boolean }[] };
  onReact: (emoji: string) => void;
  /** What the menu shows of the message above its actions. */
  preview: { text: string; mine: boolean };
  /** Messages still being sent, and deleted ones, have no menu. */
  disabled?: boolean;
  /** Where the bubble sits in its row. */
  align: 'left' | 'right';
  /**
   * The bubble holds buttons (links, files, a card's answers). Then it is
   * not one accessible element, so VoiceOver and TalkBack reach each button,
   * and the menu is a separate "Message actions" element.
   */
  interactive?: boolean;
};
