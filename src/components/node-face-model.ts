/**
 * Face maths for Ensemble nodes, ported from
 * `apps/node-web/lib/node-face.js` in ensemblework/ensemble-node.
 * Drawing lives in `node-face-paint.ts` (Skia). Keep the numbers in step
 * with that file so the phone and the web draw the same faces.
 */

export const FACE_SHAPES = ['orb', 'square', 'spark', 'hex', 'leaf', 'compass', 'pebble', 'bloom', 'gumdrop'] as const;
export type NodeShape = (typeof FACE_SHAPES)[number];

export const FACE_EYES = ['dot', 'happy', 'sleepy'] as const;
export type NodeEyes = (typeof FACE_EYES)[number];

export const FACE_STATES = ['idle', 'thinking', 'working', 'error', 'sleeping'] as const;
export type NodeState = (typeof FACE_STATES)[number];

export const FACE_COLORS = ['#D7B56F', '#7FB3D5', '#E07A5F', '#81B29A', '#B39DDB', '#F2CC8F', '#5FB4A2', '#E8A3B5'] as const;

/** Same palette, kept for existing imports. */
export const NODE_COLORS = FACE_COLORS;

export const DEFAULT_THINK = 't1';
export const DEFAULT_WORK = 'w1';
export const DEFAULT_PRESS = 'c2';

export const CAM = { y: 0.1, z: 2.42, spread: 1.16 };

/**
 * Looks saved before server change S4. The picker does not offer these.
 * `puff` draws as bloom, `capsule` as pebble, `line` as sleepy, and
 * `wide`, `star` and `soft` as dot.
 */
export const LEGACY_SHAPE: Record<string, NodeShape> = { puff: 'bloom', capsule: 'pebble' };
export const LEGACY_EYES: Record<string, NodeEyes> = { line: 'sleepy', wide: 'dot', star: 'dot', soft: 'dot' };
const STATE_ALIAS: Record<string, NodeState> = { listening: 'idle', success: 'idle' };

export const FLAT_PATHS: Partial<Record<NodeShape, string>> = {
  spark: 'M50 4l11 24 25-6-14 22 20 18-26 3 2 26-18-18-18 18 2-26-26-3 20-18-14-22 25 6z',
  hex: 'M50 5l39 22v46L50 95 11 73V27z',
  compass: 'M50 4l14 32 32 14-32 14-14 32-14-32L4 50l32-14z',
};

export type ShapeDef = {
  id: NodeShape;
  solid: boolean;
  shader?: number;
  radius?: number;
  face: { x: number; y: number; z?: number; gap: number; scale: number };
};

export const SHAPES: ShapeDef[] = [
  { id: 'orb', solid: true, shader: 0, radius: 0.78, face: { x: 0, y: 0.08, z: 0.62, gap: 0.2, scale: 1 } },
  { id: 'square', solid: true, shader: 1, radius: 0.7, face: { x: 0, y: 0.06, z: 0.62, gap: 0.2, scale: 1 } },
  { id: 'spark', solid: false, face: { x: 50, y: 50, gap: 9, scale: 0.85 } },
  { id: 'hex', solid: false, face: { x: 50, y: 50, gap: 11, scale: 1 } },
  { id: 'leaf', solid: true, shader: 2, radius: 0.8, face: { x: 0, y: 0.02, z: 0.58, gap: 0.18, scale: 0.96 } },
  { id: 'compass', solid: false, face: { x: 50, y: 50, gap: 8, scale: 0.66 } },
  { id: 'pebble', solid: true, shader: 3, radius: 0.78, face: { x: 0, y: 0.04, z: 0.55, gap: 0.18, scale: 0.96 } },
  { id: 'bloom', solid: true, shader: 4, radius: 1.02, face: { x: 0, y: 0.02, z: 0.5, gap: 0.18, scale: 0.82 } },
  { id: 'gumdrop', solid: true, shader: 5, radius: 1.05, face: { x: 0, y: -0.12, z: 0.55, gap: 0.16, scale: 0.8 } },
];

export type Rgb = [number, number, number];

export type Tones = {
  base: Rgb;
  light: Rgb;
  shade: Rgb;
  deep: Rgb;
  hot: Rgb;
  eyes: Rgb;
};

