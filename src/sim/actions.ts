// Player commands. Each validates, mutates and recomputes, returning a `Result`
// whose error is shown to the player.

import { acceptOffer, counterOffer, terminationFee } from './contracts';
import {
  GRID_TIERS, MATERIALS, RAISED_FLOOR_COST, ROOM_BY_ID, TECH_BY_ID,
} from './data/company';
import { objectDef } from './data/objects';
import { buildIndex, checkPlacement, checkRoomRect, inPlot, isContiguous, objectTiles, planDoors } from './grid';
import { computeInfrastructure, has } from './infra';
import { note } from './notes';
import { missionProgress, updateProgression } from './progression';
import type { GameState, MaterialId, ObjectDef, PlacedObject, Result, Room, RoomType } from './types';

const OK: Result = { ok: true };
const fail = (error: string): Result => ({ ok: false, error });
export const euro = (n: number) => `€${Math.round(n).toLocaleString('en-US')}`;

function pay(s: GameState, cost: number): boolean {
  if (cost > 0 && s.money < cost) return false;
  s.money -= cost;
  s.ledger.capex += cost;
  return true;
}

function done(s: GameState): Result {
  computeInfrastructure(s);
  updateProgression(s);
  return OK;
}

/** Why the player cannot buy this yet, or null. */
export function lockReason(s: GameState, def: { level: number; research?: string }): string | null {
  if (def.level > s.level) return `Requires company level ${def.level}`;
  if (def.research && !has(s, def.research)) return `Research “${TECH_BY_ID[def.research]!.name}” first`;
  return null;
}

export const currentGen = (s: GameState) => (has(s, 'gen3') ? 3 : has(s, 'gen2') ? 2 : 1);

export function canPlace(s: GameState, def: ObjectDef, x: number, y: number, rot: 0 | 1): Result {
  const locked = lockReason(s, def);
  if (locked) return fail(locked);
  if (s.money < def.cost) return fail('Not enough money');
  return checkPlacement(buildIndex(s), def, x, y, rot);
}

export function place(s: GameState, defId: string, x: number, y: number, rot: 0 | 1): Result {
  const def = objectDef(defId);
  const check = canPlace(s, def, x, y, rot);
  if (!check.ok) return check;
  pay(s, def.cost);
  s.objects.push({
    id: `b${s.nextId++}`, defId, x, y, rot,
    gen: def.category === 'compute' ? currentGen(s) : 1,
    broken: false, repair: 0, status: 'online',
  });
  s.stats.objectsBuilt++;
  return done(s);
}

export function move(s: GameState, id: string, x: number, y: number, rot: 0 | 1): Result {
  const obj = s.objects.find((o) => o.id === id);
  if (!obj) return fail('Object not found');
  const check = checkPlacement(buildIndex(s), objectDef(obj.defId), x, y, rot, id);
  if (!check.ok) return check;
  obj.x = x;
  obj.y = y;
  obj.rot = rot;
  return done(s);
}

export const sellValue = (o: PlacedObject) => Math.round(objectDef(o.defId).cost * (o.broken ? 0.2 : 0.6));

export function sell(s: GameState, id: string): Result {
  const obj = s.objects.find((o) => o.id === id);
  if (!obj) return fail('Object not found');
  s.money += sellValue(obj);
  s.ledger.capex -= sellValue(obj);
  s.objects = s.objects.filter((o) => o !== obj);
  return done(s);
}

export const upgradeCost = (s: GameState, o: PlacedObject) =>
  Math.round(objectDef(o.defId).cost * 0.3 * Math.max(0, currentGen(s) - o.gen));

export function upgrade(s: GameState, id: string): Result {
  const obj = s.objects.find((o) => o.id === id);
  if (!obj || objectDef(obj.defId).category !== 'compute') return fail('Nothing to upgrade');
  if (currentGen(s) <= obj.gen) return fail('Already the newest generation');
  if (!pay(s, upgradeCost(s, obj))) return fail('Not enough money');
  obj.gen = currentGen(s);
  return done(s);
}

export function repairCost(s: GameState, o: PlacedObject, how: 'self' | 'contractor'): number {
  const index = buildIndex(s);
  let spares = 0;
  for (const shelf of s.objects) {
    if (shelf.defId === 'shelf') spares += index.room[shelf.y * 40 + shelf.x]?.type === 'storage' ? 2 : 1;
  }
  const discount = 1 - Math.min(0.5, spares * 0.12);
  return Math.round(objectDef(o.defId).cost * (how === 'self' ? 0.05 : 0.15) * discount);
}

export function repair(s: GameState, id: string, how: 'self' | 'contractor'): Result {
  const obj = s.objects.find((o) => o.id === id);
  if (!obj?.broken) return fail('Nothing to repair');
  const cost = repairCost(s, obj, how);
  if (s.money < cost) return fail('Not enough money for parts');
  s.money -= cost;
  s.ledger.maintenance += cost;
  obj.broken = false;
  obj.repair = 0;
  s.stats.repairs++;
  return done(s);
}

