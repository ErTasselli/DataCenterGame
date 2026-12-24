// Original pixel art for every placeable object, drawn in code.
import { OBJECT_BY_ID } from '../sim/data/objects';
import { HALF_H, HALF_W, Iso, line, makeCanvas, outline, poly, rect, shade, type Box, type Pt, type Sprite } from './pixel';

export const FRAMES = 4;

const LED = { green: '#4ade80', amber: '#fbbf24', red: '#f87171', blue: '#38bdf8', off: '#1c2236', white: '#f8fafc' };

/** Deterministic blinking. */
const on = (i: number, frame: number) => (i * 7 + frame * 3 + (i >> 1)) % 5 !== 0;

type Draw = (iso: Iso, frame: number, w: number, d: number) => void;

interface Art {
  height: number;
  animated?: boolean;
  draw: Draw;
}

const inset = (w: number, d: number, m: number, z0: number, z1: number): Box => ({ u0: m, v0: m, u1: w - m, v1: d - m, z0, z1 });

/** A circle painted on a vertical face (skews correctly in isometric view). */
function faceCircle(iso: Iso, b: Box, side: 'L' | 'R', a: number, t: number, r: number, color: string) {
  const width = side === 'L' ? (b.u1 - b.u0) * HALF_W : (b.v1 - b.v0) * HALF_W;
  const ra = r / Math.max(1, width);
  const rt = r / Math.max(1, b.z1 - b.z0);
  const pts: Pt[] = [];
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    pts.push(side === 'L' ? iso.L(b, a + Math.cos(ang) * ra, t + Math.sin(ang) * rt) : iso.R(b, a + Math.cos(ang) * ra, t + Math.sin(ang) * rt));
  }
  poly(iso.ctx, pts, color);
}

function faceFan(iso: Iso, b: Box, side: 'L' | 'R', a: number, t: number, r: number, frame: number, blade = '#94a3b8') {
  faceCircle(iso, b, side, a, t, r + 1, '#0f172a');
  faceCircle(iso, b, side, a, t, r, '#334155');
  const [cx, cy] = side === 'L' ? iso.L(b, a, t) : iso.R(b, a, t);
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2 + (frame * Math.PI) / 6;
    line(iso.ctx, cx, cy, cx + Math.cos(ang) * (r - 1), cy + Math.sin(ang) * (r - 1), blade);
  }
  rect(iso.ctx, cx - 1, cy - 1, 2, 2, '#e2e8f0');
}

function topFan(iso: Iso, u: number, v: number, z: number, r: number, frame: number) {
  iso.disc(u, v, z, r + 2, '#475569');
  iso.disc(u, v, z, r, '#0f172a');
  const [cx, cy] = iso.p(u, v, z);
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + (frame * Math.PI) / 8;
    line(iso.ctx, cx, cy, cx + Math.cos(ang) * (r - 2), cy + (Math.sin(ang) * (r - 2)) / 2, '#94a3b8');
  }
  iso.disc(u, v, z, 3, '#cbd5e1');
}

/** Generic server rack: slots with LEDs in front, vents on the side. */
function rack(body: string, slot: string, led: string, height: number, extra?: Draw): Art {
  return {
    height: height + 8,
    animated: true,
    draw: (iso, frame, w, d) => {
      const b = inset(w, d, 0.15, 0, height);
      iso.box({ ...inset(w, d, 0.12, 0, 4) }, '#20243a');
      iso.box({ ...b, z0: 4 }, body);
      const slots = Math.floor((height - 12) / 6);
      for (let i = 0; i < slots; i++) {
        const t = 0.1 + (i * 0.82) / slots;
        iso.face(b, 'L', 0.1, t, 0.9, t + 0.62 / slots, slot);
        iso.dot(b, 'L', 0.2, t + 0.31 / slots, on(i, frame) ? led : LED.off);
        iso.dot(b, 'L', 0.34, t + 0.31 / slots, on(i + 3, frame + 1) ? LED.blue : LED.off);
        iso.face(b, 'L', 0.55, t + 0.22 / slots, 0.82, t + 0.4 / slots, shade(slot, 1.45));
      }
      for (let i = 0; i < 7; i++) {
        const [x1, y1] = iso.R(b, 0.18, 0.16 + i * 0.1);
        const [x2, y2] = iso.R(b, 0.82, 0.16 + i * 0.1);
        line(iso.ctx, x1, y1, x2, y2, shade(body, 0.4));
      }
      iso.top(0.3, 0.3, w - 0.3, d - 0.3, height, shade(body, 0.75));
      extra?.(iso, frame, w, d);
    },
  };
}

function cabinet(body: string, height: number, detail: (iso: Iso, b: Box, frame: number) => void, m = 0.18): Art {
  return {
    height: height + 24,
    animated: true,
    draw: (iso, frame, w, d) => {
      const b = inset(w, d, m, 0, height);
      iso.box(b, body);
      detail(iso, b, frame);
    },
  };
}

function ports(iso: Iso, b: Box, frame: number, rows: number, color = LED.green) {
  for (let r = 0; r < rows; r++) {
    const t = 0.2 + (r * 0.66) / rows;
    iso.face(b, 'L', 0.08, t, 0.92, t + 0.42 / rows, '#0f172a');
    for (let i = 0; i < 6; i++) iso.dot(b, 'L', 0.17 + i * 0.13, t + 0.2 / rows, on(i + r * 5, frame) ? color : LED.off);
  }
}

