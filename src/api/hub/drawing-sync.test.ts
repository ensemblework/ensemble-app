import { ApiError } from '../client';
import type { DrawApi, DrawingChangedNotice, DrawingDocument, DrawingPageRead, DrawingTarget, DrawingWrite } from './drawing';
import { orderElements, wins, type StoredElement } from './drawing-merge';
import { memoryOutbox, OUTBOX_MAX_AGE_MS, type Outbox } from './drawing-outbox';
import { boardKey, DrawingSync, noticeIsFor, SAVE_LABELS } from './drawing-sync';

// Ported from the web's sync tests (ensemblework/ensemble, apps/hub-web/lib/draw/sync.test.ts), for a whiteboard.

const BOARD = 'board-1';

/** A server with the store's rules: one page, per-element merge, a seq per batch that wrote. */
class FakeServer {
  rows = new Map<string, { element: StoredElement; seq: number }>();
  seq = 0;
  writes: { clientId: string; ids: string[] }[] = [];
  fail: ApiError | null = null;
  failPage: ApiError | null = null;
  /** Ids the write refuses, answering the stored copy when there is one. */
  refuse = new Set<string>();
  swept = 0;
  background = 'none';
  backgroundCalls: string[] = [];
  failBackground: ApiError | null = null;

  doc(): DrawingDocument {
    return { id: BOARD, pages: [{ id: 'page-1', seq: this.seq }], background: this.background };
  }

  notice(clientId: string | null = 'elsewhere'): DrawingChangedNotice {
    return { documentId: BOARD, pageId: 'page-1', seq: this.seq, clientId };
  }

  put(element: StoredElement) {
    this.seq += 1;
    this.rows.set(element.id, { element, seq: this.seq });
  }

  api(): DrawApi {
    const guard = () => {
      if (this.fail) throw this.fail;
    };
    return {
      document: async () => {
        guard();
        return { document: this.doc() };
      },
      open: async () => {
        guard();
        return { document: this.doc() };
      },
      page: async () => {
        guard();
        if (this.failPage) throw this.failPage;
        const elements = orderElements([...this.rows.values()].map((row) => row.element).filter((element) => !element.isDeleted));
        return { document: this.doc(), page: { id: 'page-1', seq: this.seq }, seq: this.seq, elements } as DrawingPageRead;
      },
      changes: async (_board, _pageId, since) => {
        guard();
        if (since < this.swept) throw new ApiError(410, 'Reload it.', 'reload');
        const elements = [...this.rows.values()].filter((row) => row.seq > since).sort((a, b) => a.seq - b.seq).map((row) => row.element);
        return { seq: this.seq, elements };
      },
      background: async (_board, background) => {
        guard();
        this.backgroundCalls.push(background);
        if (this.failBackground) throw this.failBackground;
        this.background = background;
        return { document: this.doc() };
      },
      write: async (_board, _pageId, body) => {
        guard();
        this.writes.push({ clientId: body.clientId, ids: body.elements.map((element) => element.id) });
        const result: DrawingWrite = { seq: this.seq, wrote: false, accepted: [], superseded: [], refused: [], kept: [] };
        const next = this.seq + 1;
        let wrote = false;
        for (const element of body.elements) {
          const row = this.rows.get(element.id);
          if (this.refuse.has(element.id)) {
            result.refused.push({ id: element.id, code: 'budget', reason: 'This page holds as much ink as it can.' });
            if (row) result.kept!.push(row.element);
            continue;
          }
          if (row && row.element.version === element.version && row.element.versionNonce === element.versionNonce) result.accepted.push(element.id);
          else if (wins(element, row?.element)) {
            this.rows.set(element.id, { element, seq: next });
            result.accepted.push(element.id);
            wrote = true;
          } else result.superseded.push(row!.element);
        }
        if (wrote) this.seq = next;
        result.seq = this.seq;
        result.wrote = wrote;
        return result;
      },
    };
  }
}

