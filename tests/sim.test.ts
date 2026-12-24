import { describe, expect, it } from 'vitest';
import * as A from '../src/sim/actions';
import { mrr } from '../src/sim/contracts';
import { START_MONEY } from '../src/sim/data/company';
import { objectDef } from '../src/sim/data/objects';
import { tick } from '../src/sim/engine';
import { EVENTS, triggerEvent } from '../src/sim/events';
import { planDoors } from '../src/sim/grid';
import { computeInfrastructure } from '../src/sim/infra';
import { loadGame, newGame } from '../src/sim/state';
import type { GameState } from '../src/sim/types';
import { findSpot, playBot, put } from './bot';

const fresh = (money?: number): GameState => {
  const s = newGame('Test Co', 7);
  if (money !== undefined) s.money = money;
  return s;
};
const run = (s: GameState, hours: number) => {
  for (let i = 0; i < hours; i++) tick(s);
};
const racks = (s: GameState) => s.objects.filter((o) => o.defId === 'rack_basic');
/** Router, switch and one rack: the smallest working business. */
const starter = (s: GameState) => {
  expect(put(s, 'net_router')).toBe(true);
  expect(put(s, 'net_switch')).toBe(true);
  expect(put(s, 'rack_basic')).toBe(true);
};

describe('new company', () => {
  it('starts as specified', () => {
    const s = fresh();
    expect(s.money).toBe(START_MONEY);
    expect(s.money).toBe(10_000);
    expect(s.level).toBe(1);
    expect(s.rooms).toHaveLength(1);
    expect(s.rooms[0]!.type).toBe('server');
    expect(s.objects).toHaveLength(0);
    expect(s.employees).toHaveLength(0);
    expect(s.contracts).toHaveLength(0);
    expect(s.doors.length).toBeGreaterThan(0);
    expect(s.offers.length).toBeGreaterThan(0);
  });
});

describe('construction', () => {
  it('charges for placement and refunds part of a sale', () => {
    const s = fresh();
    // The first rack also unlocks an achievement; mark it claimed to isolate the price.
    s.achievements.push('first_rack');
    expect(put(s, 'rack_basic')).toBe(true);
    expect(s.money).toBe(10_000 - objectDef('rack_basic').cost);
    const before = s.money;
    expect(A.sell(s, s.objects[0]!.id).ok).toBe(true);
    expect(s.money).toBe(before + Math.round(objectDef('rack_basic').cost * 0.6));
    expect(s.objects).toHaveLength(0);
  });

  it('rejects overlapping, outdoor and unaffordable placement', () => {
    const s = fresh();
    const spot = findSpot(s, 'rack_basic')!;
    expect(A.place(s, 'rack_basic', spot.x, spot.y, 0).ok).toBe(true);
    expect(A.place(s, 'rack_basic', spot.x, spot.y, 0).ok).toBe(false);
    expect(A.place(s, 'rack_basic', 1, 1, 0).ok).toBe(false);
    s.money = 10;
    const free = findSpot(s, 'net_switch')!;
    expect(A.place(s, 'net_switch', free.x, free.y, 0).ok).toBe(false);
    expect(s.money).toBe(10);
  });

  it('respects level locks', () => {
    const s = fresh(1_000_000);
    const spot = findSpot(s, 'rack_basic')!;
    expect(A.place(s, 'rack_colo', spot.x, spot.y, 0).ok).toBe(false);
  });

  it('builds adjoining rooms with a doorway and rejects detached ones', () => {
    const s = fresh(200_000);
    s.level = 3;
    expect(A.buildRoom(s, 'office', { x: 2, y: 2, w: 4, h: 4 }).ok).toBe(false);
    const doors = s.doors.length;
    expect(A.buildRoom(s, 'office', { x: 21, y: 14, w: 4, h: 4 }).ok).toBe(true);
    expect(s.doors.length).toBeGreaterThan(doors);
    expect(A.demolishRoom(s, s.rooms[1]!.id).ok).toBe(true);
    expect(s.rooms).toHaveLength(1);
  });

  it('never lets objects seal a doorway', () => {
    const s = fresh(10_000_000);
    for (let i = 0; i < 60; i++) if (!put(s, 'plant')) break;
    expect(planDoors(s)).not.toBeNull();
  });
});

describe('power, network and cooling', () => {
  it('needs a switch port to come online', () => {
    const s = fresh();
    put(s, 'rack_basic');
    computeInfrastructure(s);
    expect(racks(s)[0]!.status).toBe('no-network');
    put(s, 'net_switch');
    computeInfrastructure(s);
    expect(racks(s)[0]!.status).toBe('online');
  });

  it('runs out of power distribution without a PDU', () => {
    const s = fresh(100_000);
    starter(s);
    put(s, 'rack_basic');
    computeInfrastructure(s);
    expect(racks(s).filter((r) => r.status === 'unpowered')).toHaveLength(1);
    put(s, 'pwr_pdu');
    computeInfrastructure(s);
    expect(racks(s).every((r) => r.status === 'online')).toBe(true);
  });

  it('overheats without cooling and recovers with an AC unit', () => {
    const s = fresh(100_000);
    starter(s);
    put(s, 'pwr_pdu');
    put(s, 'rack_basic');
    put(s, 'rack_basic');
    let hot = false;
    for (let i = 0; i < 48 && !hot; i++) {
      tick(s);
      hot = racks(s).some((r) => r.status === 'overheated');
    }
    expect(hot).toBe(true);
    expect(put(s, 'cool_ac')).toBe(true);
    run(s, 48);
    expect(racks(s).every((r) => r.status === 'online')).toBe(true);
    expect(s.rooms[0]!.temp).toBeLessThan(34);
  });
});

