import { FIRST_NAMES, LAST_NAMES, ROLES } from './data/people';
import { objectDef } from './data/objects';
import { chance, int, pick, range } from './rng';
import { note } from './notes';
import type { Employee, GameState, Look, ObjectCategory, Role } from './types';

export function comfortOf(s: GameState): number {
  const objects = s.objects.reduce((a, o) => a + (objectDef(o.defId).comfort ?? 0), 0);
  return Math.min(30, objects + 4 * s.rooms.filter((r) => r.material === 'glass').length);
}

/** Team-wide productivity multiplier from desks, offices, comfort and managers. */
export function productivity(s: GameState): number {
  const n = s.employees.length;
  if (!n) return 1;
  const desks = s.objects.reduce((a, o) => a + (objectDef(o.defId).desks ?? 0), 0);
  const seated = Math.min(1, desks / n);
  let p = 0.75 + 0.25 * seated;
  if (s.rooms.some((r) => r.type === 'office')) p *= 1.1;
  p *= 1 + comfortOf(s) / 150;
  const manager = s.employees.filter((e) => e.role === 'manager').reduce((a, e) => a + e.skill, 0);
  return p * (1 + Math.min(0.25, manager * 0.04));
}

/** Sum of skill × productivity for everyone in a role (capped to keep bonuses sane). */
export function staffPower(s: GameState, role: Role): number {
  let skill = 0;
  for (const e of s.employees) if (e.role === role) skill += e.skill;
  return skill ? Math.min(15, skill * productivity(s)) : 0;
}

export function randomLook(s: GameState): Look {
  return { skin: int(s, 0, 4), hair: int(s, 0, 6), style: int(s, 0, 3), shirt: int(s, 0, 7), pants: int(s, 0, 4) };
}

export function makeCandidate(s: GameState, role?: Role): Employee {
  const available = ROLES.filter((r) => r.level <= s.level);
  const def = role ? ROLES.find((r) => r.id === role)! : pick(s, available);
  const roll = range(s, 0, 1) + s.level * 0.03;
  const skill = roll < 0.4 ? 1 : roll < 0.68 ? 2 : roll < 0.88 ? 3 : roll < 0.98 ? 4 : 5;
  return {
    id: `e${s.nextId++}`,
    name: `${pick(s, FIRST_NAMES)} ${pick(s, LAST_NAMES)}`,
    role: def.id,
    skill,
    salary: Math.round((def.salary * (0.65 + 0.35 * skill) * range(s, 0.9, 1.1)) / 10) * 10,
    look: randomLook(s),
  };
}

export function refreshCandidates(s: GameState): void {
  const roles = ROLES.filter((r) => r.level <= s.level);
  const list = [makeCandidate(s, 'sysadmin'), makeCandidate(s, 'network')];
  const count = Math.min(8, 4 + Math.floor(s.level / 2));
  while (list.length < count) list.push(makeCandidate(s, pick(s, roles).id));
  s.candidates = list;
  s.candidatesAt = s.hour + 240;
}

const FIXER: Record<ObjectCategory, Role> = {
  compute: 'sysadmin', network: 'network', cooling: 'cooling', power: 'electrician', furniture: 'sysadmin',
};

/** Which broken object each technician is working on right now. */
export function repairJobs(s: GameState): Map<string, string> {
  const jobs = new Map<string, string>();
  for (const obj of s.objects) {
    if (!obj.broken) continue;
    const want = FIXER[objectDef(obj.defId).category];
    const tech =
      s.employees.find((e) => e.role === want && !jobs.has(e.id)) ??
      s.employees.find((e) => e.role === 'sysadmin' && !jobs.has(e.id));
    if (tech) jobs.set(tech.id, obj.id);
  }
  return jobs;
}

export function doRepairs(s: GameState): void {
  const consoles = Math.min(3, s.objects.filter((o) => o.defId === 'noc_console' && !o.broken).length);
  const speed = productivity(s) * (1 + consoles * 0.25);
  for (const [employeeId, objectId] of repairJobs(s)) {
    const e = s.employees.find((x) => x.id === employeeId)!;
    const o = s.objects.find((x) => x.id === objectId)!;
    const matched = e.role === FIXER[objectDef(o.defId).category];
    o.repair += 0.07 * (1 + e.skill * 0.5) * speed * (matched ? 1 : 0.5);
    if (o.repair >= 1) {
      o.broken = false;
      o.repair = 0;
      s.stats.repairs++;
      note(s, 'good', 'Repair complete', `${e.name} fixed the ${objectDef(o.defId).name}.`);
    }
  }
}

export function failureRate(s: GameState, temp: number): number {
  let rate = 0.00009;
  if (temp > 30) rate *= 4;
  if (temp > 36) rate *= 3;
  if (s.research.done.includes('monitoring')) rate *= 0.65;
  if (s.rooms.some((r) => r.type === 'noc')) rate *= 0.8;
  return rate;
}

export function rollFailures(s: GameState): void {
  if (s.hour < 168) return;
  for (const o of s.objects) {
    const def = objectDef(o.defId);
    if (o.broken || def.category === 'furniture') continue;
    const room = s.rooms.find((r) => o.x >= r.x && o.x < r.x + r.w && o.y >= r.y && o.y < r.y + r.h);
    const suppressed =
      room &&
      s.objects.some((f) => f.defId === 'fire_supp' && f.x >= room.x && f.x < room.x + room.w && f.y >= room.y && f.y < room.y + room.h);
    if (chance(s, failureRate(s, room?.temp ?? 21) * (suppressed ? 0.5 : 1))) {
      o.broken = true;
      o.repair = 0;
      note(s, 'bad', 'Hardware failure', `Your ${def.name} has broken down.`);
    }
  }
}
