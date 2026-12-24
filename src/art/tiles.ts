// Floors, walls, doors and outdoor scenery.
import type { MaterialId, RoomType } from '../sim/types';
import { HALF_H, HALF_W, Iso, line, makeCanvas, outline, poly, rect, shade, TILE_H, TILE_W, type Box, type Sprite } from './pixel';

export const ROOM_COLORS: Record<RoomType, { floor: string; wall: string; label: string }> = {
  server: { floor: '#aab4cc', wall: '#7c8cc4', label: '#c7d2fe' },
  noc: { floor: '#3f5688', wall: '#5b73b8', label: '#93c5fd' },
  security: { floor: '#5d7268', wall: '#6f9a84', label: '#86efac' },
  office: { floor: '#c4925c', wall: '#e3c08d', label: '#fde68a' },
  meeting: { floor: '#a8505c', wall: '#d98c8c', label: '#fecaca' },
  reception: { floor: '#e3d9c6', wall: '#c9a7d8', label: '#f5d0fe' },
  electrical: { floor: '#9a9a8c', wall: '#d6b64c', label: '#fde047' },
  cooling: { floor: '#6fb3bd', wall: '#8fd0d8', label: '#a5f3fc' },
  storage: { floor: '#8f8476', wall: '#a89a86', label: '#e7e5e4' },
  highdensity: { floor: '#4a4266', wall: '#8067b8', label: '#d8b4fe' },
  hyperscale: { floor: '#2f3a52', wall: '#4f7ac0', label: '#7dd3fc' },
};

const diamond = (dx = 0, dy = 0, m = 0): [number, number][] => [
  [HALF_W + dx, dy + m],
  [TILE_W - m * 2 + dx, HALF_H + dy],
  [HALF_W + dx, TILE_H - m + dy],
  [m * 2 + dx, HALF_H + dy],
];

/** Point on the tile surface in tile units (0..1). */
const at = (u: number, v: number): [number, number] => [HALF_W + (u - v) * HALF_W, (u + v) * HALF_H];

function tileCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  return makeCanvas(TILE_W, TILE_H);
}

/** Speckle that stays inside the diamond. */
function speckle(ctx: CanvasRenderingContext2D, seed: number, n: number, color: string) {
  for (let i = 0; i < n; i++) {
    const u = (((seed + i) * 73) % 89) / 100 + 0.06;
    const v = (((seed + i * 3) * 37) % 83) / 100 + 0.08;
    const [x, y] = at(u, v);
    rect(ctx, x, y, 2, 1, color);
  }
}

export function floorSprite(type: RoomType, variant: number): Sprite {
  const [canvas, ctx] = tileCanvas();
  const base = ROOM_COLORS[type].floor;
  const tone = variant % 2 ? shade(base, 0.95) : base;
  poly(ctx, diamond(), shade(tone, 0.78));
  const inner = (m: number, color: string) => poly(ctx, [at(m, m), at(1 - m, m), at(1 - m, 1 - m), at(m, 1 - m)], color);

  if (type === 'office') {
    inner(0.02, tone);
    for (let i = 1; i < 4; i++) {
      const [x1, y1] = at(i / 4, 0);
      const [x2, y2] = at(i / 4, 1);
      line(ctx, x1, y1, x2, y2, shade(base, 0.82));
    }
    speckle(ctx, variant * 11, 6, shade(base, 1.2));
  } else if (type === 'meeting' || type === 'noc' || type === 'security') {
    inner(0.02, tone);
    speckle(ctx, variant * 7, 26, shade(base, 1.18));
    speckle(ctx, variant * 7 + 5, 18, shade(base, 0.82));
  } else if (type === 'reception') {
    inner(0.03, variant % 2 ? '#f3ecdf' : '#cbbca4');
    speckle(ctx, variant * 5, 8, '#b6a489');
  } else if (type === 'electrical') {
    inner(0.03, tone);
    speckle(ctx, variant * 3, 14, shade(base, 0.8));
    if (variant % 4 === 0) {
      for (let i = 0; i < 4; i++) {
        poly(ctx, [at(0.15 + i * 0.2, 0.82), at(0.25 + i * 0.2, 0.82), at(0.18 + i * 0.2, 0.94), at(0.08 + i * 0.2, 0.94)], '#eab308');
      }
    }
  } else if (type === 'highdensity' || type === 'hyperscale') {
    inner(0.04, tone);
    const glow = type === 'hyperscale' ? '#38bdf8' : '#a78bfa';
    if (variant % 2) {
      const [x1, y1] = at(0.5, 0.05);
      const [x2, y2] = at(0.5, 0.95);
      line(ctx, x1, y1, x2, y2, glow);
    }
    speckle(ctx, variant, 5, shade(base, 1.4));
  } else {
    inner(0.04, tone);
    inner(0.1, shade(tone, 1.05));
    speckle(ctx, variant * 13, 5, shade(base, 0.85));
  }
  // Light catches the top-left edges.
  const [ax, ay] = at(0.04, 0.96);
  const [bx, by] = at(0.04, 0.04);
  const [cx, cy] = at(0.96, 0.04);
  line(ctx, ax, ay, bx, by, shade(tone, 1.25));
  line(ctx, bx, by, cx, cy, shade(tone, 1.25));
  return { canvas, ox: HALF_W, oy: 0 };
}

