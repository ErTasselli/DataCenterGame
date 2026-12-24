// The isometric world: renders the datacenter, moves characters and turns
// pointer/keyboard input into game actions.
import Phaser from 'phaser';
import { sfx, unlockAudio } from '../audio/sfx';
import type { Role } from '../sim/types';
import * as A from '../sim/actions';
import { PLOT_H, PLOT_W, RAISED_FLOOR_COST, ROOM_BY_ID } from '../sim/data/company';
import { objectDef } from '../sim/data/objects';
import { ROLE_BY_ID } from '../sim/data/people';
import {
  buildIndex, checkPlacement, edgeTiles, findPath, footprint, hasWall, inPlot, objectTiles, tileIndex,
  type GridIndex, type Tile,
} from '../sim/grid';
import { repairJobs } from '../sim/staff';
import type { GameState, PlacedObject, Room } from '../sim/types';
import { act, clock, getGame } from '../store/game';
import { select, setTool, toast, ui, type Tool } from '../store/ui';
import { Actor, FONT, plain } from './Actor';
import { bus, playerPos, type SceneCommand } from './bus';
import { dirToWorld, rectToView, screenToView, toView, toWorld, viewToScreen, worldToScreen, type Rotation, type Vec } from './iso';
import { GROUND_H, GROUND_W, GROUND_X, GROUND_Y, paintGround, pathToRoad, sceneryProps } from './scenery';
import { Textures } from './textures';

const ZOOMS = [0.5, 0.75, 1, 1.5, 2, 3];
const WALK_SPEED = 3.6;
const RADIUS = 0.2;
/** Half the width of the side menu plus an open panel, in screen pixels. */
const PANEL_SHIFT = 200;

interface ObjectView {
  image: Phaser.GameObjects.Image;
  badge: Phaser.GameObjects.Image | null;
  phase: number;
}

interface Npc {
  actor: Actor;
  id: string;
  role: Role;
  path: Tile[];
  wait: number;
}

interface Press {
  x: number;
  y: number;
  button: number;
  moved: boolean;
  mode: 'press' | 'pan' | 'object' | 'drag-object' | 'room' | 'paint';
  tile: Tile;
  objectId?: string;
}

const QUIPS: Record<Role, string[]> = {
  sysadmin: ['Have you tried rebooting?', 'Uptime looking good.', 'Who ran rm -rf?'],
  network: ["It's always DNS.", 'Packets are flowing.', 'Label your cables!'],
  electrician: ['Mind the breakers.', 'Clean power, happy servers.'],
  cooling: ['Feel that cold aisle.', 'Filters need a check soon.'],
  security: ['Badge, please.', 'Blocked another port scan.'],
  devops: ['Deploying on a Friday!', 'The pipeline is green.'],
  manager: ['Great work, team.', 'Think about the SLAs.'],
  cloud: ['Auto-scaling FTW.', 'Another VM, another euro.'],
};

export class WorldScene extends Phaser.Scene {
  private art!: Textures;
  private rotation: Rotation = 0;
  private zoomIndex = 3;
  /** The company on screen; a different object means a new one was founded. */
  private world: GameState | null = null;
  private dirty = true;
  private layoutSig = '';
  private index!: GridIndex;
  private nav!: GridIndex;
  private ground!: Phaser.Textures.CanvasTexture;
  private walls: Phaser.GameObjects.Image[] = [];
  private props: Phaser.GameObjects.Image[] = [];
  private labels = new Map<string, Phaser.GameObjects.Text>();
  private things = new Map<string, ObjectView>();
  private player: Actor | null = null;
  private playerPath: Tile[] = [];
  private npcs = new Map<string, Npc>();
  private floorMarks!: Phaser.GameObjects.Graphics;
  private topMarks!: Phaser.GameObjects.Graphics;
  private ghost!: Phaser.GameObjects.Image;
  private hoverName!: Phaser.GameObjects.Text;
  private keys = new Set<string>();
  private pointer = { x: 0, y: 0, inside: false };
  private pointers = new Map<number, { x: number; y: number }>();
  private pinch = 0;
  private press: Press | null = null;
  private grab: Tile = { x: 0, y: 0 };
  private follow = false;
  /** How far the view is currently slid aside for an open panel. */
  private shift = 0;
  private frame = 0;
  private frameTime = 0;
  private floatTime = 0;
  private cleanup: (() => void)[] = [];

  constructor() {
    super('world');
  }

