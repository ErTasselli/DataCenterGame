// The saved game lives in the browser's localStorage.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getGame } from '../src/store/game';
import { hasSave, rename, restartCompany, SAVE_KEY, startGame } from '../src/store/save';

beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
  });
});

const stored = () => JSON.parse(localStorage.getItem(SAVE_KEY)!);

describe('saved game', () => {
  it('founds a company on the first visit and keeps it for the next', () => {
    expect(hasSave()).toBe(false);
    startGame();
    expect(hasSave()).toBe(true);
    rename('Acme Cloud');
    getGame()!.money = 4321;
    rename('Acme Cloud');

    startGame();
    expect(getGame()).toMatchObject({ companyName: 'Acme Cloud', money: 4321 });
  });

  it('starts over on request, keeping the name and the character', () => {
    startGame();
    rename('Acme Cloud');
    getGame()!.money = 1;
    getGame()!.look.shirt = 3;
    restartCompany();
    expect(stored()).toMatchObject({ companyName: 'Acme Cloud', money: 10_000, hour: 0, look: { shirt: 3 } });
  });

  it('survives a corrupted save', () => {
    localStorage.setItem(SAVE_KEY, '{not json');
    startGame();
    expect(getGame()!.money).toBe(10_000);
    expect(stored().saveVersion).toBe(1);
  });
});
