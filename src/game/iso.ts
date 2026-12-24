// World grid <-> rotated "view" grid <-> screen pixels.
import { HALF_H, HALF_W } from '../art/pixel';
import { PLOT_H, PLOT_W } from '../sim/data/company';

export type Rotation = 0 | 1 | 2 | 3;

export interface Vec {
  x: number;
  y: number;
}

/** Continuous world point to view space, turning the plot in quarter steps. */
export function toView(r: Rotation, x: number, y: number): Vec {
  if (r === 1) return { x: PLOT_H - y, y: x };
  if (r === 2) return { x: PLOT_W - x, y: PLOT_H - y };
  if (r === 3) return { x: y, y: PLOT_W - x };
  return { x, y };
}

export function toWorld(r: Rotation, vx: number, vy: number): Vec {
  if (r === 1) return { x: vy, y: PLOT_H - vx };
  if (r === 2) return { x: PLOT_W - vx, y: PLOT_H - vy };
  if (r === 3) return { x: PLOT_W - vy, y: vx };
  return { x: vx, y: vy };
}

/** Rotate a direction vector (no translation). */
export function dirToView(r: Rotation, x: number, y: number): Vec {
  if (r === 1) return { x: -y, y: x };
  if (r === 2) return { x: -x, y: -y };
  if (r === 3) return { x: y, y: -x };
  return { x, y };
}

export const dirToWorld = (r: Rotation, x: number, y: number) => dirToView(((4 - r) % 4) as Rotation, x, y);

export function rectToView(r: Rotation, x: number, y: number, w: number, h: number) {
  const a = toView(r, x, y);
  const b = toView(r, x + w, y + h);
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
}

/** Top vertex of view tile (vx, vy), in pixels. */
export const viewToScreen = (vx: number, vy: number): Vec => ({ x: (vx - vy) * HALF_W, y: (vx + vy) * HALF_H });

export const screenToView = (sx: number, sy: number): Vec => ({
  x: (sx / HALF_W + sy / HALF_H) / 2,
  y: (sy / HALF_H - sx / HALF_W) / 2,
});

export const worldToScreen = (r: Rotation, x: number, y: number) => {
  const v = toView(r, x, y);
  return viewToScreen(v.x, v.y);
};
