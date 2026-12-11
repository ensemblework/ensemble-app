import { CryptoDigestAlgorithm } from 'expo-crypto';

import { saveWhiteboardPicture } from '@/api/hub/whiteboards';
import { pictureFrame } from '@/dom/whiteboard/picture-frame';

import { fittedSize, keepsAsItIs, PICTURE_MAX_BYTES, PICTURE_SIDE_MAX, preparePicture, toHex } from './whiteboard-picture';

/** A whiteboard picture from the phone: kept as it is or made a JPEG, its SHA-256 as its id, and where it goes. */

const mockFiles = new Map<string, Uint8Array>();
jest.mock('expo-file-system', () => ({
  File: class {
    mockUri: string;
    constructor(mockUri: string) {
      this.mockUri = mockUri;
    }
    bytes() {
      return Promise.resolve(mockFiles.get(this.mockUri) ?? new Uint8Array());
    }
    base64() {
      return Promise.resolve(`b64:${this.mockUri}`);
    }
  },
}));
const mockDigests: { algorithm: string; bytes: number }[] = [];
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digest: (algorithm: string, bytes: Uint8Array) => {
    mockDigests.push({ algorithm, bytes: bytes.byteLength });
    return Promise.resolve(new Uint8Array([0, 15, 160, 255]).buffer);
  },
}));
const mockMade: { uri: string; resize: { width?: number; height?: number } | null; compress?: number; format?: string }[] = [];
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: (uri: string) => {
      const job: { uri: string; resize: { width?: number; height?: number } | null; compress?: number; format?: string } = { uri, resize: null };
      const context = {
        resize(size: { width?: number; height?: number }) {
          job.resize = size;
          return context;
        },
        renderAsync: () =>
          Promise.resolve({
            saveAsync: ({ compress, format }: { compress: number; format: string }) => {
              job.compress = compress;
              job.format = format;
              mockMade.push(job);
              const out = `file:///made-${mockMade.length}.jpg`;
              const size = job.resize ?? { width: 1000, height: 800 };
              return Promise.resolve({ uri: out, width: size.width, height: size.height });
            },
          }),
      };
      return context;
    },
  },
}));
const mockApi: { path: string; init: { method?: string; body?: unknown } }[] = [];
jest.mock('@/api/client', () => ({
  ...jest.requireActual('@/api/client'),
  apiFetch: (path: string, init: { method?: string; body?: unknown; schema?: { parse: (value: unknown) => unknown } }) => {
    mockApi.push({ path, init });
    const answer = { fileId: 'f'.repeat(64), mimeType: 'image/png' };
    return Promise.resolve(init.schema ? init.schema.parse(answer) : answer);
  },
}));

beforeEach(() => {
  mockFiles.clear();
  mockDigests.length = 0;
  mockMade.length = 0;
  mockApi.length = 0;
});

test('a small PNG, JPEG, GIF or WebP is kept as it is; anything else, larger or unknown is made a JPEG', () => {
  const small = { uri: 'file:///a', width: 1200, height: 900, fileSize: 400_000 };
  for (const mimeType of ['image/png', 'image/jpeg', 'image/gif', 'image/webp']) expect(keepsAsItIs({ ...small, mimeType })).toBe(true);
  expect(keepsAsItIs({ ...small, mimeType: 'image/heic' })).toBe(false);
  expect(keepsAsItIs({ ...small, mimeType: null })).toBe(false);
  expect(keepsAsItIs({ ...small, mimeType: 'image/png', fileSize: null })).toBe(false);
  expect(keepsAsItIs({ ...small, mimeType: 'image/png', fileSize: 3_500_000 })).toBe(false);
  expect(keepsAsItIs({ ...small, mimeType: 'image/jpeg', width: 4032, height: 3024 })).toBe(false);
});

test('a picture is fitted with its longest side at most 2048 px, its shape kept', () => {
  expect(fittedSize(4032, 3024)).toEqual({ width: PICTURE_SIDE_MAX, height: 1536 });
  expect(fittedSize(1000, 3000, 1600)).toEqual({ width: 533, height: 1600 });
  expect(fittedSize(800, 600)).toEqual({ width: 800, height: 600 });
  expect(toHex(new Uint8Array([0, 15, 160, 255]).buffer)).toBe('000fa0ff');
});

test('a small PNG is stored as it is, under the SHA-256 of its bytes', async () => {
  mockFiles.set('file:///shot.png', new Uint8Array(1000));
  const picture = await preparePicture({ uri: 'file:///shot.png', width: 800, height: 600, mimeType: 'image/png', fileSize: 1000 });
  expect(mockMade).toEqual([]);
  expect(mockDigests).toEqual([{ algorithm: CryptoDigestAlgorithm.SHA256, bytes: 1000 }]);
  expect(picture).toEqual({ fileId: '000fa0ff', base64: 'b64:file:///shot.png', mimeType: 'image/png', width: 800, height: 600 });
});