export function raisedFloorSprite(): Sprite {
  const [canvas, ctx] = tileCanvas();
  poly(ctx, diamond(), '#4b5563');
  poly(ctx, [at(0.06, 0.06), at(0.94, 0.06), at(0.94, 0.94), at(0.06, 0.94)], '#cbd5e1');
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      const [x, y] = at(0.2 + i * 0.2, 0.2 + j * 0.2);
      rect(ctx, x - 1, y, 3, 1, '#475569');
    }
  }
  for (const [u, v] of [[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]] as const) {
    const [x, y] = at(u, v);
    rect(ctx, x - 1, y - 1, 2, 2, '#64748b');
  }
  return { canvas, ox: HALF_W, oy: 0 };
}

export type Ground = 'grass' | 'road' | 'roadline' | 'path' | 'void';

export function groundSprite(kind: Ground, variant: number): Sprite {
  const [canvas, ctx] = tileCanvas();
  if (kind === 'grass') {
    const base = ['#6abe5a', '#64b655', '#70c45f', '#67ba58'][variant % 4]!;
    poly(ctx, diamond(), base);
    speckle(ctx, variant * 17, 9, shade(base, 0.85));
    speckle(ctx, variant * 29 + 3, 6, shade(base, 1.25));
    if (variant % 9 === 4) {
      const [x, y] = at(0.55, 0.4);
      rect(ctx, x, y, 2, 2, '#fef08a');
      rect(ctx, x + 8, y + 3, 2, 2, '#f9a8d4');
    }
  } else if (kind === 'path') {
    poly(ctx, diamond(), '#d8c9a3');
    speckle(ctx, variant * 7, 16, '#bfae85');
    speckle(ctx, variant * 11, 8, '#eadfc0');
  } else {
    poly(ctx, diamond(), '#565a66');
    speckle(ctx, variant * 7, 14, '#676b78');
    if (kind === 'roadline') poly(ctx, [at(0.2, 0.46), at(0.8, 0.46), at(0.8, 0.56), at(0.2, 0.56)], '#fde68a');
  }
  return { canvas, ox: HALF_W, oy: 0 };
}

export type Edge = 'n' | 'w' | 's' | 'e';
export type WallKind = 'plain' | 'window' | 'door';

export const WALL_HEIGHT = 58;
export const LOW_WALL_HEIGHT = 11;

