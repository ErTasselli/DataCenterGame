import type { RoomType } from '../sim/types';
import { createStore } from './createStore';
import { sfx } from '../audio/sfx';

export type PanelId =
  | 'build' | 'infrastructure' | 'employees' | 'customers' | 'research'
  | 'finances' | 'statistics' | 'missions' | 'settings';

export type Tool =
  | { kind: 'idle' }
  | { kind: 'place'; defId: string; rot: 0 | 1; dragging?: boolean }
  | { kind: 'move'; objectId: string; rot: 0 | 1; dragging?: boolean }
  | { kind: 'room'; type: RoomType }
  | { kind: 'floor'; remove: boolean };

export type Selection = { kind: 'object'; id: string } | { kind: 'room'; id: string } | { kind: 'employee'; id: string } | null;

export interface Toast {
  id: number;
  tone: 'info' | 'good' | 'warn' | 'bad' | 'event';
  title: string;
  text: string;
}

export const ui = createStore({
  panel: null as PanelId | null,
  tool: { kind: 'idle' } as Tool,
  selection: null as Selection,
  toasts: [] as Toast[],
  /** Short explanation shown next to the cursor while building. */
  hint: '' as string,
});

let toastId = 0;

export function toast(tone: Toast['tone'], title: string, text = '') {
  const id = ++toastId;
  ui.set({ toasts: [...ui.get().toasts.slice(-3), { id, tone, title, text }] });
  setTimeout(() => dismiss(id), tone === 'event' || tone === 'bad' ? 9000 : 5000);
}

export function dismiss(id: number) {
  ui.set({ toasts: ui.get().toasts.filter((t) => t.id !== id) });
}

export function openPanel(panel: PanelId | null) {
  sfx.click();
  ui.set({ panel: ui.get().panel === panel ? null : panel });
}

export function setTool(tool: Tool) {
  // On a phone an open panel covers the building, so picking something closes it.
  const phone = tool.kind !== 'idle' && globalThis.matchMedia?.('(max-width: 639px)').matches;
  ui.set({ tool, hint: '', ...(tool.kind === 'idle' ? {} : { selection: null }), ...(phone ? { panel: null } : {}) });
}

export const select = (selection: Selection) => ui.set({ selection });