function monitor(iso: Iso, u: number, v: number, z: number, width: number, frame: number, tone = LED.blue) {
  // A screen standing on a desk, facing the camera's left.
  const b: Box = { u0: u, v0: v, u1: u + width, v1: v + 0.06, z0: z, z1: z + 14 };
  iso.box({ u0: u + width / 2 - 0.04, v0: v, u1: u + width / 2 + 0.04, v1: v + 0.06, z0: z - 3, z1: z }, '#475569', false);
  iso.box(b, '#1e293b');
  iso.face(b, 'L', 0.08, 0.12, 0.92, 0.88, '#0b1f33');
  for (let i = 0; i < 4; i++) {
    const h = 0.2 + (((i * 3 + frame) % 4) / 4) * 0.55;
    iso.face(b, 'L', 0.14 + i * 0.2, 0.18, 0.28 + i * 0.2, h, i % 2 ? LED.green : tone);
  }
}

function deskTop(iso: Iso, u0: number, v0: number, u1: number, v1: number, wood: string) {
  for (const [u, v] of [[u0, v0], [u1 - 0.08, v0], [u0, v1 - 0.08], [u1 - 0.08, v1 - 0.08]] as const) {
    iso.box({ u0: u, v0: v, u1: u + 0.08, v1: v + 0.08, z0: 0, z1: 14 }, '#57534e', false);
  }
  iso.box({ u0, v0, u1, v1, z0: 14, z1: 18 }, wood);
}

function chair(iso: Iso, u: number, v: number, color: string) {
  iso.box({ u0: u + 0.1, v0: v + 0.1, u1: u + 0.16, v1: v + 0.16, z0: 0, z1: 8 }, '#334155', false);
  iso.box({ u0: u, v0: v, u1: u + 0.28, v1: v + 0.28, z0: 8, z1: 11 }, color);
  iso.box({ u0: u, v0: v + 0.24, u1: u + 0.28, v1: v + 0.3, z0: 11, z1: 24 }, color);
}

