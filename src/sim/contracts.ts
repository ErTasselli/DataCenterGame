import { HOURS_PER_MONTH } from './data/company';
import { CONTRACT_NAMES, CUSTOMERS, GOVERNMENT_CUSTOMERS, PRICE } from './data/people';
import { effect, has } from './infra';
import { note } from './notes';
import { chance, int, pick, range } from './rng';
import { staffPower } from './staff';
import type { Contract, ContractOffer, ContractType, GameState, Requirement, Result } from './types';

const CPU_RANGE: [number, number][] = [[8, 16], [10, 30], [16, 60], [40, 130], [90, 280], [200, 650], [500, 1800], [1500, 4500]];
const GPU_RANGE: [number, number][] = [[2, 4], [3, 6], [4, 12], [8, 24], [20, 70], [60, 200], [150, 500], [400, 1400]];
const COLO_RANGE: [number, number][] = [[10, 20], [14, 42], [20, 84], [42, 200], [80, 420], [200, 800], [400, 1600], [800, 3000]];
const SECURITY_RANGE: [number, number][] = [[0, 0], [0, 18], [0, 25], [15, 45], [25, 55], [35, 65], [45, 72], [55, 80]];

export function availableTypes(s: GameState): ContractType[] {
  const types: ContractType[] = ['dedicated'];
  if (s.level >= 2) types.push('colocation');
  if (has(s, 'gpu')) types.push('gpu');
  if (has(s, 'gpu') && s.level >= 4) types.push('hpc');
  if (has(s, 'virtualization')) types.push('cloud');
  if (has(s, 'ai')) types.push('ai');
  return types;
}

export const mrr = (s: GameState) => s.contracts.reduce((a, c) => a + c.monthly, 0);

export interface OfferOptions {
  type?: ContractType;
  special?: ContractOffer['special'];
  scale?: number;
}

export function makeOffer(s: GameState, opts: OfferOptions = {}): ContractOffer {
  const tier = s.level - 1;
  const types = availableTypes(s);
  // Favour the newest services once they are unlocked.
  const type = opts.type ?? pick(s, [...types, ...types.slice(-2)]);
  const scale = opts.scale ?? 1;
  const req: Requirement = { cpu: 0, gpu: 0, colo: 0, bandwidth: 0 };
  const size = ([lo, hi]: [number, number]) => Math.round(range(s, lo, hi) * scale);
  if (type === 'colocation') req.colo = size(COLO_RANGE[tier]!);
  else if (type === 'gpu' || type === 'ai') req.gpu = size(type === 'ai' ? GPU_RANGE[Math.max(tier, 5)]! : GPU_RANGE[tier]!);
  else if (type === 'hpc') {
    req.cpu = Math.round(size(CPU_RANGE[tier]!) * 0.5);
    req.gpu = Math.round(size(GPU_RANGE[tier]!) * 0.5);
  } else req.cpu = size(CPU_RANGE[tier]!);
  req.bandwidth = Math.round((req.cpu * 0.012 + req.gpu * 0.08 + req.colo * 0.005) * 100) / 100;

  const slas = s.level <= 1 ? [0.97] : s.level === 2 ? [0.97, 0.98] : s.level === 3 ? [0.98, 0.99] : s.level <= 5 ? [0.98, 0.99, 0.995] : [0.99, 0.995, 0.999];
  const sla = pick(s, slas);
  const slaPremium = sla >= 0.999 ? 1.2 : sla >= 0.995 ? 1.12 : sla >= 0.99 ? 1.06 : 1;
  let minSecurity = Math.round(range(s, ...SECURITY_RANGE[tier]!) / 5) * 5;

  const price = PRICE[type];
  let monthly = (req.cpu * price.cpu + req.gpu * price.gpu + req.colo * price.colo) * slaPremium;
  monthly *= range(s, 0.9, 1.12) * (0.95 + s.reputation / 600);
  if (has(s, 'global')) monthly *= 1.2;
  if (type === 'cloud') monthly *= 1 + 0.03 * staffPower(s, 'cloud');
  if (s.objects.some((o) => o.defId === 'meeting_table') && s.rooms.some((r) => r.type === 'meeting')) monthly *= 1.05;
  if (effect(s, 'ai-surge') && (type === 'gpu' || type === 'ai')) monthly *= 1.4;

  const eligible = CUSTOMERS.filter((c) => c.from <= s.level);
  // Don't send a second lead from a company that is already on the books.
  const taken = new Set([...s.offers, ...s.contracts].map((c) => c.customer));
  const unused = eligible.filter((c) => !taken.has(c.name));
  let customer = pick(s, unused.length ? unused : eligible);
  let name: string = customer.name;
  let industry: string = customer.industry;
  if (opts.special === 'government') {
    const gov = pick(s, GOVERNMENT_CUSTOMERS);
    name = gov.name;
    industry = gov.industry;
    monthly *= 1.35;
    minSecurity = Math.min(85, minSecurity + 15);
  } else if (opts.special === 'enterprise') monthly *= 1.15;

  return {
    id: `o${s.nextId++}`,
    customer: name,
    industry,
    type,
    req,
    monthly: Math.round(monthly / 10) * 10,
    sla,
    minSecurity,
    durationMonths: int(s, 4, opts.special ? 24 : 12),
    expiresAt: s.hour + (opts.special ? 240 : 144),
    special: opts.special,
  };
}