/** Timers the test runs by hand. */
function manualTimers() {
  let next = 0;
  const pending = new Map<number, { run: () => void; ms: number }>();
  return {
    timers: {
      set: (run: () => void, ms: number) => {
        next += 1;
        pending.set(next, { run, ms });
        return next;
      },
      clear: (handle: unknown) => void pending.delete(handle as number),
    },
    delays: () => [...pending.values()].map((entry) => entry.ms),
    async runAll() {
      for (let round = 0; round < 20 && pending.size; round += 1) {
        const due = [...pending];
        pending.clear();
        for (const [, entry] of due) entry.run();
        await settle();
      }
    },
  };
}

async function settle() {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
  await new Promise((done) => setTimeout(done, 0));
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
}

const stroke = (id: string, version = 1, nonce = 5, index = 'a0'): StoredElement => ({ id, type: 'freedraw', version, versionNonce: nonce, index, isDeleted: false, points: [[0, 0], [3, 4]] });

function client(server: FakeServer, options: { outbox?: Outbox | null; clientId?: string; now?: () => number } = {}) {
  const clock = manualTimers();
  const remote: StoredElement[][] = [];
  const resets: StoredElement[][] = [];
  const refusals: string[] = [];
  const sync = new DrawingSync({
    target: { kind: 'whiteboard', id: BOARD },
    scope: 'phone',
    api: server.api(),
    outbox: options.outbox === undefined ? memoryOutbox() : options.outbox,
    clientId: options.clientId ?? 'phone-a',
    timers: clock.timers,
    now: options.now,
    onRemote: (elements) => remote.push(elements),
    onReset: (elements) => resets.push(elements),
    onRefused: (rows) => refusals.push(...rows.map((row) => row.id)),
  });
  return { sync, clock, remote, resets, refusals };
}

