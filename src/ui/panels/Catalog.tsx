import { objectThumb } from '../../art/objects';
import { lockReason } from '../../sim/actions';
import { objectDef } from '../../sim/data/objects';
import type { ObjectCategory, ObjectDef } from '../../sim/types';
import { useGame } from '../../store/game';
import { setTool, ui } from '../../store/ui';
import { kw, money } from '../common';

function specs(d: ObjectDef): string[] {
  const out: string[] = [];
  if (d.cpu) out.push(`${d.cpu} CPU`);
  if (d.gpu) out.push(`${d.gpu} GPU`);
  if (d.colo) out.push(`${d.colo}U colo`);
  if (d.cooling) out.push(`❄ ${kw(d.cooling)}`);
  if (d.power) out.push(`⚡ ${kw(d.power)}`);
  if (d.ports) out.push(`${d.ports} ports`);
  if (d.uses) out.push(`uses ${d.uses} port${d.uses > 1 ? 's' : ''}`);
  if (d.routing) out.push(`${d.routing} Gbps routing`);
  if (d.uplink) out.push(`+${d.uplink} Gbps`);
  if (d.pdu) out.push(`+${kw(d.pdu)} distribution`);
  if (d.ups) out.push(`${kw(d.ups)} battery`);
  if (d.generator) out.push(`${kw(d.generator)} backup`);
  if (d.produces) out.push(`+${kw(d.produces)} solar`);
  if (d.security) out.push(`+${d.security} security`);
  if (d.comfort) out.push(`+${d.comfort} comfort`);
  if (d.w * d.h > 1) out.push(`${d.w}×${d.h} tiles`);
  return out;
}

/** Shop cards: click to pick up, or drag straight into the world. */
export function Catalog({ items }: { items: ObjectDef[] }) {
  const s = useGame();
  const tool = ui.use((u) => u.tool);
  const active = tool.kind === 'place' ? tool.defId : '';
  const counts = new Map<string, number>();
  for (const o of s.objects) counts.set(o.defId, (counts.get(o.defId) ?? 0) + 1);

  return (
    <div className="space-y-1.5">
      {items.map((def) => {
        const locked = lockReason(s, objectDef(def.id));
        const poor = !locked && s.money < def.cost;
        return (
          <button
            key={def.id}
            data-item={def.id}
            disabled={!!locked}
            title={def.desc}
            className={`card flex w-full select-none gap-2 text-left ${locked ? 'opacity-55' : 'cursor-grab hover:brightness-110'} ${active === def.id ? '!border-gold' : ''}`}
            onClick={() => setTool({ kind: 'place', defId: def.id, rot: 0 })}
            onPointerDown={(e) => {
              if (locked || e.pointerType !== 'mouse' || e.button !== 0) return;
              const start = { x: e.clientX, y: e.clientY };
              const move = (ev: PointerEvent) => {
                if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 8) return;
                stop();
                setTool({ kind: 'place', defId: def.id, rot: 0, dragging: true });
              };
              const stop = () => {
                window.removeEventListener('pointermove', move);
                window.removeEventListener('pointerup', stop);
              };
              window.addEventListener('pointermove', move);
              window.addEventListener('pointerup', stop);
            }}
          >
            <span className="flex h-14 w-14 shrink-0 items-end justify-center rounded bg-[#1a1d3a] p-0.5">
              <img src={objectThumb(def.id)} alt="" draggable={false} className="pixelated max-h-full max-w-full" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex justify-between gap-2">
                <span className="truncate text-sm font-semibold">{def.name}</span>
                <span className={`shrink-0 text-sm ${poor ? 'text-bad' : 'text-gold'}`}>{money(def.cost)}</span>
              </span>
              <span className="block text-xs text-mute">{locked ? `🔒 ${locked}` : def.desc}</span>
              <span className="mt-0.5 block text-xs text-sky">
                {specs(def).join(' · ')}
                {def.upkeep > 0 && ` · ${money(def.upkeep)}/mo`}
                {counts.get(def.id) ? ` · owned ${counts.get(def.id)}` : ''}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

export const CATEGORY_LABEL: Record<ObjectCategory, string> = {
  compute: 'Compute', network: 'Network', cooling: 'Cooling', power: 'Power', furniture: 'Furniture & safety',
};
