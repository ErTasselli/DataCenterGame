import { settleSla, updateContracts, updateOffers } from './contracts';
import { HOURS_PER_MONTH, OVERDRAFT_LIMIT, TECH_BY_ID } from './data/company';
import { updateEvents } from './events';
import { computeInfrastructure, hourlyCosts } from './infra';
import { note } from './notes';
import { updateProgression } from './progression';
import { emptyLedger } from './state';
import { doRepairs, refreshCandidates, rollFailures, staffPower } from './staff';
import type { GameState } from './types';

function payExpenses(s: GameState): void {
  const c = hourlyCosts(s);
  const total = c.electricity + c.cooling + c.maintenance + c.connectivity + c.salaries;
  s.money -= total;
  s.stats.expenseTotal += total;
  s.ledger.electricity += c.electricity;
  s.ledger.cooling += c.cooling;
  s.ledger.maintenance += c.maintenance;
  s.ledger.connectivity += c.connectivity;
  s.ledger.salaries += c.salaries;
}

function updateResearch(s: GameState): void {
  const active = s.research.active;
  if (!active) return;
  const tech = TECH_BY_ID[active.id]!;
  const speed = 1 + 0.08 * (staffPower(s, 'devops') + staffPower(s, 'cloud'));
  active.progress += speed / tech.hours;
  if (active.progress >= 1) {
    s.research.done.push(tech.id);
    s.research.active = null;
    s.stats.researchDone++;
    note(s, 'good', 'Research complete', `${tech.name}: ${tech.desc}`);
  }
}

function endOfMonth(s: GameState): void {
  settleSla(s);
  for (const loan of s.loans) {
    const payment = Math.min(loan.monthlyPayment, loan.remaining);
    s.money -= payment;
    loan.remaining -= payment;
    s.ledger.loans += payment;
  }
  s.loans = s.loans.filter((l) => l.remaining > 0.5);
  s.history.push({ month: s.hour / HOURS_PER_MONTH, ...s.ledger });
  if (s.history.length > 24) s.history.shift();
  s.ledger = emptyLedger();
  // Deep in the red, people stop waiting for their pay.
  if (s.money < OVERDRAFT_LIMIT && s.employees.length) {
    const quitter = s.employees.pop()!;
    note(s, 'bad', 'Resignation', `${quitter.name} quit — payroll is not safe. Sell hardware or take a loan.`);
  }
}

/** Advance the company by one game hour. */
export function tick(s: GameState): void {
  s.hour++;
  updateEvents(s);
  rollFailures(s);
  doRepairs(s);
  computeInfrastructure(s, { thermal: true });
  updateContracts(s);
  payExpenses(s);
  updateOffers(s);
  if (s.hour >= s.candidatesAt) refreshCandidates(s);
  updateResearch(s);
  if (s.hour % HOURS_PER_MONTH === 0) endOfMonth(s);
  if (s.money < 0 && s.money > -50 && s.hour % 24 === 0) {
    note(s, 'warn', 'Running on overdraft', 'Your account is negative. Check the Finances panel.');
  }
  if (
    s.derived.capacity.cpu + s.derived.capacity.gpu + s.derived.capacity.colo > 0 &&
    s.objects.every((o) => o.status === 'online')
  ) {
    s.stats.healthyHours++;
  }
  updateProgression(s);
}
