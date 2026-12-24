// Static surroundings: ground, floors, the path to the road and scattered props.
import type { Ground, Scenery } from '../art/tiles';
import { line } from '../art/pixel';
import { PLOT_H, PLOT_W } from '../sim/data/company';
import { edgeTiles, findPath, inPlot, objectTiles, tileIndex, type GridIndex } from '../sim/grid';
import type { PlacedObject, Room } from '../sim/types';
import { rectToView, toWorld, viewToScreen, type Rotation } from './iso';
import type { Textures } from './textures';

export const MARGIN = 7;
export const GROUND_W = (PLOT_W + MARGIN * 2) * 64;
export const GROUND_H = (PLOT_W + MARGIN * 2) * 32;
/** Screen position of the ground canvas's top-left corner. */
export const GROUND_X = -GROUND_W / 2;
export const GROUND_Y = -MARGIN * 32;

const noise = (x: number, y: number) => {
  let h = Math.imul(x + 101, 374761393) ^ Math.imul(y + 57, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
};

/** Paving from the front door to the road. */
export function pathToRoad(index: GridIndex): Set<string> {
  const path = new Set<string>();
  for (const door of index.doors) {
    const [ax, ay, bx, by] = edgeTiles(door);
    const a = inPlot(ax, ay) && index.room[tileIndex(ax, ay)];
    const b = inPlot(bx, by) && index.room[tileIndex(bx, by)];
    if (a && b) continue;
    const start = a ? { x: bx, y: by } : { x: ax, y: ay };
    if (!inPlot(start.x, start.y)) continue;
    // Walk around the building: treat every room tile as solid.
    const solid = { ...index, object: index.room.map((r) => (r ? ({} as PlacedObject) : null)) };
    const route = findPath(solid, start, (t) => t.y === PLOT_H - 1, { x: start.x, y: PLOT_H - 1 });
    if (!route) continue;
    for (const t of [start, ...route]) path.add(`${t.x},${t.y}`);
    path.add(`${(route[route.length - 1] ?? start).x},${PLOT_H}`);
    break;
  }
  return path;
}

export interface Prop {
  x: number;
  y: number;
  kind: Scenery;
  variant: number;
}

export function sceneryProps(rooms: Room[], objects: PlacedObject[], path: Set<string>): Prop[] {
  const taken = new Set<string>();
  for (const o of objects) for (const t of objectTiles(o)) taken.add(`${t.x},${t.y}`);
  const props: Prop[] = [];
  for (let y = -MARGIN + 1; y < PLOT_H + MARGIN - 1; y++) {
    for (let x = -MARGIN + 1; x < PLOT_W + MARGIN - 1; x++) {
      const n = noise(x, y);
      if (y === PLOT_H + 1 || y === PLOT_H + 2) {
        if (y === PLOT_H + 2 && n % 17 === 0) props.push({ x, y, kind: 'car', variant: n % 4 });
        continue;
      }
      if (taken.has(`${x},${y}`) || path.has(`${x},${y}`)) continue;
      if (y === PLOT_H) {
        if (x % 7 === 3) props.push({ x, y, kind: 'lamp', variant: 0 });
        continue;
      }
      const near = rooms.some((r) => x >= r.x - 2 && x < r.x + r.w + 2 && y >= r.y - 2 && y < r.y + r.h + 2);
      if (near) continue;
      const border = x < 2 || y < 2 || x >= PLOT_W - 2 || y >= PLOT_H - 2;
      if (n % 1000 >= (border ? 200 : 28)) continue;
      const pick = (n >>> 10) % 10;
      const kind: Scenery = pick < 4 ? 'tree' : pick < 6 ? 'pine' : pick < 9 ? 'bush' : 'rock';
      props.push({ x, y, kind, variant: (n >>> 4) % 6 });
    }
  }
  return props;
}

/** Bake ground, floors, raised panels and the plot fence into one canvas. */
export function paintGround(
  ctx: CanvasRenderingContext2D,
  textures: Textures,
  rotation: Rotation,
  index: GridIndex,
  raised: Record<string, true>,
  path: Set<string>,
) {
  ctx.clearRect(0, 0, GROUND_W, GROUND_H);
  const stamp = (canvas: HTMLCanvasElement, vx: number, vy: number) => {
    const p = viewToScreen(vx, vy);
    ctx.drawImage(canvas, p.x - 32 - GROUND_X, p.y - GROUND_Y);
  };
  for (let vy = -MARGIN; vy < PLOT_H + MARGIN; vy++) {
    for (let vx = -MARGIN; vx < PLOT_W + MARGIN; vx++) {
      const w = toWorld(rotation, vx + 0.5, vy + 0.5);
      const x = Math.floor(w.x);
      const y = Math.floor(w.y);
      const room = inPlot(x, y) ? index.room[tileIndex(x, y)] : null;
      if (room) {
        stamp(textures.floor(room.type, (x + y) % 2 === 0 ? noise(x, y) % 2 * 2 : 1 + (noise(x, y) % 2) * 2).sprite.canvas, vx, vy);
        if (raised[`${x},${y}`]) stamp(textures.raised().sprite.canvas, vx, vy);
        continue;
      }
      let kind: Ground = 'grass';
      if (path.has(`${x},${y}`)) kind = 'path';
      else if (y === PLOT_H + 1 || y === PLOT_H + 2) kind = y === PLOT_H + 1 && x % 3 === 0 ? 'roadline' : 'road';
      stamp(textures.ground(kind, noise(x, y) % (kind === 'grass' ? 12 : 3)).sprite.canvas, vx, vy);
    }
  }
  // Plot boundary.
  const r = rectToView(rotation, 0, 0, PLOT_W, PLOT_H);
  const corners = [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]].map(([vx, vy]) => viewToScreen(vx!, vy!));
  for (let i = 0; i < 4; i++) {
    const a = corners[i]!;
    const b = corners[(i + 1) % 4]!;
    for (let k = 0; k < PLOT_W * 2; k += 2) {
      const at = (t: number) => ({ x: a.x + (b.x - a.x) * t - GROUND_X, y: a.y + (b.y - a.y) * t - GROUND_Y });
      const p = at(k / (PLOT_W * 2));
      const q = at((k + 1) / (PLOT_W * 2));
      line(ctx, p.x, p.y, q.x, q.y, '#fef9c3');
    }
  }
}
