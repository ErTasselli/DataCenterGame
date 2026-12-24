import { loanOptions, loanTotal, repayLoan, takeLoan } from '../../sim/actions';
import { HOURS_PER_MONTH } from '../../sim/data/company';
import { hourlyCosts } from '../../sim/infra';
import { valuation } from '../../sim/progression';
import type { Ledger, MonthRecord } from '../../sim/types';
import { sfx } from '../../audio/sfx';
import { act, useGame } from '../../store/game';
import { money, Row, Section } from '../common';

const LINES: [keyof Ledger, string][] = [
  ['electricity', 'Electricity (IT)'], ['cooling', 'Cooling'], ['maintenance', 'Hardware maintenance'],
  ['connectivity', 'Internet'], ['salaries', 'Salaries'], ['penalties', 'SLA penalties'],
  ['loans', 'Loan repayments'], ['other', 'Research & incidents'],
];

const costsOf = (l: Ledger) => LINES.reduce((a, [k]) => a + l[k], 0);

function ProfitChart({ history }: { history: MonthRecord[] }) {
  const months = history.slice(-12);
  const values = months.map((m) => m.revenue - costsOf(m));
  const max = Math.max(1, ...values.map(Math.abs));
  return (
    <div className="card">
      <div className="mb-1 text-xs text-mute">Operating profit, last {months.length} months (excluding construction)</div>
      <svg viewBox="0 0 240 90" className="w-full" role="img" aria-label="Monthly profit chart">
        <line x1="0" y1="45" x2="240" y2="45" stroke="#555fa8" strokeWidth="1" />
        {values.map((v, i) => {
          const h = Math.max(1, (Math.abs(v) / max) * 42);
          return (
            <rect key={months[i]!.month} x={i * 20 + 3} y={v >= 0 ? 45 - h : 45} width="14" height={h} fill={v >= 0 ? '#5ee08a' : '#ff7a7a'}>
              <title>{`Month ${months[i]!.month}: ${money(v)}`}</title>
            </rect>
          );
        })}
      </svg>
      <div className="flex justify-between text-xs text-mute">
        <span>{months[0] ? `M${months[0].month}` : ''}</span>
        <span>max ±{money(max)}</span>
        <span>{months.length ? `M${months[months.length - 1]!.month}` : ''}</span>
      </div>
    </div>
  );
}

export function FinancesPanel() {
  const s = useGame();
  const costs = hourlyCosts(s);
  const run = Object.values(costs).reduce((a, b) => a + b, 0) * HOURS_PER_MONTH;
  const revenue = s.derived.revenueHour * HOURS_PER_MONTH;
  const last = s.history[s.history.length - 1];
  return (
    <>
      <Section title="Balance">
        <div className="card">
          <Row label="Cash" tone={s.money < 0 ? 'bad' : 'gold'}>{money(s.money)}</Row>
          <Row label="Company valuation">{money(valuation(s))}</Row>
          <Row label="Debt">{money(s.loans.reduce((a, l) => a + l.remaining, 0))}</Row>
        </div>
      </Section>
      <Section title="Monthly run rate">
        <div className="card">
          <Row label="Revenue" tone="good">{money(revenue)}</Row>
          <Row label="Electricity + cooling">−{money((costs.electricity + costs.cooling) * HOURS_PER_MONTH)}</Row>
          <Row label="Maintenance">−{money(costs.maintenance * HOURS_PER_MONTH)}</Row>
          <Row label="Internet">−{money(costs.connectivity * HOURS_PER_MONTH)}</Row>
          <Row label="Salaries">−{money(costs.salaries * HOURS_PER_MONTH)}</Row>
          <Row label="Loans">−{money(costs.loans * HOURS_PER_MONTH)}</Row>
          <div className="mt-1 border-t border-edge pt-1">
            <Row label="Profit" tone={revenue - run >= 0 ? 'good' : 'bad'}>{money(revenue - run)}</Row>
          </div>
        </div>
      </Section>
      <Section title="Profit and loss">
        {s.history.length > 0 && <ProfitChart history={s.history} />}
        <div className="card overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-mute">
              <tr><th className="text-left">&nbsp;</th><th className="text-right">This month</th><th className="text-right">{last ? 'Last month' : ''}</th></tr>
            </thead>
            <tbody>
              <tr className="text-good"><td>Revenue</td><td className="text-right">{money(s.ledger.revenue)}</td><td className="text-right">{last ? money(last.revenue) : ''}</td></tr>
              {LINES.map(([key, label]) => (
                <tr key={key}><td>{label}</td><td className="text-right">{money(s.ledger[key])}</td><td className="text-right">{last ? money(last[key]) : ''}</td></tr>
              ))}
              <tr className="border-t border-edge font-bold">
                <td>Operating profit</td>
                <td className="text-right">{money(s.ledger.revenue - costsOf(s.ledger))}</td>
                <td className="text-right">{last ? money(last.revenue - costsOf(last)) : ''}</td>
              </tr>
              <tr className="text-mute"><td>Construction</td><td className="text-right">{money(s.ledger.capex)}</td><td className="text-right">{last ? money(last.capex) : ''}</td></tr>
            </tbody>
          </table>
        </div>
      </Section>
      <Section title="Bank">
        {s.loans.map((l) => (
          <div key={l.id} className="card flex items-center gap-2 text-sm">
            <span className="flex-1">{money(l.remaining)} left of {money(l.principal)} · {money(l.monthlyPayment)}/mo</span>
            <button className="btn" disabled={s.money < l.remaining} onClick={() => act((g) => repayLoan(g, l.id), sfx.money)}>Repay</button>
          </div>
        ))}
        <div className="card">
          <div className="mb-1.5 text-xs text-mute">12-month loan at 10% total interest. Two at most.</div>
          <div className="flex gap-1.5">
            {loanOptions(s).map((amount) => (
              <button key={amount} className="btn flex-1" disabled={s.loans.length >= 2} title={`Repay ${money(loanTotal(amount))}`} onClick={() => act((g) => takeLoan(g, amount), sfx.money)}>
                Borrow {money(amount)}
              </button>
            ))}
          </div>
        </div>
      </Section>
    </>
  );
}
