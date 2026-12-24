// Original chunky pixel characters: two views (front/back, mirrored for the
// other two diagonals) and a three-pose walk cycle.
import type { Look, Role } from '../sim/types';
import { makeCanvas, outline, rect, shade, type Sprite } from './pixel';

export const SKINS = ['#f8d5b8', '#eab98f', '#c98d64', '#9a6440', '#6b432b'];
export const HAIRS = ['#2b1d14', '#6b3e1f', '#c9893b', '#e8d070', '#b23a2a', '#8d8d99', '#5b4ee5'];
export const SHIRTS = ['#e0483e', '#3b82f6', '#22a06b', '#f59e0b', '#8b5cf6', '#ec4899', '#eef0f5', '#334155'];
export const PANTS = ['#2f3b63', '#3f3f46', '#6b4f3a', '#1f2937', '#4b6b8a'];
export const HAIR_STYLES = ['Short', 'Long', 'Spiky', 'Bun'];

export type View = 'front' | 'back';
/** 0 standing, 1 and 2 the two strides. */
export type Pose = 0 | 1 | 2;

export const CHAR_W = 32;
export const CHAR_H = 56;

export function characterSprite(look: Look, view: View, pose: Pose, role?: Role): Sprite {
  const [canvas, ctx] = makeCanvas(CHAR_W, CHAR_H);
  const skin = SKINS[look.skin % SKINS.length]!;
  const hair = HAIRS[look.hair % HAIRS.length]!;
  const shirt = SHIRTS[look.shirt % SHIRTS.length]!;
  const pants = PANTS[look.pants % PANTS.length]!;
  const r = (x: number, y: number, w: number, h: number, c: string) => rect(ctx, x, y, w, h, c);
  const bob = pose === 0 ? 0 : -1;
  const front = view === 'front';

  // Legs and shoes: the stride lifts one foot.
  const leg = (x: number, lift: number) => {
    r(x, 38 + bob, 5, 12 - lift - bob, pants);
    r(x + 3, 38 + bob, 2, 12 - lift - bob, shade(pants, 0.7));
    r(x, 50 - lift, 6, 3, '#27212b');
  };
  leg(10, pose === 1 ? 3 : 0);
  leg(17, pose === 2 ? 3 : 0);

  // Torso and arms.
  const swing = pose === 1 ? 1 : pose === 2 ? -1 : 0;
  r(9, 25 + bob, 14, 14, shirt);
  r(19, 25 + bob, 4, 14, shade(shirt, 0.75));
  r(6, 26 + bob + swing, 3, 10, shade(shirt, 0.9));
  r(23, 26 + bob - swing, 3, 10, shade(shirt, 0.7));
  r(6, 36 + bob + swing, 3, 3, skin);
  r(23, 36 + bob - swing, 3, 3, shade(skin, 0.85));
  if (front) {
    r(13, 25 + bob, 6, 2, shade(skin, 0.9));
    if (role === 'manager') r(15, 27 + bob, 2, 9, '#b91c1c');
    else if (role === 'security') r(17, 29 + bob, 3, 4, '#facc15');
    else if (role === 'devops' || role === 'cloud') {
      r(14, 27 + bob, 1, 5, '#e5e7eb');
      r(17, 27 + bob, 1, 5, '#e5e7eb');
    } else if (role) r(11, 28 + bob, 4, 3, '#f8fafc');
  }
  if (role === 'electrician' || role === 'cooling') {
    r(9, 31 + bob, 14, 3, role === 'electrician' ? '#facc15' : '#67e8f9');
  }
  r(9, 37 + bob, 14, 2, shade(pants, 0.55));

  // Head.
  const hy = 8 + bob;
  r(10, hy, 12, 1, skin);
  r(9, hy + 1, 14, 15, skin);
  r(10, hy + 16, 12, 1, skin);
  r(21, hy + 2, 2, 13, shade(skin, 0.85));

  if (front) {
    r(15, hy + 8, 2, 3, '#1f1a2e');
    r(20, hy + 8, 2, 3, '#1f1a2e');
    r(15, hy + 8, 1, 1, '#ffffff');
    r(20, hy + 8, 1, 1, '#ffffff');
    r(17, hy + 13, 4, 1, shade(skin, 0.55));
    r(12, hy + 12, 2, 1, '#f08a8a');
    if (role === 'sysadmin') {
      r(14, hy + 7, 4, 1, '#111827');
      r(19, hy + 7, 4, 1, '#111827');
      r(14, hy + 11, 4, 1, '#111827');
      r(19, hy + 11, 4, 1, '#111827');
      r(18, hy + 8, 1, 1, '#111827');
    }
  }

  // Hair: fringe in front, the whole head from behind.
  if (front) {
    r(10, hy - 2, 12, 3, hair);
    r(9, hy, 14, 4, hair);
    r(8, hy + 2, 4, 9, hair);
    r(20, hy + 4, 3, 2, hair);
    if (look.style === 1) r(7, hy + 4, 4, 18, hair);
  } else {
    r(10, hy - 2, 12, 3, hair);
    r(8, hy, 16, 14, hair);
    r(10, hy + 14, 12, 1, hair);
    r(9, hy + 2, 3, 2, shade(hair, 1.3));
    if (look.style === 1) r(8, hy + 12, 16, 10, hair);
  }
  if (look.style === 2) {
    for (let x = 9; x <= 21; x += 4) r(x, hy - 5, 2, 4, hair);
    r(11, hy - 3, 10, 2, hair);
  } else if (look.style === 3) {
    r(12, hy - 7, 8, 6, hair);
    r(13, hy - 6, 3, 2, shade(hair, 1.35));
  }

  // Role headgear.
  if (role === 'electrician' || role === 'cooling') {
    const hat = role === 'electrician' ? '#facc15' : '#38bdf8';
    r(10, hy - 4, 12, 5, hat);
    r(7, hy + 1, 18, 2, shade(hat, 0.8));
    r(12, hy - 3, 3, 2, shade(hat, 1.5));
  } else if (role === 'security') {
    r(9, hy - 3, 14, 5, '#1e293b');
    r(front ? 16 : 7, hy + 2, front ? 9 : 4, 2, '#0f172a');
    r(14, hy - 1, 3, 2, '#facc15');
  } else if (role === 'network') {
    r(9, hy - 3, 14, 2, '#111827');
    r(6, hy + 6, 3, 6, '#111827');
    r(23, hy + 6, 3, 6, '#111827');
    if (front) r(19, hy + 14, 5, 2, '#111827');
  }

  outline(canvas);
  return { canvas, ox: CHAR_W / 2, oy: 52 };
}

export const characterKey = (look: Look, view: View, pose: Pose, role?: Role) =>
  `chr:${look.skin}${look.hair}${look.style}${look.shirt}${look.pants}:${role ?? 'boss'}:${view}:${pose}`;

const thumbs = new Map<string, string>();

export function characterThumb(look: Look, role?: Role): string {
  const key = characterKey(look, 'front', 0, role);
  let url = thumbs.get(key);
  if (!url) {
    url = characterSprite(look, 'front', 0, role).canvas.toDataURL();
    thumbs.set(key, url);
  }
  return url;
}