  create() {
    this.art = new Textures(this.textures);
    if (this.textures.exists('ground')) this.textures.remove('ground');
    this.ground = this.textures.createCanvas('ground', GROUND_W, GROUND_H)!;
    this.add.image(GROUND_X, GROUND_Y, 'ground').setOrigin(0).setDepth(-10000);
    this.floorMarks = this.add.graphics().setDepth(-5000);
    this.topMarks = this.add.graphics().setDepth(90000);
    this.ghost = this.add.image(0, 0, this.art.object('plant', 0, 1, 1).key).setVisible(false);
    this.hoverName = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: '14px', color: '#fef9c3', stroke: '#1a1830', strokeThickness: 4 })
      .setOrigin(0.5, 1)
      .setDepth(300000)
      .setVisible(false);
    this.cameras.main.setBackgroundColor('#4f9b4a');
    // Rounding makes Phaser floor the scroll position every frame, so slow pans
    // drift one way. Nearest-neighbour textures keep the art crisp without it.
    this.cameras.main.roundPixels = false;
    this.zoomIndex = this.defaultZoom();
    this.cameras.main.setZoom(ZOOMS[this.zoomIndex]!);

    const markDirty = () => void (this.dirty = true);
    this.cleanup.push(clock.subscribe(markDirty), ui.subscribe(markDirty));
    this.cleanup.push(bus.on((c) => this.command(c)));
    this.bindInput();
    this.events.once(Phaser.Scenes.Events.DESTROY, () => this.cleanup.forEach((f) => f()));
  }

  // ------------------------------------------------------------------ input

  private bindInput() {
    const canvas = this.game.canvas;
    const listen = <K extends keyof WindowEventMap>(
      target: Window | HTMLElement,
      type: K,
      handler: (e: WindowEventMap[K]) => void,
      options?: AddEventListenerOptions,
    ) => {
      target.addEventListener(type, handler as EventListener, options);
      this.cleanup.push(() => target.removeEventListener(type, handler as EventListener, options));
    };
    canvas.style.touchAction = 'none';
    listen(canvas, 'contextmenu', (e) => e.preventDefault());
    listen(canvas, 'pointerdown', (e) => this.onDown(e));
    listen(window, 'pointermove', (e) => this.onMove(e));
    listen(window, 'pointerup', (e) => this.onUp(e));
    listen(window, 'pointercancel', (e) => {
      this.pointers.delete(e.pointerId);
      this.press = null;
    });
    listen(canvas, 'wheel', (e) => {
      e.preventDefault();
      if (Math.abs(e.deltaY) > 2) this.zoomBy(e.deltaY < 0 ? 1 : -1, e.clientX, e.clientY);
    }, { passive: false });
    const typing = (t: EventTarget | null) => t instanceof HTMLElement && /INPUT|TEXTAREA|SELECT/.test(t.tagName);
    listen(window, 'keydown', (e) => {
      if (typing(e.target) || e.metaKey || e.ctrlKey) return;
      const code = e.code;
      if (/^(Key[WASD]|Arrow\w+)$/.test(code)) {
        this.keys.add(code);
        e.preventDefault();
      } else if (e.repeat) return;
      else if (code === 'KeyQ') this.rotate(1);
      else if (code === 'KeyC') this.center();
      else if (code === 'KeyE') this.interact();
      else if (code === 'KeyR') this.rotateTool();
      else if (code === 'Equal' || code === 'NumpadAdd') this.zoomBy(1);
      else if (code === 'Minus' || code === 'NumpadSubtract') this.zoomBy(-1);
      else if (code === 'Escape') {
        if (ui.get().tool.kind !== 'idle') setTool({ kind: 'idle' });
        else if (ui.get().selection) select(null);
        else ui.set({ panel: null });
      }
    });
    listen(window, 'keyup', (e) => this.keys.delete(e.code));
    listen(window, 'blur', () => this.keys.clear());
  }

  private worldPoint(clientX: number, clientY: number): Vec {
    const rect = this.game.canvas.getBoundingClientRect();
    const sx = (clientX - rect.left) * (this.scale.width / rect.width);
    const sy = (clientY - rect.top) * (this.scale.height / rect.height);
    const cam = this.cameras.main;
    // Camera zooms about its centre.
    return {
      x: cam.scrollX + cam.width / 2 + (sx - cam.width / 2) / cam.zoom,
      y: cam.scrollY + cam.height / 2 + (sy - cam.height / 2) / cam.zoom,
    };
  }

  private tileAt(clientX: number, clientY: number): Tile {
    const p = this.worldPoint(clientX, clientY);
    const v = screenToView(p.x, p.y);
    const w = toWorld(this.rotation, Math.floor(v.x) + 0.5, Math.floor(v.y) + 0.5);
    return { x: Math.floor(w.x), y: Math.floor(w.y) };
  }

  private overCanvas(x: number, y: number) {
    return document.elementFromPoint(x, y) === this.game.canvas;
  }

  /** Topmost object whose opaque pixels are under the pointer. */
  private pickObject(clientX: number, clientY: number): PlacedObject | null {
    const view = getGame();
    if (!view) return null;
    const p = this.worldPoint(clientX, clientY);
    let best: PlacedObject | null = null;
    let depth = -Infinity;
    for (const o of view.objects) {
      const t = this.things.get(o.id);
      if (!t || t.image.depth <= depth) continue;
      const lx = Math.floor(p.x - (t.image.x - t.image.displayOriginX));
      const ly = Math.floor(p.y - (t.image.y - t.image.displayOriginY));
      if (lx < 0 || ly < 0 || lx >= t.image.width || ly >= t.image.height) continue;
      if (this.textures.getPixelAlpha(lx, ly, t.image.texture.key)) {
        best = o;
        depth = t.image.depth;
      }
    }
    return best;
  }

  private onDown(e: PointerEvent) {
    unlockAudio();
    (document.activeElement as HTMLElement | null)?.blur();
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.pointer = { x: e.clientX, y: e.clientY, inside: true };
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.pinch = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      this.press = null;
      return;
    }
    const tool = ui.get().tool;
    const tile = this.tileAt(e.clientX, e.clientY);
    const press: Press = { x: e.clientX, y: e.clientY, button: e.button, moved: false, mode: 'press', tile };
    if (e.button !== 0) press.mode = 'pan';
    else if (tool.kind === 'room') press.mode = 'room';
    else if (tool.kind === 'floor') {
      press.mode = 'paint';
      this.paint(tile, tool.remove);
    } else if (tool.kind === 'idle') {
      const hit = this.pickObject(e.clientX, e.clientY);
      // Touch users pan with one finger; objects move via the inspector there.
      if (hit && e.pointerType === 'mouse') {
        press.mode = 'object';
        press.objectId = hit.id;
      }
    }
    this.press = press;
  }

  private onMove(e: PointerEvent) {
    const prev = this.pointers.get(e.pointerId);
    if (prev) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.pointer = { x: e.clientX, y: e.clientY, inside: this.overCanvas(e.clientX, e.clientY) };
    if (this.pointers.size === 2 && this.pinch) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      if (d > this.pinch * 1.25 || d < this.pinch * 0.8) {
        this.zoomBy(d > this.pinch ? 1 : -1, (a!.x + b!.x) / 2, (a!.y + b!.y) / 2);
        this.pinch = d;
      }
      return;
    }
    const press = this.press;
    if (!press || !prev) return;
    if (!press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6) {
      press.moved = true;
      if (press.mode === 'press') press.mode = 'pan';
      if (press.mode === 'object') {
        const obj = getGame()?.objects.find((o) => o.id === press.objectId);
        if (obj) {
          press.mode = 'drag-object';
          const def = objectDef(obj.defId);
          const { w, h } = footprint(def, obj.rot);
          this.grab = {
            x: Math.max(0, Math.min(w - 1, press.tile.x - obj.x)),
            y: Math.max(0, Math.min(h - 1, press.tile.y - obj.y)),
          };
          setTool({ kind: 'move', objectId: obj.id, rot: obj.rot, dragging: true });
        }
      }
    }
    if (press.moved && press.mode === 'pan') {
      const cam = this.cameras.main;
      cam.scrollX -= (e.clientX - prev.x) / cam.zoom;
      cam.scrollY -= (e.clientY - prev.y) / cam.zoom;
      this.follow = false;
    }
    const tool = ui.get().tool;
    if (press.mode === 'paint' && tool.kind === 'floor') {
      // A fast drag reports few positions; fill in the tiles between them.
      const steps = Math.ceil(Math.hypot(e.clientX - prev.x, e.clientY - prev.y) / 8);
      for (let i = 1; i <= steps; i++) {
        this.paint(this.tileAt(prev.x + ((e.clientX - prev.x) * i) / steps, prev.y + ((e.clientY - prev.y) * i) / steps), tool.remove);
      }
    }
  }

  private onUp(e: PointerEvent) {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = 0;
    const tool = ui.get().tool;
    const press = this.press;
    this.press = null;
    const over = this.overCanvas(e.clientX, e.clientY);

    // Dropping a catalogue item dragged out of the menu.
    if (tool.kind === 'place' && tool.dragging) {
      if (over) {
        this.pointer = { x: e.clientX, y: e.clientY, inside: true };
        this.commitPlacement(tool, this.tileAt(e.clientX, e.clientY));
        setTool({ kind: 'idle' });
      } else setTool({ kind: 'place', defId: tool.defId, rot: tool.rot });
      return;
    }
    if (!press) return;
    const tile = this.tileAt(e.clientX, e.clientY);
    if (press.mode === 'drag-object' && tool.kind === 'move') {
      if (over) this.commitPlacement(tool, tile);
      setTool({ kind: 'idle' });
      return;
    }
    if (press.mode === 'room' && tool.kind === 'room') {
      const rect = this.dragRect(press.tile, tile);
      if (act((s) => A.buildRoom(s, tool.type, rect), sfx.place)) setTool({ kind: 'idle' });
      return;
    }
    if (press.moved) return;
    if (press.button === 2) {
      if (tool.kind !== 'idle') setTool({ kind: 'idle' });
      return;
    }
    if (tool.kind === 'place') this.commitPlacement(tool, tile);
    else if (tool.kind === 'move') {
      if (this.commitPlacement(tool, tile)) setTool({ kind: 'idle' });
    } else if (tool.kind === 'idle' && over) this.click(e.clientX, e.clientY, tile);
  }

  private click(clientX: number, clientY: number, tile: Tile) {
    const p = this.worldPoint(clientX, clientY);
    for (const [id, label] of this.labels) {
      if (label.getBounds().contains(p.x, p.y)) {
        select({ kind: 'room', id });
        return;
      }
    }
    const npc = [...this.npcs.values()].find((n) => n.actor.hit(p.x, p.y));
    if (npc) {
      select({ kind: 'employee', id: npc.id });
      npc.actor.say(QUIPS[npc.role][0]!, 3);
      return;
    }
    const obj = this.pickObject(clientX, clientY);
    if (obj) {
      select({ kind: 'object', id: obj.id });
      sfx.click();
      this.walkNextTo(obj);
      return;
    }
    select(null);
    this.walkTo((t) => t.x === tile.x && t.y === tile.y, tile);
  }

  /** Object origin for a pointer tile, keeping the grab offset while dragging. */
  private origin(tool: Extract<Tool, { kind: 'place' | 'move' }>, tile: Tile): Tile {
    if (tool.kind === 'move' && tool.dragging) return { x: tile.x - this.grab.x, y: tile.y - this.grab.y };
    return tile;
  }

  private commitPlacement(tool: Extract<Tool, { kind: 'place' | 'move' }>, tile: Tile): boolean {
    const at = this.origin(tool, tile);
    if (tool.kind === 'move') return act((s) => A.move(s, tool.objectId, at.x, at.y, tool.rot), sfx.place);
    return act((s) => A.place(s, tool.defId, at.x, at.y, tool.rot), sfx.place);
  }

  private paint(tile: Tile, remove: boolean) {
    const s = getGame();
    if (!s || !inPlot(tile.x, tile.y) || !!s.raised[`${tile.x},${tile.y}`] === !remove) return;
    act((g) => A.toggleRaisedFloor(g, tile.x, tile.y, !remove), sfx.click);
  }

  private dragRect(a: Tile, b: Tile) {
    return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x) + 1, h: Math.abs(a.y - b.y) + 1 };
  }

  // ------------------------------------------------------------------ commands

  private command(c: SceneCommand) {
    if (c.type === 'rotate') this.rotate(c.step);
    else if (c.type === 'zoom') this.zoomBy(c.step);
    else if (c.type === 'center') this.center();
    else if (c.type === 'focus') {
      const t = this.things.get(c.objectId);
      if (t) {
        this.follow = false;
        this.cameras.main.pan(t.image.x, t.image.y, 300);
      }
    }
  }

  private scaleText() {
    const scale = 1 / this.cameras.main.zoom;
    this.hoverName.setScale(scale);
    for (const label of this.labels.values()) label.setScale(scale);
    this.player?.setTextScale(scale);
    for (const npc of this.npcs.values()) npc.actor.setTextScale(scale);
  }

  /** On arrival, centre the whole building and zoom out far enough to see it. */
  private frameBuilding(view: GameState) {
    const corners = view.rooms.flatMap((r) =>
      [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]].map(([x, y]) => worldToScreen(this.rotation, x!, y!)),
    );
    const xs = corners.map((c) => c.x);
    const ys = corners.map((c) => c.y);
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys) - 60, Math.max(...ys)];
    const cam = this.cameras.main;
    this.zoomIndex = this.defaultZoom();
    while (this.zoomIndex > 0 && ((right - left) * ZOOMS[this.zoomIndex]! > cam.width || (bottom - top) * ZOOMS[this.zoomIndex]! > cam.height * 0.85)) {
      this.zoomIndex--;
    }
    cam.setZoom(ZOOMS[this.zoomIndex]!);
    cam.centerOn((left + right) / 2 - this.shift / cam.zoom, (top + bottom) / 2);
  }

  private defaultZoom() {
    return this.scale.width < 700 ? 2 : this.scale.width > 1400 ? 4 : 3;
  }

  /** Slide the view aside while a side panel covers the left of the screen. */
  private makeRoomForPanel(dt: number) {
    const wanted = ui.get().panel && this.scale.width >= 900 ? PANEL_SHIFT : 0;
    if (Math.abs(wanted - this.shift) < 0.5) return;
    const step = (wanted - this.shift) * Math.min(1, dt * 10);
    this.shift += step;
    this.cameras.main.scrollX -= step / this.cameras.main.zoom;
  }

  private rotate(step: 1 | -1) {
    const cam = this.cameras.main;
    const centre = screenToView(cam.scrollX + cam.width / 2 + this.shift / cam.zoom, cam.scrollY + cam.height / 2);
    const world = toWorld(this.rotation, centre.x, centre.y);
    this.rotation = ((this.rotation + step + 4) % 4) as Rotation;
    const p = worldToScreen(this.rotation, world.x, world.y);
    cam.centerOn(p.x - this.shift / cam.zoom, p.y);
    this.layoutSig = '';
    this.dirty = true;
  }

  private rotateTool() {
    const tool = ui.get().tool;
    if (tool.kind === 'place' || tool.kind === 'move') setTool({ ...tool, rot: tool.rot ? 0 : 1 });
  }

  private zoomBy(step: number, clientX?: number, clientY?: number) {
    const next = Math.max(0, Math.min(ZOOMS.length - 1, this.zoomIndex + step));
    if (next === this.zoomIndex) return;
    const cam = this.cameras.main;
    const before = clientX === undefined ? null : this.worldPoint(clientX, clientY!);
    this.zoomIndex = next;
    cam.setZoom(ZOOMS[next]!);
    if (before) {
      // Keep the point under the cursor fixed.
      const after = this.worldPoint(clientX!, clientY!);
      cam.scrollX += before.x - after.x;
      cam.scrollY += before.y - after.y;
    }
  }

  private center() {
    if (!this.player) return;
    const p = worldToScreen(this.rotation, this.player.x, this.player.y);
    this.cameras.main.pan(p.x - this.shift / this.cameras.main.zoom, p.y, 250);
    this.follow = true;
  }

  private interact() {
    const view = getGame();
    if (!view || !this.player) return;
    let best: PlacedObject | null = null;
    let dist = 1.6;
    for (const o of view.objects) {
      for (const t of objectTiles(o)) {
        const d = Math.hypot(t.x + 0.5 - this.player.x, t.y + 0.5 - this.player.y);
        if (d < dist) {
          dist = d;
          best = o;
        }
      }
    }
    if (best) {
      select({ kind: 'object', id: best.id });
      sfx.click();
    } else toast('info', 'Nothing within reach', 'Walk next to something and press E.');
  }

  // ------------------------------------------------------------------ walking

  private walkTo(goal: (t: Tile) => boolean, hint: Tile) {
    if (!this.player) return;
    const from = { x: Math.floor(this.player.x), y: Math.floor(this.player.y) };
    this.playerPath = findPath(this.nav, from, goal, hint) ?? [];
    this.follow = false;
  }

  private adjacent(obj: PlacedObject) {
    const tiles = objectTiles(obj);
    return (t: Tile) => tiles.some((o) => Math.abs(o.x - t.x) + Math.abs(o.y - t.y) === 1 && !hasWall(this.nav, t.x, t.y, o.x, o.y));
  }

  private walkNextTo(obj: PlacedObject) {
    this.walkTo(this.adjacent(obj), { x: obj.x, y: obj.y });
  }

  private blocked(tx: number, ty: number) {
    return !inPlot(tx, ty) || !!this.nav.object[tileIndex(tx, ty)];
  }

  /** Can a body centred at (x, y) stand there, coming from tile (fx, fy)? */
  private fits(x: number, y: number, fx: number, fy: number) {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    const reach = (ax: number, ay: number, bx: number, by: number) =>
      (!hasWall(this.nav, ax, ay, bx, ay) && !hasWall(this.nav, bx, ay, bx, by)) ||
      (!hasWall(this.nav, ax, ay, ax, by) && !hasWall(this.nav, ax, by, bx, by));
    if (!reach(fx, fy, cx, cy)) return false;
    for (const dx of [-RADIUS, RADIUS]) {
      for (const dy of [-RADIUS, RADIUS]) {
        const tx = Math.floor(x + dx);
        const ty = Math.floor(y + dy);
        if (this.blocked(tx, ty) || !reach(cx, cy, tx, ty)) return false;
      }
    }
    return true;
  }

  private movePlayer(dt: number) {
    const me = this.player!;
    const k = (a: string, b: string) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0);
    const sx = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft');
    const sy = k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp');
    me.moving = false;
    if (sx || sy) {
      this.playerPath = [];
      this.follow = true;
      // Screen direction → view grid direction → world.
      const vx = sx / 64 + sy / 32;
      const vy = sy / 32 - sx / 64;
      const len = Math.hypot(vx, vy);
      const dir = dirToWorld(this.rotation, vx / len, vy / len);
      this.stepWithCollision(me, dir.x * WALK_SPEED * dt, dir.y * WALK_SPEED * dt);
      me.face(dir.x, dir.y);
      me.moving = true;
    } else if (this.playerPath.length) {
      this.playerPath = this.followPath(me, this.playerPath, WALK_SPEED * dt);
    }
    playerPos.x = me.x;
    playerPos.y = me.y;
  }

  private stepWithCollision(a: Actor, dx: number, dy: number) {
    const fx = Math.floor(a.x);
    const fy = Math.floor(a.y);
    // If something was built on top of us, let us walk out.
    if (!this.fits(a.x, a.y, fx, fy)) {
      a.x = Math.max(0.3, Math.min(PLOT_W - 0.3, a.x + dx));
      a.y = Math.max(0.3, Math.min(PLOT_H - 0.3, a.y + dy));
      return;
    }
    const okX = this.fits(a.x + dx, a.y, fx, fy);
    if (okX) a.x += dx;
    const okY = this.fits(a.x, a.y + dy, Math.floor(a.x), fy);
    if (okY) a.y += dy;
    // Ease toward the tile centre when clipping a door frame.
    const nudge = (v: number, amount: number) => {
      const c = Math.floor(v) + 0.5;
      return Math.abs(c - v) < amount ? c : v + Math.sign(c - v) * amount;
    };
    if (!okX && Math.abs(dx) > Math.abs(dy)) a.y = nudge(a.y, Math.abs(dx));
    if (!okY && Math.abs(dy) > Math.abs(dx)) a.x = nudge(a.x, Math.abs(dy));
  }

  private followPath(a: Actor, path: Tile[], step: number): Tile[] {
    const next = path[0]!;
    if (this.blocked(next.x, next.y)) return [];
    const dx = next.x + 0.5 - a.x;
    const dy = next.y + 0.5 - a.y;
    const d = Math.hypot(dx, dy);
    a.face(dx, dy);
    a.moving = true;
    if (d <= step) {
      a.x = next.x + 0.5;
      a.y = next.y + 0.5;
      return path.slice(1);
    }
    a.x += (dx / d) * step;
    a.y += (dy / d) * step;
    return path;
  }

  private freeTile(rooms: Room[]): Tile {
    for (let i = 0; i < 40 && rooms.length; i++) {
      const r = rooms[Math.floor(Math.random() * rooms.length)]!;
      const x = r.x + Math.floor(Math.random() * r.w);
      const y = r.y + Math.floor(Math.random() * r.h);
      if (!this.blocked(x, y)) return { x, y };
    }
    for (const r of rooms) {
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (!this.blocked(x, y)) return { x, y };
    }
    return { x: 1, y: 1 };
  }

  private updateNpcs(view: GameState, dt: number) {
    const jobs = repairJobs(view);
    for (const npc of this.npcs.values()) {
      const a = npc.actor;
      a.moving = false;
      const jobId = jobs.get(npc.id);
      const job = jobId ? view.objects.find((o) => o.id === jobId) : undefined;
      const here = { x: Math.floor(a.x), y: Math.floor(a.y) };
      if (npc.path.length) npc.path = this.followPath(a, npc.path, 1.9 * dt);
      else if (job && this.adjacent(job)(here)) {
        a.face(job.x + 0.5 - a.x, job.y + 0.5 - a.y);
        if (!a.saying) a.say(`Fixing… ${Math.round(job.repair * 100)}%`, 1.2);
      } else {
        npc.wait -= dt;
        if (npc.wait <= 0 || job) {
          npc.wait = 2 + Math.random() * 5;
          if (job) npc.path = findPath(this.nav, here, this.adjacent(job), job) ?? [];
          else {
            const liked = view.rooms.filter((r) => ROLE_BY_ID[npc.role].preferred.includes(r.type));
            const target = this.freeTile(liked.length && Math.random() < 0.7 ? liked : view.rooms);
            npc.path = findPath(this.nav, here, (t) => t.x === target.x && t.y === target.y, target) ?? [];
          }
          if (Math.random() < 0.05) a.say(QUIPS[npc.role][Math.floor(Math.random() * QUIPS[npc.role].length)]!, 3.5);
        }
      }
      a.draw(this.rotation, dt);
    }
  }

  // ------------------------------------------------------------------ world sync

  private enter(view: GameState) {
    this.world = view;
    this.layoutSig = '';
    this.dirty = true;
    this.player?.destroy();
    this.player = null;
    for (const n of this.npcs.values()) n.actor.destroy();
    this.npcs.clear();
    for (const t of this.things.values()) {
      t.image.destroy();
      t.badge?.destroy();
    }
    this.things.clear();
    this.playerPath = [];
  }

  private sync(view: GameState) {
    const sig = `${this.rotation}|${view.rooms.map((r) => `${r.type}${r.x},${r.y},${r.w},${r.h},${r.material}`).join(';')}|${view.doors.join()}|${Object.keys(view.raised).join()}|${view.objects.map((o) => `${o.x},${o.y},${o.rot},${o.defId}`).join(';')}`;
    const rebuilt = sig !== this.layoutSig;
    if (rebuilt) {
      this.layoutSig = sig;
      this.rebuild(view);
    }
    this.syncObjects(view);
    this.syncLabels(view);

    if (!this.player) {
      const r = view.rooms[0]!;
      const start = this.freeTile([r]);
      this.player = new Actor(this, this.art, start.x + 0.5, start.y + 0.5, view.look, 'You', undefined, '#fde047');
      this.frameBuilding(view);
      this.follow = false;
    }
    this.player.setLook(view.look);

    const ids = new Set(view.employees.map((e) => e.id));
    for (const [id, npc] of this.npcs) {
      if (!ids.has(id)) {
        npc.actor.destroy();
        this.npcs.delete(id);
      }
    }
    for (const e of view.employees) {
      let npc = this.npcs.get(e.id);
      if (!npc) {
        const t = this.freeTile(view.rooms);
        const actor = new Actor(this, this.art, t.x + 0.5, t.y + 0.5, e.look, e.name.split(' ')[0]!, e.role, '#e2e8f0');
        npc = { actor, id: e.id, role: e.role, path: [], wait: Math.random() * 3 };
        this.npcs.set(e.id, npc);
      } else if (rebuilt && this.blocked(Math.floor(npc.actor.x), Math.floor(npc.actor.y))) {
        const t = this.freeTile(view.rooms);
        npc.actor.x = t.x + 0.5;
        npc.actor.y = t.y + 0.5;
        npc.path = [];
      }
      if (rebuilt) npc.path = [];
    }
  }

  /** Ground, walls, scenery and the collision grid. */
  private rebuild(view: GameState) {
    this.index = buildIndex(view);
    const path = pathToRoad(this.index);
    const props = sceneryProps(view.rooms, view.objects, path);
    const solid = [...this.index.object];
    for (const p of props) if (inPlot(p.x, p.y)) solid[tileIndex(p.x, p.y)] = {} as PlacedObject;
    this.nav = { ...this.index, object: solid };

    paintGround(this.ground.context, this.art, this.rotation, this.index, view.raised, path);
    this.ground.refresh();

    for (const img of [...this.walls, ...this.props]) img.destroy();
    this.walls = [];
    this.props = props.map((p) => {
      const tex = this.art.scenery(p.kind, p.variant);
      const v = rectToView(this.rotation, p.x, p.y, 1, 1);
      const s = viewToScreen(v.x, v.y);
      return this.add.image(s.x, s.y, tex.key).setDisplayOrigin(tex.sprite.ox, tex.sprite.oy).setDepth(v.x + v.y + 1);
    });
    this.buildWalls(view);
  }

  private buildWalls(view: GameState) {
    // Room lookup in view space, so "back" always means away from the camera.
    const rooms = view.rooms.map((r) => ({ room: r, ...rectToView(this.rotation, r.x, r.y, r.w, r.h) }));
    const at = (x: number, y: number) => rooms.find((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
    const doors = new Set(
      view.doors.map((key) => {
        const [ax, ay, bx, by] = edgeTiles(key);
        const a = rectToView(this.rotation, ax, ay, 1, 1);
        const b = rectToView(this.rotation, bx, by, 1, 1);
        return a.x !== b.x ? `v:${Math.min(a.x, b.x)}:${a.y}` : `h:${a.x}:${Math.min(a.y, b.y)}`;
      }),
    );
    for (const r of rooms) {
      // A tall wall hides what is behind it, so a whole side that would cover
      // part of another room is drawn low instead.
      const covers = (x: number, y: number) => {
        const o = at(x, y);
        return !!o && o !== r;
      };
      const low = {
        n: Array.from({ length: r.w }, (_, i) => r.x + i).some((x) => [1, 2].some((k) => covers(x - k, r.y - k) || covers(x - k + 1, r.y - k))),
        w: Array.from({ length: r.h }, (_, i) => r.y + i).some((y) => [1, 2].some((k) => covers(r.x - k, y - k) || covers(r.x - k, y - k + 1))),
      };
      for (let y = r.y; y < r.y + r.h; y++) {
        for (let x = r.x; x < r.x + r.w; x++) {
          const sides = [
            { edge: 'n' as const, nx: x, ny: y - 1, key: `h:${x}:${y - 1}`, dx: 0.5, dy: 0 },
            { edge: 'w' as const, nx: x - 1, ny: y, key: `v:${x - 1}:${y}`, dx: 0, dy: 0.5 },
            { edge: 's' as const, nx: x, ny: y + 1, key: `h:${x}:${y}`, dx: 0.5, dy: 1 },
            { edge: 'e' as const, nx: x + 1, ny: y, key: `v:${x}:${y}`, dx: 1, dy: 0.5 },
          ];
          for (const side of sides) {
            const other = at(side.nx, side.ny);
            if (other === r) continue;
            const back = side.edge === 'n' || side.edge === 'w';
            // Shared walls are drawn once, as a low divider.
            if (other && !back) continue;
            const tall = back && !other && !low[side.edge as 'n' | 'w'];
            const door = doors.has(side.key);
            const along = side.edge === 'n' ? x : y;
            const kind = door ? 'door' : tall && along % 3 === 1 ? 'window' : 'plain';
            const tex = this.art.wall(side.edge, tall, r.room.material, r.room.type, kind);
            const p = viewToScreen(x, y);
            this.walls.push(
              this.add
                .image(p.x, p.y, tex.key)
                .setDisplayOrigin(tex.sprite.ox, tex.sprite.oy)
                .setDepth(x + side.dx + (y + side.dy) - (back ? 0.01 : 0)),
            );
          }
        }
      }
    }
  }

  private objectPose(o: PlacedObject, x = o.x, y = o.y, rot = o.rot, frame = 0) {
    const { w, h } = footprint(objectDef(o.defId), rot);
    const v = rectToView(this.rotation, x, y, w, h);
    const tex = this.art.object(o.defId, frame, v.w, v.h);
    const p = viewToScreen(v.x, v.y);
    return { tex, p, depth: v.x + v.y + (v.w + v.h) / 2 };
  }

  private syncObjects(view: GameState) {
    const ids = new Set(view.objects.map((o) => o.id));
    for (const [id, t] of this.things) {
      if (!ids.has(id)) {
        t.image.destroy();
        t.badge?.destroy();
        this.things.delete(id);
      }
    }
    for (const o of view.objects) {
      let t = this.things.get(o.id);
      const idle = o.status !== 'online';
      const phase = t?.phase ?? Math.floor(Math.random() * 4);
      const pose = this.objectPose(o, o.x, o.y, o.rot, idle ? 0 : this.frame + phase);
      if (!t) {
        t = { image: this.add.image(0, 0, pose.tex.key), badge: null, phase };
        this.things.set(o.id, t);
      }
      t.image
        .setTexture(pose.tex.key)
        .setDisplayOrigin(pose.tex.sprite.ox, pose.tex.sprite.oy)
        .setPosition(pose.p.x, pose.p.y)
        .setDepth(pose.depth);
      if (o.status === 'online') t.image.clearTint();
      else t.image.setTint(0x8890a8);
      if (o.status !== 'online') {
        const badge = this.art.badge(o.status);
        t.badge ??= this.add.image(0, 0, badge.key).setOrigin(0.5, 1);
        const top = pose.p.y - pose.tex.sprite.oy + t.image.height / 2 - 12;
        t.badge.setTexture(badge.key).setPosition(t.image.x - t.image.displayOriginX + t.image.width / 2, top).setDepth(95000 + pose.depth);
      } else if (t.badge) {
        t.badge.destroy();
        t.badge = null;
      }
    }
  }

  private syncLabels(view: GameState) {
    const ids = new Set(view.rooms.map((r) => r.id));
    for (const [id, label] of this.labels) {
      if (!ids.has(id)) {
        label.destroy();
        this.labels.delete(id);
      }
    }
    for (const r of view.rooms) {
      let label = this.labels.get(r.id);
      if (!label) {
        label = this.add
          .text(0, 0, '', { fontFamily: FONT, fontSize: '13px', color: '#ffffff', backgroundColor: '#1a1830cc', padding: { x: 5, y: 2 } })
          .setOrigin(0.5, 1)
          .setDepth(80000);
        this.labels.set(r.id, label);
      }
      const v = rectToView(this.rotation, r.x, r.y, r.w, r.h);
      const p = viewToScreen(v.x, v.y);
      const text = plain(`${ROOM_BY_ID[r.type].name} ${Math.round(r.temp)}°C`);
      if (label.text !== text) label.setText(text);
      label.setColor(r.temp > 34 ? '#fca5a5' : r.temp > 29 ? '#fdba74' : '#e0e7ff');
      // A label floating high over a front room would cover the room behind it.
      const behind = view.rooms.some((o) => {
        if (o.id === r.id) return false;
        const b = rectToView(this.rotation, o.x, o.y, o.w, o.h);
        return [[v.x - 1, v.y - 1], [v.x - 1, v.y], [v.x, v.y - 1], [v.x - 2, v.y - 2]].some(([x, y]) => x! >= b.x && x! < b.x + b.w && y! >= b.y && y! < b.y + b.h);
      });
      label.setPosition(p.x, behind ? p.y + 30 : p.y - 60);
    }
  }

  // ------------------------------------------------------------------ overlays

  private diamond(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, color: number, fill: number, stroke = 1) {
    const v = rectToView(this.rotation, x, y, w, h);
    const pts = [viewToScreen(v.x, v.y), viewToScreen(v.x + v.w, v.y), viewToScreen(v.x + v.w, v.y + v.h), viewToScreen(v.x, v.y + v.h)];
    const poly = pts.map((p) => new Phaser.Math.Vector2(p.x, p.y));
    if (fill > 0) {
      g.fillStyle(color, fill);
      g.fillPoints(poly, true);
    }
    if (stroke > 0) {
      g.lineStyle(2, color, stroke);
      g.strokePoints(poly, true, true);
    }
  }

  private overlays(view: GameState, time: number) {
    const g = this.floorMarks.clear();
    this.topMarks.clear();
    this.ghost.setVisible(false);
    this.hoverName.setVisible(false);
    let hint = '';
    const tool = ui.get().tool;
    const sel = ui.get().selection;

    for (const r of view.rooms) if (r.temp > 28) this.diamond(g, r.x, r.y, r.w, r.h, 0xff3b30, Math.min(0.35, (r.temp - 28) / 40), 0);

    const pulse = 0.6 + Math.sin(time / 180) * 0.4;
    if (sel?.kind === 'object') {
      const o = view.objects.find((x) => x.id === sel.id);
      if (o) {
        const f = footprint(objectDef(o.defId), o.rot);
        this.diamond(g, o.x, o.y, f.w, f.h, 0xfde047, 0.3, pulse);
      }
    } else if (sel?.kind === 'room') {
      const r = view.rooms.find((x) => x.id === sel.id);
      if (r) this.diamond(g, r.x, r.y, r.w, r.h, 0xfde047, 0.08, pulse);
    }

    const { x, y, inside } = this.pointer;
    const hover = inside ? this.tileAt(x, y) : null;

    if ((tool.kind === 'place' || tool.kind === 'move') && hover) {
      const moving = tool.kind === 'move' ? view.objects.find((o) => o.id === tool.objectId) : undefined;
      const defId = tool.kind === 'place' ? tool.defId : moving?.defId;
      if (defId) {
        const def = objectDef(defId);
        const at = this.origin(tool, hover);
        const check = tool.kind === 'place' ? A.canPlace(view, def, at.x, at.y, tool.rot) : checkPlacement(this.index, def, at.x, at.y, tool.rot, tool.objectId);
        const f = footprint(def, tool.rot);
        this.diamond(g, at.x, at.y, f.w, f.h, check.ok ? 0x22c55e : 0xef4444, 0.45);
        const pose = this.objectPose({ defId, x: at.x, y: at.y, rot: tool.rot } as PlacedObject);
        this.ghost
          .setTexture(pose.tex.key)
          .setDisplayOrigin(pose.tex.sprite.ox, pose.tex.sprite.oy)
          .setPosition(pose.p.x, pose.p.y)
          .setDepth(pose.depth + 0.05)
          .setAlpha(0.72)
          .setVisible(true);
        if (check.ok) this.ghost.clearTint();
        else this.ghost.setTint(0xff6666);
        hint = check.ok ? `${def.name}${tool.kind === 'place' ? ` · €${def.cost.toLocaleString('en-US')}` : ''}` : check.error;
      }
    } else if (tool.kind === 'room' && hover) {
      const rect = this.press?.mode === 'room' ? this.dragRect(this.press.tile, hover) : { x: hover.x, y: hover.y, w: 1, h: 1 };
      const check = A.canBuildRoom(view, tool.type, rect);
      this.diamond(g, rect.x, rect.y, rect.w, rect.h, check.ok ? 0x22c55e : 0xef4444, 0.35);
      const size = `${ROOM_BY_ID[tool.type].name} ${rect.w}×${rect.h} · €${A.roomCost(tool.type, rect).toLocaleString('en-US')}`;
      hint = check.ok ? size : this.press?.mode === 'room' ? `${size} — ${check.error}` : `Drag to draw a ${ROOM_BY_ID[tool.type].name}`;
    } else if (tool.kind === 'floor' && hover) {
      this.diamond(g, hover.x, hover.y, 1, 1, tool.remove ? 0xef4444 : 0x38bdf8, 0.45);
      hint = tool.remove ? 'Drag to remove raised floor' : `Drag to lay raised floor · €${RAISED_FLOOR_COST} per tile`;
    } else if (tool.kind === 'idle' && inside && !this.press?.moved) {
      const o = this.pickObject(x, y);
      if (o) {
        const t = this.things.get(o.id)!;
        this.hoverName
          .setText(plain(objectDef(o.defId).name))
          .setPosition(t.image.x - t.image.displayOriginX + t.image.width / 2, t.image.y - t.image.displayOriginY + 6)
          .setVisible(true);
      } else if (hover && inPlot(hover.x, hover.y)) this.diamond(g, hover.x, hover.y, 1, 1, 0xffffff, 0, 0.55);
    }
    this.game.canvas.style.cursor = tool.kind === 'idle' ? (this.press?.moved ? 'grabbing' : 'default') : 'crosshair';
    if (ui.get().hint !== hint) ui.set({ hint });
  }

  /** "+€" popping above racks that are earning. */
  private cashFloaters(dt: number) {
    this.floatTime -= dt;
    if (this.floatTime > 0 || !clock.get().speed) return;
    this.floatTime = 1.1;
    const s = getGame();
    if (!s) return;
    const earning = s.contracts.filter((c) => c.serving > 0 && c.alloc.length);
    const contract = earning[Math.floor(Math.random() * earning.length)];
    if (!contract) return;
    const alloc = contract.alloc[Math.floor(Math.random() * contract.alloc.length)]!;
    const t = this.things.get(alloc.objectId);
    if (!t) return;
    const amount = Math.max(1, Math.round((contract.monthly * contract.serving) / 720 / contract.alloc.length));
    const text = this.add
      .text(t.image.x - t.image.displayOriginX + t.image.width / 2, t.image.y - t.image.displayOriginY + 8, `+€${amount.toLocaleString('en-US')}`, {
        fontFamily: FONT, fontSize: '14px', color: '#bbf7d0', stroke: '#14532d', strokeThickness: 3,
      })
      .setOrigin(0.5, 1)
      .setScale(1 / this.cameras.main.zoom)
      .setDepth(96000);
    this.tweens.add({ targets: text, y: text.y - 22, alpha: 0, duration: 1100, onComplete: () => text.destroy() });
  }

  update(time: number, delta: number) {
    const view = getGame();
    if (!view) return;
    const dt = Math.min(0.05, delta / 1000);
    if (view !== this.world) this.enter(view);

    this.frameTime += dt;
    if (this.frameTime > 0.22) {
      this.frameTime = 0;
      this.frame++;
      this.dirty = true;
    }
    if (this.dirty) {
      this.dirty = false;
      this.sync(view);
    }

    this.makeRoomForPanel(dt);
    this.movePlayer(dt);
    const me = this.player!;
    me.draw(this.rotation, dt);
    this.updateNpcs(view, dt);
    this.scaleText();

    if (this.follow && me.moving) {
      const cam = this.cameras.main;
      const p = toView(this.rotation, me.x, me.y);
      const s = viewToScreen(p.x, p.y);
      cam.scrollX += (s.x - cam.width / 2 - this.shift / cam.zoom - cam.scrollX) * Math.min(1, dt * 5);
      cam.scrollY += (s.y - 20 - cam.height / 2 - cam.scrollY) * Math.min(1, dt * 5);
    }

    this.overlays(view, time);
    this.cashFloaters(dt);
  }
}
