// Holds the live `GameState`, runs the clock and turns sim notes into toasts.
import { tick } from '../sim/engine';
import { ensureMissions } from '../sim/progression';
import type { GameState, Result } from '../sim/types';
import { sfx } from '../audio/sfx';
import { createStore } from './createStore';
import { toast } from './ui';

export const HOURS_PER_SECOND = 2;

export const clock = createStore({ version: 0, speed: 1 as 0 | 1 | 2 | 4 });

let state: GameState | null = null;
let lastNote = 0;
let timer: ReturnType<typeof setInterval> | null = null;

export const getGame = () => state;

/** Components call this to read the state and re-render when it changes. */
export function useGame(): GameState {
  clock.use((c) => c.version);
  return state!;
}

export function emit() {
  if (state) flushNotes(state);
  clock.set({ version: clock.get().version + 1 });
}

function flushNotes(s: GameState) {
  const fresh = s.notes.filter((n) => n.id > lastNote);
  if (!fresh.length) return;
  lastNote = fresh[fresh.length - 1]!.id;
  for (const n of fresh.slice(-3)) toast(n.kind, n.title, n.text);
  if (fresh.some((n) => n.title.startsWith('Level '))) sfx.levelUp();
  else if (fresh.some((n) => n.kind === 'bad' || n.kind === 'event')) sfx.alert();
  else if (fresh.some((n) => n.title.startsWith('Achievement'))) sfx.money();
}

export function setGame(next: GameState | null) {
  state = next;
  // Greet a brand-new company; don't replay old notices when a save is loaded.
  lastNote = next && next.hour > 0 ? (next.notes.at(-1)?.id ?? 0) : 0;
  if (next) ensureMissions(next, new Date());
  clock.set({ speed: 1 });
  emit();
}

/** Apply a player command, report failures, refresh the UI. */
export function act(command: (s: GameState) => Result, sound: () => void = sfx.click): boolean {
  if (!state) return false;
  const result = command(state);
  if (result.ok) sound();
  else {
    sfx.error();
    toast('warn', result.error);
  }
  emit();
  return result.ok;
}

export function startLoop(): () => void {
  let owed = 0;
  let last = performance.now();
  timer = setInterval(() => {
    const now = performance.now();
    // Background tabs are throttled: never fast-forward more than two seconds.
    const elapsed = Math.min(2, (now - last) / 1000);
    last = now;
    const { speed } = clock.get();
    if (!state || !speed) return;
    owed += elapsed * HOURS_PER_SECOND * speed;
    const hours = Math.floor(owed);
    if (!hours) return;
    owed -= hours;
    for (let i = 0; i < hours; i++) tick(state);
    ensureMissions(state, new Date());
    emit();
  }, 100);
  return () => {
    if (timer) clearInterval(timer);
    timer = null;
  };
}
