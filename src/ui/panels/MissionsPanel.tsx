import { useState } from 'react';
import { claimMission } from '../../sim/actions';
import { ACHIEVEMENTS, missionProgress } from '../../sim/progression';
import type { MissionState } from '../../sim/types';
import { sfx } from '../../audio/sfx';
import { act, useGame } from '../../store/game';
import { Meter, money, num, Section, Tabs } from '../common';

function Missions({ list }: { list: MissionState[] }) {
  const s = useGame();
  return (
    <>
      {list.map((m) => {
        const have = missionProgress(s, m);
        return (
          <div key={m.id} className={`card ${m.claimed ? 'opacity-55' : ''}`}>
            <div className="flex justify-between gap-2 text-sm">
              <span>{m.label}</span>
              <span className="shrink-0 text-gold">{money(m.reward)}</span>
            </div>
            <div className="mt-1 flex items-center gap-2">
              <div className="flex-1">
                <Meter value={have} max={m.target} goal />
              </div>
              <span className="text-xs text-mute">{num(have)}/{num(m.target)}</span>
              <button className="btn btn-good" disabled={m.claimed || have < m.target} onClick={() => act((g) => claimMission(g, m.id), sfx.money)}>
                {m.claimed ? 'Claimed' : 'Claim'}
              </button>
            </div>
          </div>
        );
      })}
    </>
  );
}

export function MissionsPanel() {
  const s = useGame();
  const [tab, setTab] = useState<'missions' | 'achievements'>('missions');
  const now = new Date();
  const hoursLeft = 24 - now.getUTCHours();
  const daysLeft = 8 - (now.getUTCDay() || 7);
  return (
    <>
      <Tabs value={tab} onChange={setTab} options={[['missions', 'Missions'], ['achievements', `Achievements ${s.achievements.length}/${ACHIEVEMENTS.length}`]]} />
      {tab === 'missions' ? (
        <>
          <Section title="Daily missions" extra={<span className="text-xs text-mute">resets in {hoursLeft}h</span>}>
            <Missions list={s.daily.list} />
          </Section>
          <Section title="Weekly challenges" extra={<span className="text-xs text-mute">{daysLeft} days left</span>}>
            <Missions list={s.weekly.list} />
          </Section>
        </>
      ) : (
        <div className="space-y-1.5">
          {ACHIEVEMENTS.map((a) => {
            const done = s.achievements.includes(a.id);
            return (
              <div key={a.id} className={`card flex gap-2 ${done ? '!border-gold/70' : 'opacity-65'}`}>
                <span className="text-xl">{done ? '🏆' : '🔒'}</span>
                <span className="flex-1">
                  <span className="block text-sm font-semibold">{a.name}</span>
                  <span className="block text-xs text-mute">{a.desc}</span>
                </span>
                <span className="text-xs text-gold">{money(a.reward)}</span>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
