import type {
  MotionEasing,
  MotionEasingPreset,
} from '@nitro-forge/editor-controls/motion/EasingPresetGallery';
import type { Shot } from './splice-project';

// The shared gallery plus the ones it lacks. Every value runs through `ease`.
export const easings: readonly MotionEasingPreset[] = [
  { id: 'linear', label: 'Linear', value: { kind: 'linear' } },
  { id: 'hold', label: 'Hold', value: { kind: 'hold' } },
  { id: 'ease-in', label: 'Ease in', value: { kind: 'bezier', x1: 0.42, y1: 0, x2: 1, y2: 1 } },
  { id: 'ease-out', label: 'Ease out', value: { kind: 'bezier', x1: 0, y1: 0, x2: 0.58, y2: 1 } },
  { id: 'ease', label: 'Ease in and out', value: { kind: 'bezier', x1: 0.42, y1: 0, x2: 0.58, y2: 1 } },
  { id: 'strong', label: 'Strong', value: { kind: 'bezier', x1: 0.85, y1: 0, x2: 0.15, y2: 1 } },
  { id: 'anticipate', label: 'Anticipate', value: { kind: 'bezier', x1: 0.4, y1: -0.5, x2: 0.7, y2: 1 } },
  { id: 'overshoot', label: 'Overshoot', value: { kind: 'bezier', x1: 0.34, y1: 1.56, x2: 0.64, y2: 1 } },
  { id: 'spring', label: 'Damped spring', value: { kind: 'spring', mass: 1, stiffness: 100, damping: 10, velocity: 0 } },
  { id: 'rebound', label: 'Rebound', value: { kind: 'spring', mass: 1, stiffness: 320, damping: 8, velocity: 0 } },
];

export type Pose = {
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
  glow: number;
  reveal: number;
};
type Key = { at: number; pose: Pose };
export type Layer = {
  kind: 'Title' | 'Text' | 'Disc' | 'Bar' | 'Particles';
  text: string;
  color: string;
  hidden: boolean;
  base: Pose;
  easing: MotionEasingPreset;
  keys: Key[];
};

export function layer(kind: Layer['kind']): Layer {
  return {
    kind,
    text: kind === 'Text' ? 'Subtitle' : '',
    hidden: false,
    color: kind === 'Bar' || kind === 'Disc' ? '#83cfff' : '#ffffff',
    base: {
      x: 50,
      y: kind === 'Text' ? 64 : 50,
      rotation: 0,
      scale: kind === 'Text' ? 55 : 100,
      opacity: 100,
      glow: 0,
      reveal: 100,
    },
    easing: { id: 'linear', label: 'Linear', value: { kind: 'linear' } },
    keys: [],
  };
}

export function layers(item: Shot) {
  return item.motion?.length ? item.motion : [layer('Title')];
}

function cubic(t: number, a: number, b: number) {
  const u = 1 - t;
  return 3 * u * u * t * a + 3 * u * t * t * b + t * t * t;
}

export function ease(t: number, curve: MotionEasing) {
  if (t <= 0 || t >= 1) return t <= 0 ? 0 : 1;
  switch (curve.kind) {
    case 'linear':
      return t;
    case 'hold':
      return 0;
    case 'spring': {
      // Damped spring preset, normalized to settle exactly at the next key.
      const decay = curve.damping / (2 * curve.mass);
      const frequency = Math.sqrt(curve.stiffness / curve.mass - decay * decay);
      const response = (u: number) =>
        1 -
        Math.exp(-decay * u) *
          (Math.cos(frequency * u) + ((decay - curve.velocity) / frequency) * Math.sin(frequency * u));
      return response(t) / response(1);
    }
    case 'bezier': {
      // CSS cubic-bezier maps time to x, so solve x(u) before sampling y(u).
      let low = 0,
        high = 1;
      for (let i = 0; i < 24; i++) {
        const u = (low + high) / 2;
        if (cubic(u, curve.x1, curve.x2) < t) low = u;
        else high = u;
      }
      return cubic((low + high) / 2, curve.y1, curve.y2);
    }
  }
}

