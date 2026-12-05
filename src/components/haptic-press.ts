import { haptics } from '@/utils/haptics';

/**
 * Wraps a press handler with a subtle haptic (`tap` for a button, row or
 * card; `select` for a choice). Undefined stays undefined, so a component
 * that is only pressable with a handler keeps working as before.
 */
export function withHaptic<Args extends unknown[]>(handler: ((...args: Args) => void) | null | undefined, kind: 'tap' | 'select' = 'tap'): ((...args: Args) => void) | undefined {
  if (!handler) return undefined;
  return (...args: Args) => {
    haptics[kind]();
    handler(...args);
  };
}
