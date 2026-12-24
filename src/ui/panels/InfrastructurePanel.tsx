import { useState } from 'react';
import { upgradeGrid } from '../../sim/actions';
import { GRID_TIERS, PASSIVE_COOLING_KW } from '../../sim/data/company';
import { OBJECTS } from '../../sim/data/objects';
import { electricityPrice } from '../../sim/infra';
import type { ObjectCategory } from '../../sim/types';
import { act, useGame } from '../../store/game';
import { sfx } from '../../audio/sfx';
import { kw, Meter, money, num, Row, Section, Tabs } from '../common';
import { Catalog, CATEGORY_LABEL } from './Catalog';

type Tab = 'overview' | Exclude<ObjectCategory, 'furniture'>;

export function InfrastructurePanel() {
  const s = useGame();
  const [tab, setTab] = useState<Tab>('compute');
  const d = s.derived;
  const next = GRID_TIERS[s.gridTier + 1];
  // Every room with equipment in it also loses some heat on its own.
  const rooms = s.rooms.filter((r) => s.objects.some((o) => o.x >= r.x && o.x < r.x + r.w && o.y >= r.y && o.y < r.y + r.h));
  const airflow = rooms.length * PASSIVE_COOLING_KW;

  return (
    <>
      <Tabs
        value={tab}
        onChange={setTab}
        options={[['compute', 'Compute'], ['network', 'Network'], ['cooling', 'Cooling'], ['power', 'Power'], ['overview', 'Status']]}
      />
      {tab === 'overview' || tab === 'power' ? (
        <Section title="Grid connection">
          <div className="card space-y-1.5">
            <Meter label="Facility load" right={`${kw(d.power.total)} / ${kw(d.power.grid)}`} value={d.power.total} max={d.power.grid} />
            <Meter label="Power distribution (PDUs)" right={`${kw(d.power.it)} / ${kw(d.power.distribution)}`} value={d.power.it} max={d.power.distribution} />
            <Row label="Price per kWh">€{electricityPrice(s).toFixed(3)}</Row>
            <Row label="UPS / generator">{kw(d.power.ups)} / {kw(d.power.generator)}</Row>
            <button className="btn btn-gold w-full" data-action="upgrade-grid" disabled={!next || s.money < next.cost} onClick={() => act(upgradeGrid, sfx.money)}>
              {next ? `Upgrade to ${kw(next.kw)} — ${money(next.cost)} (+${money(next.fee - GRID_TIERS[s.gridTier]!.fee)}/mo)` : 'Maximum grid capacity'}
            </button>
          </div>
        </Section>
      ) : null}
      {tab === 'overview' ? (
        <>
          <Section title="Cooling">
            <div className="card space-y-1.5">
              <Meter label="Heat vs. cooling" right={`${kw(d.cooling.heat)} / ${kw(d.cooling.capacity + airflow)}`} value={d.cooling.heat} max={d.cooling.capacity + airflow} warn={0.95} />
              <Row label="Hottest room" tone={d.cooling.maxTemp > 32 ? 'bad' : 'good'}>{num(d.cooling.maxTemp)}°C</Row>
              <Row label="Cooling electricity">{kw(d.power.cooling)}</Row>
              <p className="text-xs text-mute">Includes about {kw(PASSIVE_COOLING_KW)} of natural airflow per occupied room. Racks shut down at 40°C.</p>
            </div>
          </Section>
          <Section title="Network">
            <div className="card space-y-1.5">
              <Meter label="Bandwidth sold" right={`${num(d.network.demand, 1)} / ${num(d.network.bandwidth, 1)} Gbps`} value={d.network.demand} max={d.network.bandwidth} />
              <Meter label="Switch ports" right={`${d.network.portsUsed} / ${d.network.ports}`} value={d.network.portsUsed} max={d.network.ports} />
              <Row label="Fiber uplinks">{d.network.uplinks}{d.network.uplinks >= 2 ? ' (redundant)' : ''}</Row>
              <Row label="Security score">{d.security} / 100</Row>
            </div>
          </Section>
          <Section title="Compute capacity (in use / online)">
            <div className="card space-y-1.5">
              <Meter label="CPU units" right={`${num(d.used.cpu)} / ${num(d.capacity.cpu)}`} value={d.used.cpu} max={d.capacity.cpu} goal />
              <Meter label="GPU units" right={`${num(d.used.gpu)} / ${num(d.capacity.gpu)}`} value={d.used.gpu} max={d.capacity.gpu} goal />
              <Meter label="Colocation U" right={`${num(d.used.colo)} / ${num(d.capacity.colo)}`} value={d.used.colo} max={d.capacity.colo} goal />
            </div>
          </Section>
        </>
      ) : (
        <Section title={CATEGORY_LABEL[tab]}>
          <Catalog items={OBJECTS.filter((o) => o.category === tab)} />
        </Section>
      )}
    </>
  );
}
