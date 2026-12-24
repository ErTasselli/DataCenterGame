// The company is saved in this browser (localStorage). No account, no server.
import { loadGame, newGame } from '../sim/state';
import { createStore } from './createStore';
import { emit, getGame, setGame } from './game';
import { toast, ui } from './ui';

export const SAVE_KEY = 'dct.save';

export const saveStatus = createStore({ lastSaved: 0, error: '' });

const randomSeed = () => Math.floor(Math.random() * 2 ** 31);

export function hasSave(): boolean {
  try {
    return localStorage.getItem(SAVE_KEY) !== null;
  } catch {
    return false; // storage blocked by the browser
  }
}

/** Load the saved company, or found a new one. */
export function startGame(): void {
  let stored = false;
  let state = null;
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    stored = raw !== null;
    if (raw !== null) state = loadGame(JSON.parse(raw));
  } catch {
    // Handled below: an unreadable save starts a new company.
  }
  if (stored && !state) toast('bad', 'Save could not be read', 'Starting a new company.');
  setGame(state ?? newGame('My Datacenter', randomSeed()));
  ui.set({ panel: null, selection: null, tool: { kind: 'idle' } });
  save();
}

export function save(): void {
  const s = getGame();
  if (!s) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
    saveStatus.set({ lastSaved: Date.now(), error: '' });
  } catch (error) {
    // Report once, not every autosave.
    if (!saveStatus.get().error) toast('bad', 'Save failed', (error as Error).message);
    saveStatus.set({ error: (error as Error).message });
  }
}

/** Throw the company away and start over, keeping its name and your look. */
export function restartCompany(): void {
  const s = getGame();
  if (!s) return;
  const fresh = newGame(s.companyName, randomSeed());
  fresh.look = s.look;
  setGame(fresh);
  ui.set({ selection: null, panel: null });
  save();
}

export function rename(companyName: string): void {
  const s = getGame();
  if (!s || !companyName.trim()) return;
  s.companyName = companyName.trim().slice(0, 30);
  emit();
  save();
}

/** Autosave every 15 s, and whenever the tab is hidden or closed. */
export function startAutosave(): () => void {
  const timer = setInterval(save, 15_000);
  const hidden = () => document.visibilityState === 'hidden' && save();
  document.addEventListener('visibilitychange', hidden);
  window.addEventListener('pagehide', save);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', hidden);
    window.removeEventListener('pagehide', save);
  };
}
