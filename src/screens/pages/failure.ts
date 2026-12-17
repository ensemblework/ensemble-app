import { ApiError } from '@/api/client';

/**
 * After a sheet or menu closes: a second sheet or an alert waits for it to fade out first, as iOS
 * presents one modal at a time (one opened while another closes is dropped, with no error).
 */
export function later(open: () => void) {
  setTimeout(open, process.env.EXPO_OS === 'ios' ? 380 : 0);
}

/** Why a change was refused, in the server's words when it gave some. */
export function reason(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return 'Check the connection and try again.';
}
