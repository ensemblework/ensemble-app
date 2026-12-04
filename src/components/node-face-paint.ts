/**
 * Skia port of `paintNode` in ensemble-node `apps/node-web/lib/node-face.js`.
 * No value import from Skia: the tab-icon script passes CanvasKit's Skia
 * object, and the app passes the React Native one. Same drawing either way.
 */
import type { ClipOp, FontSlant, FontWeight, FontWidth, PaintStyle, SkCanvas, SkPaint, SkPath, SkPicture, StrokeCap, StrokeJoin, TileMode } from '@shopify/react-native-skia';

import {
  CAM,
  clamp,
  mix,
  prepareFace,
  project,
  xform,
  type FaceDrawSpec,
  type FacePose,
  type Rgb,
  type ShapeDef,
  type Tones,
  FLAT_PATHS,
} from './node-face-model';

type SkiaApi = typeof import('@shopify/react-native-skia').Skia;

const FILL = 0 as PaintStyle;
const STROKE = 1 as PaintStyle;
const CAP_ROUND = 1 as StrokeCap;
const JOIN_ROUND = 1 as StrokeJoin;
const CLIP = 1 as ClipOp;
const CLAMP = 0 as TileMode;
const WEIGHT_BOLD = 700 as FontWeight;
const WIDTH_NORMAL = 5 as FontWidth;
const SLANT_UP = 0 as FontSlant;

/** Bloom outline, in units of the body radius. Same control points as the web painter. */
const BLOOM: readonly (readonly [number, number, number, number, number, number])[] = [
  [-1.043, 0.413, -1.151, 0.239, -1.139, 0.052],
  [-1.127, -0.134, -0.999, -0.293, -0.818, -0.344],
  [-0.723, -0.371, -0.67, -0.426, -0.616, -0.51],
  [-0.585, -0.56, -0.537, -0.599, -0.482, -0.621],
  [-0.426, -0.643, -0.365, -0.646, -0.307, -0.63],
  [-0.217, -0.606, -0.139, -0.609, -0.063, -0.663],
  [0.034, -0.731, 0.155, -0.756, 0.27, -0.73],
  [0.385, -0.705, 0.485, -0.632, 0.544, -0.53],
  [0.586, -0.457, 0.606, -0.393, 0.682, -0.357],
  [0.692, -0.353, 0.702, -0.347, 0.711, -0.341],
  [0.787, -0.291, 0.848, -0.288, 0.933, -0.256],
  [1.036, -0.218, 1.117, -0.137, 1.156, -0.034],
  [1.194, 0.069, 1.187, 0.183, 1.135, 0.28],
  [1.083, 0.377, 0.991, 0.446, 0.884, 0.471],
  [0.773, 0.496, 0.707, 0.527, 0.604, 0.573],
  [0.562, 0.592, 0.517, 0.601, 0.472, 0.6],
  [0.37, 0.597, 0.298, 0.615, 0.212, 0.67],
  [0.117, 0.73, -0.003, 0.737, -0.104, 0.686],
  [-0.193, 0.641, -0.268, 0.63, -0.366, 0.652],
  [-0.443, 0.669, -0.524, 0.659, -0.595, 0.623],
  [-0.699, 0.57, -0.763, 0.531, -0.871, 0.486],
];

