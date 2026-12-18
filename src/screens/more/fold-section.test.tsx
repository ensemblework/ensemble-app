import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { FoldBody, FoldHeader } from './fold-section';
import { useFold, useFoldStore } from './fold-store';

jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  const fade = { duration: () => undefined };
  return {
    __esModule: true,
    default: { View },
    Easing: { out: () => undefined, cubic: undefined },
    FadeIn: fade,
    FadeOut: fade,
    useAnimatedStyle: () => ({}),
    useReducedMotion: () => true,
    useSharedValue: (value: number) => ({ get: () => value, set: () => undefined }),
    withTiming: (value: number) => value,
  };
});
jest.mock('@/utils/haptics', () => ({ haptics: { tap: () => undefined, select: () => undefined } }));

function Section() {
  const [open, toggle] = useFold('test.section');
  return (
    <>
      <FoldHeader title="Activity" open={open} onToggle={toggle} note="3" summary="2 today" />
      <FoldBody open={open}>
        <Text>Runs</Text>
      </FoldBody>
    </>
  );
}

describe('FoldHeader and FoldBody', () => {
  beforeEach(() => useFoldStore.setState({ folded: {} }));

  it('starts open, folds on a tap and says what is inside while folded', async () => {
    await render(<Section />);
    expect(screen.getByText('Runs')).toBeTruthy();
    expect(screen.queryByText('2 today')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: /Activity/ }));
    expect(screen.queryByText('Runs')).toBeNull();
    expect(screen.getByText('2 today')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Activity, 3, 2 today' }).props.accessibilityState).toEqual({ expanded: false });
    expect(useFoldStore.getState().folded['test.section']).toBe(true);

    await fireEvent.press(screen.getByRole('button', { name: /Activity/ }));
    expect(screen.getByText('Runs')).toBeTruthy();
  });
});
