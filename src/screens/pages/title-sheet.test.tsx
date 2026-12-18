import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';

import { TitleSheet, type TitleRequest } from './title-sheet';

/** The name sheet waits for the server: a refusal stays in the sheet, with the name, instead of an alert iOS can drop. */

jest.mock('@/utils/haptics', () => ({ haptics: { select: () => undefined, tap: () => undefined, error: () => undefined, success: () => undefined } }));

const metrics = { frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

function request(onSubmit: TitleRequest['onSubmit']): TitleRequest {
  return { title: 'New board', placeholder: 'Board name', confirm: 'Create', failure: "Couldn't make the board", onSubmit };
}

test('the sheet shows Saving until the server answers, then closes', async () => {
  let finish: () => void = () => undefined;
  const onClose = jest.fn();
  const sheet = request(() => new Promise<void>((resolve) => (finish = resolve)));
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <TitleSheet request={sheet} onClose={onClose} />
    </SafeAreaProvider>,
  );
  await fireEvent.changeText(screen.getByPlaceholderText('Board name'), 'Reading');
  await fireEvent.press(screen.getByRole('button', { name: 'Create' }));
  expect(screen.getByText('Saving')).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
  await act(async () => finish());
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("a refusal stays in the sheet with the server's reason, the name kept, and Try again", async () => {
  const onClose = jest.fn();
  const onSubmit = jest.fn().mockRejectedValueOnce(new ApiError(403, 'This key can only read.')).mockResolvedValueOnce(undefined);
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <TitleSheet request={request(onSubmit)} onClose={onClose} />
    </SafeAreaProvider>,
  );
  await fireEvent.changeText(screen.getByPlaceholderText('Board name'), 'Reading');
  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Create' })));
  expect(screen.getByText("Couldn't make the board. This key can only read.")).toBeTruthy();
  expect(screen.getByDisplayValue('Reading')).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Try again' })));
  expect(onSubmit).toHaveBeenLastCalledWith('Reading');
  expect(onClose).toHaveBeenCalledTimes(1);
});
