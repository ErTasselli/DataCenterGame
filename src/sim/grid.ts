import { PLOT_H, PLOT_W, ROOM_BY_ID } from './data/company';
import { objectDef } from './data/objects';
import type { GameState, ObjectDef, PlacedObject, Result, Room, RoomType } from './types';

/** Minimal shape needed for layout queries; also satisfied by visited snapshots. */
export interface Layout {
  rooms: Room[];
  objects: PlacedObject[];
  /** Edge keys that are doorways. */
  doors: string[];
}

export interface Tile {
  x: number;
  y: number;
}

export interface GridIndex {
  room: (Room | null)[];
  object: (PlacedObject | null)[];
  /** Edge keys that are doorways. `v:x:y` = between (x,y) and (x+1,y). */
  doors: Set<string>;
  doorTiles: Set<number>;
}

export const inPlot = (x: number, y: number) => x >= 0 && y >= 0 && x < PLOT_W && y < PLOT_H;
export const tileIndex = (x: number, y: number) => y * PLOT_W + x;

export function footprint(def: ObjectDef, rot: 0 | 1): { w: number; h: number } {
  return rot ? { w: def.h, h: def.w } : { w: def.w, h: def.h };
}

export function objectTiles(o: PlacedObject): Tile[] {
  const { w, h } = footprint(objectDef(o.defId), o.rot);
  const out: Tile[] = [];
  for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) out.push({ x: o.x + dx, y: o.y + dy });
  return out;
}

export function edgeKey(ax: number, ay: number, bx: number, by: number): string {
  return ax !== bx ? `v:${Math.min(ax, bx)}:${ay}` : `h:${ax}:${Math.min(ay, by)}`;
}

export function buildIndex(layout: Layout): GridIndex {
  const room: (Room | null)[] = new Array(PLOT_W * PLOT_H).fill(null);
  const object: (PlacedObject | null)[] = new Array(PLOT_W * PLOT_H).fill(null);
  for (const r of layout.rooms) {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) room[tileIndex(x, y)] = r;
  }
  for (const o of layout.objects) {
    for (const t of objectTiles(o)) if (inPlot(t.x, t.y)) object[tileIndex(t.x, t.y)] = o;
  }
  const doors = new Set(layout.doors);
  const doorTiles = new Set<number>();
  for (const key of doors) {
    const [ax, ay, bx, by] = edgeTiles(key);
    if (inPlot(ax, ay)) doorTiles.add(tileIndex(ax, ay));
    if (inPlot(bx, by)) doorTiles.add(tileIndex(bx, by));
  }
  return { room, object, doors, doorTiles };
}

/** The two tiles either side of an edge key. */
export function edgeTiles(key: string): [number, number, number, number] {
  const [axis, x, y] = key.split(':');
  const ax = Number(x);
  const ay = Number(y);
  return axis === 'v' ? [ax, ay, ax + 1, ay] : [ax, ay, ax, ay + 1];
}

type Edge = [number, number, number, number];

/**
 * Recompute doorways after the rooms change: keeps existing doors that still
 * make sense and adds one per shared wall (plus a building entrance), choosing
 * the free spot nearest the middle. Returns null when a wall has no free spot.
 */
