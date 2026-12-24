// A scripted player, used to prove the economy is winnable and to tune it.
import * as A from '../src/sim/actions';
import { contractLimit, offerBlocker } from '../src/sim/contracts';
import { GRID_TIERS, PASSIVE_COOLING_KW, ROOMS, TECH } from '../src/sim/data/company';
import { OBJECT_BY_ID, objectDef } from '../src/sim/data/objects';
import { buildIndex, checkPlacement, checkRoomRect, roomAt } from '../src/sim/grid';
import { tick } from '../src/sim/engine';
import type { ContractOffer, GameState, Room, RoomType } from '../src/sim/types';

/** First legal spot for an object, optionally restricted to one room. */
export function findSpot(s: GameState, defId: string, room?: Room): { x: number; y: number } | null {
  const def = OBJECT_BY_ID[defId]!;
  const index = buildIndex(s);
  const rooms = room ? [room] : s.rooms.filter((r) => !def.rooms || def.rooms.includes(r.type));
  for (const r of rooms) {
    for (let y = r.y; y < r.y + r.h; y++) {
      for (let x = r.x; x < r.x + r.w; x++) {
        if (checkPlacement(index, def, x, y, 0).ok) return { x, y };
      }
    }
  }
  return null;
}

export function put(s: GameState, defId: string, room?: Room): boolean {
  const spot = findSpot(s, defId, room);
  return spot ? A.place(s, defId, spot.x, spot.y, 0).ok : false;
}

/** Build a room of `type` anywhere it fits next to the building. */
export function addRoom(s: GameState, type: RoomType, w: number, h: number): boolean {
  const spots: { x: number; y: number }[] = [];
  for (let y = 1; y < 39 - h; y++) for (let x = 1; x < 39 - w; x++) spots.push({ x, y });
  spots.sort((a, b) => Math.hypot(a.x - 14, a.y - 14) - Math.hypot(b.x - 14, b.y - 14));
  for (const p of spots) {
    const rect = { x: p.x, y: p.y, w, h };
    if (!checkRoomRect(s, type, rect).ok) continue;
    if (A.buildRoom(s, type, rect).ok) return true;
  }
  return false;
}

/** Land is finite: late on, clear out an old low-density room. */
function recycle(s: GameState): boolean {
  if (s.level < 6 || s.money < 5_000_000) return false;
  const old = s.rooms.filter((r) => r.type === 'server');
  for (const room of old) {
    const index = buildIndex(s);
    for (const o of [...s.objects]) if (roomAt(index, o.x, o.y)?.id === room.id) A.sell(s, o.id);
    if (A.demolishRoom(s, room.id).ok) return true;
  }
  return false;
}

/** Keep a cash buffer so growth never starves payroll. */
const reserve = (s: GameState) => Math.max(300, s.derived.expenseHour * 100);
const afford = (s: GameState, cost: number) => s.money - cost >= reserve(s);
const buy = (s: GameState, defId: string, room?: Room) =>
  afford(s, OBJECT_BY_ID[defId]!.cost) && !A.lockReason(s, OBJECT_BY_ID[defId]!) && put(s, defId, room);
const unlocked = (s: GameState, id: string) => !A.lockReason(s, OBJECT_BY_ID[id]!);

function ensureGrid(s: GameState, extraKw: number): boolean {
  if (s.derived.power.total + extraKw <= GRID_TIERS[s.gridTier]!.kw) return true;
  const next = GRID_TIERS[s.gridTier + 1];
  if (next && afford(s, next.cost)) A.upgradeGrid(s);
  return s.derived.power.total + extraKw <= GRID_TIERS[s.gridTier]!.kw;
}

function coolingIn(s: GameState, room: Room): number {
  const index = buildIndex(s);
  return s.objects.reduce((a, o) => {
    const d = objectDef(o.defId);
    return a + (d.cooling && !d.central && roomAt(index, o.x, o.y) === room ? d.cooling : 0);
  }, PASSIVE_COOLING_KW);
}

