import type { ComponentType } from 'react';
import { missionProgress } from '../sim/progression';
import { useGame } from '../store/game';
import { openPanel, ui, type PanelId } from '../store/ui';
import { BuildPanel } from './panels/BuildPanel';
import { CustomersPanel } from './panels/CustomersPanel';
import { EmployeesPanel } from './panels/EmployeesPanel';
import { FinancesPanel } from './panels/FinancesPanel';
import { InfrastructurePanel } from './panels/InfrastructurePanel';
import { MissionsPanel } from './panels/MissionsPanel';
import { ResearchPanel } from './panels/ResearchPanel';
import { SettingsPanel } from './panels/SettingsPanel';
import { StatisticsPanel } from './panels/StatisticsPanel';

const MENU: { id: PanelId; icon: string; label: string; panel: ComponentType }[] = [
  { id: 'build', icon: '🏗️', label: 'Construction', panel: BuildPanel },
  { id: 'infrastructure', icon: '🖥️', label: 'Infrastructure', panel: InfrastructurePanel },
  { id: 'employees', icon: '👷', label: 'Employees', panel: EmployeesPanel },
  { id: 'customers', icon: '🤝', label: 'Customers', panel: CustomersPanel },
  { id: 'research', icon: '🔬', label: 'Research', panel: ResearchPanel },
  { id: 'finances', icon: '💶', label: 'Finances', panel: FinancesPanel },
  { id: 'statistics', icon: '📊', label: 'Statistics', panel: StatisticsPanel },
  { id: 'missions', icon: '🎯', label: 'Missions', panel: MissionsPanel },
  { id: 'settings', icon: '⚙️', label: 'Settings', panel: SettingsPanel },
];

export function SideMenu() {
  const s = useGame();
  const open = ui.use((u) => u.panel);
  const claimable = [...s.daily.list, ...s.weekly.list].filter((m) => !m.claimed && missionProgress(s, m) >= m.target).length;
  const badges: Partial<Record<PanelId, number>> = { customers: s.offers.length, missions: claimable };
  const active = MENU.find((m) => m.id === open);
  const Panel = active?.panel;

  return (
    <>
      <nav className="pointer-events-auto fixed inset-x-0 bottom-0 z-30 flex justify-between gap-0.5 border-t-2 border-[#0d0e1f] bg-panel p-1 sm:absolute sm:inset-x-auto sm:top-20 sm:bottom-auto sm:left-2 sm:flex-col sm:rounded-md sm:border-2">
        {MENU.map((m) => (
          <button
            key={m.id}
            data-menu={m.id}
            title={m.label}
            aria-label={m.label}
            aria-pressed={open === m.id}
            className={`btn relative !h-11 !p-0 max-sm:min-w-0 max-sm:flex-1 max-sm:!text-base sm:!w-11 sm:shrink-0 sm:!text-xl ${open === m.id ? 'btn-gold' : 'btn-quiet'}`}
            onClick={() => openPanel(m.id)}
          >
            {m.icon}
            {!!badges[m.id] && (
              <span className="absolute -top-1 -right-1 rounded bg-bad px-1 text-[10px] leading-3 text-black">{badges[m.id]}</span>
            )}
          </button>
        ))}
      </nav>
      {active && Panel && (
        <aside
          data-panel={active.id}
          className="pixel-panel slide-in pointer-events-auto absolute inset-x-1 bottom-14 z-20 flex max-h-[55vh] flex-col sm:inset-x-auto sm:top-20 sm:bottom-3 sm:left-[4.2rem] sm:max-h-none sm:w-[21rem]"
        >
          <div className="flex items-center justify-between border-b-2 border-edge px-3 py-1.5">
            <h2 className="text-base font-bold">{active.icon} {active.label}</h2>
            <button className="btn btn-quiet" aria-label="Close panel" onClick={() => ui.set({ panel: null })}>✕</button>
          </div>
          <div className="scroll-thin min-h-0 flex-1 overflow-y-auto p-2.5">
            <Panel />
          </div>
        </aside>
      )}
    </>
  );
}