// Keys live in source seconds. Splits and trims retain handles outside the visible range.
export function evaluate(layer: Layer, at: number): Pose {
  const { keys, base, easing } = layer;
  if (!keys.length) return base;
  const i = keys.findIndex((key) => key.at >= at);
  if (i < 0) return keys[keys.length - 1]!.pose;
  const b = keys[i]!;
  if (!i || b.at === at) return b.pose;
  const a = keys[i - 1]!;
  const amount = ease((at - a.at) / (b.at - a.at), easing.value);
  const mix = (key: keyof Pose) => a.pose[key] + (b.pose[key] - a.pose[key]) * amount;
  return {
    x: mix('x'),
    y: mix('y'),
    rotation: mix('rotation'),
    scale: Math.max(0, mix('scale')),
    opacity: Math.min(100, Math.max(0, mix('opacity'))),
    glow: Math.max(0, mix('glow')),
    reveal: Math.min(100, Math.max(0, mix('reveal'))),
  };
}

export function sameTime(a: number, b: number) {
  return Math.abs(a - b) < 0.000001;
}

export function keyAt(layer: Layer, at: number, pose: Pose) {
  return [...layer.keys.filter((k) => !sameTime(k.at, at)), { at, pose }].sort((a, b) => a.at - b.at);
}

export type Entrance = 'Rise' | 'Dissolve' | 'Spin' | 'Pop';

export function entrance(kind: Entrance, pose: Pose, start: number, end: number): Key[] {
  const duration = Math.max(0, Math.min(1, end - start - 0.001));
  const from = { ...pose, opacity: 0 };
  if (kind === 'Rise') from.y = Math.min(100, pose.y + 24);
  if (kind === 'Spin') from.rotation = pose.rotation - 180;
  if (kind === 'Pop') from.scale = pose.scale * 0.5;
  return [
    { at: start, pose: from },
    ...(kind === 'Pop' ? [{ at: start + duration * 0.7, pose: { ...pose, scale: pose.scale * 1.14 } }] : []),
    { at: start + duration, pose },
  ];
}

// Graphics are laid out against a 1280-wide frame. Narrower frames draw them
// larger than their width alone would, or a title on a phone is too small to read.
export function graphicsUnit(width: number, height: number) {
  return (width / 1280) * ((16 / 9) / (width / height)) ** 0.25;
}

// One compositing pass for the monitor, stills and the movie recorder.
export function drawMotion(c: CanvasRenderingContext2D, item: Shot, time: number) {
  const unit = graphicsUnit(c.canvas.width, c.canvas.height);
  const width = c.canvas.width / unit, height = c.canvas.height / unit;
  for (const l of layers(item)) {
    if (l.hidden) continue;
    const pose = evaluate(l, time);
    if (!pose.opacity || !pose.scale || !pose.reveal) continue;
    c.save();
    c.scale(unit, unit);
    c.translate((width / 100) * pose.x, (height / 100) * pose.y);
    c.rotate((pose.rotation * Math.PI) / 180);
    c.scale(pose.scale / 100, pose.scale / 100);
    if (pose.reveal < 100) {
      // Local clipping rotates and scales with the layer. The source stays intact.
      const halfWidth = l.kind === 'Disc' ? 130 : l.kind === 'Bar' ? 320 : width / 2;
      c.beginPath();
      c.rect(-halfWidth, -height / 2, (2 * halfWidth * pose.reveal) / 100, height);
      c.clip();
    }
    c.globalAlpha = pose.opacity / 100;
    c.fillStyle = c.shadowColor = l.color;
    c.shadowBlur = pose.glow * unit;
    if (l.kind === 'Bar') c.fillRect(-320, -56, 640, 112);
    else if (l.kind === 'Disc') {
      c.beginPath();
      c.arc(0, 0, 130, 0, Math.PI * 2);
      c.fill();
    } else if (l.kind === 'Particles') {
      // Stateless emitter so seeking and exporting reproduce the same field.
      for (let i = 0; i < 64; i++) {
        const phase = (i * 0.618 + time * (0.08 + (i % 7) * 0.013)) % 1;
        const x = ((i * 379) % width) - width / 2 + Math.sin(i + phase * 8) * 32;
        c.globalAlpha = (pose.opacity / 100) * Math.sin(phase * Math.PI);
        c.fillRect(x, height / 2 - phase * height, 2 + (i % 5), 2 + (i % 5));
      }
    } else {
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = '600 66.56px system-ui';
      c.fillText(l.kind === 'Title' ? item.title : l.text, 0, 0, width * 0.94);
    }
    c.restore();
  }
}
