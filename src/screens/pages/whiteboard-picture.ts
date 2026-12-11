import { CryptoDigestAlgorithm, digest } from 'expo-crypto';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

/**
 * A picture for a whiteboard, as the web stores one (ensemblework/ensemble, `components/whiteboard/images.ts` and
 * `PUT /api/whiteboards/:id/files/:fileId`): PNG, JPEG, GIF or WebP, up to 4 MB, under the SHA-256 of its bytes.
 * Picked from Photos or taken with the camera; a small PNG, JPEG, GIF or WebP is kept as it is (a PNG keeps its
 * transparency, a GIF its frames), anything else (a large photo, HEIC) is made a JPEG with its longest side at most
 * 2048 px, as the web's pictures are.
 */

/** The server's limit for one picture. */
export const PICTURE_MAX_BYTES = 4 * 1024 * 1024;
/** Kept as it is up to this size; larger pictures are made a JPEG. */
const KEEP_MAX_BYTES = 3 * 1024 * 1024;
/** The longest side of a picture the phone makes (the web's largest raster). */
export const PICTURE_SIDE_MAX = 2048;
const KEEP_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);

export type PictureSource = 'library' | 'camera';
export type PickedPicture = { uri: string; width: number; height: number; mimeType?: string | null; fileSize?: number | null };
export type PreparedPicture = { fileId: string; base64: string; mimeType: string; width: number; height: number };

/** Whether a picked picture is stored as it is: a type the server takes, small enough, and no larger than the web makes. */
export function keepsAsItIs(picture: PickedPicture): boolean {
  if (!picture.mimeType || !KEEP_TYPES.has(picture.mimeType)) return false;
  if (picture.fileSize == null || picture.fileSize > KEEP_MAX_BYTES) return false;
  return Math.max(picture.width, picture.height) <= PICTURE_SIDE_MAX;
}

/** A picture's size with its longest side at most `max`, its shape kept. */
export function fittedSize(width: number, height: number, max = PICTURE_SIDE_MAX): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export const toHex = (buffer: ArrayBuffer) => Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');

/** Photos or the camera; null when the person cancels. */
export async function pickPicture(source: PictureSource): Promise<PickedPicture | null> {
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, exif: false };
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new Error('Ensemble needs the camera for that. You can allow it in Settings.');
  }
  const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  return { uri: asset.uri, width: asset.width, height: asset.height, mimeType: asset.mimeType ?? null, fileSize: asset.fileSize ?? null };
}

/** The picture ready to store: its bytes as base64, their SHA-256 as its id, its type and size. */
export async function preparePicture(picked: PickedPicture): Promise<PreparedPicture> {
  let made = keepsAsItIs(picked) ? { uri: picked.uri, width: picked.width, height: picked.height, mimeType: picked.mimeType! } : await asJpeg(picked, PICTURE_SIDE_MAX, 0.82);
  let read = await readPicture(made.uri);
  // A busy photo can still be large as a JPEG: smaller and plainer once more.
  if (read.bytes.byteLength > PICTURE_MAX_BYTES) {
    made = await asJpeg(picked, 1600, 0.7);
    read = await readPicture(made.uri);
  }
  if (read.bytes.byteLength > PICTURE_MAX_BYTES) throw new Error('That picture is too large for a whiteboard (up to 4 MB).');
  const fileId = toHex(await digest(CryptoDigestAlgorithm.SHA256, read.bytes));
  return { fileId, base64: read.base64, mimeType: made.mimeType, width: made.width, height: made.height };
}

async function asJpeg(picked: PickedPicture, side: number, compress: number) {
  const context = ImageManipulator.manipulate(picked.uri);
  if (Math.max(picked.width, picked.height) > side) context.resize(fittedSize(picked.width, picked.height, side));
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress, format: SaveFormat.JPEG });
  return { uri: saved.uri, width: saved.width, height: saved.height, mimeType: 'image/jpeg' };
}

async function readPicture(uri: string): Promise<{ bytes: Uint8Array<ArrayBuffer>; base64: string }> {
  if (process.env.EXPO_OS === 'web') {
    // The web preview: the picker and the manipulator give blob or data URIs.
    const bytes = new Uint8Array(await (await fetch(uri)).arrayBuffer());
    let binary = '';
    for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
    return { bytes, base64: btoa(binary) };
  }
  const file = new File(uri);
  return { bytes: await file.bytes(), base64: await file.base64() };
}
