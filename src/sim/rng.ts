// Seeded RNG whose state lives in the save, so simulation is reproducible.
interface Seeded {
  rng: number;
}

export function random(s: Seeded): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const range = (s: Seeded, min: number, max: number) => min + random(s) * (max - min);
export const int = (s: Seeded, min: number, max: number) => Math.floor(range(s, min, max + 1));
export const chance = (s: Seeded, p: number) => random(s) < p;
export const pick = <T>(s: Seeded, list: readonly T[]): T => list[int(s, 0, list.length - 1)]!;

/** Stable string hash (FNV-1a), used to seed calendar-based content. */
export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h | 0;
}
