import type { ReactNode } from 'react';

export function money(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (a >= 1e9) return `${sign}€${(a / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${sign}€${(a / 1e6).toFixed(2)}M`;
  if (a >= 1e5) return `${sign}€${(a / 1e3).toFixed(0)}k`;
  // Hourly costs start out well under a euro.
  if (a > 0 && a < 10) return `${sign}€${a.toFixed(1)}`;
  return `${sign}€${Math.round(a).toLocaleString('en-US')}`;
}

export const num = (n: number, digits = 0) => n.toLocaleString('en-US', { maximumFractionDigits: digits });

export function kw(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(2)} MW` : `${num(n, 1)} kW`;
}

/** A bar. By default it is a load gauge (full is bad); with `goal`, full is good. */
export function Meter({ value, max, warn = 0.85, goal, label, right }: { value: number; max: number; warn?: number; goal?: boolean; label?: ReactNode; right?: ReactNode }) {
  const ratio = max > 0 ? Math.min(1, value / max) : value > 0 ? 1 : 0;
  const color = goal ? (ratio >= 1 ? 'bg-good' : 'bg-gold') : ratio >= 1 ? 'bg-bad' : ratio >= warn ? 'bg-gold' : 'bg-good';
  return (
    <div>
      {(label || right) && (
        <div className="mb-0.5 flex justify-between gap-2 text-xs">
          <span className="text-mute">{label}</span>
          <span>{right}</span>
        </div>
      )}
      <div className="h-2.5 overflow-hidden rounded-sm border-2 border-[#0d0e1f] bg-[#12142a]">
        <div className={`h-full ${color}`} style={{ width: `${ratio * 100}%` }} />
      </div>
    </div>
  );
}

export function Row({ label, children, tone }: { label: ReactNode; children: ReactNode; tone?: 'good' | 'bad' | 'gold' }) {
  const color = tone === 'good' ? 'text-good' : tone === 'bad' ? 'text-bad' : tone === 'gold' ? 'text-gold' : '';
  return (
    <div className="flex justify-between gap-3 py-0.5 text-sm">
      <span className="text-mute">{label}</span>
      <span className={`text-right ${color}`}>{children}</span>
    </div>
  );
}

export function Section({ title, children, extra }: { title: string; children: ReactNode; extra?: ReactNode }) {
  return (
    <section className="mb-4">
      <div className="mb-1.5 flex items-center justify-between">
        <h3 className="text-sm font-bold tracking-wide text-gold uppercase">{title}</h3>
        {extra}
      </div>
      <div className="space-y-1.5">{children}</div>
    </section>
  );
}

export function Tabs<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="mb-3 flex flex-wrap gap-1">
      {options.map(([id, label]) => (
        <button key={id} className={`btn ${value === id ? 'btn-gold' : 'btn-quiet'}`} onClick={() => onChange(id)}>
          {label}
        </button>
      ))}
    </div>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="card text-sm text-mute">{children}</p>;
