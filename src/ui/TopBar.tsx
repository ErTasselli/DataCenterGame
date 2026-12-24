import { useState } from 'react';
import { LEVELS } from '../sim/data/company';
import { gameDate, levelRequirements } from '../sim/progression';
import { clock, useGame } from '../store/game';
import { openPanel } from '../store/ui';
import { sfx } from '../audio/sfx';
import { kw, money } from './common';

function Stat({ icon, label, value, tone, onClick, id }: { icon: string; label: string; value: string; tone?: string; onClick?: () => void; id: string }) {
  return (
    <button className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded px-2 py-0.5 text-left hover:bg-panel-2" onClick={onClick} data-stat={id}>
      <span className="text-base max-sm:hidden" aria-hidden>{icon}</span>
      <span>
        <span className="block text-[10px] leading-3 text-mute uppercase">{label}</span>
        <span className={`block text-sm leading-4 font-bold whitespace-nowrap ${tone ?? ''}`}>{value}</span>
      </span>
    </button>
  );
}

export function TopBar() {
  const s = useGame();
  const speed = clock.use((c) => c.speed);
  const [log, setLog] = useState(false);
  const d = s.derived;
  const req = levelRequirements(s);
  const progress = req ? req.checks.reduce((a, c) => a + Math.min(1, c.need ? c.have / c.need : 1), 0) / req.checks.length : 1;
  const date = gameDate(s.hour);
  const load = d.power.total / d.power.grid;

  return (
    <header className="pointer-events-auto absolute inset-x-0 top-0 z-30">
      <div className="scroll-thin flex items-center gap-1 max-sm:flex-wrap max-sm:gap-x-0 overflow-x-auto border-b-2 border-[#0d0e1f] bg-panel px-2 py-1 shadow-[inset_0_-2px_0_var(--color-edge)]">
        <Stat id="money" icon="💰" label="Money" value={money(s.money)} tone={s.money < 0 ? 'text-bad' : 'text-gold'} onClick={() => openPanel('finances')} />
        <Stat id="revenue" icon="📈" label="Revenue / h" value={money(d.revenueHour)} tone="text-good" onClick={() => openPanel('customers')} />
        <Stat id="expenses" icon="📉" label="Expenses / h" value={money(d.expenseHour)} tone="text-bad" onClick={() => openPanel('finances')} />
        <Stat id="power" icon="⚡" label="Electricity" value={`${kw(d.power.total)} / ${kw(d.power.grid)}`} tone={load > 0.95 || !d.power.gridOnline ? 'text-bad' : load > 0.8 ? 'text-gold' : ''} onClick={() => openPanel('infrastructure')} />
        <button className="min-w-36 shrink-0 cursor-pointer rounded px-2 py-0.5 text-left hover:bg-panel-2 max-sm:min-w-28" onClick={() => openPanel('statistics')} data-stat="level">
          <span className="block text-[10px] leading-3 text-mute uppercase">Level {s.level}</span>
          <span className="block text-sm leading-4 font-bold whitespace-nowrap">{LEVELS[s.level - 1]!.title}</span>
          <span className="mt-0.5 block h-1.5 rounded-sm bg-[#12142a]">
            <span className="block h-full rounded-sm bg-gold" style={{ width: `${progress * 100}%` }} />
          </span>
        </button>
        <div className="ml-auto flex shrink-0 items-center gap-1 pl-2">
          <span className="mr-1 text-right text-[11px] leading-3 text-mute">
            <span className="block">Month {date.month} · Day {date.day}</span>
            <span className="block">{String(date.hour).padStart(2, '0')}:00</span>
          </span>
          {([0, 1, 2, 4] as const).map((v) => (
            <button key={v} className={`btn !px-2 ${speed === v ? 'btn-gold' : 'btn-quiet'}`} aria-label={v ? `Speed ${v}x` : 'Pause'} onClick={() => { sfx.click(); clock.set({ speed: v }); }}>
              {v ? `${v}×` : '❚❚'}
            </button>
          ))}
          <button className={`btn !px-2 ${log ? 'btn-gold' : 'btn-quiet'}`} aria-label="Event log" onClick={() => setLog(!log)}>🔔</button>
        </div>
      </div>
      {d.warnings.length > 0 && (
        <div className="pointer-events-none mt-1 flex flex-col items-center gap-0.5 px-2">
          {d.warnings.slice(0, 3).map((w) => (
            <div key={w} className="rounded border-2 border-[#0d0e1f] bg-[#7c2d3a] px-2 py-0.5 text-center text-xs">⚠ {w}</div>
          ))}
        </div>
      )}
      {log && (
        <div className="pixel-panel scroll-thin absolute top-full right-2 mt-1 max-h-[55vh] w-80 overflow-y-auto p-2">
          <div className="mb-1 text-sm font-bold text-gold">Company log</div>
          {[...s.notes].reverse().map((n) => (
            <div key={n.id} className="mb-1 rounded bg-panel-2 px-2 py-1 text-xs">
              <span className={n.kind === 'bad' ? 'text-bad' : n.kind === 'good' ? 'text-good' : n.kind === 'event' ? 'text-gold' : 'text-sky'}>{n.title}</span>
              <span className="float-right text-mute">M{gameDate(n.hour).month} D{gameDate(n.hour).day}</span>
              <div className="text-mute">{n.text}</div>
            </div>
          ))}
        </div>
      )}
    </header>
  );
}