test('a large photo is made a JPEG of at most 2048 px; one still over 4 MB is made smaller once more; then it is refused', async () => {
  mockFiles.set('file:///made-1.jpg', new Uint8Array(2_000_000));
  const photo = { uri: 'file:///photo.heic', width: 4032, height: 3024, mimeType: 'image/heic', fileSize: 9_000_000 };
  const picture = await preparePicture(photo);
  expect(mockMade).toEqual([{ uri: 'file:///photo.heic', resize: { width: 2048, height: 1536 }, compress: 0.82, format: 'jpeg' }]);
  expect(picture).toMatchObject({ mimeType: 'image/jpeg', width: 2048, height: 1536, base64: 'b64:file:///made-1.jpg' });

  mockMade.length = 0;
  mockFiles.set('file:///made-1.jpg', new Uint8Array(PICTURE_MAX_BYTES + 1));
  mockFiles.set('file:///made-2.jpg', new Uint8Array(3_000_000));
  const busy = await preparePicture(photo);
  expect(mockMade.map((job) => [job.resize, job.compress])).toEqual([
    [{ width: 2048, height: 1536 }, 0.82],
    [{ width: 1600, height: 1200 }, 0.7],
  ]);
  expect(busy).toMatchObject({ width: 1600, height: 1200, base64: 'b64:file:///made-2.jpg' });

  mockMade.length = 0;
  mockFiles.set('file:///made-2.jpg', new Uint8Array(PICTURE_MAX_BYTES + 1));
  await expect(preparePicture(photo)).rejects.toThrow('too large for a whiteboard');
});

test('a small HEIC is made a JPEG at its own size', async () => {
  mockFiles.set('file:///made-1.jpg', new Uint8Array(500));
  await preparePicture({ uri: 'file:///small.heic', width: 1000, height: 800, mimeType: 'image/heic', fileSize: 300_000 });
  expect(mockMade).toEqual([{ uri: 'file:///small.heic', resize: null, compress: 0.82, format: 'jpeg' }]);
});

test('the picture is stored on the board under its id before it is placed', async () => {
  const fileId = 'a'.repeat(64);
  await expect(saveWhiteboardPicture('wb-1', fileId, 'QUJD')).resolves.toEqual({ fileId: 'f'.repeat(64), mimeType: 'image/png' });
  expect(mockApi).toEqual([{ path: `/api/whiteboards/wb-1/files/${fileId}`, init: expect.objectContaining({ method: 'PUT', body: { data: 'QUJD' } }) }]);
});

test('a placed picture sits in the middle of the view, at most 60% of it and never larger than itself', () => {
  // A 1000 × 800 view at zoom 1, scrolled so the scene's 0,0 is at its top left.
  expect(pictureFrame({ scrollX: 0, scrollY: 0, zoom: 1, width: 1000, height: 800 }, { width: 200, height: 100 })).toEqual({ x: 400, y: 350, width: 200, height: 100 });
  // A large photo: 60% of the view's width is the limit here (600 × 450), its shape kept.
  const large = pictureFrame({ scrollX: 0, scrollY: 0, zoom: 1, width: 1000, height: 800 }, { width: 2048, height: 1536 });
  expect(large.width).toBeCloseTo(600);
  expect(large.height).toBeCloseTo(450);
  expect([large.x, large.y]).toEqual([200, 175]);
  // A tall one: 60% of the view's height (480).
  expect(pictureFrame({ scrollX: 0, scrollY: 0, zoom: 1, width: 1000, height: 800 }, { width: 1000, height: 2000 }).height).toBeCloseTo(480);
  // A second picture placed the same way goes down and to the right of the first (24 pt on screen), so both show.
  const view = { scrollX: 0, scrollY: 0, zoom: 1, width: 1000, height: 800 };
  const first = pictureFrame(view, { width: 200, height: 100 });
  expect(pictureFrame(view, { width: 200, height: 100 }, [{ x: first.x, y: first.y }])).toMatchObject({ x: 424, y: 374 });
  expect(pictureFrame(view, { width: 200, height: 100 }, [{ x: 400, y: 350 }, { x: 424, y: 374 }])).toMatchObject({ x: 448, y: 398 });
  // Zoomed in twice: the same 24 pt on screen is 12 in the scene.
  expect(pictureFrame({ ...view, zoom: 2 }, { width: 100, height: 100 }, [{ x: 200, y: 150 }])).toMatchObject({ x: 212, y: 162 });
  // Zoomed in and scrolled: in scene units, still the middle of what is seen.
  const zoomed = pictureFrame({ scrollX: -500, scrollY: -200, zoom: 2, width: 1000, height: 800 }, { width: 100, height: 100 });
  expect(zoomed).toEqual({ x: 500 + 250 - 50, y: 200 + 200 - 50, width: 100, height: 100 });
});