describe('DrawingSync on the phone', () => {
  it('loads a board, sends a stroke, and says Saved', async () => {
    const server = new FakeServer();
    server.put(stroke('old'));
    const { sync, clock } = client(server);
    await sync.load();
    expect(sync.getSnapshot().loaded).toBe(true);
    expect(sync.getSnapshot().elements.map((element) => element.id)).toEqual(['old']);
    sync.update([stroke('s1', 1, 5, 'a1')]);
    expect(sync.getSnapshot().status).toBe('saving');
    await clock.runAll();
    expect(server.writes).toEqual([{ clientId: 'phone-a', ids: ['s1'] }]);
    expect(sync.getSnapshot()).toMatchObject({ status: 'saved', seq: 2, unsent: 0 });
  });

  it('only sends elements whose version moved, and never echoes what it applied', async () => {
    const server = new FakeServer();
    server.put(stroke('old'));
    const { sync, clock } = client(server);
    await sync.load();
    sync.update([stroke('old'), stroke('s1', 1, 5, 'a1')]);
    await clock.runAll();
    expect(server.writes.map((write) => write.ids)).toEqual([['s1']]);
    sync.update(sync.getSnapshot().elements);
    await clock.runAll();
    expect(server.writes).toHaveLength(1);
  });

  it('catches up on a notice from elsewhere, and skips its own', async () => {
    const server = new FakeServer();
    const { sync, clock, remote } = client(server);
    await sync.load();
    sync.update([stroke('mine')]);
    await clock.runAll();
    sync.notice(server.notice('phone-a'));
    await settle();
    expect(remote).toHaveLength(0);
    server.put(stroke('theirs', 1, 5, 'a1'));
    sync.notice(server.notice());
    await settle();
    expect(remote.flat().map((element) => element.id)).toEqual(['theirs']);
    expect(sync.getSnapshot().seq).toBe(2);
  });

  it('skips notices about other boards', async () => {
    const server = new FakeServer();
    const { sync, remote } = client(server);
    await sync.load();
    server.put(stroke('theirs'));
    sync.notice({ ...server.notice(), documentId: 'board-2' });
    await settle();
    expect(remote).toHaveLength(0);
  });

  it('applies the server copy when this phone lost the merge', async () => {
    const server = new FakeServer();
    server.put(stroke('s1', 5, 1));
    const { sync, clock, remote } = client(server);
    await sync.load();
    // An edit made from an older copy: the server keeps its newer one.
    server.put(stroke('s1', 7, 1));
    sync.update([stroke('s1', 6, 1)]);
    await clock.runAll();
    expect(remote.flat().map((element) => [element.id, element.version])).toContainEqual(['s1', 7]);
    expect(sync.getSnapshot()).toMatchObject({ replaced: 1, status: 'saved' });
  });

  it('keeps changes on this device while the server is away, and sends them when it is back', async () => {
    const server = new FakeServer();
    const outbox = memoryOutbox();
    const { sync, clock } = client(server, { outbox });
    await sync.load();
    server.fail = new ApiError(503, 'Ensemble is restarting.');
    sync.update([stroke('s1')]);
    await clock.runAll();
    expect(sync.getSnapshot().status).toBe('device');
    expect(await outbox.list('phone', boardKey(BOARD))).toHaveLength(1);
    server.fail = null;
    sync.resume();
    await clock.runAll();
    expect(sync.getSnapshot().status).toBe('saved');
    expect(await outbox.list('phone', boardKey(BOARD))).toHaveLength(0);
  });

  it("says Couldn't save without an outbox, and stops for good on a permanent refusal", async () => {
    const away = new FakeServer();
    const first = client(away, { outbox: null });
    await first.sync.load();
    away.fail = new ApiError(503, 'Away.');
    first.sync.update([stroke('s1')]);
    await first.clock.runAll();
    expect(first.sync.getSnapshot().status).toBe('failed');

    const gone = new FakeServer();
    const second = client(gone);
    await second.sync.load();
    gone.fail = new ApiError(404, 'Whiteboard not found');
    second.sync.update([stroke('s1')]);
    await second.clock.runAll();
    expect(second.sync.getSnapshot()).toMatchObject({ status: 'failed', stopped: true, reason: 'Whiteboard not found' });
    expect(second.clock.delays()).toEqual([]);
  });

  it('keeps the outbox and says drawing is off when the space turned the module off', async () => {
    const server = new FakeServer();
    const outbox = memoryOutbox();
    const { sync, clock } = client(server, { outbox });
    await sync.load();
    server.fail = new ApiError(404, 'Not part of this template.');
    sync.update([stroke('s1')]);
    await clock.runAll();
    expect(sync.getSnapshot().status).toBe('off');
    expect(SAVE_LABELS.off).toBe('Drawing is turned off in this space');
    expect(await outbox.list('phone', boardKey(BOARD))).toHaveLength(1);
  });

  it('replays the outbox over the server page on open, and counts what lost to newer edits', async () => {
    const server = new FakeServer();
    const outbox = memoryOutbox();
    await outbox.put('phone', boardKey(BOARD), [stroke('kept', 2, 1), stroke('lost', 2, 1)], Date.now());
    server.put(stroke('lost', 3, 1));
    const { sync, clock } = client(server, { outbox });
    await sync.load();
    expect(sync.getSnapshot()).toMatchObject({ unsent: 1, replaced: 1 });
    await clock.runAll();
    expect(server.writes.map((write) => write.ids)).toEqual([['kept']]);
    expect(await outbox.list('phone', boardKey(BOARD))).toHaveLength(0);
  });

  it('does not replay outbox entries past 30 days', async () => {
    const server = new FakeServer();
    const outbox = memoryOutbox();
    const now = Date.now();
    await outbox.put('phone', boardKey(BOARD), [stroke('ancient')], now - OUTBOX_MAX_AGE_MS - 1);
    const { sync, clock } = client(server, { outbox, now: () => now });
    await sync.load();
    await clock.runAll();
    expect(server.writes).toHaveLength(0);
    expect(await outbox.list('phone', boardKey(BOARD))).toHaveLength(0);
  });

  it('reads the board again when catch-up gets 410, keeping unsent changes on top', async () => {
    const server = new FakeServer();
    const { sync, clock, resets } = client(server);
    await sync.load();
    server.put(stroke('theirs'));
    server.swept = 5;
    server.fail = null;
    // An unsent change of this phone's, waiting while the server is away for a moment.
    sync.update([stroke('mine', 1, 5, 'a1')]);
    await sync.catchUp();
    expect(resets.at(-1)?.map((element) => element.id)).toEqual(['theirs', 'mine']);
    await clock.runAll();
    expect(sync.getSnapshot().status).toBe('saved');
  });

  it('a write that wrote nothing does not skip a batch from elsewhere', async () => {
    const server = new FakeServer();
    const { sync, clock, remote } = client(server);
    await sync.load();
    sync.update([stroke('s1')]);
    await clock.runAll();
    // Another device writes; this phone sends the same copy again (nothing written) and must still fetch theirs.
    server.put(stroke('theirs', 1, 5, 'a1'));
    sync.update([stroke('s1', 2, 1)]);
    server.rows.set('s1', { element: stroke('s1', 2, 1), seq: server.seq });
    await clock.runAll();
    await settle();
    expect(remote.flat().map((element) => element.id)).toContain('theirs');
  });

  it('puts a refused edit of a stored mark back as the stored copy, and removes a never-stored one', async () => {
    const server = new FakeServer();
    server.put(stroke('stored', 1, 5));
    const { sync, clock, remote, refusals } = client(server);
    await sync.load();
    server.refuse.add('stored');
    server.refuse.add('fresh');
    sync.update([stroke('stored', 2, 1), stroke('fresh', 1, 1, 'a1')]);
    await clock.runAll();
    expect(remote.flat().map((element) => [element.id, element.version])).toContainEqual(['stored', 1]);
    expect(refusals).toEqual(['fresh']);
    expect(sync.getSnapshot().elements.map((element) => element.id)).toEqual(['stored']);
    // The refused copy passed back by the canvas is not sent again.
    const before = server.writes.length;
    sync.update([stroke('stored', 2, 1)]);
    await clock.runAll();
    expect(server.writes.length).toBe(before);
  });

  it('a host callback that throws does not break the store', async () => {
    const server = new FakeServer();
    const clock = manualTimers();
    const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const sync = new DrawingSync({
      target: { kind: 'whiteboard', id: BOARD },
      scope: 'phone',
      api: server.api(),
      outbox: memoryOutbox(),
      timers: clock.timers,
      onRemote: () => {
        throw new Error('canvas gone');
      },
    });
    await sync.load();
    server.put(stroke('theirs'));
    sync.notice(server.notice());
    await settle();
    expect(sync.getSnapshot().seq).toBe(1);
    spy.mockRestore();
  });

  it('splits a large set into batches the server accepts', async () => {
    const server = new FakeServer();
    const { sync, clock } = client(server);
    await sync.load();
    sync.update(Array.from({ length: 1_500 }, (_, index) => stroke(`s${index}`, 1, 5, `a${index}`)));
    await clock.runAll();
    expect(server.writes.map((write) => write.ids.length)).toEqual([1_000, 500]);
    expect(sync.getSnapshot().status).toBe('saved');
  });

  it('catches up on a notice that arrived while the board was being read', async () => {
    const server = new FakeServer();
    const { sync, remote } = client(server);
    const loading = sync.load();
    server.put(stroke('late'));
    sync.notice(server.notice());
    await loading;
    await settle();
    expect(sync.getSnapshot().elements.map((element) => element.id)).toContain('late');
    expect(remote.flat().length + sync.getSnapshot().elements.length).toBeGreaterThan(0);
  });

  it('cleans an element before it is kept: an unsafe link is dropped, and the canvas gets the cleaned copy', async () => {
    const server = new FakeServer();
    const { sync, clock, remote } = client(server);
    await sync.load();
    sync.update([{ ...stroke('l1'), link: 'about:blank', libraryId: 'x' }]);
    expect(remote.flat()).toEqual([expect.objectContaining({ id: 'l1', link: null })]);
    await clock.runAll();
    const stored = server.rows.get('l1')!.element;
    expect(stored.link).toBeNull();
    expect('libraryId' in stored).toBe(false);
  });

  it('a write refused for want of an editor place waits on this device and goes once a place is given', async () => {
    const server = new FakeServer();
    const outbox = memoryOutbox();
    const { sync, clock } = client(server, { outbox });
    await sync.load();
    server.fail = new ApiError(409, '5 people are drawing on this whiteboard.', 'editor_place');
    sync.update([stroke('s1')]);
    await clock.runAll();
    expect(sync.getSnapshot()).toMatchObject({ status: 'device', stopped: false, unsent: 1 });
    expect(await outbox.list('phone', boardKey(BOARD))).toHaveLength(1);
    // A place is given: the screen resumes the sync.
    server.fail = null;
    sync.resume();
    await clock.runAll();
    expect(sync.getSnapshot()).toMatchObject({ status: 'saved', unsent: 0 });
    expect(server.rows.has('s1')).toBe(true);
  });

  it('a store that never answers does not keep the board from opening', async () => {
    const server = new FakeServer();
    server.put(stroke('old'));
    const stuck: Outbox = { list: () => new Promise(() => undefined), put: async () => undefined, settle: async () => undefined };
    const { sync, clock } = client(server, { outbox: stuck });
    const loading = sync.load();
    await settle();
    expect(sync.getSnapshot().loaded).toBe(false);
    await clock.runAll();
    await loading;
    expect(sync.getSnapshot()).toMatchObject({ loaded: true, outboxFailed: true });
    expect(sync.getSnapshot().elements.map((element) => element.id)).toEqual(['old']);
  });
});

