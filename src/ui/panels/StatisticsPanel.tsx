import { LEVELS } from '../../sim/data/company';
import { objectDef } from '../../sim/data/objects';
import { gameDate, levelRequirements, valuation } from '../../sim/progression';
import { useGame } from '../../store/game';
import { Meter, money, num, Row, Section } from '../common';

export function StatisticsPanel() {
  const s = useGame();
  const req = levelRequirements(s);
  const racks = s.objects.filter((o) => objectDef(o.defId).category === 'compute').length;
  const date = gameDate(s.hour);
  return (
    <>
      <Section title="Company progression">
        <div className="card">
          <div className="text-sm font-bold">Level {s.level}: {LEVELS[s.level - 1]!.title}</div>
          {req ? (
            <div className="mt-1.5 space-y-1.5">
              <div className="text-xs text-mute">Next: {req.next.title}. Bonus {money(req.next.reward)}.</div>
              {req.checks.map((c) => (
                <Meter key={c.label} label={c.label} right={c.label.includes('revenue') ? `${money(c.have)} / ${money(c.need)}` : `${num(c.have)} / ${num(c.need)}`} value={c.have} max={c.need || 1} goal />
              ))}
            </div>
          ) : (
            <p className="text-sm text-gold">You run a global datacenter company. 🏆</p>
          )}
        </div>
        <ol className="card text-xs">
          {LEVELS.map((l) => (
            <li key={l.level} className={l.level === s.level ? 'text-gold' : l.level < s.level ? 'text-good' : 'text-mute'}>
              {l.level < s.level ? '✔' : l.level === s.level ? '▶' : '·'} {l.level}. {l.title}
            </li>
          ))}
        </ol>
      </Section>
      <Section title="Facility">
        <div className="card">
          <Row label="Game date">Month {date.month}, day {date.day}</Row>
          <Row label="Valuation">{money(valuation(s))}</Row>
          <Row label="Rooms">{s.rooms.length}</Row>
          <Row label="Floor area">{num(s.rooms.reduce((a, r) => a + r.w * r.h, 0))} tiles</Row>
          <Row label="Compute racks">{racks}</Row>
          <Row label="Equipment">{s.objects.length}</Row>
          <Row label="Employees">{s.employees.length}</Row>
          <Row label="PUE">{s.derived.power.it > 0 ? (s.derived.power.total / s.derived.power.it).toFixed(2) : '—'}</Row>
        </div>
      </Section>
      <Section title="Lifetime">
        <div className="card">
          <Row label="Revenue">{money(s.stats.revenueTotal)}</Row>
          <Row label="Operating expenses">{money(s.stats.expenseTotal)}</Row>
          <Row label="Best monthly revenue">{money(s.stats.peakMrr)}</Row>
          <Row label="Contracts signed">{s.stats.contractsAccepted}</Row>
          <Row label="Renewed / lost">{s.stats.contractsCompleted} / {s.stats.contractsLost}</Row>
          <Row label="Repairs">{s.stats.repairs}</Row>
          <Row label="Attacks repelled">{s.stats.attacksRepelled}</Row>
          <Row label="Outages survived">{s.stats.outagesSurvived}</Row>
          <Row label="Months with all SLAs met">{s.stats.perfectMonths}</Row>
        </div>
      </Section>
    </>
  );
}
