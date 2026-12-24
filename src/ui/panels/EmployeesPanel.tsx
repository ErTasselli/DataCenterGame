import { characterThumb } from '../../art/characters';
import { fire, hire, signingFee, staffLimit } from '../../sim/actions';
import { ROLE_BY_ID } from '../../sim/data/people';
import { productivity, repairJobs } from '../../sim/staff';
import type { Employee } from '../../sim/types';
import { sfx } from '../../audio/sfx';
import { act, useGame } from '../../store/game';
import { select } from '../../store/ui';
import { Empty, money, Row, Section } from '../common';

export const Stars = ({ n }: { n: number }) => <span className="text-gold">{'★'.repeat(n)}<span className="text-[#555a86]">{'★'.repeat(5 - n)}</span></span>;

export function Face({ e }: { e: Pick<Employee, 'look' | 'role'> }) {
  return (
    <span className="flex h-14 w-10 shrink-0 items-end justify-center overflow-hidden rounded bg-[#1a1d3a]">
      <img src={characterThumb(e.look, e.role)} alt="" className="pixelated w-8" />
    </span>
  );
}

export function EmployeesPanel() {
  const s = useGame();
  const jobs = repairJobs(s);
  const payroll = s.employees.reduce((a, e) => a + e.salary, 0);
  const desks = s.derived.desks;

  return (
    <>
      <div className="card mb-3">
        <Row label="Team">{s.employees.length} / {staffLimit(s)}</Row>
        <Row label="Payroll">{money(payroll)}/mo</Row>
        <Row label="Productivity" tone={productivity(s) >= 1 ? 'good' : 'bad'}>{Math.round(productivity(s) * 100)}%</Row>
        <Row label="Workstations" tone={desks < s.employees.length ? 'bad' : undefined}>{desks}</Row>
        <p className="mt-1 text-xs text-mute">Desks, an office and comfort items raise productivity.</p>
      </div>
      <Section title="Your team">
        {!s.employees.length && <Empty>Nobody yet. A System Administrator will fix broken servers for you.</Empty>}
        {s.employees.map((e) => (
          <div key={e.id} className="card flex gap-2">
            <Face e={e} />
            <div className="min-w-0 flex-1">
              <button className="text-sm font-semibold hover:text-gold" onClick={() => select({ kind: 'employee', id: e.id })}>{e.name}</button>
              <div className="text-xs text-mute">{ROLE_BY_ID[e.role].name} · <Stars n={e.skill} /></div>
              <div className="text-xs">{money(e.salary)}/mo{jobs.has(e.id) && <span className="text-sky"> · repairing</span>}</div>
            </div>
            <button className="btn btn-bad self-center" title={`Severance ${money(signingFee(e.salary))}`} onClick={() => act((g) => fire(g, e.id))}>
              Let go
            </button>
          </div>
        ))}
      </Section>
      <Section title="Candidates" extra={<span className="text-xs text-mute">new list in {Math.max(0, Math.ceil((s.candidatesAt - s.hour) / 24))} days</span>}>
        {!s.candidates.length && <Empty>No applicants right now.</Empty>}
        {s.candidates.map((c) => (
          <div key={c.id} className="card flex gap-2">
            <Face e={c} />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold">{c.name}</div>
              <div className="text-xs text-mute">{ROLE_BY_ID[c.role].name} · <Stars n={c.skill} /></div>
              <div className="text-xs text-sky">{ROLE_BY_ID[c.role].effect}</div>
              <div className="text-xs">{money(c.salary)}/mo · signing {money(signingFee(c.salary))}</div>
            </div>
            <button
              className="btn btn-good self-center"
              data-hire={c.role}
              disabled={s.employees.length >= staffLimit(s) || s.money < signingFee(c.salary)}
              onClick={() => act((g) => hire(g, c.id), sfx.money)}
            >
              Hire
            </button>
          </div>
        ))}
      </Section>
    </>
  );
}
