import {
  BUILD_ZONE,
  COLS,
  type Facing,
  FLAG_HOME,
  type MatchEvent,
  NEUTRAL_ROW,
  type Point,
  ROWS,
  type Snapshot,
  TILE_SIZE as T,
  TICK_MS,
  tileKey,
  type UnitState,
} from '@flagwarriors/shared';
import Phaser from 'phaser';
import { settings } from '../../settings';
import { type GameController, type GameState, MAX_HP } from '../controller';
import { type SoundKey, WARRIOR_ROWS } from './assets';

const FEET = 12; // Sprites stand slightly below the tile centre.
const FLIP: Record<Facing, Facing> = { n: 's', s: 'n', e: 'w', w: 'e' };

interface UnitView {
  sprite: Phaser.GameObjects.Sprite;
  texture: 'warrior-red' | 'warrior-blue';
  mine: boolean;
  attacking: boolean;
  dead: boolean;
}

const px = (p: Point) => ({ x: p.x * T + T / 2, y: p.y * T + T / 2 });
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export class BattleScene extends Phaser.Scene {
  private controller!: GameController;
  private overlay!: Phaser.GameObjects.Graphics;
  private cursor!: Phaser.GameObjects.Graphics;
  private ring!: Phaser.GameObjects.Graphics;
  private bars!: Phaser.GameObjects.Graphics;
  private previews: Phaser.GameObjects.GameObject[] = [];
  private readonly units = new Map<string, UnitView>();
  private readonly flags = new Map<number, Phaser.GameObjects.Sprite>();
  private previous: Snapshot | null = null;
  private current: Snapshot | null = null;
  private receivedAt = 0;
  private painting = false;
  private lastSetup: GameState['setup'] | null = null;
  private ambiance: Phaser.Sound.BaseSound | null = null;
  private readonly offs: (() => void)[] = [];

  constructor() {
    super('battle');
  }

  create() {
    this.controller = this.registry.get('controller') as GameController;
    const c = this.controller;

    this.add.image(0, 0, 'background').setOrigin(0).setDepth(-2);
    this.overlay = this.add.graphics().setDepth(-1);
    this.cursor = this.add.graphics().setDepth(1);
    this.ring = this.add.graphics().setDepth(2);
    this.bars = this.add.graphics().setDepth(10_000);

    this.flags.set(0, this.add.sprite(0, 0, 'flags').setScale(2).setOrigin(0.15, 1).play('flag-red'));
    this.flags.set(1, this.add.sprite(0, 0, 'flags').setScale(2).setOrigin(0.15, 1).play('flag-blue'));
    this.placeFlagsAtHome();

    this.offs.push(
      c.on('change', (state) => this.onState(state)),
      c.on('battle:start', () => this.startBattle()),
      c.on('snapshot', (snapshot) => this.onSnapshot(snapshot)),
      c.on('rejected', (p) => this.flashTile(p, 0xe76e55)),
      c.on('moved', (p) => this.flashTile(p, 0xf7d51d)),
      settings.subscribe(() => this.syncAmbiance()),
    );
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const off of this.offs.splice(0)) off();
      this.ambiance?.stop();
    });

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => this.onPointerDown(pointer));
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => this.onPointerMove(pointer));
    this.input.on('pointerup', () => {
      this.painting = false;
    });
    this.input.on('gameout', () => this.cursor.clear());

    if (c.battle) this.startBattle();
    else this.onState(c.state);
    this.play('start');
  }

  // --- State --------------------------------------------------------------

  private onState(state: GameState) {
    if (state.phase === 'setup' && state.setup !== this.lastSetup) {
      this.lastSetup = state.setup;
      this.drawSetup(state);
    }
    if (state.phase === 'setup') this.drawOverlay(!state.submitted);
    if (state.phase === 'over') this.syncAmbiance();
  }

  private drawOverlay(editable: boolean) {
    const g = this.overlay.clear();
    if (!editable) return;
    // Darken the enemy half and the neutral line, light up the build zone.
    g.fillStyle(0x000000, 0.35).fillRect(0, 0, COLS * T, (NEUTRAL_ROW + 1) * T);
    g.lineStyle(1, 0xffffff, 0.18);
    for (let y = BUILD_ZONE.minRow; y <= BUILD_ZONE.maxRow + 1; y++) g.lineBetween(0, y * T, COLS * T, y * T);
    for (let x = 0; x <= COLS; x++) g.lineBetween(x * T, BUILD_ZONE.minRow * T, x * T, (BUILD_ZONE.maxRow + 1) * T);
    g.lineStyle(2, 0xffffff, 0.6).strokeRect(
      0,
      BUILD_ZONE.minRow * T,
      COLS * T,
      (BUILD_ZONE.maxRow - BUILD_ZONE.minRow + 1) * T,
    );
    g.fillStyle(0xf7d51d, 0.25).fillRect(FLAG_HOME.x * T, FLAG_HOME.y * T, T, T);
  }

  private drawSetup(state: GameState) {
    for (const item of this.previews.splice(0)) item.destroy();
    const walls = new Set(state.setup.walls.map(tileKey));
    for (const p of state.setup.walls) this.previews.push(this.structure('wall', p, walls));
    for (const p of state.setup.towers) this.previews.push(this.structure('tower', p));
    for (const p of state.setup.warriors) {
      const { x, y } = px(p);
      this.previews.push(
        this.add
          .sprite(x, y + FEET, 'warrior-red', WARRIOR_ROWS.walk.n * 5)
          .setScale(2)
          .setOrigin(0.5, 0.8)
          .setDepth(y + FEET),
      );
    }
  }

  private structure(kind: 'wall' | 'tower', p: Point, walls: Set<string> = new Set()): Phaser.GameObjects.GameObject {
    // 48x80 pseudo-3D blocks: the front face sits on the tile, the roof overlaps the tile above.
    const bottom = (p.y + 1) * T;
    // Ties broken left to right so each block hides its left neighbour's shadow.
    const depth = bottom + p.x / 100;
    if (kind === 'wall' && walls.has(tileKey({ x: p.x, y: p.y + 1 }))) {
      const segment = this.wallSegment(p, depth);
      if (walls.has(tileKey({ x: p.x, y: p.y - 1 }))) return segment;
      // Northern end of the rampart: keep the battlements of the original block.
      const cap = this.add
        .image(p.x * T, bottom, 'wall')
        .setOrigin(0, 0.8)
        .setCrop(0, 0, T, 28)
        .setDepth(depth + 0.001);
      return this.add.container(0, 0, [segment, cap]).setDepth(depth);
    }
    return this.add
      .image(p.x * T, bottom, kind)
      .setOrigin(0, 0.8)
      .setDepth(depth);
  }

  /**
   * A wall with another wall right below it: its front face would show as a dark
   * stripe between the two blocks. Draw only the walkway on top, so a north-south
   * wall reads as one continuous rampart, like the east-west ones.
   */
  private wallSegment(p: Point, depth: number) {
    const x = p.x * T;
    const top = p.y * T - T; // same top as the full sprite
    return this.add
      .graphics()
      .setDepth(depth)
      .fillStyle(0x719b23, 1)
      .fillRect(x + T, top + 24, 12, T + 8)
      .fillStyle(0xc0c0c0, 1)
      .fillRect(x, top, T, T * 2)
      .fillStyle(0x808080, 1)
      .fillRect(x, top, 4, T * 2)
      .fillRect(x + T - 4, top, 4, T * 2);
  }

  private placeFlagsAtHome() {
    const side = this.controller.state.side ?? 0;
    for (const owner of [0, 1] as const) {
      const home = owner === side ? FLAG_HOME : { x: COLS - 1 - FLAG_HOME.x, y: ROWS - 1 - FLAG_HOME.y };
      const { x, y } = px(home);
      this.flags
        .get(owner === side ? 0 : 1)
        ?.setPosition(x, y + FEET)
        .setDepth(y + FEET);
    }
  }

  // --- Battle -------------------------------------------------------------

  private startBattle() {
    const c = this.controller;
    const battle = c.battle;
    if (!battle) return;
    for (const item of this.previews.splice(0)) item.destroy();
    this.overlay.clear();
    this.cursor.clear();
    const local = battle.structures.map((s) => ({ kind: s.kind, p: c.local({ x: s.x, y: s.y }) }));
    const walls = new Set(local.filter((s) => s.kind === 'wall').map((s) => tileKey(s.p)));
    for (const s of local) this.structure(s.kind, s.p, walls);
    for (const unit of battle.snapshot.units) {
      const mine = c.isMine(unit.id);
      const texture = mine ? 'warrior-red' : 'warrior-blue';
      const sprite = this.add.sprite(0, 0, texture).setScale(2).setOrigin(0.5, 0.8);
      this.units.set(unit.id, { sprite, texture, mine, attacking: false, dead: false });
    }
    this.current = battle.snapshot;
    this.previous = battle.snapshot;
    this.receivedAt = this.time.now;
    this.syncAmbiance();
  }

  private onSnapshot(snapshot: Snapshot) {
    this.previous = this.current ?? snapshot;
    this.current = snapshot;
    this.receivedAt = this.time.now;
    for (const event of snapshot.events) this.onEvent(event);
  }

  private onEvent(event: MatchEvent) {
    switch (event.type) {
      case 'strike': {
        const attacker = this.units.get(event.attackerId);
        const target = this.units.get(event.targetId);
        if (!attacker || !target) return;
        const dx = target.sprite.x - attacker.sprite.x;
        const dy = target.sprite.y - attacker.sprite.y;
        const facing: Facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'e' : 'w') : dy > 0 ? 's' : 'n';
        attacker.attacking = true;
        attacker.sprite.play(`${attacker.texture}-attack-${facing}`);
        attacker.sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
          attacker.attacking = false;
        });
        this.play(Phaser.Math.RND.pick<SoundKey>(['sword1', 'sword2', 'pare']), 0.6);
        return;
      }
      case 'arrow': {
        const tower = this.controller.battle?.structures.find((s) => s.id === event.towerId);
        const target = this.units.get(event.targetId);
        if (!tower || !target) return;
        const from = px(this.controller.local(tower));
        const start = { x: from.x, y: from.y - 40 };
        const end = { x: target.sprite.x, y: target.sprite.y - 24 };
        const arrow = this.add
          .image(start.x, start.y, 'arrow')
          .setDepth(9_000)
          .setRotation(Phaser.Math.Angle.BetweenPoints(start, end) + Math.PI / 2);
        this.tweens.add({
          targets: arrow,
          x: end.x,
          y: end.y,
          duration: event.duration * 1000,
          onComplete: () => arrow.destroy(),
        });
        this.play('canon', 0.4);
        return;
      }
      case 'hit': {
        const target = this.units.get(event.targetId);
        if (!target) return;
        if (event.source === 'arrow') {
          this.add
            .sprite(target.sprite.x, target.sprite.y - 24, 'explosion')
            .setScale(0.5)
            .setAlpha(0.85)
            .setDepth(9_001)
            .play('explosion')
            .once(Phaser.Animations.Events.ANIMATION_COMPLETE, function (this: Phaser.GameObjects.Sprite) {
              this.destroy();
            });
          this.play('explosion', 0.5);
        }
        target.sprite.setTint(0xff4444);
        this.time.delayedCall(120, () => target.sprite.clearTint());
        return;
      }
      case 'death': {
        const unit = this.units.get(event.unitId);
        if (!unit) return;
        unit.dead = true;
        unit.sprite.setVisible(false);
        this.add
          .sprite(unit.sprite.x, unit.sprite.y, 'skeleton', 40)
          .setScale(2)
          .setOrigin(0.5, 0.8)
          .setDepth(unit.sprite.y - 1)
          .play('skeleton-death');
        return;
      }
      case 'flag':
        if (event.action === 'taken') this.cameras.main.shake(150, 0.004);
        return;
    }
  }

  override update() {
    const c = this.controller;
    const current = this.current;
    this.ring.clear();
    this.bars.clear();
    if (!current) return;
    const t = Phaser.Math.Clamp((this.time.now - this.receivedAt) / TICK_MS, 0, 1);
    const flip = c.state.side === 1;

    for (const unit of current.units) {
      const view = this.units.get(unit.id);
      if (!view || view.dead) continue;
      const before = this.previous?.units.find((u) => u.id === unit.id) ?? unit;
      const p = px(c.local({ x: lerp(before.x, unit.x, t), y: lerp(before.y, unit.y, t) }));
      const y = p.y + FEET;
      view.sprite.setPosition(p.x, y).setDepth(y);
      this.animate(view, unit, flip ? FLIP[unit.facing] : unit.facing);
      this.drawBar(p.x, y - 52, unit.hp / MAX_HP, view.mine);
      if (unit.id === c.state.selected) {
        this.ring.lineStyle(2, 0xf7d51d, 1).strokeEllipse(p.x, y - 2, 34, 14);
      }
    }

    for (const flag of current.flags) {
      const sprite = this.flags.get(flag.side === c.state.side ? 0 : 1);
      if (!sprite) continue;
      const carrier = flag.carrier ? this.units.get(flag.carrier) : undefined;
      if (carrier && !carrier.dead) {
        sprite.setPosition(carrier.sprite.x + 12, carrier.sprite.y - 30).setDepth(carrier.sprite.depth + 1);
      } else {
        const p = px(c.local(flag));
        sprite.setPosition(p.x, p.y + FEET).setDepth(p.y + FEET);
      }
    }
  }

  private animate(view: UnitView, unit: UnitState, facing: Facing) {
    if (view.attacking) return;
    if (unit.action === 'walk') {
      view.sprite.play(`${view.texture}-walk-${facing}`, true);
    } else {
      view.sprite.stop();
      view.sprite.setFrame(WARRIOR_ROWS.walk[facing] * 5);
    }
  }

  private drawBar(x: number, y: number, ratio: number, mine: boolean) {
    const w = 24;
    const g = this.bars;
    g.fillStyle(0x212529, 1).fillRect(x - w / 2 - 1, y - 1, w + 2, 5);
    g.fillStyle(mine ? 0x92cc41 : 0x209cee, 1).fillRect(x - w / 2, y, Math.ceil(w * ratio), 3);
  }

  // --- Input --------------------------------------------------------------

  private tileAt(pointer: Phaser.Input.Pointer): Point {
    return {
      x: Phaser.Math.Clamp(Math.floor(pointer.worldX / T), 0, COLS - 1),
      y: Phaser.Math.Clamp(Math.floor(pointer.worldY / T), 0, ROWS - 1),
    };
  }

  private onPointerDown(pointer: Phaser.Input.Pointer) {
    const c = this.controller;
    const tile = this.tileAt(pointer);
    if (c.canEditSetup()) {
      this.painting = c.state.tool === 'wall';
      c.place(tile);
      return;
    }
    if (c.state.phase !== 'battle') return;
    const picked = this.unitAt(pointer.worldX, pointer.worldY);
    if (picked) c.select(picked);
    else if (c.state.selected) c.moveSelectedTo(tile);
  }

  private unitAt(x: number, y: number): string | null {
    let best: string | null = null;
    let bestDistance = 26;
    for (const [id, view] of this.units) {
      if (!view.mine || view.dead) continue;
      // Hit box centred on the body, not the feet.
      const d = Phaser.Math.Distance.Between(x, y, view.sprite.x, view.sprite.y - 18);
      if (d < bestDistance) {
        best = id;
        bestDistance = d;
      }
    }
    return best;
  }

  private onPointerMove(pointer: Phaser.Input.Pointer) {
    const c = this.controller;
    if (!c.canEditSetup()) return;
    const tile = this.tileAt(pointer);
    if (this.painting && pointer.isDown && c.check(tile, 'wall') === null) c.place(tile, 'wall');
    const ok = c.check(tile) === null;
    this.cursor
      .clear()
      .lineStyle(2, ok ? 0x92cc41 : 0xe76e55, 1)
      .strokeRect(tile.x * T + 1, tile.y * T + 1, T - 2, T - 2);
  }

  private flashTile(p: Point, color: number) {
    const rect = this.add
      .rectangle(p.x * T + T / 2, p.y * T + T / 2, T - 4, T - 4)
      .setStrokeStyle(3, color)
      .setDepth(9_500);
    this.tweens.add({ targets: rect, alpha: 0, scale: 1.4, duration: 450, onComplete: () => rect.destroy() });
  }

  // --- Sound --------------------------------------------------------------

  private play(key: SoundKey, volume = 1) {
    if (settings.get().sound) this.sound.play(key, { volume });
  }

  private syncAmbiance() {
    const wanted = settings.get().sound && this.controller.state.phase === 'battle';
    if (wanted && !this.ambiance) {
      this.ambiance = this.sound.add('ambiance', { loop: true, volume: 0.25 });
      this.ambiance.play();
    } else if (!wanted && this.ambiance) {
      this.ambiance.stop();
      this.ambiance.destroy();
      this.ambiance = null;
    }
  }
}