export function planDoors(layout: Layout): string[] | null {
  const index = buildIndex({ ...layout, doors: [] });
  const existing = new Set(layout.doors);
  const free = ([ax, ay, bx, by]: Edge) => !objectAt(index, ax, ay) && !objectAt(index, bx, by);
  const choose = (edges: Edge[]): string | null => {
    const kept = edges.find((e) => existing.has(edgeKey(...e)) && free(e));
    if (kept) return edgeKey(...kept);
    const mid = Math.floor(edges.length / 2);
    const best = edges
      .map((e, i) => ({ e, d: Math.abs(i - mid) }))
      .filter(({ e }) => free(e))
      .sort((a, b) => a.d - b.d)[0];
    return best ? edgeKey(...best.e) : null;
  };

  const doors: string[] = [];
  // Union-find of rooms that can reach each other through doorways.
  const group = layout.rooms.map((_, i) => i);
  const find = (i: number): number => (group[i] === i ? i : (group[i] = find(group[i]!)));
  for (let i = 0; i < layout.rooms.length; i++) {
    for (let j = i + 1; j < layout.rooms.length; j++) {
      const shared = sharedEdges(layout.rooms[i]!, layout.rooms[j]!);
      const door = shared.length ? choose(shared) : null;
      if (door) {
        doors.push(door);
        group[find(j)] = find(i);
      }
    }
  }

  // Every group of connected rooms needs a way in from outside, preferably at
  // the front. A wall too crowded for an inner door just gets its own entrance.
  const sides: [number, number][] = [[0, 1], [1, 0], [-1, 0], [0, -1]];
  const entered = new Set<number>();
  for (const [dx, dy] of sides) {
    for (let i = 0; i < layout.rooms.length; i++) {
      if (entered.has(find(i))) continue;
      const r = layout.rooms[i]!;
      const open: Edge[] = [];
      for (let y = r.y; y < r.y + r.h; y++) {
        for (let x = r.x; x < r.x + r.w; x++) {
          if (inPlot(x + dx, y + dy) && !index.room[tileIndex(x + dx, y + dy)]) open.push([x, y, x + dx, y + dy]);
        }
      }
      const door = open.length ? choose(open) : null;
      if (door) {
        doors.push(door);
        entered.add(find(i));
      }
    }
  }
  return layout.rooms.every((_, i) => entered.has(find(i))) ? doors : null;
}

/** Tile pairs along the wall shared by two rooms. */
export function sharedEdges(a: Room, b: Room): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  const ys = Math.max(a.y, b.y);
  const ye = Math.min(a.y + a.h, b.y + b.h);
  const xs = Math.max(a.x, b.x);
  const xe = Math.min(a.x + a.w, b.x + b.w);
  if (a.x + a.w === b.x || b.x + b.w === a.x) {
    const ax = a.x + a.w === b.x ? a.x + a.w - 1 : a.x;
    const bx = a.x + a.w === b.x ? b.x : a.x - 1;
    for (let y = ys; y < ye; y++) out.push([ax, y, bx, y]);
  }
  if (a.y + a.h === b.y || b.y + b.h === a.y) {
    const ay = a.y + a.h === b.y ? a.y + a.h - 1 : a.y;
    const by = a.y + a.h === b.y ? b.y : a.y - 1;
    for (let x = xs; x < xe; x++) out.push([x, ay, x, by]);
  }
  return out;
}

export const roomAt = (index: GridIndex, x: number, y: number) => (inPlot(x, y) ? index.room[tileIndex(x, y)]! : null);
export const objectAt = (index: GridIndex, x: number, y: number) => (inPlot(x, y) ? index.object[tileIndex(x, y)]! : null);

export function hasWall(index: GridIndex, ax: number, ay: number, bx: number, by: number): boolean {
  if (roomAt(index, ax, ay) === roomAt(index, bx, by)) return false;
  return !index.doors.has(edgeKey(ax, ay, bx, by));
}

export function walkable(index: GridIndex, x: number, y: number): boolean {
  return inPlot(x, y) && !index.object[tileIndex(x, y)];
}

export function canStep(index: GridIndex, ax: number, ay: number, bx: number, by: number): boolean {
  return walkable(index, bx, by) && !hasWall(index, ax, ay, bx, by);
}

/** A* over tiles. Returns the path excluding the start tile, or null. */
export function findPath(index: GridIndex, from: Tile, goal: (t: Tile) => boolean, hint: Tile): Tile[] | null {
  if (goal(from)) return [];
  const h = (x: number, y: number) => Math.abs(x - hint.x) + Math.abs(y - hint.y);
  const start = tileIndex(from.x, from.y);
  const cost = new Map<number, number>([[start, 0]]);
  const prev = new Map<number, number>();
  const open: { i: number; f: number }[] = [{ i: start, f: h(from.x, from.y) }];
  while (open.length) {
    let best = 0;
    for (let k = 1; k < open.length; k++) if (open[k]!.f < open[best]!.f) best = k;
    const { i } = open.splice(best, 1)[0]!;
    const x = i % PLOT_W;
    const y = Math.floor(i / PLOT_W);
    if (goal({ x, y })) {
      const path: Tile[] = [];
      for (let c = i; c !== start; c = prev.get(c)!) path.unshift({ x: c % PLOT_W, y: Math.floor(c / PLOT_W) });
      return path;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (!canStep(index, x, y, nx, ny)) continue;
      const n = tileIndex(nx, ny);
      const c = cost.get(i)! + 1;
      if (c < (cost.get(n) ?? Infinity)) {
        cost.set(n, c);
        prev.set(n, i);
        open.push({ i: n, f: c + h(nx, ny) });
      }
    }
  }
  return null;
}

