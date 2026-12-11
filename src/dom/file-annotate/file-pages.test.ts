import { assembleParts, base64Parts, clampZoom, fitScale, frameKey, MAX_PIXELS, pinchScroll, renderDensity, ZOOM_MAX, ZOOM_MIN } from './file-pages';

describe('file annotation pages', () => {
  it("names each page's frame as the web does", () => {
    expect(frameKey('f-1', 0)).toBe('file:f-1:0');
    expect(frameKey('f-1', 11)).toBe('file:f-1:11');
  });

  it('fits a page to the width it has, up to the widest page', () => {
    expect(fitScale({ width: 612, height: 792 }, 612, 900)).toBe(1);
    expect(fitScale({ width: 612, height: 792 }, 2000, 900)).toBeCloseTo(900 / 612);
    expect(fitScale({ width: 4000, height: 3000 }, 700, 900)).toBeCloseTo(0.175);
    expect(fitScale({ width: 0, height: 0 }, 700, 900)).toBe(0);
    expect(fitScale({ width: 612, height: 792 }, 0, 900)).toBe(0);
  });

  it("draws at the screen's density, less for a page past the pixel budget", () => {
    expect(renderDensity({ width: 612, height: 792 }, 1.4, 2)).toBe(2);
    expect(renderDensity({ width: 612, height: 792 }, 1.4, 3)).toBe(2);
    const big = { width: 5000, height: 5000 };
    const density = renderDensity(big, 1, 2);
    expect(big.width * big.height * density ** 2).toBeLessThanOrEqual(MAX_PIXELS);
    expect(density).toBeLessThan(2);
  });

  it('puts the bytes back together from parts cut at any size, in any order of arrival', () => {
    const bytes = Uint8Array.from({ length: 1000 }, (_, index) => (index * 37) % 256);
    const base64 = Buffer.from(bytes).toString('base64');
    for (const size of [4, 7, 100, 1001, 5000]) {
      const parts = base64Parts(base64, size);
      expect(parts.every((part) => part.length % 4 === 0 || part === parts.at(-1))).toBe(true);
      const arrived: (string | undefined)[] = new Array(parts.length).fill(undefined);
      for (const index of [...parts.keys()].reverse()) {
        expect(assembleParts(arrived)).toBeNull();
        arrived[index] = parts[index];
      }
      expect(assembleParts(arrived)).toEqual(bytes);
    }
    expect(assembleParts(base64Parts('', 100))).toEqual(new Uint8Array(0));
  });

  it('zooms between the fitted page and three times it', () => {
    expect(clampZoom(0.4)).toBe(ZOOM_MIN);
    expect(clampZoom(1.5)).toBe(1.5);
    expect(clampZoom(9)).toBe(ZOOM_MAX);
    expect(clampZoom(Number.NaN)).toBe(ZOOM_MIN);
  });

  it('keeps the point between the fingers under them as a pinch zooms, and pans with them', () => {
    // Fingers 200 px from the scroller's left and 300 from its top, with the page scrolled 100 down: doubling the zoom
    // puts that content point (200, 400) at (400, 800), so the scroll is (200, 500) to keep it at (200, 300).
    const start = { left: 0, top: 100, x: 200, y: 300, zoom: 1 };
    expect(pinchScroll(start, { x: 200, y: 300, zoom: 2 })).toEqual({ left: 200, top: 500 });
    // The same zoom with the fingers moved 50 right: the content follows them.
    expect(pinchScroll(start, { x: 250, y: 300, zoom: 2 })).toEqual({ left: 150, top: 500 });
    // Zooming back out never scrolls before the start.
    expect(pinchScroll({ left: 0, top: 0, x: 10, y: 10, zoom: 2 }, { x: 300, y: 300, zoom: 1 })).toEqual({ left: 0, top: 0 });
  });
});