function heatIn(s: GameState, room: Room): number {
  const index = buildIndex(s);
  return s.objects.reduce((a, o) => {
    const d = objectDef(o.defId);
    return a + (roomAt(index, o.x, o.y) === room ? d.power : 0);
  }, 0);
}

/** Add one compute rack, with whatever support it needs. */
export function addCompute(s: GameState, defId: string): boolean {
  const def = OBJECT_BY_ID[defId]!;
  if (!unlocked(s, defId) || !afford(s, def.cost)) return false;
  const kw = def.power;
  let room = s.rooms.find((r) => def.rooms!.includes(r.type) && findSpot(s, defId, r));
  if (!room) {
    const type: RoomType = def.rooms!.includes('server') ? 'server' : def.rooms!.includes('highdensity') && s.level < 7 ? 'highdensity' : 'hyperscale';
    const size = type === 'hyperscale' ? 10 : type === 'highdensity' ? 7 : 7;
    const rd = ROOMS.find((r) => r.id === type)!;
    if (A.lockReason(s, rd) || !afford(s, rd.tileCost * size * size)) return false;
    if (!addRoom(s, type, size, size) && !(recycle(s) && addRoom(s, type, size, size))) return false;
    room = s.rooms[s.rooms.length - 1]!;
  }
  if (!ensureGrid(s, kw * 1.35)) return false;
  // Power distribution.
  if (s.derived.power.it + kw > s.derived.power.distribution) {
    const pdu = unlocked(s, 'pwr_busway') && kw > 20 ? 'pwr_busway' : unlocked(s, 'pwr_pdu_hd') && s.level >= 3 ? 'pwr_pdu_hd' : 'pwr_pdu';
    if (!buy(s, pdu)) return false;
    if (s.derived.power.it + kw > s.derived.power.distribution) return false;
  }
  // Ports.
  if (s.derived.network.portsUsed + def.uses! > s.derived.network.ports) {
    const sw = unlocked(s, 'net_spine') ? 'net_spine' : unlocked(s, 'net_cabinet') ? 'net_cabinet' : 'net_switch';
    if (!buy(s, sw)) return false;
  }
  // Cooling.
  for (let guard = 0; guard < 8 && heatIn(s, room) + kw > coolingIn(s, room); guard++) {
    const need = heatIn(s, room) + kw - coolingIn(s, room);
    const cooler = def.liquid ? 'cool_liquid' : need > 0 && unlocked(s, 'cool_crac') ? 'cool_crac' : 'cool_ac';
    if (!buy(s, cooler, room)) return false;
  }
  if (def.liquid && !s.objects.some((o) => o.defId === 'cool_liquid' && roomAt(buildIndex(s), o.x, o.y) === room)) {
    if (!buy(s, 'cool_liquid', room)) return false;
  }
  return buy(s, defId, room);
}

function addBandwidth(s: GameState): boolean {
  const index = s.objects;
  const routing = index.reduce((a, o) => a + (objectDef(o.defId).routing ?? 0), 0);
  const uplink = index.reduce((a, o) => a + (objectDef(o.defId).uplink ?? 0), 1);
  if (routing <= uplink) return buy(s, unlocked(s, 'net_router_core') && s.level >= 5 ? 'net_router_core' : 'net_router');
  return buy(s, unlocked(s, 'net_darkfiber') && s.level >= 5 ? 'net_darkfiber' : 'net_fiber');
}

const COMPUTE_FOR: Record<string, string[]> = {
  cpu: ['pod_hyper', 'rack_dense', 'rack_pro', 'rack_basic'],
  gpu: ['pod_ai', 'rack_nvidia', 'rack_gpu'],
  colo: ['rack_colo'],
};

