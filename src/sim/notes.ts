import type { GameState, Note } from './types';

/** Append to the company event log (the UI turns new entries into toasts). */
export function note(s: GameState, kind: Note['kind'], title: string, text: string): void {
  s.notes.push({ id: s.nextId++, hour: s.hour, kind, title, text });
  if (s.notes.length > 60) s.notes.splice(0, s.notes.length - 60);
}
