import { makeOffer } from './contracts';
import { AMBIENT_TEMP, PLOT_H, PLOT_W, ROOM_BY_ID, START_MONEY } from './data/company';
import { OBJECT_BY_ID } from './data/objects';
import { planDoors } from './grid';
import { computeInfrastructure } from './infra';
import { note } from './notes';
import { refreshCandidates } from './staff';
import type { GameState, Ledger, Stats } from './types';

export const SAVE_VERSION = 1;

export const emptyLedger = (): Ledger => ({
  revenue: 0, electricity: 0, cooling: 0, maintenance: 0, connectivity: 0,
  salaries: 0, penalties: 0, loans: 0, other: 0, capex: 0,
});

const emptyStats = (): Stats => ({
  objectsBuilt: 0, roomsBuilt: 0, contractsAccepted: 0, contractsCompleted: 0, contractsLost: 0,
  hired: 0, repairs: 0, researchDone: 0, revenueTotal: 0, expenseTotal: 0, attacksRepelled: 0,
  outagesSurvived: 0, perfectMonths: 0, healthyHours: 0, peakMrr: 0,
});

export function newGame(companyName: string, seed: number): GameState {
  const s: GameState = {
    saveVersion: SAVE_VERSION,
    companyName,
    rng: seed | 0,
    nextId: 1,
    money: START_MONEY,
    hour: 0,
    level: 1,
    reputation: 30,
    gridTier: 0,
    rooms: [{ id: 'r0', type: 'server', x: 14, y: 14, w: 7, h: 6, material: 'drywall', temp: AMBIENT_TEMP }],
    objects: [],
    doors: [],
    raised: {},
    employees: [],
    candidates: [],
    candidatesAt: 0,
    offers: [],
    nextOfferAt: 10,
    contracts: [],
    research: { done: [], active: null },
    effects: [],
    nextEventAt: 420,
    loans: [],
    ledger: emptyLedger(),
    history: [],
    notes: [],
    stats: emptyStats(),
    achievements: [],
    daily: { period: '', list: [] },
    weekly: { period: '', list: [] },
    look: { skin: 1, hair: 1, style: 0, shirt: 0, pants: 0 },
    derived: undefined as unknown as GameState['derived'],
  };
  s.doors = planDoors(s)!;
  computeInfrastructure(s);
  refreshCandidates(s);
  // Two gentle first leads that a single rack can serve.
  for (const cpu of [12, 8]) {
    const offer = makeOffer(s, { type: 'dedicated' });
    offer.monthly = Math.round((offer.monthly * cpu) / Math.max(1, offer.req.cpu) / 10) * 10;
    offer.req = { cpu, gpu: 0, colo: 0, bandwidth: Math.round(cpu * 1.2) / 100 };
    offer.expiresAt = 2000;
    s.offers.push(offer);
  }
  note(s, 'info', 'Welcome, boss', 'You have an empty server room and €10,000. Follow the checklist to open for business.');
  return s;
}

const LISTS = ['employees', 'candidates', 'offers', 'contracts', 'loans', 'effects', 'history', 'notes', 'achievements'] as const;

const within = (value: unknown, min: number, max: number) => Number.isInteger(value) && (value as number) >= min && (value as number) <= max;

/**
 * Saves live in localStorage, which every page on the same origin can write (all
 * the project sites of a GitHub user share one). Reject what the game could not
 * have produced before it can crash or freeze the tab.
 */
function isPlayable(data: Partial<GameState>): boolean {
  try {
    return (
      Number.isFinite(data.money) &&
      within(data.hour, 0, Number.MAX_SAFE_INTEGER) &&
      LISTS.every((key) => data[key] === undefined || Array.isArray(data[key])) &&
      data.rooms!.length > 0 &&
      data.rooms!.every((r) => Object.hasOwn(ROOM_BY_ID, r.type) && within(r.x, 0, PLOT_W - 1) && within(r.y, 0, PLOT_H - 1) && within(r.w, 1, PLOT_W - r.x) && within(r.h, 1, PLOT_H - r.y)) &&
      data.objects!.every((o) => Object.hasOwn(OBJECT_BY_ID, o.defId) && within(o.x, 0, PLOT_W - 1) && within(o.y, 0, PLOT_H - 1))
    );
  } catch {
    return false; // entries that are not objects
  }
}

/** Parse a stored save, tolerating fields added after it was written. */
export function loadGame(raw: unknown): GameState | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Partial<GameState>;
  if (data.saveVersion !== SAVE_VERSION || !Array.isArray(data.rooms) || !Array.isArray(data.objects)) return null;
  if (!isPlayable(data)) return null;
  const base = newGame(data.companyName ?? 'My Datacenter', 1);
  const s: GameState = {
    ...base,
    ...(data as GameState),
    stats: { ...base.stats, ...data.stats },
    ledger: { ...base.ledger, ...data.ledger },
  };
  s.doors = planDoors(s) ?? s.doors;
  computeInfrastructure(s);
  return s;
}
