import { workGlance } from './today-work';

test('agents at work counts runs, names the busiest agents (those with a logo) and their computer', () => {
  expect(
    workGlance({
      running: [
        { id: '1', provider: 'codex', deviceName: 'Home' },
        { id: '2', provider: 'codex', deviceName: 'Home' },
        { id: '3', provider: 'cursor', deviceName: null },
      ],
      queued: [{ id: '4', provider: 'claude', deviceName: 'Laptop' }],
      waiting: [{ id: '5', provider: 'gemini', deviceName: 'Home' }, { id: '6', provider: 'some-new-agent', deviceName: 'Home' }],
    }),
  ).toEqual({ running: 3, queued: 1, agents: ['codex', 'cursor', 'gemini'], computer: 'Home' });
  expect(workGlance({ running: [], queued: [] })).toEqual({ running: 0, queued: 0, agents: [], computer: null });
});
