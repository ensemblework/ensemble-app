import { router, Stack } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { act, renderRouter, type RenderRouterResult } from 'expo-router/testing-library';
import { Dimensions, Text } from 'react-native';

import { listMode, openInTab, splitStackScreenOptions, useTabStackHandle } from './split-view';
import { tabStackOptions } from './tab-stack-options';

type State = { routes: { name: string; params?: Record<string, unknown>; state?: State }[]; index?: number };

/** A tab's Stack, from the root state: (tabs) → the tab. */
function tabStackOf(app: RenderRouterResult, tab: string): State | undefined {
  let root = app.getRouterState() as State | undefined;
  // The test renderer wraps the app's root Stack in its own `__root` route.
  if (root?.routes[0]?.name === '__root') root = root.routes[0].state;
  const tabs = root?.routes.find((route) => route.name === '(tabs)')?.state;
  return tabs?.routes.find((route) => route.name === tab)?.state;
}

const agentsStack = (app: RenderRouterResult) => tabStackOf(app, 'agents');

function stackOf(state: State | undefined) {
  return state?.routes.map((route) => {
    const id = route.params?.threadId ?? route.params?.roomId;
    return id ? `${route.name}:${String(id)}` : route.name;
  });
}

const thread = (threadId: string) => ({ pathname: '/agents/[threadId]', params: { threadId } }) as const;

const routes = {
  _layout: () => <Stack screenOptions={{ headerShown: false }} />,
  '(tabs)/_layout': () => (
    <NativeTabs>
      <NativeTabs.Trigger name="today" />
      <NativeTabs.Trigger name="agents" />
      <NativeTabs.Trigger name="node" />
    </NativeTabs>
  ),
  '(tabs)/today': () => <Text>Today</Text>,
  '(tabs)/agents/_layout': { default: () => <Stack screenOptions={{ headerShown: false }} />, unstable_settings: { anchor: 'index' } },
  '(tabs)/agents/index': function AgentsIndex() {
    useTabStackHandle('agents');
    return <Text>Agents</Text>;
  },
  '(tabs)/agents/[threadId]': () => <Text>Thread</Text>,
  '(tabs)/node/_layout': { default: () => <Stack screenOptions={{ headerShown: false }} />, unstable_settings: { anchor: 'index' } },
  '(tabs)/node/index': function NodeIndex() {
    useTabStackHandle('node');
    return <Text>Chats</Text>;
  },
  '(tabs)/node/[roomId]': () => <Text>Chat</Text>,
  '(tabs)/node/search': () => <Text>Search</Text>,
  'needs-me': () => <Text>Needs me</Text>,
};

function windowOf(width: number, height: number) {
  jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height, scale: 2, fontScale: 1 });
}

afterEach(() => jest.restoreAllMocks());