export type Vec3 = { x: number; y: number; z: number };

export type WorkPose = {
  present: number;
  open: number;
  lift: number;
  pitch: number;
  glow: number;
  bob: number;
  squash: number;
  peek: boolean;
};

export type FacePose = {
  yaw: number;
  pitch: number;
  roll: number;
  sx: number;
  sy: number;
  sz: number;
  lift: number;
  focus: number;
  zoom: number;
  eye: NodeEyes;
  shiftX: number;
  shiftY: number;
  glow: number;
  frown: number;
  hand: number;
  wave: number;
  zs: number;
  orbs: Vec3[];
  laptop: WorkPose | null;
};

export type FaceLook = {
  shape: NodeShape;
  eyes: NodeEyes;
  state: NodeState;
  color: string;
  think: string;
  work: string;
};

/** Saved looks and live status, before drawing. Unknown values fall back. */
export type FaceDrawSpec = {
  shape?: string;
  eyes?: string;
  color?: string;
  state?: string;
  think?: string;
  work?: string;
  time?: number;
  intensity?: number;
  reduced?: boolean;
  phase?: number;
  lookX?: number | null;
  lookY?: number | null;
  press?: string;
  loopPress?: boolean;
  pressStart?: number;
  pressUntil?: number;
  stage?: boolean;
  ox?: number;
  oy?: number;
};

export type NodeAppearance = {
  shape: NodeShape;
  color: string;
  eyes: NodeEyes;
};

type Actor = {
  phase: number;
  lookX: { x: number } | null;
  lookY: { x: number } | null;
  ox: number;
  oy: number;
  loopPress: boolean;
  pressStart: number;
  pressUntil: number;
  lockPress: string | null;
  role: 'hero' | 'cell';
};

type Frame = { time: number; intensity: number; pressWhich: string };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const smoothstep = (t: number) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
const backOut = (t: number) => {
  const x = clamp(t, 0, 1);
  const c = 1.35;
  return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2;
};

export function mix(rgb: Rgb, target: number | Rgb, amount: number): Rgb {
  return rgb.map((c, i) => Math.round(c + ((typeof target === 'number' ? target : target[i]) - c) * amount)) as Rgb;
}

function parseHex(color: string): Rgb {
  const match = /^#?([0-9a-f]{6})$/i.exec(color.trim());
  const value = match ? parseInt(match[1], 16) : 0xd7b56f;
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function luminance(rgb: Rgb) {
  const l = rgb.map((part) => {
    const c = part / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2];
}

export function tonesOf(hex: string): Tones {
  const base = parseHex(hex);
  const light = mix(base, 255, 0.52);
  return {
    base,
    light,
    shade: mix(base, 0, 0.2),
    deep: mix(base, 0, 0.45),
    hot: mix(light, 255, 0.55),
    eyes: luminance(base) > 0.179 ? [20, 17, 12] : [251, 248, 241],
  };
}

export function shapeOf(id: NodeShape): ShapeDef {
  return SHAPES.find((shape) => shape.id === id) ?? SHAPES[0];
}

export function normalizeFace(input: FaceDrawSpec = {}): FaceLook {
  const rawShape = String(input.shape || 'orb').toLowerCase();
  const shape = LEGACY_SHAPE[rawShape] || (FACE_SHAPES.includes(rawShape as NodeShape) ? (rawShape as NodeShape) : 'orb');
  const rawEyes = String(input.eyes || 'dot').toLowerCase();
  const eyes = LEGACY_EYES[rawEyes] || (FACE_EYES.includes(rawEyes as NodeEyes) ? (rawEyes as NodeEyes) : 'dot');
  const rawState = String(input.state || 'idle').toLowerCase();
  const state = STATE_ALIAS[rawState] || (FACE_STATES.includes(rawState as NodeState) ? (rawState as NodeState) : 'idle');
  const hex = String(input.color || '').trim();
  const color = /^#?[0-9a-f]{6}$/i.test(hex) ? (hex.startsWith('#') ? hex : `#${hex}`) : '#D7B56F';
  return { shape, eyes, state, color, think: input.think || DEFAULT_THINK, work: input.work || DEFAULT_WORK };
}

/** Which state a live node is in. Thinking uses T1 Orbit; working uses W1 Unfold. */
export function faceFromStatus({
  thinking = false,
  resting = false,
  attention = false,
  workZone,
}: {
  thinking?: boolean;
  resting?: boolean;
  attention?: boolean;
  workZone?: string;
} = {}): Pick<FaceLook, 'state' | 'think' | 'work'> {
  if (attention) return { state: 'error', think: DEFAULT_THINK, work: DEFAULT_WORK };
  if (resting && !thinking) return { state: 'sleeping', think: DEFAULT_THINK, work: DEFAULT_WORK };
  if (thinking && workZone === 'chat') return { state: 'working', think: DEFAULT_THINK, work: DEFAULT_WORK };
  if (thinking) return { state: 'thinking', think: DEFAULT_THINK, work: DEFAULT_WORK };
  return { state: 'idle', think: DEFAULT_THINK, work: DEFAULT_WORK };
}

function rotX(p: Vec3, a: number): Vec3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: p.x, y: p.y * c - p.z * s, z: p.y * s + p.z * c };
}
function rotY(p: Vec3, a: number): Vec3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: p.x * c + p.z * s, y: p.y, z: -p.x * s + p.z * c };
}
function rotZ(p: Vec3, a: number): Vec3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c, z: p.z };
}