function provision(s: GameState, offer: ContractOffer): void {
  const why = offerBlocker(s, offer);
  if (!why || why.includes('Account limit')) return;
  if (why.includes('bandwidth')) addBandwidth(s);
  else if (why.includes('security')) {
    const cameras = s.objects.filter((o) => o.defId === 'camera').length;
    for (const id of ['net_firewall_ng', 'net_firewall', 'biometric', 'camera']) {
      const owned = s.objects.filter((o) => o.defId === id).length;
      if (owned < (id === 'camera' ? 6 - cameras + owned : 2) && buy(s, id)) return;
    }
  } else if (why.includes('Cloud Engineer')) {
    const c = s.candidates.find((x) => x.role === 'cloud');
    if (c) A.hire(s, c.id);
  } else {
    const res = why.includes('GPU') ? 'gpu' : why.includes('colo') ? 'colo' : 'cpu';
    for (const id of COMPUTE_FOR[res]!) if (unlocked(s, id) && addCompute(s, id)) return;
  }
}

export function botTurn(s: GameState): void {
  if (!s.objects.length) {
    put(s, 'net_router');
    put(s, 'net_switch');
    put(s, 'rack_basic');
  }
  for (const o of s.objects) if (o.broken && !s.employees.some((e) => e.role === 'sysadmin')) A.repair(s, o.id, 'contractor');

  if (!s.objects.some((o) => objectDef(o.defId).routing)) put(s, 'net_router');

  const smallest = () => [...s.contracts].sort((a, b) => a.monthly - b.monthly)[0];
  const full = () => s.contracts.length >= contractLimit(s);
  const byValue = [...s.offers].sort((a, b) => b.monthly - a.monthly);
  for (const offer of byValue) {
    // Trade a tiny customer for a much better one once the books are full.
    const out = smallest();
    if (full() && out && offer.monthly > out.monthly * 1.6) {
      // Only drop them if the newcomer would actually fit.
      const keep = s.contracts;
      s.contracts = keep.filter((c) => c !== out);
      const fits = !offerBlocker(s, offer);
      s.contracts = keep;
      if (fits) A.cancelContract(s, out.id);
    }
    if (!offerBlocker(s, offer)) A.accept(s, offer.id);
  }

  // Provision for the best leads.
  const floor = full() ? smallest()!.monthly * 1.6 : 0;
  const wanted = [...s.offers].filter((o) => o.monthly > floor).sort((a, b) => b.monthly - a.monthly).slice(0, 3);
  for (const offer of wanted) provision(s, offer);

  if (!s.research.active) {
    const next = TECH.find((t) => !s.research.done.includes(t.id) && t.level <= s.level && (t.requires ?? []).every((r) => s.research.done.includes(r)) && afford(s, t.cost * 1.3));
    if (next) A.startResearch(s, next.id);
  }
  // Ride out grid failures.
  if (s.level >= 2) {
    const p = s.derived.power;
    if (p.ups < p.it * 1.3 && s.money > p.it * 400) buy(s, unlocked(s, 'pwr_ups_lg') && p.it > 80 ? 'pwr_ups_lg' : 'pwr_ups');
    if (p.generator < p.total * 1.1 && s.money > p.total * 500) buy(s, unlocked(s, 'pwr_gen_lg') && p.total > 300 ? 'pwr_gen_lg' : 'pwr_gen');
  }
  const wantStaff = [['sysadmin', 2], ['network', 2], ['security', 3], ['devops', 3], ['cloud', 4], ['manager', 3], ['cooling', 4], ['electrician', 4]] as const;
  for (const [role, level] of wantStaff) {
    if (s.level >= level && !s.employees.some((e) => e.role === role)) {
      const c = s.candidates.find((x) => x.role === role);
      if (c && afford(s, c.salary * 3)) A.hire(s, c.id);
    }
  }
  if (s.level >= 2 && s.employees.length && s.objects.filter((o) => o.defId === 'desk').length < s.employees.length) buy(s, 'desk');
}

export function playBot(s: GameState, hours: number, onLevel?: (level: number, hour: number) => void): GameState {
  let level = s.level;
  for (let h = 0; h < hours; h++) {
    if (h % 6 === 0) botTurn(s);
    tick(s);
    if (s.level > level) {
      level = s.level;
      onLevel?.(level, s.hour);
      if (level >= 8) break;
    }
  }
  return s;
}
