import { mrr } from './contracts';
import { HOURS_PER_MONTH, LEVELS } from './data/company';
import { objectDef } from './data/objects';
import { note } from './notes';
import { hash, random } from './rng';
import type { GameState, MissionBoard, MissionState, Stats } from './types';

export interface AchievementDef {
  id: string;
  name: string;
  desc: string;
  reward: number;
  test: (s: GameState) => boolean;
}

const count = (s: GameState, category: string) => s.objects.filter((o) => objectDef(o.defId).category === category).length;

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_rack', name: 'Hello, World', desc: 'Install your first server rack.', reward: 300, test: (s) => count(s, 'compute') >= 1 },
  { id: 'first_deal', name: 'Open for Business', desc: 'Sign your first contract.', reward: 500, test: (s) => s.stats.contractsAccepted >= 1 },
  { id: 'first_hire', name: 'Not Alone Anymore', desc: 'Hire your first employee.', reward: 400, test: (s) => s.stats.hired >= 1 },
  { id: 'expand', name: 'Room to Grow', desc: 'Build a second room.', reward: 600, test: (s) => s.rooms.length >= 2 },
  { id: 'racks10', name: 'Rack and Roll', desc: 'Run 10 compute racks.', reward: 3000, test: (s) => count(s, 'compute') >= 10 },
  { id: 'racks50', name: 'Server Farmer', desc: 'Run 50 compute racks.', reward: 40000, test: (s) => count(s, 'compute') >= 50 },
  { id: 'team10', name: 'Full House', desc: 'Employ 10 people.', reward: 8000, test: (s) => s.employees.length >= 10 },
  { id: 'research5', name: 'Lab Coat', desc: 'Complete 5 research projects.', reward: 10000, test: (s) => s.research.done.length >= 5 },
  { id: 'researchAll', name: 'Bleeding Edge', desc: 'Complete every research project.', reward: 500000, test: (s) => s.research.done.length >= 15 },
  { id: 'perfect', name: 'Five Nines Dreamer', desc: 'Meet every SLA for 3 months.', reward: 5000, test: (s) => s.stats.perfectMonths >= 3 },
  { id: 'shield', name: 'You Shall Not Pass', desc: 'Repel a cyberattack.', reward: 4000, test: (s) => s.stats.attacksRepelled >= 1 },
  { id: 'storm', name: 'Weathered the Storm', desc: 'Get through 3 outages.', reward: 6000, test: (s) => s.stats.outagesSurvived >= 3 },
  { id: 'fixer', name: 'Have You Tried Turning It Off', desc: 'Complete 10 repairs.', reward: 3000, test: (s) => s.stats.repairs >= 10 },
  { id: 'mrr10k', name: 'Recurring Revenue', desc: 'Reach €10k monthly revenue.', reward: 2000, test: (s) => mrr(s) >= 10_000 },
  { id: 'mrr1m', name: 'Seven Figures', desc: 'Reach €1M monthly revenue.', reward: 200000, test: (s) => mrr(s) >= 1_000_000 },
  { id: 'millionaire', name: 'Millionaire', desc: 'Hold €1,000,000 in cash.', reward: 25000, test: (s) => s.money >= 1_000_000 },
  { id: 'ai', name: 'It Is Learning', desc: 'Install an AI Supercluster Pod.', reward: 100000, test: (s) => s.objects.some((o) => o.defId === 'pod_ai') },
  { id: 'global', name: 'World Domination', desc: 'Become a global datacenter company.', reward: 5000000, test: (s) => s.level >= 8 },
];

export function levelRequirements(s: GameState) {
  const next = LEVELS[s.level];
  if (!next) return null;
  return {
    next,
    checks: [
      { label: 'Monthly revenue', have: mrr(s), need: next.mrr },
      { label: 'Active contracts', have: s.contracts.length, need: next.contracts },
      { label: 'Reputation', have: Math.floor(s.reputation), need: next.reputation },
    ],
  };
}