export function xform(p: Vec3, pose: FacePose): Vec3 {
  let q = { x: p.x * pose.sx, y: p.y * pose.sy, z: p.z * pose.sz };
  q = rotZ(q, pose.roll);
  q = rotX(q, pose.pitch);
  q = rotY(q, pose.yaw);
  q.y += pose.lift;
  return q;
}

export function project(p: Vec3, w: number, h: number, focus: number, zoom: number) {
  const roY = CAM.y + (focus || 0);
  const dz = CAM.z * (zoom || 1) - p.z;
  const uvx = p.x / dz / CAM.spread;
  const uvy = (p.y - roY) / dz / CAM.spread;
  return { x: w * 0.5 + uvx * h, y: h * 0.5 - uvy * h, unit: h / dz / CAM.spread };
}

function orbPoint(mode: string, index: number, time: number, radius: number): Vec3 {
  const base = index * 2.0944;
  if (mode === 't3') {
    const swing = Math.sin(time * 1.15) * 0.95;
    const a = swing + (index - 1) * 0.42;
    return { x: Math.sin(a) * radius * 0.95, y: 0.55 + Math.cos(a) * 0.28, z: 0.35 + Math.cos(a) * 0.15 };
  }
  if (mode === 't4') {
    const a = time * 1.15 + base;
    return { x: radius * 0.95, y: Math.sin(a) * radius * 0.72, z: Math.cos(a) * 0.48 };
  }
  const speed = mode === 't2' ? 0.55 : 1.05;
  const rad = mode === 't2' ? radius + 0.34 : radius;
  const a = time * speed + base;
  const x = Math.cos(a) * rad * (mode === 't2' ? 1 : 0.9);
  const z = Math.sin(a) * (mode === 't5' ? 0.38 : 0.55);
  const y = (mode === 't5' ? 0.22 : 0.34) + (mode === 't5' ? Math.sin(a) * 0.42 : Math.max(0, -Math.sin(a)) * 0.48);
  return { x, y, z };
}

