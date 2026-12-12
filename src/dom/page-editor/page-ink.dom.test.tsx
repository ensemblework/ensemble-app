import { Editor } from '@tiptap/core';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { createFreedraw, type InkElement } from '@/vendor/ink/element';

import { pageExtensions } from './extensions';
import { PageInkHost, type PageInkController } from './page-ink';
import { PageInkInbox } from './page-ink-inbox';

/**
 * The page editor's ink host in a DOM (jest's `dom` project, jsdom): what native sends reaches the ink whether
 * it came before the ink mounted or after, and a stroke in progress never outlives the ink.
 */

/** A free stroke (no anchor): the frame draws it where it is. */
const stroke = (id: string, index: string): InkElement => ({
  ...createFreedraw({ points: [{ x: 10, y: 10 }, { x: 40, y: 30 }], pressures: [], simulatePressure: true, strokeColor: '#1e1e1e', strokeWidth: 0.5, opacity: 100, index }),
  id,
});

function mount(inbox: PageInkInbox) {
  const wrapper = document.createElement('div');
  const body = document.createElement('div');
  wrapper.appendChild(body);
  document.body.appendChild(wrapper);
  const editor = new Editor({ element: body, extensions: pageExtensions(), content: '<p>Hello there</p>' });
  const controllerRef: { current: PageInkController | null } = { current: null };
  const busy: boolean[] = [];
  const container = document.createElement('div');
  document.body.appendChild(container);
  let root: Root | null = null;
  const render = () =>
    act(async () => {
      root ??= createRoot(container);
      root.render(<PageInkHost frameId="page:p-1:0" mode="pen" pencilTypes={false} editor={editor} wrapper={wrapper} body={body} controllerRef={controllerRef} inbox={inbox} onInkBusy={(next) => busy.push(next)} />);
    });
  return {
    render,
    controllerRef,
    busy,
    /** The strokes the frame draws, by id. */
    shown: () => [...body.querySelectorAll('[data-ink-id]')].map((path) => path.getAttribute('data-ink-id')).sort(),
    unmount: async () => {
      await act(async () => root?.unmount());
      editor.destroy();
      wrapper.remove();
      container.remove();
    },
  };
}

test('what native sent before the ink mounted is the page it starts from, and the inbox is emptied', async () => {
  const inbox = new PageInkInbox();
  inbox.reset([stroke('a', 'a0'), stroke('b', 'a1')]);
  inbox.drop(['b']);
  const page = mount(inbox);
  // Nothing shows until native sent the page whole (the ink would otherwise start empty and drop nothing).
  expect(page.shown()).toEqual([]);
  await page.render();
  expect(page.shown()).toEqual(['a']);
  expect(inbox.current()).toBeNull();
  await page.unmount();
});

test('after it mounted, native resets, applies and drops through the controller', async () => {
  const page = mount(new PageInkInbox());
  await page.render();
  // No page yet: nothing is drawn, and the controller is there to take it.
  expect(page.shown()).toEqual([]);
  expect(page.controllerRef.current).not.toBeNull();
  await act(async () => page.controllerRef.current?.reset([stroke('a', 'a0'), stroke('b', 'a1')]));
  expect(page.shown()).toEqual(['a', 'b']);
  await act(async () => page.controllerRef.current?.apply([stroke('c', 'a2')]));
  expect(page.shown()).toEqual(['a', 'b', 'c']);
  await act(async () => page.controllerRef.current?.drop(['b']));
  expect(page.shown()).toEqual(['a', 'c']);
  // The page read whole again: what it no longer has goes.
  await act(async () => page.controllerRef.current?.reset([stroke('c', 'a2')]));
  expect(page.shown()).toEqual(['c']);
  await page.unmount();
});

/** A pointer event as a browser sends it (jsdom has no PointerEvent). */
function pointer(type: string, init: { pointerType: string; x: number; y: number }) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: init.x, clientY: init.y, buttons: 1 });
  Object.assign(event, { pointerType: init.pointerType, pointerId: 1, isPrimary: true, pressure: 0.5 });
  return event;
}

test('a pen stroke in progress holds native still, and the ink going away lets go of it and the controller', async () => {
  // jsdom lays nothing out: every box is the page's size, so the pen lands on the text.
  const box = jest.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600, toJSON: () => ({}) } as DOMRect);
  const page = mount(new PageInkInbox());
  await page.render();
  await act(async () => page.controllerRef.current?.reset([]));
  const surface = document.querySelector('.page-ink-surface');
  expect(surface).not.toBeNull();
  await act(async () => void surface!.dispatchEvent(pointer('pointerdown', { pointerType: 'pen', x: 100, y: 20 })));
  expect(page.busy.at(-1)).toBe(true);
  // The web view goes (another page, the screen closed) before the pen lifts.
  await page.unmount();
  expect(page.busy.at(-1)).toBe(false);
  expect(page.controllerRef.current).toBeNull();
  box.mockRestore();
});