/** A wall segment along one edge of a tile, anchored at the tile's top vertex. */
export function wallSprite(edge: Edge, tall: boolean, material: MaterialId, type: RoomType, kind: WallKind): Sprite {
  const h = tall ? WALL_HEIGHT : LOW_WALL_HEIGHT;
  const pad = 8;
  const [canvas, ctx] = makeCanvas(TILE_W + pad * 2, TILE_H + h + pad * 2);
  const ox = HALF_W + pad;
  const oy = h + pad;
  const iso = new Iso(ctx, ox, oy);
  const t = 0.09;
  const span: Record<Edge, [number, number, number, number]> = {
    n: [0, -t, 1, 0],
    w: [-t, 0, 0, 1],
    s: [0, 1 - t / 2, 1, 1 + t / 2],
    e: [1 - t / 2, 0, 1 + t / 2, 1],
  };
  const [u0, v0, u1, v1] = span[edge];
  const along = edge === 'n' || edge === 's' ? 'u' : 'v';
  const face: 'L' | 'R' = along === 'u' ? 'L' : 'R';
  const tint = ROOM_COLORS[type].wall;
  const color =
    material === 'steel' ? '#8b96a8' : material === 'insulated' ? '#e7ecf3' : material === 'glass' ? '#9bd8ee' : tint;

  const part = (from: number, to: number, z0: number, z1: number, c: string): Box => {
    // `from`/`to` run left→right on screen for both wall directions.
    const b: Box =
      along === 'u'
        ? { u0: u0 + (u1 - u0) * from, v0, u1: u0 + (u1 - u0) * to, v1, z0, z1 }
        : { u0, v0: v0 + (v1 - v0) * (1 - to), u1, v1: v0 + (v1 - v0) * (1 - from), z0, z1 };
    iso.box(b, c, false);
    return b;
  };

  if (kind === 'door') {
    if (tall) {
      part(0, 0.12, 0, h, color);
      part(0.88, 1, 0, h, color);
      part(0.12, 0.88, 46, h, color);
      part(0.12, 0.17, 0, 46, '#6b4f3a');
      part(0.83, 0.88, 0, 46, '#6b4f3a');
      part(0.12, 0.88, 43, 46, '#6b4f3a');
    } else {
      part(0, 0.08, 0, h + 8, '#6b4f3a');
      part(0.92, 1, 0, h + 8, '#6b4f3a');
    }
  } else if (material === 'glass') {
    part(0, 1, 0, tall ? 8 : 3, '#64748b');
    ctx.globalAlpha = 0.55;
    part(0, 1, tall ? 8 : 3, h, color);
    ctx.globalAlpha = 1;
    part(0, 0.04, 0, h, '#64748b');
    part(0, 1, h - 2, h, '#64748b');
  } else {
    const b = part(0, 1, 0, h, color);
    if (tall) {
      iso.face(b, face, 0, 0, 1, 0.14, shade(color, face === 'L' ? 0.62 : 0.46));
      if (material === 'insulated') {
        for (const a of [0.02, 0.5]) iso.face(b, face, a, 0.14, a + 0.03, 1, '#9aa6b8');
      } else if (material === 'steel') {
        iso.face(b, face, 0, 0.14, 0.04, 1, '#4b5563');
        for (const tz of [0.24, 0.88]) for (const a of [0.14, 0.5, 0.86]) iso.dot(b, face, a, tz, '#e2e8f0');
      } else {
        iso.face(b, face, 0, 0.66, 1, 0.71, shade(color, face === 'L' ? 1.12 : 0.85));
      }
      if (kind === 'window') {
        iso.face(b, face, 0.16, 0.32, 0.84, 0.82, '#e2e8f0');
        iso.face(b, face, 0.2, 0.37, 0.8, 0.77, '#60a5fa');
        iso.face(b, face, 0.2, 0.55, 0.8, 0.77, '#93c5fd');
        iso.face(b, face, 0.48, 0.37, 0.52, 0.77, '#e2e8f0');
      }
    }
  }
  // Crisp cap line along the top of the wall.
  if (kind !== 'door' || tall) {
    const a = along === 'u' ? iso.p(u0, v1, h) : iso.p(u1, v1, h);
    const c = along === 'u' ? iso.p(u1, v1, h) : iso.p(u1, v0, h);
    line(ctx, a[0], a[1], c[0], c[1], '#f8fafc');
    const back = along === 'u' ? [iso.p(u0, v0, h), iso.p(u1, v0, h)] : [iso.p(u0, v0, h), iso.p(u0, v1, h)];
    line(ctx, back[0]![0], back[0]![1], back[1]![0], back[1]![1], '#26243a');
  }
  return { canvas, ox, oy };
}

