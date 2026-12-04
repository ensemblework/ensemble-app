import { router } from 'expo-router';

import { goBackOr } from './go-back';

jest.mock('expo-router', () => ({ router: { canGoBack: jest.fn(), back: jest.fn(), replace: jest.fn() } }));

const mocked = router as unknown as { canGoBack: jest.Mock; back: jest.Mock; replace: jest.Mock };

beforeEach(() => jest.clearAllMocks());

test('goes back when there is a screen underneath', () => {
  mocked.canGoBack.mockReturnValue(true);
  goBackOr();
  expect(mocked.back).toHaveBeenCalledTimes(1);
  expect(mocked.replace).not.toHaveBeenCalled();
});

test('opened directly, it lands on Today, or the screen it names', () => {
  mocked.canGoBack.mockReturnValue(false);
  goBackOr();
  expect(mocked.replace).toHaveBeenCalledWith('/today');
  goBackOr('/needs-me');
  expect(mocked.replace).toHaveBeenLastCalledWith('/needs-me');
  expect(mocked.back).not.toHaveBeenCalled();
});
