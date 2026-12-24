// Toasts, the getting-started checklist, camera buttons and the build hint bar.
import { useState } from 'react';
import { bus } from '../game/bus';
import { objectDef } from '../sim/data/objects';
import { useGame } from '../store/game';
import { dismiss, openPanel, setTool, ui, type PanelId } from '../store/ui';

export function Toasts() {
  const toasts = ui.use((u) => u.toasts);
  // Stay centred in whatever part of the screen an open panel leaves free.
  const panelOpen = ui.use((u) => !!u.panel);
  return (
    <div className={`pointer-events-none absolute top-28 left-1/2 z-40 flex w-72 max-w-[80vw] -translate-x-1/2 flex-col gap-1.5 sm:top-auto sm:bottom-28 ${panelOpen ? 'sm:left-[calc(50%+12.5rem)]' : ''}`} aria-live="polite">
      {toasts.map((t) => {
        const color = t.tone === 'bad' ? 'border-l-bad' : t.tone === 'good' ? 'border-l-good' : t.tone === 'event' ? 'border-l-gold' : t.tone === 'warn' ? 'border-l-gold' : 'border-l-sky';
        return (
          <button key={t.id} className={`slide-in pointer-events-auto cursor-pointer rounded border-2 border-l-[6px] border-[#0d0e1f] bg-panel/95 px-2.5 py-1.5 text-left ${color}`} onClick={() => dismiss(t.id)}>
            <div className="text-sm font-bold">{t.title}</div>
            {t.text && <div className="text-xs text-mute">{t.text}</div>}
          </button>
        );
      })}
    </div>
  );
}

export function Checklist() {
  const s = useGame();
  const [hidden, setHidden] = useState(() => localStorage.getItem('dct.checklist') === 'off');
  const owns = (test: (id: string) => boolean) => s.objects.some((o) => test(o.defId));
  const steps: { done: boolean; text: string; panel: PanelId }[] = [
    { done: owns((id) => !!objectDef(id).routing), text: 'Place an Edge Router (Infrastructure → Network)', panel: 'infrastructure' },
    { done: owns((id) => !!objectDef(id).ports), text: 'Place an Access Switch', panel: 'infrastructure' },
    { done: owns((id) => objectDef(id).category === 'compute'), text: 'Install a Server Rack (Compute)', panel: 'infrastructure' },
    { done: s.stats.contractsAccepted > 0, text: 'Sign your first customer (Customers)', panel: 'customers' },
    { done: owns((id) => !!objectDef(id).cooling), text: 'Add cooling before the second rack', panel: 'infrastructure' },
    { done: s.stats.hired > 0, text: 'Hire a System Administrator (Employees)', panel: 'employees' },
  ];
  const left = steps.filter((x) => !x.done).length;
  if (hidden || !left) return null;
  return (
    <div className="pixel-panel pointer-events-auto w-64 p-2.5 max-sm:hidden">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-sm font-bold text-gold">Getting started</span>
        <button
          className="cursor-pointer text-xs text-mute hover:text-ink"
          onClick={() => {
            localStorage.setItem('dct.checklist', 'off');
            setHidden(true);
          }}
        >
          hide
        </button>
      </div>
      {steps.map((step, i) => (
        <button key={i} className={`flex w-full cursor-pointer gap-1.5 text-left text-xs leading-5 ${step.done ? 'text-mute line-through' : 'hover:text-gold'}`} onClick={() => ui.get().panel !== step.panel && openPanel(step.panel)}>
          <span className={step.done ? 'text-good' : ''}>{step.done ? '✔' : '☐'}</span>
          <span>{step.text}</span>
        </button>
      ))}
    </div>
  );
}

export function CameraControls() {
  const button = (label: string, title: string, onClick: () => void) => (
    <button className="btn btn-quiet !h-9 !w-9 !p-0 !text-base" title={title} aria-label={title} onClick={onClick}>{label}</button>
  );
  return (
    <div className="pointer-events-auto flex gap-1">
      {button('⟲', 'Rotate view left', () => bus.emit({ type: 'rotate', step: -1 }))}
      {button('⟳', 'Rotate view right (Q)', () => bus.emit({ type: 'rotate', step: 1 }))}
      {button('－', 'Zoom out', () => bus.emit({ type: 'zoom', step: -1 }))}
      {button('＋', 'Zoom in', () => bus.emit({ type: 'zoom', step: 1 }))}
      {button('◎', 'Center on me (C)', () => bus.emit({ type: 'center' }))}
    </div>
  );
}

export function HintBar() {
  const tool = ui.use((u) => u.tool);
  const hint = ui.use((u) => u.hint);
  if (tool.kind === 'idle') return null;
  return (
    <div className="pointer-events-auto flex items-center gap-2 rounded-md border-2 border-[#0d0e1f] bg-panel px-3 py-1.5 text-sm">
      <span data-hint>{hint || 'Click a tile in your datacenter'}</span>
      {(tool.kind === 'place' || tool.kind === 'move') && (
        <button className="btn btn-quiet" onClick={() => setTool({ ...tool, rot: tool.rot ? 0 : 1 })}>⟳ R</button>
      )}
      <button className="btn btn-bad" onClick={() => setTool({ kind: 'idle' })}>Done</button>
    </div>
  );
}
