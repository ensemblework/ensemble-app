import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { fireEvent, renderRouter, waitFor } from 'expo-router/testing-library';
import * as WebBrowser from 'expo-web-browser';
import { Text } from 'react-native';

import PageRoute from '@/app/(tabs)/pages/[pageId]';
import type { PageDocument } from '@/dom/page-editor/page-doc';

/**
 * A project's page on the phone (`/pages/:id?kind=project`), against the API (mocked here): its name as the title,
 * with no properties and no •••; `/` and + offer no Page; renaming renames the project; a project with only notes
 * shows them read-only with Open on the web, and no editor and no ink.
 */

const mockCalls: { method: string; path: string; body?: unknown }[] = [];
let mockProject: Record<string, unknown> = {};
jest.mock('@/api/client', () => {
  const actual = jest.requireActual('@/api/client');
  return {
    ...actual,
    apiFetch: (path: string, init: { method?: string; body?: unknown; schema?: { parse: (value: unknown) => unknown } } = {}) => {
      const method = init.method ?? 'GET';
      mockCalls.push({ method, path, body: init.body });
      const answer = (value: unknown) => Promise.resolve(init.schema ? init.schema.parse(value) : value);
      if (path === `/api/projects/${String(mockProject.id)}` && method === 'GET') return answer({ project: mockProject });
      if (path === `/api/projects/${String(mockProject.id)}` && method === 'PATCH') return answer({ ok: true, project: { ...mockProject, ...(init.body as object) } });
      return Promise.reject(new actual.ApiError(404, 'Not found'));
    },
  };
});

/** The editor's web view, as what it was given. */
const mockEditors: { content: PageDocument | null; editable: boolean }[] = [];
jest.mock('./page-editor-host', () => {
  const { Text: MockText } = jest.requireActual('react-native');
  return {
    EditorHost: (props: { content: PageDocument | null; editable: boolean }) => {
      mockEditors.push({ content: props.content, editable: props.editable });
      return <MockText>The editor</MockText>;
    },
    EditorSkeleton: () => null,
  };
});

/** What the page's ink was asked for: an ink sync starts only with an editor (`hasEditor`). */
const mockInk: { editable: boolean; hasEditor: boolean }[] = [];
jest.mock('./use-page-ink', () => ({
  usePageInk: (options: { editable: boolean; hasEditor: boolean }) => {
    mockInk.push({ editable: options.editable, hasEditor: options.hasEditor });
    const nothing = () => {};
    return { active: false, busy: false, command: nothing, draw: false, ink: null, loadFailed: false, mode: 'off', onInk: nothing, onInkBusy: nothing, onInkLoaded: nothing, onInkMode: nothing, onInkState: nothing, onEditorReady: nothing, reason: null, retryLoad: nothing, setDraw: nothing, state: null, status: null, toolsShown: false };
  },
}));
// The pen bar (Reanimated and Gesture Handler) is tested on its own (ink-bar-place.test.ts, page-ink-tools.test.tsx).
jest.mock('./ink-bar', () => ({ InkBar: () => null, useInkBarPlace: () => ({ edge: 'top', along: 1 }) }));
jest.mock('@/components/loading-skeleton', () => ({ LoadingSkeleton: () => null, LoadingRows: () => null }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn(() => Promise.resolve()) }));

const content: PageDocument = { type: 'doc', content: [{ type: 'paragraph', attrs: { blockId: 'b0' }, content: [{ type: 'text', text: 'Ship the beta to friends.' }] }] };
const row = { id: 'pr-phone', name: 'Phone app', summary: '', notes: 'Ship the beta to friends.', content, updatedAt: '2026-12-11T10:00:00.000Z', status: 'active', people: [], repoLinks: [], tasks: [], deliverables: [] };

async function open(project: Record<string, unknown>) {
  mockProject = project;
  mockCalls.length = 0;
  mockEditors.length = 0;
  mockInk.length = 0;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const view = await renderRouter(
    {
      _layout: () => (
        <QueryClientProvider client={client}>
          <Stack />
        </QueryClientProvider>
      ),
      index: () => <Text>Home</Text>,
      'pages/[pageId]': PageRoute,
    },
    { initialUrl: `/pages/${String(project.id)}?kind=project` },
  );
  await view.findByDisplayValue(String(project.name));
  return view;
}

test("a project's page: its name under Project, no properties and no •••, and the editor with its page and ink", async () => {
  const screen = await open(row);
  expect(mockCalls).toContainEqual({ method: 'GET', path: '/api/projects/pr-phone', body: undefined });
  expect(screen.getByText('Project')).toBeTruthy();
  expect(screen.getByLabelText('Project name').props.value).toBe('Phone app');
  // No properties (a page's labels, a task's status) and no menu.
  for (const label of ['Labels', 'Status', 'Owner']) expect(screen.queryByText(label)).toBeNull();
  // The header's buttons render here (Share is there), so no More means no •••.
  expect(screen.getByLabelText('Share')).toBeTruthy();
  expect(screen.queryByLabelText('More')).toBeNull();
  await screen.findByText('The editor');
  expect(mockEditors.at(-1)).toEqual({ content, editable: true });
  expect(mockInk.at(-1)).toEqual({ editable: true, hasEditor: true });
  // + (insert a block) offers no Page: a project's page has no pages inside it.
  await fireEvent.press(screen.getByLabelText('Insert a block'));
  expect(await screen.findByText('It goes after the line you were on. Tap it to write.')).toBeTruthy();
  expect(screen.getByText('Checklist')).toBeTruthy();
  expect(screen.queryByText('Page')).toBeNull();
});

test('renaming it renames the project', async () => {
  const screen = await open(row);
  await fireEvent.changeText(screen.getByLabelText('Project name'), 'Phone app beta');
  expect(screen.getByLabelText('Project name').props.value).toBe('Phone app beta');
  await fireEvent(screen.getByLabelText('Project name'), 'blur');
  await waitFor(() => expect(mockCalls).toContainEqual({ method: 'PATCH', path: '/api/projects/pr-phone', body: { name: 'Phone app beta' } }));
  expect(mockCalls.some((call) => call.path.startsWith('/api/pages') || call.path.startsWith('/api/tasks'))).toBe(false);
});

test('a project with only notes shows them read-only, with Open on the web, and no editor and no ink', async () => {
  const screen = await open({ ...row, id: 'pr-notes', name: 'Older project', content: null, notes: 'Plan from **last year**.' });
  expect(await screen.findByText(/This project has notes but no page yet/)).toBeTruthy();
  expect(screen.getByText(/last year/)).toBeTruthy();
  expect(screen.queryByText('The editor')).toBeNull();
  expect(mockEditors).toEqual([]);
  // Ink never syncs: it would start only with an editor.
  expect(mockInk.some((asked) => asked.hasEditor)).toBe(false);
  expect(mockInk.at(-1)).toEqual({ editable: false, hasEditor: false });
  await fireEvent.press(screen.getByText('Open on the web'));
  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(expect.stringContaining('/projects/pr-notes'));
});

test("a project whose page the phone can't read still opens, read-only, and says so", async () => {
  const screen = await open({ ...row, id: 'pr-odd', name: 'Odd project', content: { type: 'doc', content: 'not blocks' } });
  expect(await screen.findByText(/The phone can't read this project's page/)).toBeTruthy();
  expect(mockEditors).toEqual([]);
  expect(screen.getByText('Open on the web')).toBeTruthy();
  expect(mockInk.some((asked) => asked.hasEditor)).toBe(false);
});