// ---------------------------------------------------------------- rooms

type Rect = { x: number; y: number; w: number; h: number };

export function roomCost(type: RoomType, rect: Rect): number {
  return ROOM_BY_ID[type].tileCost * rect.w * rect.h;
}

export function canBuildRoom(s: GameState, type: RoomType, rect: Rect): Result {
  const def = ROOM_BY_ID[type];
  const locked = lockReason(s, def);
  if (locked) return fail(locked);
  const check = checkRoomRect(s, type, rect);
  if (!check.ok) return check;
  if (s.money < roomCost(type, rect)) return fail(`Not enough money (${euro(roomCost(type, rect))})`);
  return OK;
}

const NO_DOOR = 'No room for a doorway — clear a spot along the shared wall';

/** Re-plan doorways for the current rooms; false (and unchanged) if impossible. */
function refreshDoors(s: GameState): boolean {
  const doors = planDoors(s);
  if (doors) s.doors = doors;
  return !!doors;
}

export function buildRoom(s: GameState, type: RoomType, rect: Rect): Result {
  const check = canBuildRoom(s, type, rect);
  if (!check.ok) return check;
  const room: Room = { id: `r${s.nextId++}`, type, ...rect, material: 'drywall', temp: 21 };
  s.rooms.push(room);
  if (!refreshDoors(s)) {
    s.rooms.pop();
    return fail(NO_DOOR);
  }
  pay(s, roomCost(type, rect));
  s.stats.roomsBuilt++;
  return done(s);
}

export type Side = 'north' | 'south' | 'east' | 'west';

export function expandedRect(r: Room, side: Side): Rect {
  return {
    x: side === 'west' ? r.x - 1 : r.x,
    y: side === 'north' ? r.y - 1 : r.y,
    w: side === 'east' || side === 'west' ? r.w + 1 : r.w,
    h: side === 'north' || side === 'south' ? r.h + 1 : r.h,
  };
}

export const expandCost = (r: Room, side: Side) =>
  ROOM_BY_ID[r.type].tileCost * (side === 'north' || side === 'south' ? r.w : r.h);

export function expandRoom(s: GameState, id: string, side: Side): Result {
  const room = s.rooms.find((r) => r.id === id);
  if (!room) return fail('Room not found');
  const rect = expandedRect(room, side);
  const check = checkRoomRect(s, room.type, rect, id);
  if (!check.ok) return check;
  const cost = expandCost(room, side);
  if (s.money < cost) return fail(`Not enough money (${euro(cost)})`);
  const before = { x: room.x, y: room.y, w: room.w, h: room.h };
  Object.assign(room, rect);
  if (!refreshDoors(s)) {
    Object.assign(room, before);
    return fail(NO_DOOR);
  }
  pay(s, cost);
  return done(s);
}

export function demolishRoom(s: GameState, id: string): Result {
  const room = s.rooms.find((r) => r.id === id);
  if (!room) return fail('Room not found');
  if (s.rooms.length === 1) return fail('You cannot demolish your only room');
  const inside = s.objects.some((o) => objectTiles(o).some((t) => t.x >= room.x && t.x < room.x + room.w && t.y >= room.y && t.y < room.y + room.h));
  if (inside) return fail('Sell or move everything inside first');
  const rest = s.rooms.filter((r) => r !== room);
  if (!isContiguous(rest)) return fail('That would split your building in two');
  const all = s.rooms;
  s.rooms = rest;
  if (!refreshDoors(s)) {
    s.rooms = all;
    return fail(NO_DOOR);
  }
  for (let y = room.y; y < room.y + room.h; y++) for (let x = room.x; x < room.x + room.w; x++) delete s.raised[`${x},${y}`];
  const refund = Math.round(roomCost(room.type, room) * 0.4);
  s.money += refund;
  s.ledger.capex -= refund;
  return done(s);
}

export function materialCost(r: Room, material: MaterialId): number {
  return MATERIALS.find((m) => m.id === material)!.tileCost * r.w * r.h;
}

export function setMaterial(s: GameState, id: string, material: MaterialId): Result {
  const room = s.rooms.find((r) => r.id === id);
  if (!room) return fail('Room not found');
  if (room.material === material) return OK;
  const def = MATERIALS.find((m) => m.id === material)!;
  if (def.level > s.level) return fail(`Requires company level ${def.level}`);
  if (!pay(s, materialCost(room, material))) return fail('Not enough money');
  room.material = material;
  return done(s);
}

export function toggleRaisedFloor(s: GameState, x: number, y: number, on: boolean): Result {
  const key = `${x},${y}`;
  if (!inPlot(x, y) || !s.rooms.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)) {
    return fail('Raised floors go inside rooms');
  }
  if (on === !!s.raised[key]) return OK;
  if (on) {
    if (!pay(s, RAISED_FLOOR_COST)) return fail('Not enough money');
    s.raised[key] = true;
  } else {
    delete s.raised[key];
    s.money += RAISED_FLOOR_COST / 2;
    s.ledger.capex -= RAISED_FLOOR_COST / 2;
  }
  return done(s);
}

