import { useState } from 'react';
import { accept, cancelContract, counter, decline } from '../../sim/actions';
import { contractLimit, mrr, offerBlocker, terminationFee } from '../../sim/contracts';
import { HOURS_PER_MONTH } from '../../sim/data/company';
import { CONTRACT_NAMES } from '../../sim/data/people';
import type { Contract, ContractOffer } from '../../sim/types';
import { sfx } from '../../audio/sfx';
import { act, useGame } from '../../store/game';
import { Empty, Meter, money, num, Row, Tabs } from '../common';

const needs = (o: ContractOffer) =>
  [
    o.req.cpu && `${num(o.req.cpu)} CPU`,
    o.req.gpu && `${num(o.req.gpu)} GPU`,
    o.req.colo && `${num(o.req.colo)}U colo`,
    `${num(o.req.bandwidth, 2)} Gbps`,
  ].filter(Boolean).join(' · ');

function Head({ c }: { c: ContractOffer }) {
  return (
    <>
      <div className="flex justify-between gap-2">
        <span className="text-sm font-semibold">
          {c.customer}
          {c.special && <span className="ml-1 rounded bg-gold px-1 text-[10px] text-black uppercase">{c.special}</span>}
        </span>
        <span className="shrink-0 text-sm text-good">{money(c.monthly)}/mo</span>
      </div>
      <div className="text-xs text-mute">{c.industry} · {CONTRACT_NAMES[c.type]}</div>
      <div className="text-xs text-sky">{needs(c)}</div>
      <div className="text-xs">SLA {(c.sla * 100).toFixed(c.sla >= 0.999 ? 2 : 1)}%{c.minSecurity > 0 && ` · security ≥ ${c.minSecurity}`} · {c.durationMonths} months</div>
    </>
  );
}

function satisfactionTone(v: number) {
  return v >= 65 ? 'good' : v >= 40 ? undefined : 'bad';
}

function Active({ c, hour }: { c: Contract; hour: number }) {
  const [confirm, setConfirm] = useState(false);
  const uptime = c.monthHours ? 1 - c.monthDown / c.monthHours : 1;
  return (
    <div className="card">
      <Head c={c} />
      <div className="mt-1.5">
        <Meter label="Delivering" right={`${Math.round(c.serving * 100)}%`} value={c.serving} max={1} goal />
      </div>
      <Row label="Satisfaction" tone={satisfactionTone(c.satisfaction)}>{Math.round(c.satisfaction)}/100</Row>
      <Row label="Uptime this month" tone={uptime >= c.sla ? 'good' : 'bad'}>{(uptime * 100).toFixed(2)}%</Row>
      <Row label="Renews in">{Math.ceil((c.endsAt - hour) / HOURS_PER_MONTH)} mo</Row>
      {confirm ? (
        <div className="mt-1 flex items-center gap-1.5 text-xs">
          <span className="flex-1">Terminate for {money(terminationFee(c))}?</span>
          <button className="btn btn-bad" onClick={() => act((s) => cancelContract(s, c.id))}>Yes</button>
          <button className="btn btn-quiet" onClick={() => setConfirm(false)}>No</button>
        </div>
      ) : (
        <button className="btn btn-quiet mt-1" onClick={() => setConfirm(true)}>Terminate</button>
      )}
    </div>
  );
}

export function CustomersPanel() {
  const s = useGame();
  const [tab, setTab] = useState<'leads' | 'active'>('leads');
  return (
    <>
      <div className="card mb-3">
        <Row label="Contracts">{s.contracts.length} / {contractLimit(s)}</Row>
        <Row label="Monthly recurring revenue" tone="good">{money(mrr(s))}</Row>
        <Row label="Reputation" tone="gold">{Math.floor(s.reputation)}/100</Row>
      </div>
      <Tabs value={tab} onChange={setTab} options={[['leads', `Leads (${s.offers.length})`], ['active', `Customers (${s.contracts.length})`]]} />
      {tab === 'leads' ? (
        <div className="space-y-1.5">
          {!s.offers.length && <Empty>No leads right now. Reputation, a Reception and Managers bring more.</Empty>}
          {s.offers.map((o) => {
            const blocker = offerBlocker(s, o);
            return (
              <div key={o.id} className="card" data-offer={o.id}>
                <Head c={o} />
                <div className="mt-1 text-xs text-mute">Lead expires in {Math.max(0, Math.ceil((o.expiresAt - s.hour) / 24))} days</div>
                {blocker && <div className="text-xs text-bad">✖ {blocker}</div>}
                <div className="mt-1.5 flex gap-1.5">
                  <button className="btn btn-good flex-1" data-action="accept" disabled={!!blocker} onClick={() => act((g) => accept(g, o.id), sfx.money)}>
                    Accept
                  </button>
                  <button className="btn" disabled={o.countered} title="Ask for 12% more. The customer may walk away." onClick={() => act((g) => counter(g, o.id))}>
                    {o.countered ? 'Negotiated' : 'Ask +12%'}
                  </button>
                  <button className="btn btn-quiet" onClick={() => act((g) => decline(g, o.id))}>Decline</button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-1.5">
          {!s.contracts.length && <Empty>No customers yet. Accept a lead to start earning.</Empty>}
          {s.contracts.map((c) => <Active key={c.id} c={c} hour={s.hour} />)}
        </div>
      )}
    </>
  );
}
