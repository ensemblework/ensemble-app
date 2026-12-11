import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { hidePagesSnackbar, PagesSnackbar, showPagesSnackbar } from './pages-snackbar';

/** The Pages tab's snackbar is drawn once: by the screen mounted last (on an iPad the list and the detail are both on screen). */

jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  const fade = { duration: () => undefined };
  return { __esModule: true, default: { View }, FadeInDown: fade, FadeOutDown: fade };
});
jest.mock('@/components/tab-bar-inset', () => ({ useAboveTabBar: () => 0 }));

afterEach(() => act(() => hidePagesSnackbar()));

test('with the list and a detail both mounted, the line shows once, in the one mounted last; when it goes, the one under it shows it', async () => {
  function Panes({ detail }: { detail: boolean }) {
    return (
      <>
        <Text>List</Text>
        <PagesSnackbar />
        {detail ? <PagesSnackbar /> : null}
      </>
    );
  }
  const { rerender } = await render(<Panes detail />);
  await act(() => showPagesSnackbar('Moved to Trash.'));
  expect(screen.getAllByText('Moved to Trash.')).toHaveLength(1);
  // The detail goes back (a page deleted from its menu): the list draws the line it left.
  await rerender(<Panes detail={false} />);
  expect(screen.getAllByText('Moved to Trash.')).toHaveLength(1);
});
