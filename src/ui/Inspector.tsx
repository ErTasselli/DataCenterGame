import type { ReactNode } from 'react';
import { objectThumb } from '../art/objects';
import { playerPos } from '../game/bus';
import { sfx } from '../audio/sfx';
import * as A from '../sim/actions';
import { MATERIALS, ROOM_BY_ID } from '../sim/data/company';
import { objectDef } from '../sim/data/objects';
import { ROLE_BY_ID } from '../sim/data/people';
import { objectTiles } from '../sim/grid';
import { repairJobs } from '../sim/staff';
import type { ObjectStatus, PlacedObject, Room } from '../sim/types';
import { act, useGame } from '../store/game';
import { select, setTool, ui } from '../store/ui';
import { kw, money, num, Row } from './common';
import { Face, Stars } from './panels/EmployeesPanel';

const STATUS: Record<ObjectStatus, [string, 'good' | 'bad']> = {
  online: ['Online', 'good'],
  broken: ['Broken — needs repair', 'bad'],
  unpowered: ['No power', 'bad'],
  'no-network': ['No free switch port', 'bad'],
  overheated: ['Shut down: too hot', 'bad'],
  attacked: ['Under cyberattack', 'bad'],
};

function Frame({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <div className="pixel-panel slide-in scroll-thin pointer-events-auto max-h-[55vh] w-72 overflow-y-auto p-3">
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="text-base font-bold">{title}</div>
        <button className="btn btn-quiet" onClick={() => select(null)} aria-label="Close">✕</button>
      </div>
      {children}
    </div>
  );
}

function ObjectCard({ o }: { o: PlacedObject }) {
  const s = useGame();
  const def = objectDef(o.defId);
  const [status, tone] = STATUS[o.status];
  const served = s.contracts.flatMap((c) => c.alloc.filter((a) => a.objectId === o.id).map((a) => ({ c, a })));
  const revenue = served.reduce((sum, { c, a }) => {
    const share = (['cpu', 'gpu', 'colo'] as const).reduce((x, k) => (c.req[k] ? x + a[k] / c.req[k] : x), 0);
    const kinds = (['cpu', 'gpu', 'colo'] as const).filter((k) => c.req[k]).length || 1;
    return sum + (c.monthly * share) / kinds;
  }, 0);
  const adjacent = objectTiles(o).some((t) => Math.hypot(t.x + 0.5 - playerPos.x, t.y + 0.5 - playerPos.y) < 1.8);
  const upgrade = def.category === 'compute' ? A.upgradeCost(s, o) : 0;
  const boost = def.category === 'compute' ? [1, 1, 1.3, 1.7][o.gen]! : 1;

  return (
    <Frame title={def.name}>
      <div className="mb-2 flex gap-2">
        <img src={objectThumb(def.id)} alt="" className="pixelated h-16 w-16 object-contain" />
        <p className="text-xs text-mute">{def.desc}</p>
      </div>
      <Row label="Status" tone={tone}>{status}</Row>
      {def.category === 'compute' && <Row label="Generation">Gen-{o.gen}{boost > 1 ? ` (+${Math.round((boost - 1) * 100)}%)` : ''}</Row>}
      {def.power > 0 && <Row label="Power draw">{kw(def.power)}</Row>}
      {def.cooling && <Row label="Cooling">{kw(def.cooling)}{def.central ? ' (all rooms)' : ''}</Row>}
      <Row label="Maintenance">{money(def.upkeep)}/mo</Row>
      {def.category === 'compute' && (
        <div className="my-1.5 border-t border-edge pt-1.5">
          <Row label="Earning" tone="good">{money(revenue)}/mo</Row>
          {served.length ? (
            served.map(({ c, a }) => (
              <Row key={c.id} label={c.customer}>
                {[a.cpu && `${num(a.cpu)} CPU`, a.gpu && `${num(a.gpu)} GPU`, a.colo && `${num(a.colo)}U`].filter(Boolean).join(' ')}
              </Row>
            ))
          ) : (
            <p className="text-xs text-mute">No customer assigned yet. Accept a lead and capacity is assigned automatically.</p>
          )}
        </div>
      )}
      {o.broken && (
        <div className="my-2 space-y-1.5">
          {o.repair > 0 && <Row label="Technician at work">{Math.round(o.repair * 100)}%</Row>}
          <button className="btn btn-good w-full" disabled={!adjacent} onClick={() => act((g) => A.repair(g, o.id, 'self'), sfx.place)}>
            {adjacent ? `Fix it yourself — ${money(A.repairCost(s, o, 'self'))}` : 'Walk next to it to fix it yourself'}
          </button>
          <button className="btn w-full" onClick={() => act((g) => A.repair(g, o.id, 'contractor'), sfx.place)}>
            Call a contractor — {money(A.repairCost(s, o, 'contractor'))}
          </button>
        </div>
      )}
      {upgrade > 0 && (
        <button className="btn btn-gold my-1 w-full" onClick={() => act((g) => A.upgrade(g, o.id), sfx.place)}>
          Upgrade to Gen-{A.currentGen(s)} — {money(upgrade)}
        </button>
      )}
      <div className="mt-2 flex gap-1.5">
        <button className="btn flex-1" onClick={() => setTool({ kind: 'move', objectId: o.id, rot: o.rot })}>Move</button>
        {def.w !== def.h && (
          <button className="btn" title="Rotate" onClick={() => act((g) => A.move(g, o.id, o.x, o.y, o.rot ? 0 : 1), sfx.place)}>⟳</button>
        )}
        <button
          className="btn btn-bad flex-1"
          onClick={() => {
            if (act((g) => A.sell(g, o.id), sfx.money)) select(null);
          }}
        >
          Sell {money(A.sellValue(o))}
        </button>
      </div>
    </Frame>
  );
}