/** How many customers the company can look after at once. */
export function contractLimit(s: GameState): number {
  const managers = s.employees.filter((e) => e.role === 'manager').length;
  return [5, 8, 12, 16, 22, 30, 40, 60][s.level - 1]! + Math.min(8, managers * 2);
}

export const maxOffers = (s: GameState) => 5 + (s.rooms.some((r) => r.type === 'reception') ? 2 : 0);

export function updateOffers(s: GameState): void {
  s.offers = s.offers.filter((o) => o.expiresAt > s.hour);
  if (s.hour < s.nextOfferAt) return;
  if (s.offers.length >= maxOffers(s)) {
    // Stale leads make way for fresh ones.
    s.offers.shift();
  }
  s.offers.push(makeOffer(s));
  let interest = 1 + s.reputation / 100 + 0.12 * staffPower(s, 'manager') + (effect(s, 'ai-surge') ? 0.5 : 0);
  if (s.rooms.some((r) => r.type === 'reception')) interest += 0.25;
  if (s.objects.some((o) => o.defId === 'reception_desk')) interest += 0.2;
  s.nextOfferAt = s.hour + Math.max(3, Math.round((20 / interest) * range(s, 0.6, 1.4)));
}

/** Why an offer cannot be accepted right now, or null when it can. */
export function offerBlocker(s: GameState, o: ContractOffer): string | null {
  const d = s.derived;
  const reserved = s.contracts.reduce(
    (a, c) => ({ cpu: a.cpu + c.req.cpu, gpu: a.gpu + c.req.gpu, colo: a.colo + c.req.colo, bw: a.bw + c.req.bandwidth }),
    { cpu: 0, gpu: 0, colo: 0, bw: 0 },
  );
  const short = (need: number, have: number, unit: string) =>
    need > 0 && need > have ? `Need ${Math.ceil(need - Math.max(0, have))} more ${unit}` : null;
  // Capacity problems first: they are what the player can build their way out of.
  return (
    short(o.req.cpu, d.capacity.cpu - reserved.cpu, 'compute units') ??
    short(o.req.gpu, d.capacity.gpu - reserved.gpu, 'GPU units') ??
    short(o.req.colo, d.capacity.colo - reserved.colo, 'colo units (U)') ??
    (o.req.bandwidth > d.network.bandwidth - reserved.bw + 1e-6 ? 'Not enough internet bandwidth' : null) ??
    (o.minSecurity > d.security ? `Needs security ${o.minSecurity} (you have ${d.security})` : null) ??
    (o.type === 'cloud' && !s.employees.some((e) => e.role === 'cloud') ? 'Hire a Cloud Engineer first' : null) ??
    (s.contracts.length >= contractLimit(s) ? `Account limit reached (${contractLimit(s)} contracts)` : null)
  );
}

export function acceptOffer(s: GameState, id: string): Result {
  const offer = s.offers.find((o) => o.id === id);
  if (!offer) return { ok: false, error: 'This offer has expired' };
  const blocker = offerBlocker(s, offer);
  if (blocker) return { ok: false, error: blocker };
  s.offers = s.offers.filter((o) => o !== offer);
  s.contracts.push({
    ...offer,
    startedAt: s.hour,
    endsAt: s.hour + offer.durationMonths * HOURS_PER_MONTH,
    satisfaction: 75,
    monthHours: 0,
    monthDown: 0,
    lastUptime: 1,
    alloc: [],
    serving: 1,
    earned: 0,
  });
  s.stats.contractsAccepted++;
  note(s, 'good', 'Contract signed', `${offer.customer}: ${CONTRACT_NAMES[offer.type]} for €${offer.monthly.toLocaleString('en-US')}/month.`);
  return { ok: true };
}

