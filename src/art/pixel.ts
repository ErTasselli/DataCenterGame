// Tiny pixel rasteriser: everything is drawn with whole pixels (no
// antialiasing) so the whole game shares one crisp 2:1 isometric style.

export const TILE_W = 64;
export const TILE_H = 32;
export const HALF_W = 32;
export const HALF_H = 16;
export const OUTLINE = '#1a1830';

export type Pt = [number, number];

export interface Sprite {
  canvas: HTMLCanvasElement;
  /** Pixel inside the canvas that sits on the tile's top vertex (or the feet). */
  ox: number;
  oy: number;
}

export function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w);
  canvas.height = Math.ceil(h);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = false;
  return [canvas, ctx];
}

export function rect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** Scanline polygon fill sampled at pixel centres. */
export function poly(ctx: CanvasRenderingContext2D, pts: Pt[], color: string) {
  ctx.fillStyle = color;
  let min = Infinity;
  let max = -Infinity;
  for (const [, y] of pts) {
    min = Math.min(min, y);
    max = Math.max(max, y);
  }
  for (let y = Math.floor(min); y < Math.ceil(max); y++) {
    const cy = y + 0.5;
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i]!;
      const [x2, y2] = pts[(i + 1) % pts.length]!;
      if ((y1 <= cy && y2 > cy) || (y2 <= cy && y1 > cy)) xs.push(x1 + ((cy - y1) / (y2 - y1)) * (x2 - x1));
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const from = Math.ceil(xs[i]! - 0.5);
      const to = Math.ceil(xs[i + 1]! - 0.5);
      if (to > from) ctx.fillRect(from, y, to - from, 1);
    }
  }
}

export function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string) {
  ctx.fillStyle = color;
  let x = Math.round(x1);
  let y = Math.round(y1);
  const ex = Math.round(x2);
  const ey = Math.round(y2);
  const dx = Math.abs(ex - x);
  const dy = -Math.abs(ey - y);
  const sx = x < ex ? 1 : -1;
  const sy = y < ey ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    ctx.fillRect(x, y, 1, 1);
    if (x === ex && y === ey) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

/** Lighten (f > 1) or darken (f < 1) a #rrggbb colour. */
export function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(f >= 1 ? v + (255 - v) * (f - 1) : v * f)));
  const r = ch(n >> 16);
  const g = ch((n >> 8) & 255);
  const b = ch(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

/** Draw a 1px outline around every opaque shape on the canvas. */
export function outline(canvas: HTMLCanvasElement, color = OUTLINE) {
  const ctx = canvas.getContext('2d')!;
  const { width: w, height: h } = canvas;
  const src = ctx.getImageData(0, 0, w, h).data;
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && src[(y * w + x) * 4 + 3]! > 200;
  ctx.fillStyle = color;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (src[(y * w + x) * 4 + 3]! > 20) continue;
      if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) ctx.fillRect(x, y, 1, 1);
    }
  }
}

export interface Box {
  /** Footprint in tile units, local to the sprite's top vertex. */
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  /** Base and top height in pixels. */
  z0: number;
  z1: number;
}

/** Drawing context for isometric solids sharing one ground anchor. */
export class Iso {
  constructor(
    readonly ctx: CanvasRenderingContext2D,
    readonly ox: number,
    readonly oy: number,
  ) {}

  p(u: number, v: number, z = 0): Pt {
    return [this.ox + (u - v) * HALF_W, this.oy + (u + v) * HALF_H - z];
  }

  top(u0: number, v0: number, u1: number, v1: number, z: number, color: string) {
    poly(this.ctx, [this.p(u0, v0, z), this.p(u1, v0, z), this.p(u1, v1, z), this.p(u0, v1, z)], color);
  }

  /** A solid cuboid with lit top, mid left face and dark right face. */
  box(b: Box, color: string, edges = true) {
    const { u0, v0, u1, v1, z0, z1 } = b;
    poly(this.ctx, [this.p(u0, v1, z0), this.p(u1, v1, z0), this.p(u1, v1, z1), this.p(u0, v1, z1)], shade(color, 0.85));
    poly(this.ctx, [this.p(u1, v0, z0), this.p(u1, v1, z0), this.p(u1, v1, z1), this.p(u1, v0, z1)], shade(color, 0.62));
    this.top(u0, v0, u1, v1, z1, shade(color, 1.18));
    if (!edges) return;
    const seg = (a: Pt, c: Pt, col: string) => line(this.ctx, a[0], a[1], c[0], c[1], col);
    seg(this.p(u0, v1, z1), this.p(u1, v1, z1), shade(color, 1.35));
    seg(this.p(u1, v0, z1), this.p(u1, v1, z1), shade(color, 1.05));
    seg(this.p(u1, v1, z0), this.p(u1, v1, z1 - 1), shade(color, 0.5));
  }

  /** Point on the left (south-west) face: a runs left→right, b bottom→top. */
  L(b: Box, a: number, t: number): Pt {
    return this.p(b.u0 + a * (b.u1 - b.u0), b.v1, b.z0 + t * (b.z1 - b.z0));
  }

  /** Point on the right (south-east) face: a runs left→right, b bottom→top. */
  R(b: Box, a: number, t: number): Pt {
    return this.p(b.u1, b.v1 - a * (b.v1 - b.v0), b.z0 + t * (b.z1 - b.z0));
  }

  /** A rectangle painted on a box face, in face coordinates 0..1. */
  face(b: Box, side: 'L' | 'R', a0: number, t0: number, a1: number, t1: number, color: string) {
    const f = side === 'L' ? this.L.bind(this) : this.R.bind(this);
    poly(this.ctx, [f(b, a0, t0), f(b, a1, t0), f(b, a1, t1), f(b, a0, t1)], color);
  }

  /** A small status light on a face. */
  dot(b: Box, side: 'L' | 'R', a: number, t: number, color: string, size = 2) {
    const [x, y] = side === 'L' ? this.L(b, a, t) : this.R(b, a, t);
    rect(this.ctx, x - size / 2, y - size / 2, size, size, color);
  }

  /** Horizontal ellipse (for fans and pipes) centred on a ground point. */
  disc(u: number, v: number, z: number, rx: number, color: string) {
    const [cx, cy] = this.p(u, v, z);
    const ry = rx / 2;
    for (let y = -Math.ceil(ry); y <= Math.ceil(ry); y++) {
      const k = 1 - (y * y) / (ry * ry);
      if (k <= 0) continue;
      const half = Math.round(rx * Math.sqrt(k));
      rect(this.ctx, cx - half, cy + y, half * 2, 1, color);
    }
  }
}
