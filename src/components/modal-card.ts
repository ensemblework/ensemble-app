import { size } from '@/theme';

import { breakpoints } from './adaptive';

export type ModalCard = { width: number; height: number };

/** The card's gap from the window's edges, and the tallest it gets (a 13 inch tablet). */
export const CARD_MARGIN = 48;
const CARD_MAX_HEIGHT = 1000;

/**
 * Where a full-screen modal (Create, New thread, Assign) is drawn as a card
 * instead: an Android tablet's window at split width. iPadOS already shows
 * `presentation: 'modal'` as a page sheet, centred and about 700 pt wide, but
 * Android shows it edge to edge, so a form ran across a 1280 dp landscape
 * screen. The card copies the page sheet: centred, at most `size.modalCard`
 * wide and most of the window tall, over the dimmed screen. A phone, an iPad
 * and an Android phone get `null`: the modal stays as it was.
 */
export function modalCardFor(os: string, width: number, height: number): ModalCard | null {
  if (os !== 'android' || width < breakpoints.split) return null;
  return {
    width: Math.min(size.modalCard, width - CARD_MARGIN * 2),
    height: Math.min(CARD_MAX_HEIGHT, Math.max(height - CARD_MARGIN * 2, Math.round(height * 0.86))),
  };
}
