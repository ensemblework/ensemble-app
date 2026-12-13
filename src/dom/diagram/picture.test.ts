import { mockDiagramSvg } from '@/mocks/diagrams';

import { blockUnder, fitScale, readPicture, clearedBackdrop } from './picture';

describe('readPicture', () => {
  it("reads the hub's picture: its view box and each block's and text box's box", () => {
    const picture = readPicture(mockDiagramSvg);
    expect(picture).not.toBeNull();
    expect({ x: picture!.x, y: picture!.y, w: picture!.w, h: picture!.h }).toEqual({ x: -12, y: -12, w: 825, h: 207 });
    expect(picture!.boxes.map((box) => box.id)).toEqual(['plan', 'build', 'check', 'ship', 'note']);
    expect(picture!.boxes[0]).toEqual({ id: 'plan', x: 69, y: 33, w: 120, h: 54 });
  });

  it('unescapes ids, skips broken boxes, and refuses what is not a picture', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><g data-block="a&amp;b" data-box="1 2 30 20"></g><g data-block="bad" data-box="1 2 0 20"></g></svg>';
    expect(readPicture(svg)!.boxes).toEqual([{ id: 'a&b', x: 1, y: 2, w: 30, h: 20 }]);
    expect(readPicture('<div>no</div>')).toBeNull();
    expect(readPicture('<svg viewBox="0 0 0 10"></svg>')).toBeNull();
  });
});

describe('fitScale', () => {
  it('fills the width, never above twice the size nor below readable', () => {
    expect(fitScale({ w: 800 }, 720)).toBe(0.9);
    expect(fitScale({ w: 200 }, 1000)).toBe(2);
    expect(fitScale({ w: 825 }, 361)).toBe(0.8);
    expect(fitScale({ w: 200 }, 0)).toBe(1);
  });
});

describe('blockUnder', () => {
  const targets = readPicture(mockDiagramSvg)!.boxes;
  it('hangs a stroke inside a block on it, the smallest that holds it', () => {
    expect(blockUnder({ minX: 240, minY: 45, maxX: 300, maxY: 70 }, 'open', targets)?.id).toBe('build');
  });
  it('hangs a loop around one block on that block, and leaves other ink free', () => {
    expect(blockUnder({ minX: 460, minY: 20, maxX: 590, maxY: 110 }, 'loop', targets)?.id).toBe('check');
    expect(blockUnder({ minX: 460, minY: 20, maxX: 590, maxY: 110 }, 'open', targets)).toBeNull();
    expect(blockUnder({ minX: 50, minY: 20, maxX: 380, maxY: 100 }, 'loop', targets)).toBeNull();
    expect(blockUnder({ minX: 300, minY: 150, maxX: 400, maxY: 180 }, 'open', targets)).toBeNull();
  });
});

test("a background clears the hub picture's backdrop and dots, keeping its colour for under the paper", () => {
  const svg = '<svg viewBox="-12 -12 100 50"><defs><pattern id="udl-dots" width="18" height="18"><circle r="0.7" /></pattern></defs><rect x="-12" y="-12" width="100" height="50" fill="#161411" /><rect x="-12" y="-12" width="100" height="50" fill="url(#udl-dots)" /><path d="M 0 0 L 10 10" /></svg>';
  const cleared = clearedBackdrop(svg)!;
  expect(cleared.colour).toBe('#161411');
  expect(cleared.svg).toContain('<rect x="-12" y="-12" width="100" height="50" fill="none" />');
  expect(cleared.svg).not.toContain('url(#udl-dots)"');
  expect(cleared.svg).toContain('<path d="M 0 0 L 10 10" />');
  // A picture without the backdrop the app knows keeps its own look.
  expect(clearedBackdrop('<svg viewBox="0 0 10 10"><path d="M0 0" /></svg>')).toBeNull();
});