function css(rgb: Rgb, alpha?: number) {
  if (alpha == null) return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`;
}

function paintOf(Skia: SkiaApi) {
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  return paint;
}

function fillPaint(Skia: SkiaApi, color: string) {
  const paint = paintOf(Skia);
  paint.setStyle(FILL);
  paint.setColor(Skia.Color(color));
  return paint;
}

function conical(Skia: SkiaApi, x0: number, y0: number, r0: number, x1: number, y1: number, r1: number, stops: string[], pos: number[]) {
  return Skia.Shader.MakeTwoPointConicalGradient(Skia.Point(x0, y0), r0, Skia.Point(x1, y1), r1, stops.map((stop) => Skia.Color(stop)), pos, CLAMP);
}

function fillClipped(Skia: SkiaApi, canvas: SkCanvas, shader: ReturnType<SkiaApi['Shader']['MakeLinearGradient']>) {
  const paint = paintOf(Skia);
  paint.setShader(shader);
  canvas.drawPaint(paint);
}

function ellipsePath(Skia: SkiaApi, cx: number, cy: number, rx: number, ry: number, rotation = 0) {
  const builder = Skia.PathBuilder.Make();
  const steps = 64;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    const ex = Math.cos(angle) * rx;
    const ey = Math.sin(angle) * ry;
    const x = cx + ex * cos - ey * sin;
    const y = cy + ex * sin + ey * cos;
    if (i === 0) builder.moveTo(x, y);
    else builder.lineTo(x, y);
  }
  builder.close();
  return builder.build();
}

function traceSolid(Skia: SkiaApi, shape: ShapeDef, r: number): SkPath {
  if (shape.shader === 0) return Skia.Path.MakeFromSVGString(`M ${-r} 0 A ${r} ${r} 0 1 1 ${r} 0 A ${r} ${r} 0 1 1 ${-r} 0 Z`) ?? ellipsePath(Skia, 0, 0, r, r);
  if (shape.shader === 1) {
    const side = r * 1.62;
    const radius = Math.min(r * 0.46, side / 2);
    return Skia.Path.RRect(Skia.RRectXY(Skia.XYWHRect(-side / 2, -side / 2, side, side), radius, radius));
  }
  if (shape.shader === 2) return ellipsePath(Skia, 0, r * 0.06, r * 0.78, r * 1.18);
  if (shape.shader === 3) return ellipsePath(Skia, -r * 0.04, r * 0.06, r * 1.08, r * 0.78, -0.08);
  const builder = Skia.PathBuilder.Make();
  if (shape.shader === 4) {
    builder.moveTo(-0.871 * r, 0.486 * r);
    for (const [x1, y1, x2, y2, x, y] of BLOOM) builder.cubicTo(x1 * r, y1 * r, x2 * r, y2 * r, x * r, y * r);
  } else {
    builder.moveTo(0, -r * 0.92);
    builder.cubicTo(r * 0.42, -r * 0.92, r * 0.98, -r * 0.05, r * 0.98, r * 0.48);
    builder.quadTo(r * 0.98, r * 0.98, 0, r * 0.98);
    builder.quadTo(-r * 0.98, r * 0.98, -r * 0.98, r * 0.48);
    builder.cubicTo(-r * 0.98, -r * 0.05, -r * 0.42, -r * 0.92, 0, -r * 0.92);
  }
  builder.close();
  return builder.build();
}

function drawSolid(Skia: SkiaApi, canvas: SkCanvas, cx: number, cy: number, bodyPx: number, pose: FacePose, shape: ShapeDef, tones: Tones) {
  canvas.save();
  canvas.translate(cx, cy);
  canvas.rotate((pose.roll * 180) / Math.PI, 0, 0);
  canvas.scale(pose.sx, pose.sy);
  canvas.clipPath(traceSolid(Skia, shape, bodyPx), CLIP, true);
  const hx = bodyPx * (-0.32 - pose.yaw * 1.1);
  const hy = bodyPx * (-0.4 - (pose.pitch - 0.16) * 0.45);
  fillClipped(
    Skia,
    canvas,
    conical(Skia, hx, hy, bodyPx * 0.05, bodyPx * 0.08, bodyPx * 0.12, bodyPx * 1.25, [css(tones.light), css(tones.base), css(mix(tones.base, tones.shade, 0.55)), css(tones.shade)], [0, 0.34, 0.78, 1]),
  );
  fillClipped(Skia, canvas, Skia.Shader.MakeLinearGradient(Skia.Point(0, -bodyPx * 0.2), Skia.Point(0, bodyPx * 1.15), [Skia.Color('rgba(0,0,0,0)'), Skia.Color('rgba(0,0,0,0.22)')], [0, 1], CLAMP));
  if (shape.shader === 4) {
    const lobes: readonly (readonly [number, number, number])[] = [
      [-0.7, 0.08, 0.44],
      [-0.38, -0.36, 0.28],
      [0.18, -0.32, 0.42],
      [0.58, -0.14, 0.24],
      [0.8, 0.1, 0.38],
    ];
    for (const [lx, ly, lr] of lobes) {
      const px = (lx - lr * 0.32) * bodyPx;
      const py = (ly - lr * 0.38) * bodyPx;
      const rad = lr * bodyPx * 1.55;
      fillClipped(Skia, canvas, conical(Skia, px, py, rad * 0.04, px, py, rad, ['rgba(255,255,255,0.30)', 'rgba(255,255,255,0.08)', 'rgba(255,255,255,0)'], [0, 0.45, 1]));
    }
    fillClipped(Skia, canvas, conical(Skia, bodyPx * 0.55, bodyPx * 0.42, bodyPx * 0.08, bodyPx * 0.15, bodyPx * 0.05, bodyPx * 1.25, ['rgba(0,0,0,0.18)', 'rgba(0,0,0,0)'], [0, 1]));
  } else {
    fillClipped(Skia, canvas, conical(Skia, hx, hy, 0, hx, hy, bodyPx * 0.48, ['rgba(255,255,255,0.62)', 'rgba(255,255,255,0.16)', 'rgba(255,255,255,0)'], [0, 0.45, 1]));
  }
  if (shape.shader === 2) {
    const vein = Skia.PathBuilder.Make();
    vein.moveTo(0, -bodyPx * 0.95);
    vein.quadTo(bodyPx * 0.04, -bodyPx * 0.55, 0, -bodyPx * 0.28);
    const stroke = paintOf(Skia);
    stroke.setStyle(STROKE);
    stroke.setStrokeCap(CAP_ROUND);
    stroke.setStrokeWidth(Math.max(1, bodyPx * 0.045));
    stroke.setColor(Skia.Color(css(tones.shade, 0.4)));
    canvas.drawPath(vein.build(), stroke);
  }
  if (pose.glow > 0.02) {
    fillClipped(Skia, canvas, conical(Skia, 0, bodyPx * 0.55, 2, 0, bodyPx * 0.45, bodyPx, [`rgba(255,255,255,${0.45 * pose.glow})`, 'rgba(255,255,255,0)'], [0, 1]));
  }
  canvas.restore();
}

function paintSphere(Skia: SkiaApi, canvas: SkCanvas, x: number, y: number, r: number, rgb: Rgb) {
  if (r < 0.7) return;
  const paint = paintOf(Skia);
  paint.setShader(conical(Skia, x - r * 0.35, y - r * 0.38, r * 0.08, x, y, r, [css(mix(rgb, [255, 255, 255], 0.72)), css(rgb), css(mix(rgb, [0, 0, 0], 0.38))], [0, 0.42, 1]));
  canvas.drawCircle(x, y, r, paint);
}

function fillRound(Skia: SkiaApi, canvas: SkCanvas, x: number, y: number, w: number, h: number, radius: number, color: string) {
  const rad = Math.min(radius, w / 2, h / 2);
  canvas.drawRRect(Skia.RRectXY(Skia.XYWHRect(x, y, w, h), rad, rad), fillPaint(Skia, color));
}

function drawEyes(Skia: SkiaApi, canvas: SkCanvas, x: number, y: number, gap: number, r: number, style: FacePose['eye'], shiftX: number, shiftY: number, rgb: Rgb) {
  if (r < 0.4) return;
  const lx = x - gap + shiftX;
  const rx = x + gap + shiftX;
  const ey = y + shiftY;
  const color = css(rgb);
  if (style === 'happy') {
    const stroke = paintOf(Skia);
    stroke.setStyle(STROKE);
    stroke.setStrokeCap(CAP_ROUND);
    stroke.setStrokeWidth(Math.max(1.25, r * 0.5));
    stroke.setColor(Skia.Color(color));
    for (const px of [lx, rx]) {
      const path = Skia.PathBuilder.Make();
      path.moveTo(px - r * 0.95, ey + r * 0.15);
      path.quadTo(px, ey - r * 0.95, px + r * 0.95, ey + r * 0.15);
      canvas.drawPath(path.build(), stroke);
    }
    return;
  }
  if (style === 'sleepy') {
    const w = r * 2.35;
    const h = Math.max(1.4, r * 0.62);
    for (const px of [lx, rx]) fillRound(Skia, canvas, px - w / 2, ey - h / 2, w, h, h / 2, color);
    return;
  }
  for (const px of [lx, rx]) {
    canvas.drawCircle(px, ey, r, fillPaint(Skia, color));
    canvas.drawCircle(px - r * 0.32, ey - r * 0.34, Math.max(0.6, r * 0.22), fillPaint(Skia, 'rgba(255,255,255,0.92)'));
  }
}

function drawFrown(Skia: SkiaApi, canvas: SkCanvas, x: number, y: number, w: number, rgb: Rgb) {
  const path = Skia.PathBuilder.Make();
  path.moveTo(x - w, y + w * 0.35);
  path.quadTo(x, y - w * 0.45, x + w, y + w * 0.35);
  const stroke = paintOf(Skia);
  stroke.setStyle(STROKE);
  stroke.setStrokeCap(CAP_ROUND);
  stroke.setStrokeWidth(Math.max(1.2, w * 0.14));
  stroke.setColor(Skia.Color(css(rgb)));
  canvas.drawPath(path.build(), stroke);
}

function drawHand(Skia: SkiaApi, canvas: SkCanvas, x: number, y: number, s: number, angle: number, rgb: Rgb) {
  canvas.save();
  canvas.translate(x, y);
  canvas.rotate((angle * 180) / Math.PI, 0, 0);
  const paint = fillPaint(Skia, css(rgb));
  canvas.drawCircle(0, s * 0.05, s * 0.62, paint);
  canvas.drawCircle(-s * 0.58, -s * 0.28, s * 0.34, paint);
  fillRound(Skia, canvas, -s * 0.2, s * 0.28, s * 0.4, s * 0.55, s * 0.16, css(rgb));
  canvas.restore();
}

function drawLaptop(Skia: SkiaApi, canvas: SkCanvas, cx: number, baseY: number, bodyPx: number, open: number, present: number, peek: boolean, tones: Tones, time: number) {
  if (present < 0.02) return;
  const small = bodyPx < 34;
  const w = bodyPx * (peek ? 0.78 : 1.05);
  const lidH = Math.max(small ? 5 : 8, bodyPx * (peek ? 0.42 : 0.46) * Math.max(open, 0.08));
  const baseH = Math.max(small ? 2.5 : 4, bodyPx * 0.11);
  canvas.save();
  canvas.translate(cx, baseY);
  canvas.scale(present, present);
  fillRound(Skia, canvas, -w * 0.62, -baseH * 0.2, w * 1.24, baseH, baseH * 0.45, css(tones.shade));
  const top = -baseH * 0.2 - lidH;
  const bezel = small ? 1.25 : Math.max(3, bodyPx * 0.06);
  fillRound(Skia, canvas, -w / 2, top, w, lidH, small ? 2 : 5, css(tones.deep));
  if (lidH > bezel * 2.2) {
    const pulse = 0.75 + 0.25 * Math.sin(time * 3.2);
    fillRound(Skia, canvas, -w / 2 + bezel, top + bezel, w - bezel * 2, lidH - bezel * 1.6, small ? 1.5 : 3, css(mix(tones.hot, [255, 255, 255], 0.35), 0.55 + pulse * 0.4));
  }
  canvas.restore();
}

function drawFlat(Skia: SkiaApi, canvas: SkCanvas, shape: ShapeDef, cx: number, cy: number, bodyPx: number, pose: FacePose, tones: Tones) {
  const svg = FLAT_PATHS[shape.id];
  if (!svg) return;
  const path = Skia.Path.MakeFromSVGString(svg);
  if (!path) return;
  const s = (bodyPx * 2.05) / 92;
  canvas.save();
  canvas.translate(cx, cy);
  canvas.rotate((pose.roll * 180) / Math.PI, 0, 0);
  canvas.scale(s * pose.sx, s * pose.sy);
  canvas.translate(-50, -50);
  const stroke = paintOf(Skia);
  stroke.setStyle(STROKE);
  stroke.setStrokeJoin(JOIN_ROUND);
  stroke.setStrokeWidth(shape.id === 'spark' ? 7 : 12);
  stroke.setColor(Skia.Color(css(tones.deep)));
  canvas.drawPath(path, stroke);
  const fill = paintOf(Skia);
  fill.setShader(conical(Skia, 32, 26, 6, 50, 52, 62, [css(tones.light), css(tones.base), css(tones.shade)], [0, 0.42, 1]));
  canvas.drawPath(path, fill);
  if (pose.glow > 0.02) {
    canvas.clipPath(path, CLIP, true);
    fillClipped(Skia, canvas, conical(Skia, 50, 70, 4, 50, 62, 48, [`rgba(255,255,255,${0.4 * pose.glow})`, 'rgba(255,255,255,0)'], [0, 1]));
  }
  canvas.restore();
}

/** The sleeping "z" typeface, looked up once. `null`: no font matcher (web), so the z is drawn. */
let zedTypeface: ReturnType<ReturnType<SkiaApi['FontMgr']['System']>['matchFamilyStyle']> | null | undefined;

function zedFace(Skia: SkiaApi) {
  if (zedTypeface === undefined) {
    try {
      zedTypeface = Skia.FontMgr.System().matchFamilyStyle('sans-serif', { weight: WEIGHT_BOLD, width: WIDTH_NORMAL, slant: SLANT_UP }) ?? null;
    } catch {
      // The web CanvasKit build has no font matcher. A drawn z is the same letter.
      zedTypeface = null;
    }
  }
  return zedTypeface;
}

function drawZed(Skia: SkiaApi, canvas: SkCanvas, x: number, y: number, size: number, color: string, alpha: number) {
  const face = zedFace(Skia);
  if (face) {
    const font = Skia.Font(face, size);
    const paint = fillPaint(Skia, color);
    paint.setAlphaf(alpha);
    canvas.drawText('z', x - size * 0.28, y + size * 0.32, paint, font);
    font.dispose();
    return;
  }
  const w = size * 0.62;
  const h = size * 0.62;
  const path = Skia.PathBuilder.Make();
  path.moveTo(x - w / 2, y - h / 2);
  path.lineTo(x + w / 2, y - h / 2);
  path.lineTo(x - w / 2, y + h / 2);
  path.lineTo(x + w / 2, y + h / 2);
  const stroke = paintOf(Skia);
  stroke.setStyle(STROKE);
  stroke.setStrokeCap(CAP_ROUND);
  stroke.setStrokeJoin(JOIN_ROUND);
  stroke.setStrokeWidth(Math.max(1.2, size * 0.14));
  stroke.setColor(Skia.Color(color));
  stroke.setAlphaf(alpha);
  canvas.drawPath(path.build(), stroke);
}

/** Paint one node into a canvas sized in points. Transparent outside the face. */
export function paintNodeFace(Skia: SkiaApi, canvas: SkCanvas, w: number, h: number, spec: FaceDrawSpec = {}) {
  if (!(w > 1) || !(h > 1)) return;
  const { look, shape, tones, pose, actor, frame } = prepareFace(spec);
  canvas.clear(Skia.Color('rgba(0,0,0,0)'));
  const focus = pose.focus || 0;
  const zoom = pose.zoom || 1;
  const center = project(xform({ x: 0, y: 0, z: 0 }, pose), w, h, focus, zoom);
  const unit = h / (CAM.z * zoom) / CAM.spread;
  const bodyPx = (shape.radius || 0.78) * unit;
  if (actor.role === 'hero') {
    canvas.drawOval(Skia.XYWHRect(w / 2 - bodyPx * 1.35, h * 0.78 - bodyPx * 0.38, bodyPx * 2.7, bodyPx * 0.76), fillPaint(Skia, 'rgba(255,255,255,0.035)'));
  }
  const ground = project({ x: 0, y: -bodyPx / unit, z: 0 }, w, h, 0, zoom);
  canvas.save();
  canvas.translate(w / 2, ground.y + bodyPx * 0.08);
  canvas.scale(bodyPx * (0.92 + Math.abs(pose.yaw) * 0.2) * pose.sx, bodyPx * 0.24);
  const shadow = paintOf(Skia);
  const shade = clamp(0.38 - pose.lift * 0.45, 0.12, 0.42);
  shadow.setShader(conical(Skia, 0, 0, 0.2, 0, 0, 1, [`rgba(0,0,0,${shade})`, 'rgba(0,0,0,0)'], [0, 1]));
  canvas.drawCircle(0, 0, 1, shadow);
  canvas.restore();

  const placed = pose.orbs.map((orb) => ({ orb, at: project(orb, w, h, focus, zoom) }));
  canvas.save();
  canvas.translate(actor.ox || 0, actor.oy || 0);
  for (const item of placed) {
    if (item.orb.z < 0.02) paintSphere(Skia, canvas, item.at.x, item.at.y, Math.max(3, bodyPx * 0.2), tones.light);
  }
  if (shape.solid) drawSolid(Skia, canvas, center.x, center.y, bodyPx, pose, shape, tones);
  else drawFlat(Skia, canvas, shape, center.x, center.y, bodyPx, pose, tones);
  for (const item of placed) {
    if (item.orb.z >= 0.02) paintSphere(Skia, canvas, item.at.x, item.at.y, Math.max(3, bodyPx * 0.2), tones.light);
  }

  let eyeX: number;
  let eyeY: number;
  let gap: number;
  let eyeR: number;
  if (shape.solid) {
    const at = project(xform({ x: shape.face.x, y: shape.face.y, z: shape.face.z ?? 0 }, pose), w, h, focus, zoom);
    eyeX = at.x;
    eyeY = at.y;
    gap = shape.face.gap * unit;
    eyeR = Math.min(w, h) * 0.052 * shape.face.scale;
  } else {
    const s = (bodyPx * 2.05) / 92;
    const c = Math.cos(pose.roll);
    const sn = Math.sin(pose.roll);
    const lx = (shape.face.x - 50) * s * pose.sx;
    const ly = (shape.face.y - 50) * s * pose.sy;
    eyeX = center.x + c * lx - sn * ly;
    eyeY = center.y + sn * lx + c * ly;
    gap = shape.face.gap * s;
    eyeR = 5.5 * shape.face.scale * s;
  }
  if (pose.laptop) {
    const lap = pose.laptop;
    drawLaptop(Skia, canvas, center.x, center.y + bodyPx * (lap.peek ? 1.05 : 1.22), bodyPx, lap.open, lap.present, lap.peek, tones, frame.time);
  }
  if (pose.hand > 0) drawHand(Skia, canvas, eyeX + gap + eyeR * 3.4, eyeY - eyeR * 3.1, Math.max(5.5, eyeR * 1.7), -0.6 + pose.wave, tones.base);
  drawEyes(Skia, canvas, eyeX, eyeY, gap, eyeR, pose.eye, pose.shiftX * eyeR, pose.shiftY * eyeR, tones.eyes);
  if (pose.frown) drawFrown(Skia, canvas, eyeX, eyeY + eyeR * 2.15, eyeR * 1.15, tones.eyes);
  if (pose.zs) {
    for (let i = 0; i < 2; i++) {
      const u = (frame.time * 0.22 + actor.phase + i * 0.5) % 1;
      drawZed(Skia, canvas, eyeX + gap + eyeR * 2.1, eyeY - eyeR * (0.4 + u * 3.2), Math.max(8, bodyPx * 0.28), css(tones.light), Math.sin(u * Math.PI) * 0.9);
    }
  }
  canvas.restore();
  return look;
}

export function recordNodeFace(Skia: SkiaApi, size: number, spec: FaceDrawSpec = {}): SkPicture {
  const recorder = Skia.PictureRecorder();
  const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, size, size));
  paintNodeFace(Skia, canvas, size, size, spec);
  return recorder.finishRecordingAsPicture();
}

export type { SkPaint };