export type Scenery = 'tree' | 'pine' | 'bush' | 'lamp' | 'car' | 'bench' | 'rock';

export function scenerySprite(kind: Scenery, variant: number): Sprite {
  const [canvas, ctx] = makeCanvas(TILE_W + 8, TILE_H + 72);
  const ox = HALF_W + 4;
  const oy = 68;
  const iso = new Iso(ctx, ox, oy);
  const [cx, cy] = iso.p(0.5, 0.5);
  const blob = (dx: number, dy: number, r: number, c: string) => {
    for (let i = -r; i <= r; i++) {
      const half = Math.round(Math.sqrt(r * r - i * i));
      rect(ctx, cx + dx - half, cy + dy + i, half * 2, 1, c);
    }
  };
  if (kind === 'tree') {
    rect(ctx, cx - 3, cy - 18, 6, 18, '#7c4a24');
    const leaf = variant % 3 === 0 ? '#2f9e44' : variant % 3 === 1 ? '#37b24d' : '#2b8a3e';
    blob(-9, -26, 11, shade(leaf, 0.85));
    blob(10, -27, 11, shade(leaf, 0.75));
    blob(0, -36, 15, leaf);
    blob(-5, -42, 6, shade(leaf, 1.3));
  } else if (kind === 'pine') {
    rect(ctx, cx - 2, cy - 10, 4, 10, '#7c4a24');
    for (let i = 0; i < 3; i++) {
      const w = 18 - i * 4;
      const y = cy - 8 - i * 13;
      poly(ctx, [[cx - w, y], [cx, y - 20], [cx + w, y]], i % 2 ? '#1f7a4d' : '#166b41');
    }
  } else if (kind === 'bush') {
    blob(-7, -5, 7, '#2f9e44');
    blob(6, -5, 7, '#2b8a3e');
    blob(0, -9, 8, '#40c057');
    if (variant % 2) {
      rect(ctx, cx - 4, cy - 11, 2, 2, '#fda4af');
      rect(ctx, cx + 5, cy - 7, 2, 2, '#fda4af');
    }
  } else if (kind === 'lamp') {
    rect(ctx, cx - 2, cy - 44, 4, 44, '#475569');
    rect(ctx, cx - 6, cy - 2, 12, 3, '#334155');
    blob(0, -48, 6, '#fde68a');
    blob(-1, -49, 2, '#fffbeb');
  } else if (kind === 'car') {
    const body = ['#ef4444', '#3b82f6', '#eab308', '#10b981'][variant % 4]!;
    for (const [u, v] of [[0.2, 0.72], [0.72, 0.72]] as const) {
      const [x, y] = iso.p(u, v, 3);
      rect(ctx, x - 4, y - 3, 8, 7, '#111827');
    }
    iso.box({ u0: 0.04, v0: 0.22, u1: 0.96, v1: 0.74, z0: 4, z1: 15 }, body);
    const cab: Box = { u0: 0.26, v0: 0.26, u1: 0.72, v1: 0.7, z0: 15, z1: 26 };
    iso.box(cab, body);
    iso.face(cab, 'L', 0.08, 0.15, 0.92, 0.85, '#bae6fd');
    iso.face(cab, 'R', 0.1, 0.15, 0.9, 0.85, '#7dd3fc');
  } else if (kind === 'bench') {
    iso.box({ u0: 0.15, v0: 0.4, u1: 0.85, v1: 0.6, z0: 6, z1: 10 }, '#b45309');
    iso.box({ u0: 0.15, v0: 0.36, u1: 0.85, v1: 0.42, z0: 10, z1: 20 }, '#b45309');
    iso.box({ u0: 0.2, v0: 0.44, u1: 0.26, v1: 0.56, z0: 0, z1: 6 }, '#44403c', false);
    iso.box({ u0: 0.74, v0: 0.44, u1: 0.8, v1: 0.56, z0: 0, z1: 6 }, '#44403c', false);
  } else {
    blob(0, -3, 7, '#9ca3af');
    blob(-3, -5, 3, '#d1d5db');
    blob(7, -1, 4, '#6b7280');
  }
  outline(canvas);
  return { canvas, ox, oy };
}
