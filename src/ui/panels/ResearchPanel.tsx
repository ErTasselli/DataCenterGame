import { currentGen, startResearch } from '../../sim/actions';
import { TECH, TECH_BY_ID } from '../../sim/data/company';
import { has } from '../../sim/infra';
import { staffPower } from '../../sim/staff';
import { sfx } from '../../audio/sfx';
import { act, useGame } from '../../store/game';
import { Meter, money, Row } from '../common';

export function ResearchPanel() {
  const s = useGame();
  const active = s.research.active;
  const speed = 1 + 0.08 * (staffPower(s, 'devops') + staffPower(s, 'cloud'));
  return (
    <>
      <div className="card mb-3">
        <Row label="Server generation">Gen-{currentGen(s)}</Row>
        <Row label="Lab speed">{Math.round(speed * 100)}%</Row>
        <Row label="Completed">{s.research.done.length} / {TECH.length}</Row>
        {active && (
          <div className="mt-1">
            <Meter
              label={TECH_BY_ID[active.id]!.name}
              right={`${Math.ceil(((1 - active.progress) * TECH_BY_ID[active.id]!.hours) / speed / 24)} days left`}
              value={active.progress}
              max={1}
              goal
            />
          </div>
        )}
      </div>
      <div className="space-y-1.5">
        {TECH.map((t) => {
          const done = has(s, t.id);
          const running = active?.id === t.id;
          const locked =
            t.level > s.level
              ? `Company level ${t.level}`
              : t.requires?.find((r) => !has(s, r))
                ? `Needs ${t.requires.filter((r) => !has(s, r)).map((r) => TECH_BY_ID[r]!.name).join(', ')}`
                : null;
          return (
            <div key={t.id} className={`card ${done ? '!border-good/60' : locked ? 'opacity-55' : ''}`}>
              <div className="flex justify-between gap-2">
                <span className="text-sm font-semibold">{t.name}</span>
                <span className="shrink-0 text-xs text-gold">{done ? '✔ done' : money(t.cost)}</span>
              </div>
              <div className="text-xs text-mute">{t.desc}</div>
              {!done && (
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="text-xs text-mute">{locked ? `🔒 ${locked}` : `${Math.ceil(t.hours / speed / 24)} days`}</span>
                  <button className="btn" data-tech={t.id} disabled={!!locked || !!active || s.money < t.cost} onClick={() => act((g) => startResearch(g, t.id), sfx.place)}>
                    {running ? 'In progress' : 'Research'}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
