import { fireEvent, render, screen } from '@testing-library/react-native';

import { KindTiles, NewKindButton } from './kinds';

jest.mock('@/utils/haptics', () => ({ haptics: { select: () => undefined, tap: () => undefined } }));

test('the kinds are a tab list with their counts; picking another says which, the chosen one does nothing', async () => {
  const picks: string[] = [];
  await render(<KindTiles kinds={['pages', 'boards', 'projects', 'whiteboards']} selected="pages" counts={{ pages: 42, boards: 3, projects: 5 }} onChange={(kind) => picks.push(kind)} />);
  const tabs = screen.getAllByRole('tab');
  expect(tabs.map((tab) => tab.props.accessibilityLabel)).toEqual(['Pages, 42', 'Boards, 3', 'Projects, 5', 'Whiteboards']);
  expect(screen.getByRole('tab', { name: 'Pages, 42' })).toBeSelected();
  await fireEvent.press(screen.getByRole('tab', { name: 'Boards, 3' }));
  await fireEvent.press(screen.getByRole('tab', { name: 'Pages, 42' }));
  expect(picks).toEqual(['boards']);
});

test('New names the kind on show', async () => {
  const onPress = jest.fn();
  await render(<NewKindButton kind="projects" onPress={onPress} />);
  await fireEvent.press(screen.getByRole('button', { name: 'New project' }));
  expect(onPress).toHaveBeenCalledTimes(1);
});
