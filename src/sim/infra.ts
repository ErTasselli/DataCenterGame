// Recomputes power, cooling, network, capacity and customer allocation from the
// current layout. Safe to call at any time; only `thermal: true` moves time on.

import {
  AMBIENT_TEMP, BASE_DISTRIBUTION_KW, BASE_ELECTRICITY_PRICE, BASE_ISP_FEE, BASE_UPLINK_GBPS,
  GEN_MULT, GRID_TIERS, HOURS_PER_MONTH, PASSIVE_COOLING_KW,
} from './data/company';
import { objectDef } from './data/objects';
import { buildIndex, objectTiles, roomAt } from './grid';
import { comfortOf, staffPower } from './staff';
import type { EffectKind, GameState, ObjectDef, PlacedObject, Room } from './types';

export const has = (s: GameState, tech: string) => s.research.done.includes(tech);
export const effect = (s: GameState, kind: EffectKind) => s.effects.find((e) => e.kind === kind);

interface Placed {
  obj: PlacedObject;
  def: ObjectDef;
  room: Room | null;
}

export function computeInfrastructure(s: GameState, opts: { thermal?: boolean } = {}): void {
  const index = buildIndex(s);
  const items: Placed[] = s.objects.map((obj) => ({
    obj,
    def: objectDef(obj.defId),
    room: roomAt(index, obj.x, obj.y),
  }));
  const warnings = new Set<string>();
  const attack = effect(s, 'cyberattack');

  for (const it of items) {
    const prev = it.obj.status;
    it.obj.status = it.obj.broken ? 'broken' : attack?.targets?.includes(it.obj.id) ? 'attacked' : 'online';
    // Thermal protection has hysteresis: stay down until the room is properly cool.
    if (it.obj.status === 'online' && it.def.category === 'compute' && it.room) {
      if (it.room.temp >= 40 || (prev === 'overheated' && it.room.temp > 34)) it.obj.status = 'overheated';
    }
  }
  const working = (it: Placed) => !it.obj.broken && it.obj.status !== 'attacked';

  // ---- bonuses -------------------------------------------------------------
  const itPowerMult = has(s, 'psu') ? 0.9 : 1;
  const coolTech = 1 + 0.04 * staffPower(s, 'cooling');
  const coolingMult = (has(s, 'aisles') ? 1.2 : 1) * coolTech;
  const roomCoolMult = (r: Room | null) =>
    r ? (r.type === 'highdensity' ? 1.15 : r.type === 'hyperscale' ? 1.25 : 1) * (r.material === 'insulated' ? 1.1 : 1) : 1;

  // ---- cooling plant available per room ------------------------------------
  const local = new Map<string, { kw: number; eff: number; liquid: boolean }>();
  let central = 0;
  let centralEff = 0;
  for (const it of items) {
    if (!it.def.cooling || !working(it)) continue;
    let kw = it.def.cooling * coolingMult;
    if (it.def.central) {
      kw *= it.room?.type === 'cooling' ? 1.15 : 1;
      central += kw;
      centralEff += kw / it.def.cop!;
    } else if (it.room) {
      kw *= roomCoolMult(it.room);
      const e = local.get(it.room.id) ?? { kw: 0, eff: 0, liquid: false };
      e.kw += kw;
      e.eff += kw / it.def.cop!;
      e.liquid ||= !!it.def.liquid;
      local.set(it.room.id, e);
    }
  }
  const centralCop = central > 0 ? central / centralEff : 0;
  const roomCop = (r: Room | null) => {
    const l = r ? local.get(r.id) : undefined;
    return l ? l.kw / l.eff : centralCop;
  };

  // ---- power ---------------------------------------------------------------
  const tier = GRID_TIERS[s.gridTier]!;
  const outage = effect(s, 'grid-outage');
  let distribution = BASE_DISTRIBUTION_KW;
  let ups = 0;
  let generator = 0;
  let onsite = 0;
  for (const it of items) {
    if (!working(it)) continue;
    const plantBonus = it.room?.type === 'electrical' ? 1.25 : 1;
    distribution += it.def.pdu ?? 0;
    ups += (it.def.ups ?? 0) * plantBonus;
    generator += (it.def.generator ?? 0) * plantBonus;
    onsite += it.def.produces ?? 0;
  }
  let supply = tier.kw + onsite;
  if (outage) {
    // Batteries bridge the first hour while generators spin up.
    supply = (s.hour - outage.startedAt < 1 ? ups : generator) + onsite;
  }

  // Power devices in priority order until the supply or the PDUs run out.
  const order = { network: 0, furniture: 1, compute: 2, cooling: 3, power: 3 } as const;
  const consumers = items
    .filter((it) => it.def.power > 0 && it.obj.status === 'online')
    .sort((a, b) => order[a.def.category] - order[b.def.category]);
  let itLoad = 0;
  let estimated = 0;
  let distributionShort = false;
  let supplyShort = false;
  for (const it of consumers) {
    const kw = it.def.power * itPowerMult;
    const cop = roomCop(it.room);
    const withCooling = kw * (1 + (cop ? 1 / cop : 0));
    if (itLoad + kw > distribution + 1e-6) {
      it.obj.status = 'unpowered';
      distributionShort = true;
    } else if (estimated + withCooling > supply + 1e-6) {
      it.obj.status = 'unpowered';
      supplyShort = true;
    } else {
      itLoad += kw;
      estimated += withCooling;
    }
  }
  if (distributionShort) warnings.add('Not enough power distribution — add a PDU.');
  if (supplyShort) warnings.add(outage ? 'Grid outage! Backup power is insufficient.' : 'Grid connection is at its limit — upgrade it in Infrastructure.');
  if (outage && !supplyShort) warnings.add('Grid outage: running on backup power.');

  // ---- heat and temperature ------------------------------------------------
  const heat = new Map<string, number>();
  for (const it of items) {
    if (!it.room || it.obj.status !== 'online' || !it.def.power) continue;
    const onRaised = objectTiles(it.obj).some((t) => s.raised[`${t.x},${t.y}`]);
    heat.set(it.room.id, (heat.get(it.room.id) ?? 0) + it.def.power * itPowerMult * (onRaised ? 0.87 : 1));
  }
  const deficits = s.rooms.map((r) => Math.max(0, (heat.get(r.id) ?? 0) - (local.get(r.id)?.kw ?? 0) - PASSIVE_COOLING_KW));
  const totalDeficit = deficits.reduce((a, b) => a + b, 0);
  const ambient = AMBIENT_TEMP + (effect(s, 'heatwave') ? 6 : 0);
  let coolingElectric = 0;
  let coolingCapacity = 0;
  let heatTotal = 0;
  let maxTemp = ambient;
  s.rooms.forEach((r, i) => {
    const h = heat.get(r.id) ?? 0;
    const l = local.get(r.id);
    const share = totalDeficit > 0 ? (central * deficits[i]!) / totalDeficit : 0;
    const chilled = Math.min(share, deficits[i]!);
    const byLocal = Math.min(h, l?.kw ?? 0);
    if (l && byLocal > 0) coolingElectric += byLocal / (l.kw / l.eff);
    if (chilled > 0 && centralCop) coolingElectric += chilled / centralCop;
    const capacity = (l?.kw ?? 0) + PASSIVE_COOLING_KW + share;
    coolingCapacity += (l?.kw ?? 0);
    heatTotal += h;
    if (opts.thermal) {
      const ratio = h / capacity;
      const target = Math.min(60, ambient + (ratio <= 1 ? ratio * 5 : 5 + (ratio - 1) * 28));
      r.temp += (target - r.temp) * 0.25;
    }
    maxTemp = Math.max(maxTemp, r.temp);
    if (h > capacity * 1.001) warnings.add(`Too hot: add cooling to your ${r.type === 'server' ? 'server room' : 'data hall'}.`);
  });
  coolingCapacity += central;

  // Liquid cooled hardware cannot run on air alone.
  for (const it of items) {
    if (it.def.liquid && it.def.category === 'compute' && it.obj.status === 'online') {
      if (!(it.room && local.get(it.room.id)?.liquid) && central === 0) {
        it.obj.status = 'overheated';
        warnings.add(`${it.def.name} needs a Liquid Cooling CDU or a chiller.`);
      }
    }
  }

  // ---- network -------------------------------------------------------------
  let routing = 0;
  let uplink = BASE_UPLINK_GBPS;
  let ports = 0;
  let uplinks = 0;
  let ispFee = BASE_ISP_FEE;
  for (const it of items) {
    ispFee += it.def.ispFee ?? 0;
    if (it.obj.status !== 'online') continue;
    routing += it.def.routing ?? 0;
    ports += it.def.ports ?? 0;
    if (it.def.uplink) {
      uplink += it.def.uplink;
      uplinks++;
    }
  }
  let bandwidth = Math.min(routing, uplink) * (1 + 0.08 * staffPower(s, 'network')) * (has(s, 'sdn') ? 1.3 : 1);
  if (effect(s, 'net-outage')) bandwidth *= uplinks >= 2 ? 1 : uplinks === 1 ? 0.5 : 0;
  let portsUsed = 0;
  for (const it of items) {
    if (!it.def.uses || it.obj.status !== 'online') continue;
    if (portsUsed + it.def.uses > ports) {
      it.obj.status = 'no-network';
      warnings.add('Not enough switch ports — add a switch.');
    } else portsUsed += it.def.uses;
  }
  if (items.some((i) => i.def.category === 'compute') && routing === 0) warnings.add('No router: your servers are offline to the world.');

  // ---- capacity & allocation -----------------------------------------------
  const devops = 1 + 0.02 * staffPower(s, 'devops');
  const free = new Map<string, { cpu: number; gpu: number; colo: number }>();
  const capacity = { cpu: 0, gpu: 0, colo: 0 };
  for (const it of items) {
    if (it.def.category !== 'compute' || it.obj.status !== 'online' || routing === 0) continue;
    const boost = GEN_MULT[it.obj.gen]! * devops * (it.room?.type === 'hyperscale' ? 1.1 : 1);
    const c = {
      cpu: Math.round((it.def.cpu ?? 0) * boost * (has(s, 'virtualization') ? 1.2 : 1)),
      gpu: Math.round((it.def.gpu ?? 0) * boost),
      colo: it.def.colo ?? 0,
    };
    free.set(it.obj.id, c);
    capacity.cpu += c.cpu;
    capacity.gpu += c.gpu;
    capacity.colo += c.colo;
  }

  const demand = s.contracts.reduce((a, c) => a + c.req.bandwidth, 0);
  const bwFactor = demand > 0 ? Math.min(1, bandwidth / demand) : 1;
  if (bwFactor < 1) warnings.add('Out of internet bandwidth — add a Fiber Uplink or a bigger router.');

  const used = { cpu: 0, gpu: 0, colo: 0 };
  for (const contract of s.contracts) {
    const alloc = new Map<string, { objectId: string; cpu: number; gpu: number; colo: number }>();
    let fraction = 1;
    for (const res of ['cpu', 'gpu', 'colo'] as const) {
      let need = contract.req[res];
      if (!need) continue;
      const take = (id: string) => {
        const f = free.get(id);
        if (!f || need <= 0) return;
        const n = Math.min(need, f[res]);
        if (n <= 0) return;
        f[res] -= n;
        need -= n;
        used[res] += n;
        const a = alloc.get(id) ?? { objectId: id, cpu: 0, gpu: 0, colo: 0 };
        a[res] += n;
        alloc.set(id, a);
      };
      // Keep customers on the racks they already use, then fill the gaps.
      for (const a of contract.alloc) if (a[res] > 0) take(a.objectId);
      for (const id of free.keys()) take(id);
      fraction = Math.min(fraction, 1 - need / contract.req[res]);
    }
    contract.alloc = [...alloc.values()];
    contract.serving = Math.max(0, fraction) * bwFactor;
  }

  // ---- security, comfort, money flow ---------------------------------------
  let security = 0;
  for (const it of items) if (it.obj.status === 'online') security += it.def.security ?? 0;
  if (s.rooms.some((r) => r.type === 'security')) security += 12;
  security += 3 * s.rooms.filter((r) => r.material === 'steel').length;
  security += 5 * staffPower(s, 'security');
  if (has(s, 'zerotrust')) security += 25;

  const total = itLoad + coolingElectric;
  s.derived = {
    power: {
      it: itLoad, cooling: coolingElectric, total, grid: tier.kw, gridOnline: !outage,
      distribution, supplied: supply, onsite, ups, generator,
    },
    cooling: { capacity: coolingCapacity, heat: heatTotal, maxTemp },
    network: { bandwidth, demand, ports, portsUsed, uplinks },
    capacity,
    used,
    security: Math.min(100, Math.round(security)),
    comfort: Math.round(comfortOf(s)),
    desks: items.reduce((a, it) => a + (it.def.desks ?? 0), 0),
    revenueHour: s.contracts.reduce((a, c) => a + (c.monthly * c.serving) / HOURS_PER_MONTH, 0),
    expenseHour: 0,
    warnings: [...warnings],
  };
  const costs = hourlyCosts(s, ispFee);
  s.derived.expenseHour =
    costs.electricity + costs.cooling + costs.maintenance + costs.connectivity + costs.salaries + costs.loans;
}