describe('a drawing’s background', () => {
  test('read with the drawing, chosen at once, saved, and put back when refused', async () => {
    const server = new FakeServer();
    server.background = 'dots';
    const { sync } = client(server);
    expect(sync.getSnapshot().background).toBe('none');
    await sync.load();
    expect(sync.getSnapshot().background).toBe('dots');
    const choosing = sync.setBackground('graph');
    expect(sync.getSnapshot().background).toBe('graph');
    await choosing;
    expect([server.backgroundCalls, server.background, sync.getSnapshot().background]).toEqual([['graph'], 'graph', 'graph']);
    // Refused (offline, no access): the one before comes back, and the screen hears why.
    server.failBackground = new ApiError(403, 'No access.', 'forbidden');
    await expect(sync.setBackground('staff')).rejects.toThrow('No access.');
    expect(sync.getSnapshot().background).toBe('graph');
  });

  test('another device’s choice arrives with drawing.changed, with nothing to fetch; an unknown pattern shows none', async () => {
    const server = new FakeServer();
    const { sync, clock } = client(server);
    await sync.load();
    const seq = sync.getSnapshot().seq;
    sync.notice({ ...server.notice(null), background: 'ruled-wide' });
    await clock.runAll();
    expect([sync.getSnapshot().background, sync.getSnapshot().seq]).toEqual(['ruled-wide', seq]);
    sync.notice({ ...server.notice(null), background: 'wallpaper-from-a-newer-app' });
    expect(sync.getSnapshot().background).toBe('none');
    // Another drawing's notice changes nothing here.
    sync.notice({ ...server.notice(null), documentId: 'board-2', background: 'staff' });
    expect(sync.getSnapshot().background).toBe('none');
  });
});

