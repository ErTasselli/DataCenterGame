import { useState } from 'react';
import { characterThumb, HAIR_STYLES, HAIRS, PANTS, SHIRTS, SKINS } from '../../art/characters';
import { audio, saveAudio, sfx } from '../../audio/sfx';
import type { Look } from '../../sim/types';
import { emit, useGame } from '../../store/game';
import { rename, restartCompany, save, saveStatus } from '../../store/save';
import { Section } from '../common';

export function SettingsPanel() {
  const s = useGame();
  const lastSaved = saveStatus.use((x) => x.lastSaved);
  const saveError = saveStatus.use((x) => x.error);
  const [name, setName] = useState(s.companyName);
  const [, redraw] = useState(0);
  const [confirmReset, setConfirmReset] = useState(false);

  const setLook = (patch: Partial<Look>) => {
    s.look = { ...s.look, ...patch };
    emit();
    save();
  };
  const sound = (patch: Parameters<typeof saveAudio>[0]) => {
    saveAudio(patch);
    redraw((n) => n + 1);
  };
  const Swatches = ({ label, colors, field }: { label: string; colors: string[]; field: 'skin' | 'hair' | 'shirt' | 'pants' }) => (
    <div className="flex items-center gap-2">
      <span className="w-12 text-xs text-mute">{label}</span>
      <div className="flex flex-wrap gap-1">
        {colors.map((c, i) => (
          <button
            key={c}
            aria-label={`${label} colour ${i + 1}`}
            className={`h-6 w-6 cursor-pointer rounded border-2 ${s.look[field] === i ? 'border-gold' : 'border-[#0d0e1f]'}`}
            style={{ background: c }}
            onClick={() => setLook({ [field]: i })}
          />
        ))}
      </div>
    </div>
  );

  return (
    <>
      <Section title="Company">
        <form
          className="flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            rename(name);
            sfx.click();
          }}
        >
          <input className="input" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} aria-label="Company name" />
          <button className="btn">Rename</button>
        </form>
      </Section>
      <Section title="Your character">
        <div className="card flex gap-3">
          <img src={characterThumb(s.look)} alt="Your avatar" className="pixelated h-28 w-16 shrink-0" />
          <div className="space-y-1.5">
            <Swatches label="Skin" colors={SKINS} field="skin" />
            <Swatches label="Hair" colors={HAIRS} field="hair" />
            <Swatches label="Shirt" colors={SHIRTS} field="shirt" />
            <Swatches label="Pants" colors={PANTS} field="pants" />
            <div className="flex flex-wrap gap-1">
              {HAIR_STYLES.map((h, i) => (
                <button key={h} className={`btn ${s.look.style === i ? 'btn-gold' : 'btn-quiet'}`} onClick={() => setLook({ style: i })}>{h}</button>
              ))}
            </div>
          </div>
        </div>
      </Section>
      <Section title="Sound">
        <div className="card space-y-2 text-sm">
          <label className="flex items-center gap-2">
            Volume
            <input type="range" min={0} max={1} step={0.05} value={audio.volume} className="flex-1" onChange={(e) => sound({ volume: Number(e.target.value) })} />
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={audio.effects} onChange={(e) => sound({ effects: e.target.checked })} /> Sound effects
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={audio.ambience} onChange={(e) => sound({ ambience: e.target.checked })} /> Server room hum
          </label>
        </div>
      </Section>
      <Section title="Controls">
        <ul className="card space-y-0.5 text-xs text-mute">
          <li><b className="text-ink">WASD / arrows</b> walk · <b className="text-ink">click</b> walk there or inspect</li>
          <li><b className="text-ink">Drag</b> pan · <b className="text-ink">wheel / + −</b> zoom · <b className="text-ink">Q</b> rotate view · <b className="text-ink">C</b> center</li>
          <li><b className="text-ink">E</b> use what is next to you · <b className="text-ink">R</b> rotate item · <b className="text-ink">Esc</b> cancel</li>
          <li><b className="text-ink">Drag an object</b> to move it · touch: tap, drag, pinch</li>
        </ul>
      </Section>
      <Section title="Saved game">
        <div className="card flex items-center gap-2">
          <div className={`flex-1 text-xs ${saveError ? 'text-bad' : 'text-mute'}`}>
            {saveError ? `Last save failed: ${saveError}` : lastSaved ? `Saved in this browser at ${new Date(lastSaved).toLocaleTimeString()}` : 'Not saved yet'}
          </div>
          <button
            className="btn btn-good"
            onClick={() => {
              save();
              sfx.money();
            }}
          >
            Save now
          </button>
        </div>
        <div className="card">
          {confirmReset ? (
            <div className="flex items-center gap-1.5 text-sm">
              <span className="flex-1">Delete this company and start over?</span>
              <button className="btn btn-bad" onClick={restartCompany}>Start over</button>
              <button className="btn btn-quiet" onClick={() => setConfirmReset(false)}>Keep</button>
            </div>
          ) : (
            <button className="btn btn-bad" onClick={() => setConfirmReset(true)}>Start a new company</button>
          )}
        </div>
      </Section>
    </>
  );
}
