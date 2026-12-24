// A walking character with a name tag and Habbo-style speech bubble.
import Phaser from 'phaser';
import type { Pose } from '../art/characters';
import type { Look, Role } from '../sim/types';
import { dirToView, worldToScreen, type Rotation } from './iso';
import type { Textures } from './textures';

export const FONT = '"DCT Pixel", monospace';
/** Canvas text has no CSS switch for ligatures, so break the pairs by hand. */
export const plain = (text: string) => text.replace(/f(?=[fil])/g, 'f\u200C');

export class Actor {
  private sprite: Phaser.GameObjects.Image;
  private shadow: Phaser.GameObjects.Ellipse;
  private label: Phaser.GameObjects.Text;
  private bubble: Phaser.GameObjects.Text;
  private bubbleLeft = 0;
  private walkTime = 0;
  /** World-space heading, kept while standing so the pose doesn't snap. */
  private heading = { x: 0, y: 1 };
  moving = false;

  constructor(
    scene: Phaser.Scene,
    private textures: Textures,
    public x: number,
    public y: number,
    private look: Look,
    name: string,
    private role?: Role,
    nameColor = '#ffffff',
  ) {
    this.shadow = scene.add.ellipse(0, 0, 24, 11, 0x000000, 0.25);
    this.sprite = scene.add.image(0, 0, textures.character(look, 'front', 0, role).key);
    this.label = scene.add
      .text(0, 0, plain(name), { fontFamily: FONT, fontSize: '14px', color: nameColor, stroke: '#1a1830', strokeThickness: 3 })
      .setOrigin(0.5, 1);
    this.bubble = scene.add
      .text(0, 0, '', {
        fontFamily: FONT, fontSize: '14px', color: '#1a1830', backgroundColor: '#ffffff',
        padding: { x: 7, y: 4 }, wordWrap: { width: 180 }, align: 'center',
      })
      .setOrigin(0.5, 1)
      .setVisible(false);
  }

  /** Keep the name and speech at a fixed size on screen. */
  setTextScale(scale: number) {
    this.label.setScale(scale);
    this.bubble.setScale(scale);
  }

  setLook(look: Look) {
    this.look = look;
  }

  setName(name: string) {
    if (this.label.text !== plain(name)) this.label.setText(plain(name));
  }

  face(dx: number, dy: number) {
    if (dx || dy) this.heading = { x: dx, y: dy };
  }

  say(text: string, seconds = 5) {
    this.bubble.setText(plain(text)).setVisible(true);
    this.bubbleLeft = seconds;
  }

  get saying() {
    return this.bubbleLeft > 0;
  }

  draw(rotation: Rotation, dt: number) {
    this.walkTime = this.moving ? this.walkTime + dt : 0;
    const pose: Pose = this.moving ? (([1, 0, 2, 0] as const)[Math.floor(this.walkTime * 7) % 4]!) : 0;
    const v = dirToView(rotation, this.heading.x, this.heading.y);
    const screenX = v.x - v.y;
    const screenY = v.x + v.y;
    const tex = this.textures.character(this.look, screenY >= -0.01 ? 'front' : 'back', pose, this.role);
    const p = worldToScreen(rotation, this.x, this.y);
    // Depth is the sum of view coordinates (see WorldScene); screen y is 16× that.
    const depth = p.y / 16 + 0.02;
    this.shadow.setPosition(p.x, p.y).setDepth(depth - 0.01);
    this.sprite
      .setTexture(tex.key)
      .setDisplayOrigin(tex.sprite.ox, tex.sprite.oy)
      .setFlipX(screenX < -0.01)
      .setPosition(Math.round(p.x), Math.round(p.y))
      .setDepth(depth);
    this.label.setPosition(p.x, p.y - 52).setDepth(100000 + depth);
    if (this.bubbleLeft > 0) {
      this.bubbleLeft -= dt;
      this.bubble.setPosition(p.x, p.y - 68).setDepth(200000 + depth).setVisible(this.bubbleLeft > 0);
    }
  }

  /** True when the world-space point (in screen pixels) lands on the sprite. */
  hit(wx: number, wy: number) {
    return this.sprite.getBounds().contains(wx, wy);
  }

  destroy() {
    this.sprite.destroy();
    this.shadow.destroy();
    this.label.destroy();
    this.bubble.destroy();
  }
}