export function electricityPrice(s: GameState): number {
  let price = BASE_ELECTRICITY_PRICE;
  if (effect(s, 'price-spike')) price *= 1.6;
  if (has(s, 'green')) price *= 0.8;
  price *= Math.max(0.85, 1 - 0.02 * staffPower(s, 'electrician'));
  return price;
}

export function ispFeeOf(s: GameState): number {
  return s.objects.reduce((a, o) => a + (objectDef(o.defId).ispFee ?? 0), BASE_ISP_FEE);
}

export function hourlyCosts(s: GameState, ispFee = ispFeeOf(s)) {
  const p = s.derived.power;
  // Diesel is far dearer than grid power.
  const price = electricityPrice(s) * (p.gridOnline ? 1 : 2.5);
  const billed = Math.max(0, p.total - p.onsite);
  const scale = p.total > 0 ? billed / p.total : 0;
  return {
    electricity: p.it * scale * price + GRID_TIERS[s.gridTier]!.fee / HOURS_PER_MONTH,
    cooling: p.cooling * scale * price,
    maintenance: s.objects.reduce((a, o) => a + objectDef(o.defId).upkeep, 0) / HOURS_PER_MONTH,
    connectivity: ispFee / HOURS_PER_MONTH,
    salaries: s.employees.reduce((a, e) => a + e.salary, 0) / HOURS_PER_MONTH,
    loans: s.loans.reduce((a, l) => a + l.monthlyPayment, 0) / HOURS_PER_MONTH,
  };
}