export function counterOffer(s: GameState, id: string): Result {
  const offer = s.offers.find((o) => o.id === id);
  if (!offer) return { ok: false, error: 'This offer has expired' };
  if (offer.countered) return { ok: false, error: 'You already negotiated this one' };
  if (chance(s, 0.35 + s.reputation / 200)) {
    offer.countered = true;
    offer.monthly = Math.round((offer.monthly * 1.12) / 10) * 10;
    note(s, 'good', 'Counter-offer accepted', `${offer.customer} agreed to pay 12% more.`);
  } else {
    s.offers = s.offers.filter((o) => o !== offer);
    note(s, 'warn', 'Customer walked away', `${offer.customer} rejected your counter-offer.`);
  }
  return { ok: true };
}

export function terminationFee(c: Contract): number {
  return Math.round(c.monthly * 0.5);
}

export function updateContracts(s: GameState): void {
  const hot = new Set(
    s.objects.filter((o) => s.rooms.some((r) => r.temp > 30 && o.x >= r.x && o.x < r.x + r.w && o.y >= r.y && o.y < r.y + r.h)).map((o) => o.id),
  );
  const survivors: Contract[] = [];
  for (const c of s.contracts) {
    const revenue = (c.monthly * c.serving) / HOURS_PER_MONTH;
    s.money += revenue;
    c.earned += revenue;
    s.ledger.revenue += revenue;
    s.stats.revenueTotal += revenue;
    // Six hours of grace to get a new customer set up.
    if (s.hour - c.startedAt > 6) {
      c.monthHours++;
      c.monthDown += 1 - c.serving;
      if (c.serving < 0.999) c.satisfaction -= (1 - c.serving) * 2.5;
      else c.satisfaction += 0.05;
      if (c.alloc.some((a) => hot.has(a.objectId))) c.satisfaction -= 0.12;
      c.satisfaction = Math.min(100, c.satisfaction);
    }

    if (c.satisfaction < 15) {
      s.reputation -= 4;
      s.stats.contractsLost++;
      note(s, 'bad', 'Contract cancelled', `${c.customer} is fed up and has left.`);
      continue;
    }
    if (s.hour >= c.endsAt) {
      s.stats.contractsCompleted++;
      if (c.satisfaction >= 55) {
        c.endsAt = s.hour + c.durationMonths * HOURS_PER_MONTH;
        s.reputation += 1;
        note(s, 'good', 'Contract renewed', `${c.customer} signed for another ${c.durationMonths} months.`);
      } else {
        s.reputation -= 1;
        note(s, 'warn', 'Contract ended', `${c.customer} did not renew.`);
        continue;
      }
    }
    survivors.push(c);
  }
  s.contracts = survivors;
  s.reputation = Math.max(0, Math.min(100, s.reputation));
}

/**
 * SLA settlement, once per game month. Reputation moves with the *share* of
 * customers kept happy, so one bad month hurts the same at any company size.
 */
export function settleSla(s: GameState): void {
  let judged = 0;
  let breached = 0;
  let penalties = 0;
  for (const c of s.contracts) {
    if (c.monthHours < 24) continue;
    const uptime = 1 - c.monthDown / c.monthHours;
    c.lastUptime = uptime;
    judged++;
    if (uptime + 1e-9 < c.sla) {
      const penalty = Math.round(c.monthly * Math.min(0.35, 0.05 + (c.sla - uptime) * 2));
      penalties += penalty;
      breached++;
      c.satisfaction -= Math.min(30, 4 + (c.sla - uptime) * 150);
    } else {
      c.satisfaction = Math.min(100, c.satisfaction + 4);
    }
    c.monthHours = 0;
    c.monthDown = 0;
  }
  if (!judged) return;
  s.money -= penalties;
  s.ledger.penalties += penalties;
  const bad = breached / judged;
  s.reputation = Math.max(0, Math.min(100, s.reputation + 6 * (1 - bad) - 8 * bad));
  if (breached) {
    note(s, 'bad', 'SLA breached', `${breached} of ${judged} customers missed their uptime target. Penalties €${penalties.toLocaleString('en-US')}.`);
  } else s.stats.perfectMonths++;
}