export function updateProgression(s: GameState): void {
  s.stats.peakMrr = Math.max(s.stats.peakMrr, mrr(s));
  const req = levelRequirements(s);
  if (req && req.checks.every((c) => c.have >= c.need)) {
    s.level = req.next.level;
    s.money += req.next.reward;
    s.candidatesAt = s.hour; // better talent applies to a bigger company
    note(s, 'good', `Level ${s.level}: ${req.next.title}`, `New buildings unlocked. Bonus €${req.next.reward.toLocaleString('en-US')}.`);
  }
  for (const a of ACHIEVEMENTS) {
    if (!s.achievements.includes(a.id) && a.test(s)) {
      s.achievements.push(a.id);
      s.money += a.reward;
      note(s, 'good', `Achievement: ${a.name}`, `${a.desc} +€${a.reward.toLocaleString('en-US')}`);
    }
  }
}

// ---------------------------------------------------------------- missions

interface MissionKind {
  kind: keyof Stats;
  label: (n: number) => string;
  daily: number[];
  weekly: number[];
}

const byLevel = (l1: number, growth: number) => Array.from({ length: 8 }, (_, i) => Math.round(l1 * growth ** i));
const flat = (n: number) => byLevel(n, 1);

const MISSIONS: MissionKind[] = [
  { kind: 'contractsAccepted', label: (n) => `Sign ${n} new contracts`, daily: flat(2), weekly: flat(10) },
  { kind: 'objectsBuilt', label: (n) => `Install ${n} objects`, daily: flat(4), weekly: flat(30) },
  { kind: 'revenueTotal', label: (n) => `Earn €${n.toLocaleString('en-US')} in revenue`, daily: byLevel(6000, 3.3), weekly: byLevel(60000, 3.3) },
  { kind: 'healthyHours', label: (n) => `Run ${n} game hours with no offline hardware`, daily: flat(200), weekly: flat(2000) },
  { kind: 'hired', label: (n) => (n === 1 ? 'Hire an employee' : `Hire ${n} employees`), daily: flat(1), weekly: flat(4) },
  { kind: 'researchDone', label: (n) => (n === 1 ? 'Finish a research project' : `Finish ${n} research projects`), daily: flat(1), weekly: flat(3) },
  { kind: 'roomsBuilt', label: (n) => (n === 1 ? 'Build a new room' : `Build ${n} new rooms`), daily: flat(1), weekly: flat(3) },
];

function board(s: GameState, period: string, weekly: boolean): MissionBoard {
  const seed = { rng: hash(period) };
  const pool = MISSIONS.filter((m) => !(m.kind === 'researchDone' && s.research.done.length >= 14));
  const list: MissionState[] = [];
  while (list.length < 3) {
    const [m] = pool.splice(Math.floor(random(seed) * pool.length), 1);
    const target = (weekly ? m!.weekly : m!.daily)[s.level - 1]!;
    list.push({
      id: `${period}-${m!.kind}`,
      kind: m!.kind,
      label: m!.label(target),
      target,
      base: s.stats[m!.kind],
      reward: Math.round((weekly ? 3000 : 600) * 3.2 ** (s.level - 1) / 100) * 100,
      claimed: false,
    });
  }
  return { period, list };
}

export const dayKey = (now: Date) => now.toISOString().slice(0, 10);

export function weekKey(now: Date): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const week = Math.ceil(((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/** Missions follow the real calendar (UTC), so this takes the wall clock. */
export function ensureMissions(s: GameState, now: Date): void {
  if (s.daily.period !== dayKey(now)) s.daily = board(s, dayKey(now), false);
  if (s.weekly.period !== weekKey(now)) s.weekly = board(s, weekKey(now), true);
}

export const missionProgress = (s: GameState, m: MissionState) =>
  Math.min(m.target, Math.floor(s.stats[m.kind as keyof Stats] - m.base));

export function valuation(s: GameState): number {
  const assets = s.objects.reduce((a, o) => a + objectDef(o.defId).cost * 0.6, 0);
  const debt = s.loans.reduce((a, l) => a + l.remaining, 0);
  return Math.max(0, Math.round(s.money + assets + mrr(s) * 18 + s.reputation * 100 - debt));
}

export const gameDate = (hour: number) => ({
  month: Math.floor(hour / HOURS_PER_MONTH) + 1,
  day: (Math.floor(hour / 24) % 30) + 1,
  hour: hour % 24,
});