describe('openInTab', () => {
  it('on an iPad, never stacks a detail over the open one', async () => {
    windowOf(1366, 1024);
    const app = await renderRouter(routes, { initialUrl: '/today' });
    await act(async () => {
      router.push(thread('t1'), { withAnchor: true });
    });
    expect(stackOf(agentsStack(app))).toEqual(['index', '[threadId]:t1']);

    // From another tab (Today's links).
    await act(async () => {
      router.navigate('/today');
    });
    await act(async () => {
      openInTab(thread('t2'), () => router.push(thread('t2'), { withAnchor: true }));
    });
    expect(stackOf(agentsStack(app))).toEqual(['index', '[threadId]:t2']);

    // From a screen over the tabs (Needs me).
    await act(async () => {
      router.push('/needs-me');
    });
    await act(async () => {
      openInTab(thread('t3'), () => router.dismissTo(thread('t3'), { withAnchor: true }));
    });
    expect(stackOf(agentsStack(app))).toEqual(['index', '[threadId]:t3']);
    expect(app.getPathname()).toBe('/agents/t3');
  });

  it('on a phone, does what the phone did', async () => {
    windowOf(393, 852);
    const app = await renderRouter(routes, { initialUrl: '/today' });
    await act(async () => {
      router.push(thread('t1'), { withAnchor: true });
    });
    await act(async () => {
      router.navigate('/today');
    });
    const phone = jest.fn(() => router.push(thread('t2'), { withAnchor: true }));
    await act(async () => {
      openInTab(thread('t2'), phone);
    });
    expect(phone).toHaveBeenCalledTimes(1);
    expect(stackOf(agentsStack(app))).toEqual(['index', '[threadId]:t1', '[threadId]:t2']);
  });

  it('on an iPad, a Search hit over an open chat replaces that chat', async () => {
    windowOf(1366, 1024);
    const app = await renderRouter(routes, { initialUrl: '/node' });
    const chat = (roomId: string) => ({ pathname: '/node/[roomId]', params: { roomId } }) as const;
    await act(async () => {
      router.push(chat('r1'));
    });
    await act(async () => {
      router.push('/node/search');
    });
    expect(stackOf(tabStackOf(app, 'node'))).toEqual(['index', '[roomId]:r1', 'search']);
    // What search-screen.tsx does with a hit.
    await act(async () => {
      openInTab(chat('r2'), () => router.push(chat('r2')));
    });
    expect(stackOf(tabStackOf(app, 'node'))).toEqual(['index', '[roomId]:r2']);
  });

  it('on a phone, a Search hit takes Search’s place', async () => {
    windowOf(393, 852);
    const app = await renderRouter(routes, { initialUrl: '/node' });
    const chat = (roomId: string) => ({ pathname: '/node/[roomId]', params: { roomId } }) as const;
    await act(async () => {
      router.push('/node/search');
    });
    await act(async () => {
      openInTab(chat('r2'), () => router.replace(chat('r2')));
    });
    expect(stackOf(tabStackOf(app, 'node'))).toEqual(['index', '[roomId]:r2']);
  });

  it('leaves Today, Needs me and Settings to the phone path', () => {
    windowOf(1366, 1024);
    const phone = jest.fn();
    openInTab('/needs-me', phone);
    expect(phone).toHaveBeenCalledTimes(1);
  });
});

describe('listMode', () => {
  it('has no list on a phone', () => {
    expect(listMode(false, false, 2, false, false)).toBe('none');
  });

  it('docks the list while nothing is open', () => {
    expect(listMode(true, false, 1, false, false)).toBe('docked');
    expect(listMode(true, true, 1, true, false)).toBe('docked');
  });

  it('keeps the list beside a detail on a wide window until it is hidden', () => {
    expect(listMode(true, true, 2, false, false)).toBe('docked');
    expect(listMode(true, true, 3, true, false)).toBe('none');
  });

  it('gives a detail the whole width in portrait, with the list over it on request', () => {
    expect(listMode(true, false, 2, false, false)).toBe('none');
    expect(listMode(true, false, 2, false, true)).toBe('over');
  });
});

describe('splitStackScreenOptions', () => {
  const index = { route: { key: 'k0', name: 'index' } };
  const first = { route: { key: 'k1', name: '[threadId]' } };
  const deeper = { route: { key: 'k2', name: '[threadId]' } };

  it('on a phone, is the tab stack options: the avatar on the tab’s own screen, defaults deeper', () => {
    const options = splitStackScreenOptions('agents', false, 'k1');
    expect(options(index)).toMatchObject({ ...tabStackOptions, headerLeft: expect.any(Function) });
    expect(options(first)).toEqual(tabStackOptions);
    expect(options(deeper)).toEqual(tabStackOptions);
  });

  it('beside the list: no bar on the empty detail, no Back on the first detail, defaults deeper', () => {
    const options = splitStackScreenOptions('agents', true, 'k1');
    expect(options(index)).toMatchObject({ headerShown: false });
    expect(options(first)).toMatchObject({ animation: 'none', gestureEnabled: false, headerBackVisible: false, headerLeft: expect.any(Function) });
    expect(options(deeper)).toEqual(tabStackOptions);
  });
});
