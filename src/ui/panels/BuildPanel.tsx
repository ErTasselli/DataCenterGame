import { useState } from 'react';
import { floorSprite } from '../../art/tiles';
import { lockReason } from '../../sim/actions';
import { RAISED_FLOOR_COST, ROOMS } from '../../sim/data/company';
import { OBJECTS } from '../../sim/data/objects';
import type { RoomType } from '../../sim/types';
import { useGame } from '../../store/game';
import { select, setTool, ui } from '../../store/ui';
import { money, Section, Tabs } from '../common';
import { Catalog } from './Catalog';

const swatches = new Map<RoomType, string>();
function swatch(type: RoomType) {
  let url = swatches.get(type);
  if (!url) swatches.set(type, (url = floorSprite(type, 1).canvas.toDataURL()));
  return url;
}

export function BuildPanel() {
  const s = useGame();
  const [tab, setTab] = useState<'rooms' | 'furniture'>('rooms');
  const tool = ui.use((u) => u.tool);

  return (
    <>
      <Tabs value={tab} onChange={setTab} options={[['rooms', 'Rooms'], ['furniture', 'Furniture']]} />
      {tab === 'furniture' ? (
        <>
          <p className="mb-2 text-xs text-mute">Click an item then click a tile, or drag it into the building. R rotates, right-click cancels.</p>
          <Catalog items={OBJECTS.filter((o) => o.category === 'furniture')} />
        </>
      ) : (
        <>
          <Section title="Build a room">
            <p className="text-xs text-mute">Pick a type, then drag a rectangle that touches your building.</p>
            {ROOMS.map((r) => {
              const locked = lockReason(s, r);
              const active = tool.kind === 'room' && tool.type === r.id;
              return (
                <button
                  key={r.id}
                  data-room={r.id}
                  disabled={!!locked}
                  className={`card flex w-full items-center gap-2 text-left ${locked ? 'opacity-55' : 'cursor-pointer hover:brightness-110'} ${active ? '!border-gold' : ''}`}
                  onClick={() => setTool(active ? { kind: 'idle' } : { kind: 'room', type: r.id })}
                >
                  <img src={swatch(r.id)} alt="" className="pixelated w-12 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="flex justify-between gap-2">
                      <span className="text-sm font-semibold">{r.name}</span>
                      <span className="shrink-0 text-xs text-gold">{money(r.tileCost)}/tile</span>
                    </span>
                    <span className="block text-xs text-mute">{locked ? `🔒 ${locked}` : r.desc}</span>
                  </span>
                </button>
              );
            })}
          </Section>
          <Section title="Raised floor">
            <p className="text-xs text-mute">Under racks, it makes cooling 15% more effective. {money(RAISED_FLOOR_COST)} per tile.</p>
            <div className="flex gap-1.5">
              <button className={`btn ${tool.kind === 'floor' && !tool.remove ? 'btn-gold' : ''}`} onClick={() => setTool({ kind: 'floor', remove: false })}>
                Lay floor
              </button>
              <button className={`btn btn-quiet ${tool.kind === 'floor' && tool.remove ? '!bg-bad' : ''}`} onClick={() => setTool({ kind: 'floor', remove: true })}>
                Remove
              </button>
            </div>
          </Section>
          <Section title={`Your rooms (${s.rooms.length})`}>
            {s.rooms.map((r) => (
              <button key={r.id} className="card flex w-full justify-between text-left text-sm hover:brightness-110" onClick={() => select({ kind: 'room', id: r.id })}>
                <span>
                  {ROOMS.find((d) => d.id === r.type)!.name} <span className="text-mute">{r.w}×{r.h}</span>
                </span>
                <span className={r.temp > 34 ? 'text-bad' : r.temp > 29 ? 'text-gold' : 'text-good'}>{Math.round(r.temp)}°C</span>
              </button>
            ))}
          </Section>
        </>
      )}
    </>
  );
}
