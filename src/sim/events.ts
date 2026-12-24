import { makeOffer, mrr } from './contracts';
import { objectDef } from './data/objects';
import { has } from './infra';
import { note } from './notes';
import { chance, int, pick, random, range } from './rng';
import { staffPower } from './staff';
import type { ActiveEffect, EffectKind, GameState } from './types';

export type EventId =
  | 'price-spike' | 'grid-outage' | 'net-outage' | 'hardware' | 'cyberattack'
  | 'enterprise' | 'ai-surge' | 'government' | 'heatwave' | 'grant';

interface EventDef {
  id: EventId;
  weight: number;
  level: number;
  when?: (s: GameState) => boolean;
}

export const EVENTS: EventDef[] = [
  { id: 'price-spike', weight: 8, level: 1 },
  { id: 'grid-outage', weight: 8, level: 2 },
  { id: 'net-outage', weight: 6, level: 2 },
  { id: 'hardware', weight: 9, level: 1, when: (s) => s.objects.some((o) => objectDef(o.defId).category === 'compute') },
  { id: 'cyberattack', weight: 9, level: 2, when: (s) => s.contracts.length > 0 },
  { id: 'enterprise', weight: 9, level: 1 },
  { id: 'ai-surge', weight: 6, level: 3, when: (s) => has(s, 'gpu') },
  { id: 'government', weight: 6, level: 2 },
  { id: 'heatwave', weight: 6, level: 2 },
  { id: 'grant', weight: 4, level: 1 },
];

function start(s: GameState, kind: EffectKind, hours: number): ActiveEffect {
  s.effects = s.effects.filter((e) => e.kind !== kind);
  const e: ActiveEffect = { id: `f${s.nextId++}`, kind, startedAt: s.hour, endsAt: s.hour + hours };
  s.effects.push(e);
  return e;
}

export function triggerEvent(s: GameState, id: EventId): void {
  switch (id) {
    case 'price-spike':
      start(s, 'price-spike', 96);
      note(s, 'event', 'Electricity prices surge', 'Power costs 60% more for the next 4 days.');
      break;
    case 'grid-outage':
      start(s, 'grid-outage', int(s, 3, 8));
      note(s, 'event', 'Grid power outage!', 'The utility grid is down. UPS batteries and generators are on their own.');
      break;
    case 'net-outage':
      start(s, 'net-outage', int(s, 2, 6));
      note(s, 'event', 'Network outage', 'A fiber line was cut nearby. Two or more fiber uplinks ride this out.');
      break;
    case 'hardware': {
      const racks = s.objects.filter((o) => !o.broken && objectDef(o.defId).category !== 'furniture');
      if (!racks.length) return;
      const o = pick(s, racks);
      o.broken = true;
      o.repair = 0;
      note(s, 'event', 'Hardware failure', `A component in your ${objectDef(o.defId).name} burned out.`);
      break;
    }
    case 'cyberattack': {
      const defence = s.derived.security / 100;
      if (chance(s, Math.max(0.04, 0.85 - defence))) {
        const compute = s.objects.filter((o) => objectDef(o.defId).category === 'compute');
        const e = start(s, 'cyberattack', Math.max(2, int(s, 6, 12) - Math.floor(staffPower(s, 'security') / 2)));
        const shuffled = [...compute].sort(() => random(s) - 0.5);
        e.targets = shuffled.slice(0, Math.max(1, Math.ceil(compute.length * 0.35))).map((o) => o.id);
        const cost = Math.round(200 + mrr(s) * 0.04);
        s.money -= cost;
        s.ledger.other += cost;
        s.reputation = Math.max(0, s.reputation - 4);
        note(s, 'event', 'Cyberattack!', `Attackers got through and knocked servers offline. Cleanup cost €${cost.toLocaleString('en-US')}.`);
      } else {
        s.stats.attacksRepelled++;
        s.reputation = Math.min(100, s.reputation + 2);
        note(s, 'good', 'Cyberattack repelled', 'Your defences held. Customers are impressed.');
      }
      break;
    }
    case 'enterprise': {
      const offer = makeOffer(s, { special: 'enterprise', scale: range(s, 1.4, 2) });
      s.offers.push(offer);
      note(s, 'event', 'Big enterprise lead', `${offer.customer} wants a large deployment. See Customers.`);
      break;
    }
    case 'ai-surge':
      start(s, 'ai-surge', 168);
      s.nextOfferAt = s.hour;
      note(s, 'event', 'AI demand surge', 'GPU and AI work pays 40% more for a week.');
      break;
    case 'government': {
      const offer = makeOffer(s, { special: 'government', scale: 1.5 });
      s.offers.push(offer);
      note(s, 'event', 'Government tender', `${offer.customer} is looking for a secure infrastructure partner.`);
      break;
    }
    case 'heatwave':
      start(s, 'heatwave', 72);
      note(s, 'event', 'Heatwave', 'It is 6°C hotter outside for 3 days. Watch your temperatures.');
      break;
    case 'grant': {
      const amount = Math.round(800 * 3.2 ** (s.level - 1));
      s.money += amount;
      note(s, 'good', 'Digital infrastructure grant', `The city awarded you €${amount.toLocaleString('en-US')}.`);
      break;
    }
  }
}

export function updateEvents(s: GameState): void {
  for (const e of s.effects) {
    if (e.endsAt <= s.hour) {
      if (e.kind === 'grid-outage' || e.kind === 'net-outage') s.stats.outagesSurvived++;
      note(s, 'info', 'All clear', `The ${e.kind.replace('-', ' ')} is over.`);
    }
  }
  s.effects = s.effects.filter((e) => e.endsAt > s.hour);
  if (s.hour < s.nextEventAt) return;
  const pool = EVENTS.filter((e) => e.level <= s.level && (!e.when || e.when(s)));
  let roll = range(s, 0, pool.reduce((a, e) => a + e.weight, 0));
  for (const e of pool) {
    roll -= e.weight;
    if (roll <= 0) {
      triggerEvent(s, e.id);
      break;
    }
  }
  s.nextEventAt = s.hour + int(s, 160, 340);
}
