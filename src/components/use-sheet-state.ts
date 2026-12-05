import { useState } from 'react';

/**
 * What a sheet shows, kept while it slides away. Closing hides the sheet but
 * keeps its content until it next opens: an iOS `Modal` draws its content
 * through the dismiss animation, so clearing it on close showed an empty
 * sheet sliding down.
 */
export function useSheetState<T>() {
  const [state, setState] = useState<{ value: T | null; visible: boolean; opened: number }>({ value: null, visible: false, opened: 0 });
  return {
    value: state.value,
    visible: state.visible,
    /** Changes each time the sheet opens: a key that starts a form in it afresh. */
    opened: state.opened,
    open: (value: T) => setState((prev) => ({ value, visible: true, opened: prev.opened + 1 })),
    close: () => setState((prev) => ({ ...prev, visible: false })),
  };
}
