import { act, Suspense } from 'react';
import { createRoot } from 'react-dom/client';

import type { PageDocument } from './page-doc';
import PageEditor from './page-editor';

/**
 * The page editor in a DOM (jest's `dom` project): it says it is ready only from an editor React kept. TipTap builds
 * an editor during render (`immediatelyRender`), so a render React throws away (Expo starts the web view's root in a
 * transition, which React may restart) leaves an editor that would otherwise say it is ready for an editor that
 * never shows: the page's ink would be sent whole twice and the text sent again.
 */

const content = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Revenue grew.' }] }] } as unknown as PageDocument;
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 30))));

test('an editor whose render React threw away never says it is ready; the one it kept says so once', async () => {
  const ready: [string, string][] = [];
  // A sibling that suspends: React throws the editor's first render away and shows the fallback, then renders anew.
  let open = false;
  let release = () => {};
  const gate = new Promise<void>((done) => (release = done));
  function Suspend() {
    if (!open) throw gate;
    return null;
  }
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(
      <Suspense fallback={null}>
        <PageEditor content={content} contentKey="page:p-1:1" onReady={(key, instance) => void ready.push([key, instance])} />
        <Suspend />
      </Suspense>,
    );
  });
  await settle();
  expect(ready).toEqual([]);
  open = true;
  await act(async () => {
    release();
    await gate;
  });
  await settle();
  expect(ready).toHaveLength(1);
  expect(ready[0]![0]).toBe('page:p-1:1');
  expect(container.querySelector('.ProseMirror')?.textContent).toContain('Revenue grew.');
  await act(async () => root.unmount());
  container.remove();
});