function RoomCard({ r }: { r: Room }) {
  const s = useGame();
  const def = ROOM_BY_ID[r.type];
  const inside = s.objects.filter((o) => o.x >= r.x && o.x < r.x + r.w && o.y >= r.y && o.y < r.y + r.h);
  const load = inside.reduce((a, o) => a + (o.status === 'online' ? objectDef(o.defId).power : 0), 0);
  const cooling = inside.reduce((a, o) => a + (objectDef(o.defId).central ? 0 : (objectDef(o.defId).cooling ?? 0)), 0);
  return (
    <Frame title={def.name}>
      <p className="mb-1 text-xs text-mute">{def.desc}</p>
      <Row label="Size">{r.w}×{r.h}</Row>
      <Row label="Temperature" tone={r.temp > 32 ? 'bad' : 'good'}>{num(r.temp, 1)}°C</Row>
      <Row label="Heat load">{kw(load)}</Row>
      <Row label="Cooling units">{kw(cooling)}</Row>
      <Row label="Objects">{inside.length}</Row>
      <div className="mt-2 text-xs text-mute">Extend by one row</div>
      <div className="grid grid-cols-4 gap-1">
        {(['north', 'south', 'west', 'east'] as const).map((side) => (
          <button key={side} className="btn" title={`${money(A.expandCost(r, side))}`} onClick={() => act((g) => A.expandRoom(g, r.id, side), sfx.place)}>
            {{ north: '↗ N', south: '↙ S', west: '↖ W', east: '↘ E' }[side]}
          </button>
        ))}
      </div>
      <div className="mt-1 text-xs text-mute">N / S {money(A.expandCost(r, 'north'))} · W / E {money(A.expandCost(r, 'east'))}</div>
      <div className="mt-2 text-xs text-mute">Building material</div>
      <div className="space-y-1">
        {MATERIALS.map((m) => (
          <button
            key={m.id}
            className={`btn w-full !justify-between ${r.material === m.id ? 'btn-gold' : 'btn-quiet'}`}
            disabled={m.level > s.level}
            title={m.desc}
            onClick={() => act((g) => A.setMaterial(g, r.id, m.id), sfx.place)}
          >
            <span>{m.name}</span>
            <span className="text-xs">{m.level > s.level ? `Lv ${m.level}` : r.material === m.id ? '✔' : money(A.materialCost(r, m.id))}</span>
          </button>
        ))}
      </div>
      <button
        className="btn btn-bad mt-2 w-full"
        onClick={() => {
          if (act((g) => A.demolishRoom(g, r.id), sfx.money)) select(null);
        }}
      >
        Demolish (40% refund)
      </button>
    </Frame>
  );
}

export function Inspector() {
  const s = useGame();
  const selection = ui.use((u) => u.selection);
  const tool = ui.use((u) => u.tool);
  if (!selection || tool.kind !== 'idle') return null;
  if (selection.kind === 'object') {
    const o = s.objects.find((x) => x.id === selection.id);
    return o ? <ObjectCard o={o} /> : null;
  }
  if (selection.kind === 'room') {
    const r = s.rooms.find((x) => x.id === selection.id);
    return r ? <RoomCard r={r} /> : null;
  }
  const e = s.employees.find((x) => x.id === selection.id);
  if (!e) return null;
  const job = repairJobs(s).get(e.id);
  return (
    <Frame title={e.name}>
      <div className="flex gap-2">
        <Face e={e} />
        <div className="text-xs">
          <div className="text-mute">{ROLE_BY_ID[e.role].name}</div>
          <Stars n={e.skill} />
          <div>{money(e.salary)}/mo</div>
        </div>
      </div>
      <p className="mt-2 text-xs text-sky">{ROLE_BY_ID[e.role].effect}</p>
      <Row label="Doing">{job ? `Repairing ${objectDef(s.objects.find((o) => o.id === job)!.defId).name}` : 'Making the rounds'}</Row>
      <button
        className="btn btn-bad mt-2 w-full"
        onClick={() => {
          if (act((g) => A.fire(g, e.id))) select(null);
        }}
      >
        Let go (severance {money(A.signingFee(e.salary))})
      </button>
    </Frame>
  );
}