export function workPose(id: string, time: number): WorkPose {
  const out: WorkPose = { present: 0, open: 0, lift: 0, pitch: 0, glow: 0, bob: 0, squash: 0, peek: id === 'w3' };
  if (id === 'w4') {
    const t = time % 5.2;
    const inn = t < 0.35 ? smoothstep(t / 0.35) : 1;
    const lap = t < 0.2 ? 0 : t < 0.55 ? backOut((t - 0.2) / 0.35) : t < 4.35 ? 1 : t < 4.7 ? 1 - smoothstep((t - 4.35) / 0.35) : 0;
    const back = t < 4.5 ? 1 : t < 4.95 ? 1 - smoothstep((t - 4.5) / 0.45) : 0;
    const k = inn * back;
    out.present = clamp(lap, 0, 1) * (back > 0 ? 1 : 0);
    out.open = out.present;
    out.lift = k * 0.04;
    out.pitch = k * 0.24;
    out.squash = k;
    out.glow = t > 0.45 && t < 4.4 ? 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(time * 3.4)) : out.present * 0.4;
    out.bob = t > 0.6 && t < 4.3 ? Math.sin(time * 6.2) * 0.012 : 0;
    return out;
  }
  const dur = id === 'w2' ? 4.2 : 3.8;
  const u = (time % dur) / dur;
  let k: number;
  if (u < 0.16) k = id === 'w1' ? backOut(u / 0.16) : smoothstep(u / 0.16);
  else if (u < 0.78) k = 1;
  else k = 1 - smoothstep((u - 0.78) / 0.22);
  k = clamp(k, 0, 1);
  if (id === 'w2') {
    out.present = k;
    out.open = clamp(k * 1.15, 0, 1);
    out.lift = k * 0.03;
    out.pitch = k * 0.18;
  } else if (id === 'w3') {
    out.present = k;
    out.open = clamp(0.35 + k * 0.65, 0, 1);
    out.lift = k * 0.02;
    out.pitch = k * 0.3;
    out.glow = k;
  } else {
    out.present = clamp(k * 1.05, 0, 1);
    out.open = k;
    out.lift = k * 0.04;
    out.pitch = k * 0.24;
  }
  out.squash = k;
  if (!out.glow) out.glow = u > 0.16 && u < 0.78 ? 0.5 + 0.5 * (0.5 + 0.5 * Math.sin(time * 3.2)) : k * 0.35;
  out.bob = u > 0.2 && u < 0.78 ? Math.sin(time * 6) * 0.01 : 0;
  return out;
}

function pressAmount(actor: Actor, frame: Frame) {
  if (actor.loopPress) {
    const u = (frame.time + actor.phase) % 2.5;
    return u < 0.85 ? u / 0.85 : -1;
  }
  if (actor.pressUntil > frame.time) return clamp((frame.time - actor.pressStart) / 0.78, 0, 1);
  return -1;
}

