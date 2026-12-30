/// <reference lib="dom" />
import type { Adjustment } from './adjust';
export const PRISM_STUDIO = { title: 'Prism' } as const;
export type Studio = 'vector' | 'pixel' | 'layout';
export type Point = { x: number; y: number };
export type Node = Point & { in?: Point; out?: Point; move?: boolean; close?: boolean };
export type Rect = Point & { width: number; height: number };
export type Kind = 'rect' | 'ellipse' | 'star' | 'polygon' | 'line' | 'path' | 'text' | 'image' | 'adjust';
export interface Effects {
  shadow?: { color: string; opacity: number; x: number; y: number; blur: number };
  glow?: { color: string; opacity: number; blur: number };
  outline?: { color: string; opacity: number; width: number };
}
export interface Layer extends Rect {
  id: string;
  name: string;
  kind: Kind;
  rotation: number; // degrees about centre
  visible: boolean;
  locked: boolean;
  opacity: number; // 0..1
  blend: GlobalCompositeOperation;
  fill: string; // #rrggbb or 'none'
  stroke: string;
  strokeWidth: number;
  gradient?: { end: string; angle: number }; // from fill in degrees
  radius?: number;
  sides?: number;
  nodes?: Node[]; // local coords, handles absolute within layer
  fillRule?: CanvasFillRule;
  src?: string; // embedded data URL
  brightness?: number; // percent, default 100
  contrast?: number;
  saturation?: number;
  blur?: number;
  grayscale?: boolean;
  invert?: boolean;
  flipX?: boolean;
  flipY?: boolean;
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  italic?: boolean;
  underline?: boolean;
  letterSpacing?: number;
  lineHeight?: number; // multiplier
  textAlign?: 'left' | 'center' | 'right';
  columns?: number;
  gutter?: number;
  linkedFrameId?: string;
  adjust?: Adjustment; // kind 'adjust': changes everything beneath it
  clip?: boolean; // shows only inside the nearest unclipped layer below
  effects?: Effects;
  mask?: string; // embedded PNG stretched over the layer's box; its alpha is what shows
}
export interface Page {
  id: string;
  name: string;
  width: number;
  height: number;
  background: string; // #rrggbb or 'none'
  layers: Layer[]; // back to front
  margin: number;
  bleed: number;
  masterId?: string;
}
export interface Project {
  version: 1;
  title: string;
  pages: Page[];
  masters: Page[];
}
export const uid = () => Array.from(crypto.getRandomValues(new Uint32Array(3)), (n) => n.toString(36)).join('-');
export function layer(kind: Kind, props: Partial<Layer> = {}): Layer {
  return {
    id: uid(),
    name: kind[0]!.toUpperCase() + kind.slice(1),
    kind,
    x: 0,
    y: 0,
    width: 160,
    height: 120,
    rotation: 0,
    visible: true,
    locked: false,
    opacity: 1,
    blend: 'source-over',
    fill: '#1cb9c5',
    stroke: 'none',
    strokeWidth: 0,
    ...props,
  };
}
export function page(props: Partial<Page> = {}): Page {
  return {
    id: uid(),
    name: 'Page 1',
    width: 1080,
    height: 1350,
    background: '#ffffff',
    margin: 64,
    bleed: 12,
    layers: [],
    ...props,
  };
}
export function project(title: string, pages: Page[]): Project {
  return { version: 1, title, pages, masters: [] };
}
export type RenderPage = (
  project: Project,
  page: Page,
  bleed?: boolean,
  scale?: number
) => Promise<HTMLCanvasElement>;