const ART: Record<string, Art> = {
  rack_basic: rack('#4a5578', '#1f2540', LED.green, 56),
  rack_colo: rack('#8b93a7', '#343b52', LED.amber, 58),
  rack_pro: rack('#3b4aa0', '#161d45', LED.green, 62, (iso, _f, w, d) => {
    iso.face(inset(w, d, 0.15, 0, 62), 'L', 0.06, 0.93, 0.94, 0.98, '#60a5fa');
  }),
  rack_gpu: {
    height: 68,
    animated: true,
    draw: (iso, frame, w, d) => {
      const b = inset(w, d, 0.14, 0, 58);
      iso.box(b, '#2f5247');
      for (let i = 0; i < 3; i++) faceFan(iso, b, 'L', 0.5, 0.2 + i * 0.3, 7, frame + i);
      iso.face(b, 'R', 0.12, 0.08, 0.2, 0.92, on(1, frame) ? '#34d399' : '#10b981');
      for (let i = 0; i < 6; i++) iso.dot(b, 'R', 0.45 + (i % 2) * 0.25, 0.2 + i * 0.11, on(i, frame) ? LED.green : LED.off);
    },
  },
  rack_dense: rack('#5b3f8f', '#21153d', '#c084fc', 68, (iso, frame, w, d) => {
    const b = inset(w, d, 0.15, 0, 68);
    iso.face(b, 'R', 0.42, 0.1, 0.58, 0.9, on(2, frame) ? '#c084fc' : '#9333ea');
  }),
  rack_nvidia: {
    height: 80,
    animated: true,
    draw: (iso, frame, w, d) => {
      const b = inset(w, d, 0.1, 0, 66);
      iso.box(b, '#2b2f38');
      for (let i = 0; i < 8; i++) {
        const t = 0.08 + i * 0.108;
        iso.face(b, 'L', 0.08, t, 0.92, t + 0.075, '#111318');
        iso.face(b, 'L', 0.14, t + 0.02, 0.14 + 0.1 * (1 + ((i + frame) % 5)), t + 0.05, '#84cc16');
      }
      iso.face(b, 'R', 0.1, 0.05, 0.9, 0.12, '#84cc16');
      iso.face(b, 'R', 0.1, 0.88, 0.9, 0.95, '#84cc16');
      for (const a of [0.3, 0.7]) {
        iso.face(b, 'R', a - 0.04, 0.18, a + 0.04, 0.82, '#1d4ed8');
        iso.dot(b, 'R', a, 0.2 + ((frame + (a > 0.5 ? 2 : 0)) % 4) * 0.18, '#7dd3fc', 3);
      }
      iso.box({ u0: 0.25, v0: 0.3, u1: 0.4, v1: 0.45, z0: 66, z1: 72 }, '#2563eb');
      iso.box({ u0: 0.6, v0: 0.55, u1: 0.75, v1: 0.7, z0: 66, z1: 72 }, '#ef4444');
    },
  },
  pod_ai: {
    height: 84,
    animated: true,
    draw: (iso, frame, w, d) => {
      iso.box(inset(w, d, 0.06, 0, 6), '#1e1b3a');
      const glow = ['#22d3ee', '#67e8f9', '#a78bfa', '#67e8f9'][frame]!;
      for (const [u, v] of [[0.14, 0.14], [w - 0.94, 0.14], [0.14, d - 0.94], [w - 0.94, d - 0.94]] as const) {
        const b: Box = { u0: u, v0: v, u1: u + 0.8, v1: v + 0.8, z0: 6, z1: 62 };
        iso.box(b, '#312e5c');
        for (let i = 0; i < 6; i++) {
          iso.face(b, 'L', 0.1, 0.1 + i * 0.14, 0.9, 0.17 + i * 0.14, '#14122b');
          iso.dot(b, 'L', 0.2 + ((i + frame) % 4) * 0.2, 0.135 + i * 0.14, glow);
        }
        iso.face(b, 'R', 0.4, 0.08, 0.6, 0.92, glow);
        iso.top(u + 0.15, v + 0.15, u + 0.65, v + 0.65, 62, '#14122b');
      }
      iso.box({ u0: w / 2 - 0.08, v0: 0.3, u1: w / 2 + 0.08, v1: d - 0.3, z0: 62, z1: 70 }, '#0ea5e9');
      iso.box({ u0: 0.3, v0: d / 2 - 0.08, u1: w - 0.3, v1: d / 2 + 0.08, z0: 62, z1: 70 }, '#a855f7');
      iso.disc(w / 2, d / 2, 72, 10, glow);
    },
  },
  pod_hyper: {
    height: 78,
    animated: true,
    draw: (iso, frame, w, d) => {
      const b = inset(w, d, 0.08, 0, 54);
      iso.box(b, '#dbe3ef');
      iso.face(b, 'L', 0, 0.78, 1, 0.9, '#2563eb');
      iso.face(b, 'R', 0, 0.78, 1, 0.9, '#2563eb');
      for (let i = 0; i < 7; i++) {
        iso.face(b, 'L', 0.06 + i * 0.13, 0.12, 0.15 + i * 0.13, 0.66, '#1e293b');
        for (let j = 0; j < 4; j++) iso.dot(b, 'L', 0.105 + i * 0.13, 0.2 + j * 0.13, on(i * 4 + j, frame) ? LED.green : LED.off);
      }
      faceFan(iso, b, 'R', 0.3, 0.4, 9, frame);
      faceFan(iso, b, 'R', 0.7, 0.4, 9, frame + 1);
      topFan(iso, w * 0.3, d * 0.3, 54, 12, frame);
      topFan(iso, w * 0.7, d * 0.7, 54, 12, frame + 2);
    },
  },

  net_router: {
    height: 52,
    animated: true,
    draw: (iso, frame) => {
      iso.box({ u0: 0.3, v0: 0.3, u1: 0.7, v1: 0.7, z0: 0, z1: 14 }, '#57534e');
      const b: Box = { u0: 0.18, v0: 0.24, u1: 0.82, v1: 0.76, z0: 14, z1: 25 };
      iso.box(b, '#2d6cdf');
      for (let i = 0; i < 5; i++) iso.dot(b, 'L', 0.16 + i * 0.17, 0.5, on(i, frame) ? LED.green : LED.off);
      for (const [u, v] of [[0.28, 0.3], [0.7, 0.3]] as const) {
        const [x, y] = iso.p(u, v, 25);
        rect(iso.ctx, x - 1, y - 18, 2, 18, '#1e293b');
        rect(iso.ctx, x - 2, y - 20, 4, 4, on(Math.round(u * 10), frame) ? LED.blue : '#475569');
      }
    },
  },
  net_switch: cabinet('#5b6b84', 30, (iso, b, f) => ports(iso, b, f, 2)),
  net_cabinet: cabinet('#64748b', 56, (iso, b, f) => {
    ports(iso, b, f, 4);
    const colors = ['#f59e0b', '#38bdf8', '#f472b6', '#4ade80'];
    colors.forEach((c, i) => {
      const [x1, y1] = iso.R(b, 0.2 + i * 0.18, 0.85);
      const [x2, y2] = iso.R(b, 0.35 + i * 0.12, 0.15);
      line(iso.ctx, x1, y1, x2, y2, c);
    });
  }),
  net_spine: cabinet('#1f7a8c', 52, (iso, b, f) => {
    ports(iso, b, f, 5, '#22d3ee');
    iso.face(b, 'R', 0.1, 0.8, 0.9, 0.92, '#22d3ee');
  }),
  net_router_core: cabinet('#1d4ed8', 48, (iso, b, f) => {
    ports(iso, b, f, 3, '#7dd3fc');
    for (let i = 0; i < 3; i++) faceFan(iso, b, 'R', 0.5, 0.2 + i * 0.3, 5, f + i);
  }),
  net_firewall: cabinet('#c2413b', 32, (iso, b, f) => {
    for (let r = 0; r < 4; r++) {
      const t = 0.08 + r * 0.23;
      iso.face(b, 'L', 0.02, t, 0.98, t + 0.03, '#7f1d1d');
      for (let i = 0; i < 3; i++) iso.face(b, 'L', 0.2 + i * 0.3 + (r % 2) * 0.15, t, 0.23 + i * 0.3 + (r % 2) * 0.15, t + 0.22, '#7f1d1d');
    }
    iso.face(b, 'R', 0.25, 0.3, 0.75, 0.8, '#f8fafc');
    iso.face(b, 'R', 0.42, 0.4, 0.58, 0.7, on(1, f) ? '#22c55e' : '#16a34a');
  }),
  net_firewall_ng: cabinet('#991b4b', 46, (iso, b, f) => {
    ports(iso, b, f, 3, '#fb7185');
    iso.face(b, 'R', 0.2, 0.35, 0.8, 0.85, '#fde68a');
    iso.face(b, 'R', 0.4, 0.45, 0.6, 0.75, on(2, f) ? '#b91c1c' : '#ef4444');
  }),
  net_fiber: {
    height: 58,
    animated: true,
    draw: (iso, frame) => {
      iso.box({ u0: 0.42, v0: 0.42, u1: 0.58, v1: 0.58, z0: 0, z1: 26 }, '#475569');
      const b: Box = { u0: 0.26, v0: 0.36, u1: 0.74, v1: 0.64, z0: 26, z1: 46 };
      iso.box(b, '#f8fafc');
      iso.face(b, 'L', 0.15, 0.25, 0.85, 0.75, '#fb923c');
      for (let i = 0; i < 4; i++) iso.dot(b, 'L', 0.25 + i * 0.17, 0.5, i === frame ? '#fff7ed' : '#c2410c', 3);
      const [x, y] = iso.p(0.5, 0.64, 26);
      for (let i = 0; i < 3; i++) {
        line(iso.ctx, x - 6 + i * 5, y, x - 12 + i * 8, y + 22, '#f97316');
      }
      rect(iso.ctx, x - 12 + ((frame * 3) % 12), y + 8 + frame * 3, 3, 3, '#fef08a');
    },
  },
  net_darkfiber: cabinet('#312e81', 52, (iso, b, f) => {
    for (let i = 0; i < 5; i++) {
      const t = 0.14 + i * 0.16;
      iso.face(b, 'L', 0.08, t, 0.92, t + 0.08, '#111033');
      iso.dot(b, 'L', 0.15 + (((f + i) % 4) * 0.22), t + 0.04, '#fb923c', 3);
    }
    iso.face(b, 'R', 0.15, 0.1, 0.25, 0.9, '#f97316');
    iso.face(b, 'R', 0.45, 0.1, 0.55, 0.9, '#f97316');
    iso.face(b, 'R', 0.75, 0.1, 0.85, 0.9, '#f97316');
  }),

  cool_fan: {
    height: 52,
    animated: true,
    draw: (iso, frame) => {
      iso.disc(0.5, 0.5, 2, 12, '#334155');
      iso.box({ u0: 0.46, v0: 0.46, u1: 0.54, v1: 0.54, z0: 2, z1: 22 }, '#94a3b8', false);
      const [x, y] = iso.p(0.5, 0.5, 32);
      const circle = (r: number, c: string) => {
        for (let dy = -r; dy <= r; dy++) {
          const half = Math.round(Math.sqrt(r * r - dy * dy));
          rect(iso.ctx, x - half, y + dy, half * 2, 1, c);
        }
      };
      circle(13, '#64748b');
      circle(11, '#1e293b');
      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2 + (frame * Math.PI) / 6;
        poly(iso.ctx, [[x, y], [x + Math.cos(ang) * 10, y + Math.sin(ang) * 10], [x + Math.cos(ang + 0.8) * 9, y + Math.sin(ang + 0.8) * 9]], '#7dd3fc');
      }
      circle(3, '#e2e8f0');
    },
  },
  cool_ac: {
    height: 56,
    animated: true,
    draw: (iso, frame, w, d) => {
      const b = inset(w, d, 0.16, 0, 44);
      iso.box(b, '#e2e8f0');
      for (let i = 0; i < 6; i++) iso.face(b, 'L', 0.1, 0.1 + i * 0.09, 0.9, 0.14 + i * 0.09, '#64748b');
      iso.face(b, 'L', 0.1, 0.7, 0.9, 0.9, '#0f172a');
      for (let i = 0; i < 4; i++) iso.dot(b, 'L', 0.22 + i * 0.18, 0.8, (i + frame) % 4 === 0 ? '#e0f2fe' : '#38bdf8');
      faceFan(iso, b, 'R', 0.5, 0.42, 8, frame);
      topFan(iso, 0.5, 0.5, 44, 11, frame);
    },
  },
  cool_crac: {
    height: 72,
    animated: true,
    draw: (iso, frame, w, d) => {
      const b = inset(w, d, 0.08, 0, 58);
      iso.box(b, '#cfe8ee');
      iso.face(b, 'L', 0.06, 0.8, 0.94, 0.94, '#0e7490');
      for (let i = 0; i < 7; i++) iso.face(b, 'L', 0.1, 0.08 + i * 0.09, 0.9, 0.12 + i * 0.09, '#155e75');
      iso.dot(b, 'L', 0.2, 0.87, on(1, frame) ? LED.green : LED.off, 3);
      iso.face(b, 'L', 0.55, 0.83, 0.86, 0.91, '#67e8f9');
      faceFan(iso, b, 'R', 0.5, 0.28, 10, frame);
      faceFan(iso, b, 'R', 0.5, 0.68, 10, frame + 1);
      topFan(iso, 0.5, 0.5, 58, 14, frame);
    },
  },
  cool_liquid: {
    height: 70,
    animated: true,
    draw: (iso, frame) => {
      iso.box({ u0: 0.1, v0: 0.1, u1: 0.9, v1: 0.9, z0: 0, z1: 8 }, '#334155');
      const b: Box = { u0: 0.18, v0: 0.18, u1: 0.68, v1: 0.82, z0: 8, z1: 52 };
      iso.box(b, '#2563eb');
      iso.face(b, 'L', 0.2, 0.12, 0.8, 0.86, '#0c4a6e');
      iso.face(b, 'L', 0.24, 0.14, 0.76, 0.62 + (frame % 2) * 0.03, '#38bdf8');
      for (let i = 0; i < 4; i++) iso.dot(b, 'L', 0.32 + ((i * 3) % 4) * 0.12, 0.16 + ((i + frame) % 4) * 0.12, '#e0f2fe');
      iso.box({ u0: 0.72, v0: 0.3, u1: 0.84, v1: 0.42, z0: 8, z1: 58 }, '#94a3b8');
      iso.box({ u0: 0.72, v0: 0.62, u1: 0.84, v1: 0.74, z0: 8, z1: 40 }, '#ef4444');
      iso.box({ u0: 0.4, v0: 0.3, u1: 0.84, v1: 0.42, z0: 56, z1: 61 }, '#94a3b8');
    },
  },
  cool_chiller: {
    height: 62,
    animated: true,
    draw: (iso, frame, w, d) => {
      const b = inset(w, d, 0.06, 0, 42);
      iso.box(b, '#9fb4c7');
      for (let i = 0; i < 12; i++) iso.face(b, 'L', 0.04 + i * 0.08, 0.12, 0.08 + i * 0.08, 0.72, '#475569');
      iso.face(b, 'L', 0, 0.82, 1, 0.92, '#0ea5e9');
      for (let i = 0; i < 6; i++) iso.face(b, 'R', 0.08 + i * 0.15, 0.12, 0.14 + i * 0.15, 0.72, '#334155');
      topFan(iso, w > d ? 0.55 : 0.5, w > d ? 0.5 : 0.55, 42, 17, frame);
      topFan(iso, w > d ? 1.45 : 0.5, w > d ? 0.5 : 1.45, 42, 17, frame + 2);
    },
  },

  pwr_pdu: cabinet('#9ca3af', 34, (iso, b, f) => {
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 2; j++) iso.face(b, 'L', 0.18 + j * 0.38, 0.12 + i * 0.2, 0.44 + j * 0.38, 0.26 + i * 0.2, '#1f2937');
    }
    iso.face(b, 'L', 0.15, 0.76, 0.85, 0.9, '#facc15');
    iso.dot(b, 'R', 0.3, 0.8, on(1, f) ? LED.green : LED.off, 3);
    const [x, y] = iso.R(b, 0.55, 0.45);
    poly(iso.ctx, [[x + 1, y - 10], [x - 5, y + 2], [x, y + 1], [x - 3, y + 11], [x + 6, y - 3], [x + 1, y - 2]], '#facc15');
  }, 0.22),
  pwr_pdu_hd: cabinet('#78716c', 48, (iso, b, f) => {
    for (let i = 0; i < 4; i++) {
      iso.face(b, 'L', 0.12, 0.1 + i * 0.18, 0.88, 0.22 + i * 0.18, '#292524');
      for (let j = 0; j < 4; j++) iso.dot(b, 'L', 0.24 + j * 0.17, 0.16 + i * 0.18, on(i * 4 + j, f) ? LED.amber : '#57534e', 3);
    }
    iso.face(b, 'R', 0.15, 0.7, 0.85, 0.82, '#facc15');
  }),
  pwr_busway: cabinet('#d97706', 60, (iso, b, f) => {
    for (let i = 0; i < 6; i++) iso.face(b, 'R', 0.05 + i * 0.16, 0.02, 0.12 + i * 0.16, 0.16, '#1c1917');
    for (let i = 0; i < 3; i++) iso.face(b, 'L', 0.18 + i * 0.25, 0.12, 0.3 + i * 0.25, 0.86, '#451a03');
    for (let i = 0; i < 3; i++) iso.dot(b, 'L', 0.24 + i * 0.25, 0.2 + ((f + i) % 4) * 0.18, '#fef08a', 3);
  }),
  pwr_ups: cabinet('#334155', 34, (iso, b, f) => {
    iso.face(b, 'L', 0.12, 0.55, 0.88, 0.85, '#0f172a');
    for (let i = 0; i < 4; i++) iso.face(b, 'L', 0.18 + i * 0.17, 0.6, 0.3 + i * 0.17, 0.8, i <= 2 || f % 2 ? LED.green : '#14532d');
    for (let i = 0; i < 3; i++) iso.face(b, 'L', 0.14, 0.12 + i * 0.12, 0.86, 0.17 + i * 0.12, '#1e293b');
  }, 0.14),
  pwr_ups_lg: cabinet('#27314a', 56, (iso, b, f) => {
    for (let k = 0; k < 4; k++) {
      iso.face(b, 'L', 0.08, 0.08 + k * 0.2, 0.92, 0.24 + k * 0.2, '#0f172a');
      for (let i = 0; i < 5; i++) iso.dot(b, 'L', 0.18 + i * 0.15, 0.16 + k * 0.2, (i + k + f) % 7 ? LED.green : LED.off, 3);
    }
    iso.face(b, 'R', 0.2, 0.3, 0.8, 0.7, '#facc15');
  }, 0.1),
  pwr_gen: {
    height: 58,
    animated: true,
    draw: (iso, frame, w, d) => {
      iso.box(inset(w, d, 0.06, 0, 6), '#3f3f46');
      const b = inset(w, d, 0.12, 6, 32);
      iso.box(b, '#eab308');
      for (let i = 0; i < 8; i++) iso.face(b, 'L', 0.1 + i * 0.065, 0.2, 0.13 + i * 0.065, 0.8, '#713f12');
      iso.face(b, 'L', 0.68, 0.45, 0.92, 0.8, '#1f2937');
      iso.dot(b, 'L', 0.75, 0.62, on(1, frame) ? LED.green : LED.off, 3);
      iso.face(b, 'R', 0.2, 0.25, 0.8, 0.75, '#854d0e');
      const [x, y] = iso.p(0.45, 0.45, 32);
      rect(iso.ctx, x - 3, y - 16, 6, 16, '#57534e');
      rect(iso.ctx, x - 4, y - 18, 8, 3, '#27272a');
    },
  },
  pwr_gen_lg: {
    height: 80,
    animated: true,
    draw: (iso, frame, w, d) => {
      iso.box(inset(w, d, 0.05, 0, 6), '#3f3f46');
      const b = inset(w, d, 0.12, 6, 44);
      iso.box(b, '#65a30d');
      for (let i = 0; i < 10; i++) iso.face(b, 'L', 0.06 + i * 0.06, 0.15, 0.09 + i * 0.06, 0.85, '#365314');
      faceFan(iso, b, 'L', 0.82, 0.5, 11, frame);
      iso.face(b, 'R', 0.1, 0.6, 0.9, 0.8, '#fef08a');
      for (const u of [0.45, 1.1]) {
        const [x, y] = iso.p(u, 0.55, 44);
        rect(iso.ctx, x - 4, y - 24, 8, 24, '#64748b');
        rect(iso.ctx, x - 5, y - 27, 10, 4, '#1e293b');
      }
    },
  },
  pwr_solar: {
    height: 40,
    draw: (iso, _frame, w, d) => {
      for (let row = 0; row < 3; row++) {
        const v0 = 0.14 + (row * (d - 0.2)) / 3;
        const v1 = v0 + 0.44;
        for (const u of [0.25, w - 0.33]) iso.box({ u0: u, v0: v0 + 0.1, u1: u + 0.08, v1: v0 + 0.18, z0: 0, z1: 12 }, '#64748b', false);
        const corners: Pt[] = [iso.p(0.1, v0, 20), iso.p(w - 0.1, v0, 20), iso.p(w - 0.1, v1, 8), iso.p(0.1, v1, 8)];
        poly(iso.ctx, corners, '#1e3a8a');
        for (let i = 0; i <= 5; i++) {
          const u = 0.1 + (i * (w - 0.2)) / 5;
          const a = iso.p(u, v0, 20);
          const c = iso.p(u, v1, 8);
          line(iso.ctx, a[0], a[1], c[0], c[1], '#93c5fd');
        }
        line(iso.ctx, corners[0]![0], corners[0]![1], corners[1]![0], corners[1]![1], '#e2e8f0');
        line(iso.ctx, corners[3]![0], corners[3]![1], corners[2]![0], corners[2]![1], '#e2e8f0');
      }
    },
  },

  desk: {
    height: 50,
    animated: true,
    draw: (iso, frame) => {
      deskTop(iso, 0.08, 0.12, 0.92, 0.6, '#b7793e');
      monitor(iso, 0.25, 0.2, 21, 0.5, frame);
      iso.box({ u0: 0.3, v0: 0.42, u1: 0.68, v1: 0.52, z0: 18, z1: 20 }, '#e2e8f0', false);
      chair(iso, 0.36, 0.66, '#4f46e5');
    },
  },
  noc_console: {
    height: 58,
    animated: true,
    draw: (iso, frame, w) => {
      const long = w > 1;
      deskTop(iso, 0.08, 0.1, long ? 1.92 : 0.92, long ? 0.6 : 1.9, '#475569');
      for (let i = 0; i < 3; i++) {
        if (long) monitor(iso, 0.18 + i * 0.58, 0.18, 21, 0.48, frame + i, i === 1 ? '#f472b6' : LED.blue);
        else monitor(iso, 0.3, 0.2 + i * 0.58, 21, 0.5, frame + i);
      }
      chair(iso, long ? 0.5 : 0.94, long ? 0.66 : 0.5, '#0f766e');
      chair(iso, long ? 1.2 : 0.94, long ? 0.66 : 1.2, '#0f766e');
    },
  },
  video_wall: {
    height: 74,
    animated: true,
    draw: (iso, frame, w, d) => {
      const long = w > d;
      const b: Box = long
        ? { u0: 0.06, v0: 0.2, u1: w - 0.06, v1: 0.34, z0: 8, z1: 62 }
        : { u0: 0.2, v0: 0.06, u1: 0.34, v1: d - 0.06, z0: 8, z1: 62 };
      iso.box({ u0: b.u0, v0: b.v0, u1: b.u0 + 0.1, v1: b.v0 + 0.1, z0: 0, z1: 8 }, '#334155');
      iso.box({ u0: b.u1 - 0.1, v0: b.v1 - 0.1, u1: b.u1, v1: b.v1, z0: 0, z1: 8 }, '#334155');
      iso.box(b, '#0f172a');
      const side = long ? 'L' : 'R';
      for (let c = 0; c < 3; c++) {
        for (let r = 0; r < 2; r++) {
          const a = 0.04 + c * 0.32;
          const t = 0.08 + r * 0.44;
          iso.face(b, side, a, t, a + 0.28, t + 0.38, '#0b2942');
          for (let i = 0; i < 4; i++) {
            const h = 0.06 + (((i + frame + c * 2 + r) % 5) / 5) * 0.26;
            iso.face(b, side, a + 0.03 + i * 0.062, t + 0.03, a + 0.07 + i * 0.062, t + 0.03 + h, [LED.green, LED.blue, '#f472b6'][c]!);
          }
        }
      }
    },
  },
  meeting_table: {
    height: 44,
    draw: (iso, _f, w, d) => {
      const long = w > d;
      for (let i = 0; i < 3; i++) chair(iso, long ? 0.2 + i * 0.6 : 0.02, long ? 0.02 : 0.2 + i * 0.6, '#be123c');
      deskTop(iso, long ? 0.12 : 0.24, long ? 0.24 : 0.12, long ? w - 0.12 : 0.76, long ? 0.76 : d - 0.12, '#92400e');
      iso.box({ u0: long ? 0.9 : 0.4, v0: long ? 0.4 : 0.9, u1: long ? 1.1 : 0.6, v1: long ? 0.6 : 1.1, z0: 18, z1: 20 }, '#e2e8f0');
      for (let i = 0; i < 3; i++) chair(iso, long ? 0.2 + i * 0.6 : 0.7, long ? 0.7 : 0.2 + i * 0.6, '#be123c');
    },
  },
  reception_desk: {
    height: 52,
    animated: true,
    draw: (iso, frame, w, d) => {
      const b: Box = { u0: 0.08, v0: 0.2, u1: w - 0.08, v1: d - 0.2, z0: 0, z1: 24 };
      iso.box(b, '#0f766e');
      iso.face(b, w > d ? 'L' : 'R', 0.08, 0.3, 0.92, 0.7, '#f0fdfa');
      iso.box({ u0: b.u0 - 0.04, v0: b.v0 - 0.04, u1: b.u1 + 0.04, v1: b.v1 + 0.04, z0: 24, z1: 28 }, '#d6a46a');
      monitor(iso, 0.3, 0.3, 31, 0.45, frame);
      const [x, y] = iso.p(w - 0.45, d - 0.45, 28);
      rect(iso.ctx, x - 3, y - 4, 6, 4, '#fbbf24');
      rect(iso.ctx, x - 1, y - 6, 2, 2, '#fde68a');
    },
  },
  sofa: {
    height: 38,
    draw: (iso) => {
      iso.box({ u0: 0.08, v0: 0.14, u1: 0.92, v1: 0.82, z0: 2, z1: 13 }, '#e11d48');
      iso.box({ u0: 0.08, v0: 0.08, u1: 0.92, v1: 0.3, z0: 13, z1: 28 }, '#e11d48');
      iso.box({ u0: 0.08, v0: 0.3, u1: 0.2, v1: 0.82, z0: 13, z1: 20 }, '#be123c');
      iso.box({ u0: 0.8, v0: 0.3, u1: 0.92, v1: 0.82, z0: 13, z1: 20 }, '#be123c');
      iso.box({ u0: 0.24, v0: 0.34, u1: 0.5, v1: 0.78, z0: 13, z1: 16 }, '#fb7185');
      iso.box({ u0: 0.52, v0: 0.34, u1: 0.76, v1: 0.78, z0: 13, z1: 16 }, '#fb7185');
    },
  },
  plant: {
    height: 50,
    draw: (iso) => {
      iso.box({ u0: 0.34, v0: 0.34, u1: 0.66, v1: 0.66, z0: 0, z1: 14 }, '#c2703d');
      const [x, y] = iso.p(0.5, 0.5, 14);
      const leaf = (dx: number, dy: number, r: number, c: string) => {
        for (let i = -r; i <= r; i++) {
          const half = Math.round(Math.sqrt(r * r - i * i));
          rect(iso.ctx, x + dx - half, y + dy + i, half * 2, 1, c);
        }
      };
      leaf(-7, -8, 7, '#15803d');
      leaf(7, -9, 7, '#166534');
      leaf(0, -17, 9, '#22c55e');
      leaf(-3, -23, 4, '#4ade80');
      leaf(5, -13, 4, '#4ade80');
    },
  },
  coffee: {
    height: 56,
    animated: true,
    draw: (iso, frame) => {
      iso.box({ u0: 0.2, v0: 0.2, u1: 0.8, v1: 0.8, z0: 0, z1: 18 }, '#a16207');
      const b: Box = { u0: 0.3, v0: 0.3, u1: 0.7, v1: 0.66, z0: 18, z1: 38 };
      iso.box(b, '#dc2626');
      iso.face(b, 'L', 0.2, 0.1, 0.8, 0.55, '#1f2937');
      iso.face(b, 'L', 0.38, 0.12, 0.62, 0.3, '#f8fafc');
      iso.dot(b, 'L', 0.5, 0.78, on(1, frame) ? LED.green : LED.amber, 3);
      const [x, y] = iso.p(0.5, 0.48, 38);
      for (let i = 0; i < 3; i++) rect(iso.ctx, x - 3 + ((i + frame) % 3) * 3, y - 5 - i * 4, 2, 2, '#e2e8f0');
    },
  },
  shelf: {
    height: 54,
    draw: (iso) => {
      for (const [u, v] of [[0.14, 0.3], [0.8, 0.3], [0.14, 0.66], [0.8, 0.66]] as const) {
        iso.box({ u0: u, v0: v, u1: u + 0.06, v1: v + 0.06, z0: 0, z1: 44 }, '#64748b', false);
      }
      for (const z of [8, 24, 40]) iso.box({ u0: 0.12, v0: 0.28, u1: 0.88, v1: 0.74, z0: z, z1: z + 3 }, '#94a3b8');
      iso.box({ u0: 0.18, v0: 0.36, u1: 0.46, v1: 0.66, z0: 11, z1: 21 }, '#d97706');
      iso.box({ u0: 0.52, v0: 0.36, u1: 0.8, v1: 0.66, z0: 11, z1: 19 }, '#0ea5e9');
      iso.box({ u0: 0.3, v0: 0.36, u1: 0.66, v1: 0.66, z0: 27, z1: 37 }, '#65a30d');
    },
  },
  camera: {
    height: 66,
    animated: true,
    draw: (iso, frame) => {
      iso.disc(0.5, 0.5, 2, 10, '#475569');
      iso.box({ u0: 0.47, v0: 0.47, u1: 0.53, v1: 0.53, z0: 2, z1: 46 }, '#94a3b8', false);
      const [x, y] = iso.p(0.5, 0.5, 50);
      const swing = [-5, 0, 5, 0][frame]!;
      rect(iso.ctx, x - 8 + swing / 2, y - 6, 16, 10, '#e2e8f0');
      rect(iso.ctx, x - 8 + swing / 2, y - 8, 16, 3, '#94a3b8');
      rect(iso.ctx, x - 3 + swing, y - 3, 7, 6, '#0f172a');
      rect(iso.ctx, x - 1 + swing, y - 1, 2, 2, frame % 2 ? LED.red : '#7f1d1d');
    },
  },
  biometric: {
    height: 52,
    animated: true,
    draw: (iso, frame) => {
      iso.box({ u0: 0.12, v0: 0.4, u1: 0.3, v1: 0.6, z0: 0, z1: 34 }, '#475569');
      iso.box({ u0: 0.7, v0: 0.4, u1: 0.88, v1: 0.6, z0: 0, z1: 34 }, '#475569');
      iso.box({ u0: 0.12, v0: 0.4, u1: 0.88, v1: 0.6, z0: 34, z1: 40 }, '#1e293b');
      const b: Box = { u0: 0.3, v0: 0.48, u1: 0.7, v1: 0.52, z0: 8 + frame * 6, z1: 10 + frame * 6 };
      iso.box(b, '#22d3ee', false);
    },
  },
  fire_supp: {
    height: 52,
    draw: (iso) => {
      iso.disc(0.5, 0.5, 2, 11, '#450a0a');
      const [x, y] = iso.p(0.5, 0.5, 4);
      rect(iso.ctx, x - 8, y - 30, 16, 30, '#dc2626');
      rect(iso.ctx, x - 6, y - 30, 3, 30, '#f87171');
      rect(iso.ctx, x + 4, y - 30, 4, 30, '#991b1b');
      rect(iso.ctx, x - 6, y - 34, 12, 4, '#b91c1c');
      rect(iso.ctx, x - 2, y - 39, 4, 5, '#94a3b8');
      rect(iso.ctx, x + 2, y - 39, 9, 2, '#1f2937');
      rect(iso.ctx, x - 5, y - 20, 10, 8, '#f8fafc');
      rect(iso.ctx, x - 1, y - 19, 2, 6, '#dc2626');
    },
  },
};

export const isAnimated = (defId: string) => !!ART[defId]?.animated;

/** Render one frame of an object for a given (view-space) footprint. */
export function objectSprite(defId: string, frame: number, w: number, d: number): Sprite {
  const art = ART[defId];
  if (!art) throw new Error(`No art for ${defId}`);
  const pad = 4;
  const [canvas, ctx] = makeCanvas((w + d) * HALF_W + pad * 2, (w + d) * HALF_H + art.height + pad * 2);
  const ox = d * HALF_W + pad;
  const oy = art.height + pad;
  art.draw(new Iso(ctx, ox, oy), frame, w, d);
  outline(canvas);
  return { canvas, ox, oy };
}

const thumbs = new Map<string, string>();

/** Data URL used by the React catalogue so menus match the world. */
export function objectThumb(defId: string): string {
  let url = thumbs.get(defId);
  if (!url) {
    const def = OBJECT_BY_ID[defId]!;
    url = objectSprite(defId, 0, def.w, def.h).canvas.toDataURL();
    thumbs.set(defId, url);
  }
  return url;
}