export function computePose(actor: Actor, look: FaceLook, frame: Frame): FacePose {
  const shape = shapeOf(look.shape);
  const amp = 0.22 + frame.intensity * 0.78;
  const person = shape.id === 'pebble' ? 0.7 : shape.id === 'spark' ? 1.15 : 1;
  const breathe = Math.sin(frame.time * 1.5 * person + actor.phase) * 0.028 * amp;
  const pose: FacePose = {
    yaw: 0,
    pitch: shape.solid ? 0.16 : 0,
    roll: 0,
    sx: 1 - breathe * 0.45,
    sy: 1 + breathe,
    sz: 1 - breathe * 0.35,
    lift: shape.solid ? breathe * 0.4 : 0,
    focus: 0,
    zoom: 1,
    eye: look.eyes,
    shiftX: 0,
    shiftY: 0,
    glow: 0,
    frown: 0,
    hand: 0,
    wave: 0,
    zs: 0,
    orbs: [],
    laptop: null,
  };
  if (actor.lookX && actor.lookY) {
    pose.yaw += clamp(actor.lookX.x, -1, 1) * 0.18 * amp;
    pose.pitch += clamp(actor.lookY.x, -1, 1) * 0.12 * amp;
    pose.shiftX += actor.lookX.x * 0.35;
    pose.shiftY += actor.lookY.x * 0.28;
  }
  if (!shape.solid) pose.pitch = 0;
  const glance = (frame.time + actor.phase) % 6.4;
  if (look.state === 'idle' && glance < 0.9) {
    const dir = Math.sin(actor.phase * 4) >= 0 ? 1 : -1;
    const g = Math.sin((glance / 0.9) * Math.PI) * amp;
    pose.yaw += dir * 0.16 * g * (shape.solid ? 1 : 0);
    pose.roll += dir * 0.05 * g;
    pose.shiftX += dir * 0.45 * g;
  }
  const blinkAt = (frame.time + actor.phase * 1.7) % (look.state === 'sleeping' ? 9 : 4.2);
  if (blinkAt > 3.85 && look.state === 'idle' && look.eyes === 'dot') pose.eye = 'sleepy';

  if (look.state === 'thinking') {
    const radius = shape.radius ? shape.radius + 0.42 : 1.15;
    for (let i = 0; i < 3; i++) pose.orbs.push(orbPoint(look.think, i, frame.time + actor.phase, radius));
    pose.zoom = 1.16;
    if (look.think === 't6') {
      const a = frame.time * 0.85 + actor.phase;
      pose.shiftX += Math.sin(a) * 0.7;
      pose.shiftY += Math.cos(a) * 0.28;
    }
    pose.pitch += shape.solid ? -0.06 : 0;
    pose.shiftY -= 0.2;
  } else if (look.state === 'working') {
    const work = workPose(look.work, frame.time + actor.phase * 0.2);
    pose.lift += work.lift + work.bob;
    if (shape.solid) pose.pitch += work.pitch;
    pose.sy *= 1 - 0.08 * work.squash;
    pose.sx *= 1 + 0.05 * work.squash;
    pose.sz *= 1 + 0.04 * work.squash;
    pose.shiftY += 0.22 * work.squash;
    pose.glow = work.glow * (look.work === 'w3' ? 1 : 0.7);
    pose.focus = -0.02 * work.present;
    pose.zoom = 1 + work.present * 0.46;
    pose.laptop = work;
  } else if (look.state === 'error') {
    pose.eye = 'dot';
    pose.shiftY -= 0.35;
    pose.shiftX *= 0.4;
    pose.frown = 1;
    pose.hand = 1;
    pose.wave = Math.sin(frame.time * 2.6 + actor.phase) * 0.35;
    pose.yaw += Math.sin(frame.time * 1.4) * 0.04 * amp;
  } else if (look.state === 'sleeping') {
    pose.eye = 'sleepy';
    pose.yaw *= 0.15;
    pose.shiftX *= 0.2;
    pose.shiftY *= 0.2;
    pose.roll += shape.solid ? -0.08 : -0.05;
    pose.zs = 1;
    pose.sy += Math.sin(frame.time * 0.8 + actor.phase) * 0.02 * amp;
  }

  const press = pressAmount(actor, frame);
  const which = actor.lockPress || frame.pressWhich;
  if (press >= 0 && look.state !== 'sleeping') {
    const env = Math.sin(clamp(press, 0, 1) * Math.PI);
    if (which === 'c1') {
      pose.sy *= 1 - 0.14 * env;
      pose.sx *= 1 + 0.1 * env;
      pose.sz *= 1 + 0.08 * env;
      pose.lift += env * 0.05;
    } else {
      const nod = press < 0.42 ? -Math.sin((press / 0.42) * Math.PI) : Math.sin(((press - 0.42) / 0.58) * Math.PI);
      if (shape.solid) pose.pitch += nod * 0.22;
      else pose.roll += nod * 0.08;
      pose.lift += Math.sin(press * Math.PI) * 0.07;
    }
    if (look.state !== 'error') pose.eye = 'happy';
  }
  pose.yaw = clamp(pose.yaw, -0.24, 0.24);
  if (shape.solid) pose.pitch = clamp(pose.pitch, -0.12, 0.48);
  pose.roll = clamp(pose.roll, -0.16, 0.16);
  return pose;
}

export function prepareFace(spec: FaceDrawSpec) {
  const look = normalizeFace(spec);
  if (spec.state) look.state = normalizeFace({ state: spec.state }).state;
  if (spec.think) look.think = spec.think;
  if (spec.work) look.work = spec.work;
  const frame: Frame = {
    time: spec.time ?? 0,
    intensity: spec.reduced ? Math.min(0.15, spec.intensity ?? 0.15) : (spec.intensity ?? 0.7),
    pressWhich: spec.press || DEFAULT_PRESS,
  };
  const actor: Actor = {
    phase: spec.phase ?? 0,
    lookX: spec.lookX == null ? null : { x: spec.lookX },
    lookY: spec.lookY == null ? null : { x: spec.lookY },
    ox: spec.ox || 0,
    oy: spec.oy || 0,
    loopPress: Boolean(spec.loopPress),
    pressStart: spec.pressStart ?? -10,
    pressUntil: spec.pressUntil ?? -10,
    lockPress: spec.press || null,
    role: spec.stage ? 'hero' : 'cell',
  };
  return { look, frame, actor, shape: shapeOf(look.shape), tones: tonesOf(look.color), pose: computePose(actor, look, frame) };
}

export { clamp };
