import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { ThreadSkills } from '@/api/hub/thread-skills-model';

import { SkillsSheet } from './skills-sheet';

/** The Skills sheet against the API (mocked here): Ensemble's skills switch off, the owner's go three ways. */
jest.mock('@/api/client', () => {
  const actual = jest.requireActual('@/api/client');
  return {
    ...actual,
    apiFetch: (path: string, init: { schema?: { parse: (value: unknown) => unknown } } = {}) => {
      const answer = (value: unknown) => Promise.resolve(init.schema ? init.schema.parse(value) : value);
      if (path === '/api/skills/ensemble') return answer({ skills: [{ name: 'diagrams', description: 'Draw block diagrams.', license: 'MIT', body: '# Diagrams', references: [] }] });
      if (path === '/api/skills?view=list') return answer({ skills: [{ id: 'sk1', name: 'Code review', description: 'How we review.', enabled: true }, { id: 'sk2', name: 'Old', enabled: false }] });
      return Promise.reject(new actual.ApiError(404, 'Not found'));
    },
  };
});
jest.mock('@/api/config', () => ({ config: { ...jest.requireActual('@/api/config').config, useMocks: false } }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

async function show(value: ThreadSkills | null, onChange: (next: ThreadSkills | null) => void) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <QueryClientProvider client={client}>
        <SkillsSheet visible value={value} scope="thread" onChange={onChange} onClose={() => {}} />
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
}

test('switches Ensemble’s skill off and adds one of the owner’s to every turn', async () => {
  const changes: (ThreadSkills | null)[] = [];
  await show(null, (next) => changes.push(next));
  await waitFor(() => expect(screen.getByLabelText('diagrams: on')).toBeTruthy());
  // Only the owner's skills that are on are listed.
  await waitFor(() => expect(screen.getByText('Code review')).toBeTruthy());
  expect(screen.queryByText('Old')).toBeNull();
  await fireEvent(screen.getByLabelText('diagrams: on'), 'valueChange', false);
  await fireEvent.press(screen.getByLabelText('Every turn'));
  expect(changes).toEqual([{ off: ['diagrams'] }, { add: ['sk1'] }]);
  // A choice that changes nothing offers no way back.
  expect(screen.queryByText('Back to Ensemble’s picks')).toBeNull();
});

test('goes back to Ensemble’s picks', async () => {
  const changes: (ThreadSkills | null)[] = [];
  await show({ suggest: false }, (next) => changes.push(next));
  await waitFor(() => expect(screen.getByText('Back to Ensemble’s picks')).toBeTruthy());
  expect(screen.getByText('Suggest skills that fit each message')).toBeTruthy();
  await fireEvent.press(screen.getByText('Back to Ensemble’s picks'));
  expect(changes).toEqual([null]);
});