describe('a page’s ink (a page, a task’s page, a project page, meeting notes)', () => {
  /**
   * A page with no ink: no drawing until the first stroke opens one, as the hub does. Task `task-1`'s page is
   * page `tp-1`: either target answers with the stored one, a page that names its task.
   */
  function pageServer() {
    const calls: string[] = [];
    let made = false;
    let seq = 0;
    let swept = 0;
    const state = { fail: null as ApiError | null };
    const rows = new Map<string, StoredElement>();
    const document = (): DrawingDocument => ({ id: 'doc-page', pages: [{ id: 'dp-1', seq }] });
    const stored = (target: DrawingTarget) => (target.kind === 'task' || target.id === 'tp-1' ? { kind: 'page', id: 'tp-1', taskId: 'task-1' } : { kind: target.kind, id: target.id, taskId: null });
    const guard = () => {
      if (state.fail) throw state.fail;
    };
    const api: DrawApi = {
      document: async (target) => {
        guard();
        calls.push(`document ${target.kind}:${target.id}`);
        return { document: made ? document() : null, target: stored(target) };
      },
      background: async () => ({ document: document() }),
      open: async (target) => {
        guard();
        calls.push(`open ${target.kind}:${target.id}`);
        made = true;
        return { document: document(), target: stored(target) };
      },
      page: async () => {
        guard();
        return { document: document(), page: { id: 'dp-1', seq }, seq, elements: [...rows.values()] } as DrawingPageRead;
      },
      changes: async (_target, _pageId, since) => {
        guard();
        if (since < swept) throw new ApiError(410, 'Reload it.', 'reload');
        return { seq, elements: [...rows.values()] };
      },
      write: async (target, pageId, body) => {
        guard();
        calls.push(`write ${target.kind}:${target.id} ${pageId}`);
        seq += 1;
        for (const element of body.elements) rows.set(element.id, element);
        return { seq, wrote: true, accepted: body.elements.map((element) => element.id), superseded: [], refused: [], kept: [] };
      },
    };
    return {
      api,
      calls,
      state,
      sweep: () => (swept = seq + 1),
      put: (element: StoredElement) => (rows.set(element.id, element), (seq += 1), (made = true)),
    };
  }

  it('reads nothing more for a page with no ink, and opens its drawing with the first stroke', async () => {
    const server = pageServer();
    const outbox = memoryOutbox();
    const clock = manualTimers();
    const sync = new DrawingSync({ target: { kind: 'task', id: 'task-1' }, scope: 'phone', api: server.api, outbox, timers: clock.timers });
    await sync.load();
    expect(sync.getSnapshot()).toMatchObject({ loaded: true, document: null, elements: [] });
    expect(server.calls).toEqual(['document task:task-1']);
    sync.update([stroke('first')]);
    await settle();
    // On this device first, under the stored page's key (the web's storedCanvasKeys), before it is sent.
    expect(await outbox.list('phone', 'page:tp-1:0')).toHaveLength(1);
    expect(await outbox.list('phone', 'task:task-1:0')).toHaveLength(0);
    await clock.runAll();
    expect(server.calls).toEqual(['document task:task-1', 'open task:task-1', 'write task:task-1 dp-1']);
    expect(sync.getSnapshot().status).toBe('saved');
  });

  it('hears a notice for its page before and after its drawing is known, and no other page’s', async () => {
    const page = { kind: 'page' as const, id: 'p-1' };
    expect(noticeIsFor({ documentId: 'doc-1', pageId: 'x', seq: 1, kind: 'page', id: 'p-1' }, page, null)).toBe(true);
    expect(noticeIsFor({ documentId: 'doc-1', pageId: 'x', seq: 1, kind: 'page', id: 'p-2' }, page, null)).toBe(false);
    expect(noticeIsFor({ documentId: 'doc-1', pageId: 'x', seq: 1, kind: 'page', id: 'p-2' }, page, 'doc-1')).toBe(true);
    expect(noticeIsFor({ documentId: 'doc-9', pageId: 'x', seq: 1, kind: 'page', id: 'p-1' }, page, 'doc-1')).toBe(false);
    // A task's page is stored as a page that names its task.
    expect(noticeIsFor({ documentId: 'doc-2', pageId: 'x', seq: 1, kind: 'page', id: 'tp-1', taskId: 't-1' }, { kind: 'task', id: 't-1' }, null)).toBe(true);
    // A whiteboard's document is the board.
    expect(noticeIsFor({ documentId: 'b-1', pageId: 'x', seq: 1 }, { kind: 'whiteboard', id: 'b-1' }, null)).toBe(true);

    const server = pageServer();
    const remote: StoredElement[][] = [];
    const sync = new DrawingSync({ target: page, scope: 'phone', api: server.api, outbox: memoryOutbox(), timers: manualTimers().timers, onRemote: (elements) => remote.push(elements) });
    await sync.load();
    // Another device draws the page's first stroke: the notice names the page, and its ink is read.
    server.put(stroke('from-web'));
    sync.notice({ documentId: 'doc-page', pageId: 'dp-1', seq: 1, clientId: 'web', kind: 'page', id: 'p-1' });
    await settle();
    expect(sync.getSnapshot().elements.map((element) => element.id)).toEqual(['from-web']);
  });

  it('hears the first stroke on a task’s page by its task before the drawing is known', async () => {
    const server = pageServer();
    const sync = new DrawingSync({ target: { kind: 'task', id: 'task-1' }, scope: 'phone', api: server.api, outbox: memoryOutbox(), timers: manualTimers().timers });
    await sync.load();
    server.put(stroke('from-web'));
    // Another page's first stroke is not this one's.
    sync.notice({ documentId: 'doc-other', pageId: 'x', seq: 1, clientId: 'web', kind: 'page', id: 'p-2', taskId: null });
    await settle();
    expect(sync.getSnapshot().elements).toEqual([]);
    sync.notice({ documentId: 'doc-page', pageId: 'dp-1', seq: 1, clientId: 'web', kind: 'page', id: 'tp-1', taskId: 'task-1' });
    await settle();
    expect(sync.getSnapshot().elements.map((element) => element.id)).toEqual(['from-web']);
  });

  it('a task’s page reached as its task or as a page replays unsent ink kept under either key', async () => {
    const outbox = memoryOutbox();
    const now = Date.now();
    // Kept while the task's page was opened by its task with the server away, and while opened as a page.
    await outbox.put('phone', 'task:task-1:0', [stroke('by-task')], now);
    await outbox.put('phone', 'page:tp-1:0', [stroke('by-page', 1, 5, 'a1')], now);
    const server = pageServer();
    const clock = manualTimers();
    const sync = new DrawingSync({ target: { kind: 'page', id: 'tp-1' }, scope: 'phone', api: server.api, outbox, timers: clock.timers });
    await sync.load();
    expect(sync.getSnapshot().elements.map((element) => element.id).sort()).toEqual(['by-page', 'by-task']);
    await clock.runAll();
    expect(sync.getSnapshot().status).toBe('saved');
    expect(await outbox.list('phone', 'task:task-1:0')).toHaveLength(0);
    expect(await outbox.list('phone', 'page:tp-1:0')).toHaveLength(0);
  });

  it('a page’s first stroke made with the server away waits on this device and goes when it is back', async () => {
    const server = pageServer();
    const outbox = memoryOutbox();
    const clock = manualTimers();
    const sync = new DrawingSync({ target: { kind: 'page', id: 'p-1' }, scope: 'phone', api: server.api, outbox, timers: clock.timers });
    await sync.load();
    server.state.fail = new ApiError(503, 'Ensemble is restarting.');
    sync.update([stroke('first')]);
    await clock.runAll();
    expect(sync.getSnapshot().status).toBe('device');
    expect(await outbox.list('phone', 'page:p-1:0')).toHaveLength(1);
    server.state.fail = null;
    sync.resume();
    await clock.runAll();
    expect(sync.getSnapshot().status).toBe('saved');
    expect(server.calls.filter((call) => !call.startsWith('document'))).toEqual(['open page:p-1', 'write page:p-1 dp-1']);
    expect(await outbox.list('phone', 'page:p-1:0')).toHaveLength(0);
  });

  it('reads a page whole again when its catch-up gets 410, and tells the editor', async () => {
    const server = pageServer();
    server.put(stroke('old'));
    const resets: StoredElement[][] = [];
    const sync = new DrawingSync({ target: { kind: 'page', id: 'p-1' }, scope: 'phone', api: server.api, outbox: memoryOutbox(), timers: manualTimers().timers, onReset: (elements) => resets.push(elements) });
    await sync.load();
    server.put(stroke('theirs', 1, 5, 'a1'));
    server.sweep();
    await sync.catchUp();
    expect(resets.at(-1)?.map((element) => element.id)).toEqual(['old', 'theirs']);
  });
});