describe('contracts and money', () => {
  it('earns revenue once a customer is served', () => {
    const s = fresh();
    starter(s);
    computeInfrastructure(s);
    const offer = s.offers.find((o) => o.req.cpu <= 16)!;
    expect(A.accept(s, offer.id).ok).toBe(true);
    expect(mrr(s)).toBe(offer.monthly);
    run(s, 72);
    expect(s.stats.revenueTotal).toBeGreaterThan(0);
    expect(s.ledger.electricity).toBeGreaterThan(0);
    expect(s.derived.revenueHour).toBeGreaterThan(s.derived.expenseHour);
  });

  it('refuses a customer the hardware cannot serve', () => {
    const s = fresh();
    expect(A.accept(s, s.offers[0]!.id).ok).toBe(false);
    expect(s.contracts).toHaveLength(0);
  });

  it('loses customers who are left offline', () => {
    const s = fresh();
    starter(s);
    computeInfrastructure(s);
    A.accept(s, s.offers[0]!.id);
    A.sell(s, racks(s)[0]!.id);
    run(s, 1500);
    expect(s.contracts).toHaveLength(0);
    expect(s.stats.contractsLost).toBe(1);
  });

  it('can borrow and repay', () => {
    const s = fresh();
    const [amount] = A.loanOptions(s);
    expect(A.takeLoan(s, amount!).ok).toBe(true);
    expect(s.money).toBe(10_000 + amount!);
    expect(A.repayLoan(s, s.loans[0]!.id).ok).toBe(true);
    expect(s.loans).toHaveLength(0);
  });
});

describe('events', () => {
  it('survives every random event without corrupting the books', () => {
    const s = fresh(100_000);
    starter(s);
    computeInfrastructure(s);
    for (const event of EVENTS) {
      triggerEvent(s, event.id);
      run(s, 24);
    }
    expect(Number.isFinite(s.money)).toBe(true);
    expect(Number.isFinite(s.reputation)).toBe(true);
  });
});

describe('saving', () => {
  it('round-trips through JSON and continues identically', () => {
    const s = fresh();
    starter(s);
    computeInfrastructure(s);
    A.accept(s, s.offers[0]!.id);
    run(s, 500);
    const restored = loadGame(JSON.parse(JSON.stringify(s)))!;
    expect(restored).not.toBeNull();
    run(s, 500);
    run(restored, 500);
    expect(restored.money).toBeCloseTo(s.money, 6);
    expect(restored.rng).toBe(s.rng);
    expect(restored.contracts).toEqual(s.contracts);
  });

  it('rejects junk', () => {
    expect(loadGame(null)).toBeNull();
    expect(loadGame({ saveVersion: 99 })).toBeNull();
  });

  it('rejects a tampered save that would crash or freeze the game', () => {
    const s = fresh();
    starter(s);
    const tampered = (change: (data: any) => void) => {
      const data = JSON.parse(JSON.stringify(s));
      change(data);
      return loadGame(data);
    };
    expect(tampered(() => undefined)).not.toBeNull();
    expect(tampered((d) => (d.money = 'lots'))).toBeNull();
    expect(tampered((d) => (d.rooms[0].w = 1e9))).toBeNull();
    expect(tampered((d) => (d.rooms[0].type = 'constructor'))).toBeNull();
    expect(tampered((d) => (d.rooms = [null]))).toBeNull();
    expect(tampered((d) => (d.objects[0].defId = '__proto__'))).toBeNull();
    expect(tampered((d) => (d.objects[0].x = -5))).toBeNull();
    expect(tampered((d) => (d.contracts = 'none'))).toBeNull();
  });
});

describe('progression', () => {
  it.each([1, 7])('a scripted player reaches level 3 (seed %i)', (seed) => {
    const s = playBot(newGame('Bot Co', seed), 720 * 10);
    expect(s.level).toBeGreaterThanOrEqual(3);
    expect(s.money).toBeGreaterThan(0);
  });
});

describe('long game', () => {
  it.each([1, 7, 42])('has no dead end before hyperscale (seed %i)', (seed) => {
    const reached: string[] = [];
    const s = playBot(newGame('Bot Co', seed), 720 * 72, (level, hour) => reached.push(`L${level}@m${(hour / 720).toFixed(1)}`));
    console.log(`seed ${seed}: ${reached.join(' ')}`);
    expect(s.level).toBeGreaterThanOrEqual(7);
    expect(Number.isFinite(s.money)).toBe(true);
    // The check against tampered saves must never discard a real company.
    expect(loadGame(JSON.parse(JSON.stringify(s)))).not.toBeNull();
    // Six years of game time each, so far beyond the default five seconds.
  }, 180_000);
});
