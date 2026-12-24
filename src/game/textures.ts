// Turns the canvas art into Phaser textures on demand.
import type Phaser from 'phaser';
import { characterKey, characterSprite, type Pose, type View } from '../art/characters';
import { FRAMES, isAnimated, objectSprite } from '../art/objects';
import type { Sprite } from '../art/pixel';
import { floorSprite, groundSprite, raisedFloorSprite, scenerySprite, wallSprite, type Edge, type Ground, type Scenery, type WallKind } from '../art/tiles';
import type { Look, MaterialId, Role, RoomType } from '../sim/types';

export interface Tex {
  key: string;
  sprite: Sprite;
}

export class Textures {
  private cache = new Map<string, Tex>();

  constructor(private manager: Phaser.Textures.TextureManager) {}

  private get(key: string, make: () => Sprite): Tex {
    let tex = this.cache.get(key);
    if (!tex) {
      const sprite = make();
      // The manager outlives the scene (React remounts), so reuse entries.
      if (this.manager.exists(key)) this.manager.remove(key);
      this.manager.addCanvas(key, sprite.canvas);
      tex = { key, sprite };
      this.cache.set(key, tex);
    }
    return tex;
  }

  object(defId: string, frame: number, w: number, d: number) {
    const f = isAnimated(defId) ? frame % FRAMES : 0;
    return this.get(`obj:${defId}:${w}x${d}:${f}`, () => objectSprite(defId, f, w, d));
  }

  character(look: Look, view: View, pose: Pose, role?: Role) {
    return this.get(characterKey(look, view, pose, role), () => characterSprite(look, view, pose, role));
  }

  floor(type: RoomType, variant: number) {
    return this.get(`floor:${type}:${variant}`, () => floorSprite(type, variant));
  }

  raised() {
    return this.get('floor:raised', raisedFloorSprite);
  }

  ground(kind: Ground, variant: number) {
    return this.get(`ground:${kind}:${variant}`, () => groundSprite(kind, variant));
  }

  wall(edge: Edge, tall: boolean, material: MaterialId, type: RoomType, kind: WallKind) {
    return this.get(`wall:${edge}:${tall}:${material}:${type}:${kind}`, () => wallSprite(edge, tall, material, type, kind));
  }

  scenery(kind: Scenery, variant: number) {
    return this.get(`scenery:${kind}:${variant}`, () => scenerySprite(kind, variant));
  }

  badge(kind: 'broken' | 'unpowered' | 'no-network' | 'overheated' | 'attacked') {
    return this.get(`badge:${kind}`, () => badgeSprite(kind));
  }
}

const BADGES = {
  broken: { bg: '#ef4444', rows: ['..##....', '.##.....', '.##..##.', '.#####..', '..####..', '...####.', '....####', '.....##.'] },
  unpowered: { bg: '#f59e0b', rows: ['....##..', '...##...', '..##....', '.#####..', '...##...', '..##....', '.##.....', '.#......'] },
  'no-network': { bg: '#3b82f6', rows: ['.#....#.', '..#..#..', '...##...', '...##...', '..#..#..', '.#....#.', '........', '........'] },
  overheated: { bg: '#ea580c', rows: ['...#....', '...##...', '..###.#.', '..######', '.##.###.', '.##..##.', '.###.##.', '..####..'] },
  attacked: { bg: '#7c3aed', rows: ['..####..', '.######.', '##.##.##', '########', '########', '.######.', '.#.##.#.', '........'] },
};

function badgeSprite(kind: keyof typeof BADGES): Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 22;
  canvas.height = 28;
  const ctx = canvas.getContext('2d')!;
  const { bg, rows } = BADGES[kind];
  ctx.fillStyle = '#1a1830';
  ctx.fillRect(2, 0, 18, 22);
  ctx.fillRect(0, 2, 22, 18);
  ctx.fillRect(8, 20, 6, 6);
  ctx.fillRect(10, 26, 2, 2);
  ctx.fillStyle = bg;
  ctx.fillRect(3, 2, 16, 18);
  ctx.fillRect(2, 3, 18, 16);
  ctx.fillRect(10, 20, 2, 4);
  ctx.fillStyle = '#ffffff';
  rows.forEach((row, y) => [...row].forEach((c, x) => c === '#' && ctx.fillRect(3 + x * 2, 3 + y * 2, 2, 2)));
  return { canvas, ox: 11, oy: 28 };
}
