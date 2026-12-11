import { assembleParts, base64Parts, fitScale, frameKey, MAX_PIXELS, renderDensity } from './file-pages';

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
});