const fail = (error: string): Result => ({ ok: false, error });

/**
 * Geometry and room rules for putting `def` at (x, y). Money and unlocks are
 * checked separately. `ignoreId` is the object being moved.
 */
export function checkPlacement(
  index: GridIndex,
  def: ObjectDef,
  x: number,
  y: number,
  rot: 0 | 1,
  ignoreId?: string,
): Result {
  const { w, h } = footprint(def, rot);
  let room: Room | null | undefined;
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const tx = x + dx;
      const ty = y + dy;
      if (!inPlot(tx, ty)) return fail('Outside your land');
      const here = index.room[tileIndex(tx, ty)]!;
      if (room === undefined) room = here;
      else if (room !== here) return fail('Cannot straddle a wall');
      const other = index.object[tileIndex(tx, ty)];
      if (other && other.id !== ignoreId) return fail('Space is occupied');
      if (index.doorTiles.has(tileIndex(tx, ty))) return fail('Keep doorways clear');
    }
  }
  if (room) {
    if (def.outdoorOnly) return fail('Must be placed outdoors');
    if (def.rooms && !def.rooms.includes(room.type)) return fail(`Belongs in: ${roomList(def.rooms)}`);
  } else if (!def.outdoor) {
    return fail(def.rooms ? `Belongs in: ${roomList(def.rooms)}` : 'Must be placed inside a room');
  }
  return { ok: true };
}

export function roomList(types: RoomType[]): string {
  return types.map((t) => ROOM_BY_ID[t].name).join(', ');
}

const overlaps = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Geometry rules for a new or resized room rectangle. */
export function checkRoomRect(
  state: GameState,
  type: RoomType,
  rect: { x: number; y: number; w: number; h: number },
  ignoreId?: string,
): Result {
  const def = ROOM_BY_ID[type];
  if (rect.w < def.minSize || rect.h < def.minSize) return fail(`${def.name} must be at least ${def.minSize}×${def.minSize}`);
  if (rect.x < 1 || rect.y < 1 || rect.x + rect.w > PLOT_W - 1 || rect.y + rect.h > PLOT_H - 1) {
    return fail('Leave a one-tile margin around your land');
  }
  const others = state.rooms.filter((r) => r.id !== ignoreId);
  if (others.some((r) => overlaps(r, rect))) return fail('Overlaps another room');
  const candidate: Room = { id: ignoreId ?? 'new', type, material: 'drywall', temp: 0, ...rect };
  if (others.length && !others.some((r) => sharedEdges(candidate, r).length >= 1)) {
    return fail('Must share a wall with your building');
  }
  // Outdoor equipment cannot be built over.
  const covered = (t: Tile, r: { x: number; y: number; w: number; h: number }) =>
    t.x >= r.x && t.x < r.x + r.w && t.y >= r.y && t.y < r.y + r.h;
  const buried = state.objects.some((o) =>
    objectTiles(o).some((t) => covered(t, rect) && !state.rooms.some((r) => covered(t, r))),
  );
  if (buried) return fail('Move the outdoor equipment first');
  return { ok: true };
}

/** True when every room can reach every other through shared walls. */
export function isContiguous(rooms: Room[]): boolean {
  if (rooms.length < 2) return true;
  const seen = new Set([rooms[0]!.id]);
  const queue = [rooms[0]!];
  while (queue.length) {
    const a = queue.pop()!;
    for (const b of rooms) {
      if (!seen.has(b.id) && sharedEdges(a, b).length) {
        seen.add(b.id);
        queue.push(b);
      }
    }
  }
  return seen.size === rooms.length;
}