export function upgradeGrid(s: GameState): Result {
  const next = GRID_TIERS[s.gridTier + 1];
  if (!next) return fail('Already at maximum capacity');
  if (!pay(s, next.cost)) return fail('Not enough money');
  s.gridTier++;
  return done(s);
}

// ---------------------------------------------------------------- customers & staff

export function accept(s: GameState, offerId: string): Result {
  const r = acceptOffer(s, offerId);
  return r.ok ? done(s) : r;
}

export const counter = (s: GameState, offerId: string): Result => counterOffer(s, offerId);

export function decline(s: GameState, offerId: string): Result {
  s.offers = s.offers.filter((o) => o.id !== offerId);
  return OK;
}

export function cancelContract(s: GameState, id: string): Result {
  const c = s.contracts.find((x) => x.id === id);
  if (!c) return fail('Contract not found');
  const fee = terminationFee(c);
  s.money -= fee;
  s.ledger.penalties += fee;
  s.reputation = Math.max(0, s.reputation - 1);
  s.contracts = s.contracts.filter((x) => x !== c);
  return done(s);
}

export const signingFee = (salary: number) => Math.round(salary * 0.5);
export const staffLimit = (s: GameState) => [2, 4, 7, 12, 20, 30, 45, 60][s.level - 1]!;

export function hire(s: GameState, candidateId: string): Result {
  const c = s.candidates.find((x) => x.id === candidateId);
  if (!c) return fail('This candidate took another job');
  if (s.employees.length >= staffLimit(s)) return fail(`Level ${s.level} companies can employ ${staffLimit(s)} people`);
  if (s.money < signingFee(c.salary)) return fail('Not enough money for the signing fee');
  s.money -= signingFee(c.salary);
  s.ledger.salaries += signingFee(c.salary);
  s.candidates = s.candidates.filter((x) => x !== c);
  s.employees.push(c);
  s.stats.hired++;
  note(s, 'good', 'New colleague', `${c.name} joined the team.`);
  return done(s);
}

export function fire(s: GameState, id: string): Result {
  const e = s.employees.find((x) => x.id === id);
  if (!e) return fail('Employee not found');
  s.money -= signingFee(e.salary);
  s.ledger.salaries += signingFee(e.salary);
  s.employees = s.employees.filter((x) => x !== e);
  return done(s);
}

// ---------------------------------------------------------------- research & finance

export function startResearch(s: GameState, id: string): Result {
  const tech = TECH_BY_ID[id];
  if (!tech) return fail('Unknown technology');
  if (has(s, id)) return fail('Already researched');
  if (s.research.active) return fail('Your lab is busy — one project at a time');
  if (tech.level > s.level) return fail(`Requires company level ${tech.level}`);
  const missing = tech.requires?.find((r) => !has(s, r));
  if (missing) return fail(`Requires ${TECH_BY_ID[missing]!.name}`);
  if (s.money < tech.cost) return fail('Not enough money');
  s.money -= tech.cost;
  s.ledger.other += tech.cost;
  s.research.active = { id, progress: 0 };
  return done(s);
}

export const loanOptions = (s: GameState) => [5000, 20000].map((n) => n * [1, 2, 6, 20, 60, 200, 600, 1800][s.level - 1]!);
export const loanTotal = (amount: number) => Math.round(amount * 1.1);

export function takeLoan(s: GameState, amount: number): Result {
  if (s.loans.length >= 2) return fail('The bank allows two loans at a time');
  if (!loanOptions(s).includes(amount)) return fail('The bank does not offer that amount');
  s.money += amount;
  s.loans.push({ id: `l${s.nextId++}`, principal: amount, remaining: loanTotal(amount), monthlyPayment: Math.ceil(loanTotal(amount) / 12) });
  note(s, 'info', 'Loan approved', `${euro(amount)} received, repaid over 12 months.`);
  return done(s);
}

export function repayLoan(s: GameState, id: string): Result {
  const loan = s.loans.find((l) => l.id === id);
  if (!loan) return fail('Loan not found');
  if (s.money < loan.remaining) return fail('Not enough money');
  s.money -= loan.remaining;
  s.ledger.loans += loan.remaining;
  s.loans = s.loans.filter((l) => l !== loan);
  return done(s);
}

export function claimMission(s: GameState, id: string): Result {
  const m = [...s.daily.list, ...s.weekly.list].find((x) => x.id === id);
  if (!m || m.claimed) return fail('Nothing to claim');
  if (missionProgress(s, m) < m.target) return fail('Not finished yet');
  m.claimed = true;
  s.money += m.reward;
  return done(s);
}
