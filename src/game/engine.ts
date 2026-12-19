import { buildArt, COLS, drawTank, HEIGHT, makeMap, pixelText, ROWS, TILE, vectors, WIDTH } from './art';
import type { Direction, TankColor, Tile } from './art';
import type { ArcadeSound } from './sound';

export type GameMode = 'ready' | 'playing' | 'paused' | 'gameover' | 'cleared';
export type GameView = {
  mode: GameMode;
  score: number;
  lives: number;
  stage: number;
  remaining: number;
  total: number;
  baseAlive: boolean;
};

export const initialView: GameView = {
  mode: 'ready', score: 0, lives: 3, stage: 1, remaining: 20, total: 20, baseAlive: true,
};

type Tank = {
  x: number; y: number; dir: Direction; color: TankColor;
  cooldown: number; tread: number; recoil: number; hp: number;
  target: { x: number; y: number } | null; wait: number; shield: number;
};
type Bullet = { x: number; y: number; dir: Direction; player: boolean; dead: boolean };
type Particle = { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string };
type Burst = { x: number; y: number; life: number; size: number };
type ScoreLabel = { x: number; y: number; life: number; value: string };

const directions: Direction[] = ['up', 'right', 'down', 'left'];
const opposite: Record<Direction, Direction> = { up: 'down', down: 'up', left: 'right', right: 'left' };
const spawnTank = (x: number, y: number, dir: Direction, color: TankColor): Tank => ({
  x, y, dir, color, cooldown: 1.8 + Math.random() * 2.2, tread: 0, recoil: 0,
  hp: color === 'silver' ? 2 : 1, target: null, wait: .3, shield: 0,
});

export class BattleGame {
  view: GameView = { ...initialView };
  private ctx: CanvasRenderingContext2D;
  private sound: ArcadeSound;
  private notify: (v: GameView) => void;
  private map: Tile[][] = [];
  private masks: number[][] = [];
  private art!: ReturnType<typeof buildArt>;
  private player!: Tank;
  private enemies: Tank[] = [];
  private bullets: Bullet[] = [];
  private particles: Particle[] = [];
  private bursts: Burst[] = [];
  private labels: ScoreLabel[] = [];
  private keys: Direction[] = [];
  private firing = false;
  private spawned = 0;
  private spawnClock = 0;
  private shake = 0;
  private clock = 0;
  private lastFrame = 0;
  private lastAmbientFrame = -1;
  private lastDrawnMode: GameMode | null = null;
  private frameId = 0;
  private disposed = false;
  private reducedMotion: boolean;

  constructor(canvas: HTMLCanvasElement, sound: ArcadeSound, notify: (v: GameView) => void) {
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.ctx.imageSmoothingEnabled = false;
    this.sound = sound;
    this.notify = notify;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.setupStage();
    this.draw();
    this.frameId = requestAnimationFrame(this.frame);
  }

  private emit() { this.notify({ ...this.view }); }

  private setupStage() {
    this.map = makeMap(this.view.stage);
    this.masks = this.map.map(row => row.map(tile => tile === 'b' ? 15 : 0));
    this.view.baseAlive = true;
    this.art = buildArt(this.map, this.masks, true);
    this.player = spawnTank(10 * TILE, 13.5 * TILE, 'up', 'gold');
    this.player.cooldown = 0;
    this.enemies = [];
    const layout = [[3.5, 1.5], [12.5, 1.5], [22.5, 2.5], [18.5, 7.5]];
    layout.forEach(([x, y], i) => {
      this.enemies.push(spawnTank((this.view.stage % 2 === 0 ? COLS - x : x) * TILE, y * TILE, i === 3 ? 'left' : 'down', this.view.stage > 2 && i === 1 ? 'silver' : 'red'));
    });
    this.spawned = this.enemies.length;
    this.spawnClock = 2;
    this.bullets = [];
    this.particles = [];
    this.bursts = [];
    this.labels = [];
    this.shake = 0;
    this.clearInput();
  }

  start() {
    if (this.view.mode === 'paused') { this.resume(); return; }
    if (this.view.mode === 'cleared') { this.nextStage(); return; }
    if (this.view.mode === 'gameover') { this.restart(); return; }
    if (this.view.mode !== 'ready') return;
    this.view.mode = 'playing';
    this.player.shield = 2;
    this.sound.play('start');
    this.emit();
  }

  restart() {
    this.view = { ...initialView };
    this.setupStage();
    this.start();
  }

  nextStage() {
    if (this.view.mode !== 'cleared') return;
    this.view.stage++;
    this.view.total = Math.min(30, 18 + this.view.stage * 2);
    this.view.remaining = this.view.total;
    this.view.mode = 'ready';
    this.setupStage();
    this.start();
  }

  pause() {
    if (this.view.mode !== 'playing') return;
    this.view.mode = 'paused';
    this.clearInput();
    this.emit();
  }

  resume() {
    if (this.view.mode !== 'paused') return;
    this.view.mode = 'playing';
    this.sound.play('select');
    this.emit();
  }

  toggle() {
    if (this.view.mode === 'playing') this.pause();
    else this.start();
  }

  press(direction: Direction) {
    if (this.view.mode !== 'playing') return;
    this.keys = this.keys.filter(key => key !== direction);
    this.keys.push(direction);
  }

  release(direction: Direction) { this.keys = this.keys.filter(key => key !== direction); }

  fire(held: boolean) {
    this.firing = held && this.view.mode === 'playing';
    if (this.firing) this.shoot(this.player, true);
  }

  clearInput() { this.keys = []; this.firing = false; }

  destroy() { this.disposed = true; cancelAnimationFrame(this.frameId); this.clearInput(); }

  private frame = (now: number) => {
    if (this.disposed) return;
    const dt = this.lastFrame ? Math.min((now - this.lastFrame) / 1000, .05) : 1 / 60;
    this.lastFrame = now;
    if (!document.hidden) {
      if (this.view.mode !== 'paused') this.clock += dt;
      // Small simulation steps keep fast projectiles from tunnelling through walls.
      if (this.view.mode === 'playing') {
        const steps = Math.ceil(dt / (1 / 90));
        for (let i = 0; i < steps && this.view.mode === 'playing'; i++) this.update(dt / steps);
      } else if (this.view.mode === 'gameover' || this.view.mode === 'cleared') {
        this.updateEffects(dt);
      }
      const ambientFrame = this.reducedMotion ? 0 : Math.floor(this.clock * 1.7) % 4;
      if (this.view.mode === 'playing' || this.bursts.length || this.particles.length || this.labels.length || this.lastDrawnMode !== this.view.mode || this.lastAmbientFrame !== ambientFrame) this.draw();
      this.lastDrawnMode = this.view.mode;
      this.lastAmbientFrame = ambientFrame;
    }
    this.frameId = requestAnimationFrame(this.frame);
  };

  private solid(x: number, y: number) {
    if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT) return true;
    const col = Math.floor(x / TILE), row = Math.floor(y / TILE);
    const tile = this.map[row][col];
    if (tile === 'b') {
      const q = (x % TILE >= 8 ? 1 : 0) + (y % TILE >= 8 ? 2 : 0);
      return !!(this.masks[row][col] & (1 << q));
    }
    return tile === 's' || tile === 'h' || tile === 'w';
  }

  private open(x: number, y: number, tank?: Tank, checkTanks = true) {
    const r = 6;
    for (const dx of [-r, 0, r]) {
      for (const dy of [-r, r]) if (this.solid(x + dx, y + dy)) return false;
    }
    if (this.solid(x - r, y) || this.solid(x + r, y)) return false;
    if (checkTanks) {
      for (const other of [this.player, ...this.enemies]) {
        if (other && other !== tank && Math.abs(x - other.x) < 12 && Math.abs(y - other.y) < 12) return false;
      }
    }
    return true;
  }

  private movePlayer(dt: number) {
    const p = this.player;
    const dir = this.keys[this.keys.length - 1];
    if (!dir) return;
    const [dx, dy] = vectors[dir];
    if (p.dir !== dir) {
      const nx = dx ? p.x : Math.floor(p.x / TILE) * TILE + 8;
      const ny = dy ? p.y : Math.floor(p.y / TILE) * TILE + 8;
      if (Math.abs(nx - p.x) <= 4 && Math.abs(ny - p.y) <= 4 && this.open(nx, ny, p)) { p.x = nx; p.y = ny; }
    }
    p.dir = dir;
    const nx = p.x + dx * dt * 51, ny = p.y + dy * dt * 51;
    if (this.open(nx, ny, p)) {
      p.x = nx; p.y = ny; p.tread += dt * 11;
    } else {
      // A little corner assistance makes one-tile passages work with analog key timing.
      const cx = Math.floor(p.x / TILE) * TILE + 8;
      const cy = Math.floor(p.y / TILE) * TILE + 8;
      const ax = dx ? nx : cx, ay = dy ? ny : cy;
      if (Math.abs(ax - nx) < 4 && Math.abs(ay - ny) < 4 && this.open(ax, ay, p)) { p.x = ax; p.y = ay; }
    }
  }

  private shoot(tank: Tank, player: boolean) {
    if (tank.cooldown > 0) return;
    if (player && this.bullets.filter(b => b.player && !b.dead).length >= 3) return;
    const [dx, dy] = vectors[tank.dir];
    this.bullets.push({ x: tank.x + dx * 11, y: tank.y + dy * 11, dir: tank.dir, player, dead: false });
    tank.cooldown = player ? .28 : 1.5 + Math.random() * 2;
    tank.recoil = 2;
    this.sound.play(player ? 'fire' : 'enemyFire');
    this.bursts.push({ x: tank.x + dx * 14, y: tank.y + dy * 14, life: .085, size: 4 });
  }

  private enemyTurn(enemy: Tank) {
    const cx = Math.floor(enemy.x / TILE) * TILE + 8;
    const cy = Math.floor(enemy.y / TILE) * TILE + 8;
    const goal = Math.random() > .35 ? { x: 13 * TILE, y: 14 * TILE } : this.player;
    const options = directions.map(dir => {
      const [dx, dy] = vectors[dir];
      const x = cx + dx * TILE, y = cy + dy * TILE;
      const toward = ((goal.x - cx) * dx + (goal.y - cy) * dy) / WIDTH;
      const weight = Math.random() * 2 + toward * 1.8 + (dir === enemy.dir ? .35 : 0) - (dir === opposite[enemy.dir] ? .7 : 0);
      return { x, y, dir, weight };
    }).filter(o => this.open(o.x, o.y, enemy)).sort((a, b) => b.weight - a.weight);
    if (!options.length) {
      enemy.wait = .45;
      enemy.dir = directions[Math.floor(Math.random() * 4)];
      this.shoot(enemy, false);
      return;
    }
    enemy.dir = options[0].dir;
    enemy.target = { x: options[0].x, y: options[0].y };
  }

  private moveEnemy(e: Tank, dt: number) {
    e.cooldown -= dt;
    e.recoil = Math.max(0, e.recoil - dt * 22);
    e.shield = Math.max(0, e.shield - dt);
    e.wait -= dt;
    if (e.wait > 0) return;
    if (!e.target) this.enemyTurn(e);
    const target = e.target;
    if (target) {
      const distance = Math.hypot(target.x - e.x, target.y - e.y);
      const step = Math.min(distance, (16 + Math.min(9, this.view.stage * 1.25)) * dt);
      if (distance < .05) e.target = null;
      else {
        const nx = e.x + (target.x - e.x) / distance * step;
        const ny = e.y + (target.y - e.y) / distance * step;
        if (this.open(nx, ny, e)) {
          e.x = nx; e.y = ny; e.tread += dt * 7;
          if (distance <= step + .02) e.target = null;
        } else { e.target = null; e.wait = .25; }
      }
    }
    if (e.cooldown <= 0) {
      if (Math.abs(e.x - this.player.x) < 6) e.dir = this.player.y > e.y ? 'down' : 'up';
      else if (Math.abs(e.y - this.player.y) < 6) e.dir = this.player.x > e.x ? 'right' : 'left';
      this.shoot(e, false);
    }
  }

  private debris(x: number, y: number, count: number, colors: string[], speed: number) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const velocity = (.25 + Math.random()) * speed;
      const life = .12 + Math.random() * .42;
      this.particles.push({ x, y, vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity,
        life, max: life, size: Math.random() > .65 ? 2 : 1, color: colors[i % colors.length] });
    }
  }

  private explode(x: number, y: number, size = 12) {
    this.bursts.push({ x, y, life: .3, size });
    this.debris(x, y, 24, ['#ffd68e', '#d78343', '#b5623e', '#7a6f4d', '#33392d'], 45);
    this.shake = .18;
    this.sound.play('boom');
  }

  private hitPlayer() {
    if (this.player.shield > 0) return;
    this.explode(this.player.x, this.player.y);
    this.view.lives--;
    if (this.view.lives <= 0) { this.endGame(); return; }
    const spots = [[10, 13.5], [15.5, 13.5], [10.5, 14.5], [15.5, 14.5]];
    const spawn = spots.find(([x, y]) => this.open(x * TILE, y * TILE, this.player)) ?? spots[0];
    this.player = spawnTank(spawn[0] * TILE, spawn[1] * TILE, 'up', 'gold');
    this.player.shield = 3;
    this.player.cooldown = .15;
    this.emit();
  }

  private endGame() {
    this.view.mode = 'gameover';
    this.clearInput();
    this.sound.play('lose');
    this.emit();
  }

  private updateBullet(b: Bullet, dt: number) {
    const [dx, dy] = vectors[b.dir];
    const speed = b.player ? 170 : 86 + Math.min(24, this.view.stage * 3);
    b.x += dx * speed * dt; b.y += dy * speed * dt;
    const cx = Math.floor(b.x / TILE), cy = Math.floor(b.y / TILE);
    if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) { b.dead = true; return; }
    const tile = this.map[cy][cx];
    if (tile === 's') {
      b.dead = true;
      this.debris(b.x, b.y, 6, ['#e6e4b6', '#c1bd8f', '#eeeece'], 23);
      if (b.player) this.sound.play('steel');
      return;
    }
    if (tile === 'b') {
      const q = (b.x % TILE >= 8 ? 1 : 0) + (b.y % TILE >= 8 ? 2 : 0);
      if (this.masks[cy][cx] & (1 << q)) {
        this.masks[cy][cx] &= ~(1 << q);
        if (this.masks[cy][cx] === 0) this.map[cy][cx] = '.';
        this.art = buildArt(this.map, this.masks, this.view.baseAlive, this.art);
        this.debris(b.x, b.y, 8, ['#d08a5e', '#975a40', '#bf7552'], 28);
        b.dead = true;
        if (b.player) this.sound.play('brick');
        return;
      }
    }
    if (tile === 'h') {
      b.dead = true;
      if (!b.player) {
        this.view.baseAlive = false;
        this.art = buildArt(this.map, this.masks, false, this.art);
        this.explode(13 * TILE, 14 * TILE, 20);
        this.endGame();
      }
      return;
    }
    if (b.player) {
      const hit = this.enemies.find(e => Math.abs(e.x - b.x) < 8 && Math.abs(e.y - b.y) < 8);
      if (hit) {
        b.dead = true;
        if (hit.shield > 0) return;
        hit.hp--;
        if (hit.hp > 0) { this.sound.play('steel'); hit.color = 'red'; return; }
        this.explode(hit.x, hit.y);
        this.enemies = this.enemies.filter(e => e !== hit);
        this.view.score += 100;
        this.view.remaining--;
        this.labels.push({ x: hit.x - 8, y: hit.y - 11, value: '+100', life: .9 });
        this.spawnClock = 1.6;
        if (this.view.remaining === 0) {
          this.view.mode = 'cleared';
          this.clearInput();
          this.sound.play('clear');
        }
        this.emit();
      }
    } else if (Math.abs(this.player.x - b.x) < 7 && Math.abs(this.player.y - b.y) < 7) {
      b.dead = true;
      this.hitPlayer();
    }
  }

  private update(dt: number) {
    this.player.cooldown -= dt;
    this.player.recoil = Math.max(0, this.player.recoil - dt * 24);
    this.player.shield = Math.max(0, this.player.shield - dt);
    this.movePlayer(dt);
    if (this.firing) this.shoot(this.player, true);
    this.enemies.forEach(e => this.moveEnemy(e, dt));
    for (const b of this.bullets) {
      if (b.dead || this.view.mode !== 'playing') continue;
      this.updateBullet(b, dt);
      if (b.dead) continue;
      const clash = this.bullets.find(o => !o.dead && o.player !== b.player && Math.abs(o.x - b.x) < 3 && Math.abs(o.y - b.y) < 3);
      if (clash) { b.dead = clash.dead = true; this.debris(b.x, b.y, 5, ['#ebd7a1', '#c58e5c'], 15); }
    }
    this.bullets = this.bullets.filter(b => !b.dead);
    this.spawnClock -= dt;
    if (this.spawned < this.view.total && this.enemies.length < 4 && this.spawnClock <= 0) {
      const slots = [3.5, 12.5, 22.5, 7.5, 18.5].sort(() => Math.random() - .5);
      const x = slots.find(s => this.open(s * TILE, 8));
      if (x !== undefined) {
        const e = spawnTank(x * TILE, 8, 'down', this.view.stage >= 3 && this.spawned % 5 === 0 ? 'silver' : 'red');
        e.shield = .8;
        this.enemies.push(e);
        this.spawned++;
      }
      this.spawnClock = 1.5;
    }
    this.updateEffects(dt);
  }

  private updateEffects(dt: number) {
    this.shake = Math.max(0, this.shake - dt);
    this.particles.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 30 * dt; p.life -= dt; });
    this.particles = this.particles.filter(p => p.life > 0);
    this.bursts.forEach(b => { b.life -= dt; });
    this.bursts = this.bursts.filter(b => b.life > 0);
    this.labels.forEach(l => { l.y -= dt * 10; l.life -= dt; });
    this.labels = this.labels.filter(l => l.life > 0);
  }

  private renderTank(tank: Tank) {
    const ctx = this.ctx;
    drawTank(ctx, tank.x, tank.y, tank.dir, tank.color, tank.tread, tank.recoil);
    if (tank.shield > 0 && Math.floor(this.clock * 8) % 2 === 0) {
      ctx.fillStyle = '#cad9a1';
      for (const a of [-1, 1]) {
        for (const b of [-1, 1]) {
          const x = Math.round(tank.x + a * 10), y = Math.round(tank.y + b * 11);
          ctx.fillRect(x - (a === 1 ? 3 : 0), y, 4, 1);
          ctx.fillRect(x, y - (b === 1 ? 3 : 0), 1, 4);
        }
      }
    }
  }

  private draw() {
    const ctx = this.ctx;
    ctx.save();
    if (this.shake > 0 && !this.reducedMotion) ctx.translate(Math.round(Math.sin(this.clock * 91) * this.shake * 10), Math.round(Math.cos(this.clock * 99) * this.shake * 8));
    ctx.drawImage(this.art.terrain, 0, 0);
    ctx.drawImage(this.art.water[this.reducedMotion ? 0 : Math.floor(this.clock * 1.7) % 4], 0, 0);
    this.enemies.forEach(t => this.renderTank(t));
    if (this.view.lives > 0) this.renderTank(this.player);
    ctx.drawImage(this.art.trees, 0, 0);
    this.bullets.forEach(b => {
      const [dx, dy] = vectors[b.dir];
      ctx.fillStyle = b.player ? '#c19a50' : '#bd7350';
      ctx.fillRect(Math.round(b.x - dx * 3) - 1, Math.round(b.y - dy * 3) - 1, dx ? 4 : 2, dy ? 4 : 2);
      ctx.fillStyle = '#f6eac2';
      ctx.fillRect(Math.round(b.x) - 1, Math.round(b.y) - 1, 2, 3);
    });
    this.bursts.forEach(b => {
      const s = Math.max(1, Math.round(b.size * Math.min(1, b.life * 6)));
      const x = Math.round(b.x), y = Math.round(b.y);
      ctx.fillStyle = '#d78440';
      ctx.fillRect(x - s, y - Math.floor(s / 2), s * 2, s);
      ctx.fillRect(x - Math.floor(s / 2), y - s, s, s * 2);
      ctx.fillStyle = '#f1b75d';
      ctx.fillRect(x - Math.floor(s * .6), y - Math.floor(s * .6), Math.ceil(s * 1.2), Math.ceil(s * 1.2));
      ctx.fillStyle = '#fff0ba';
      ctx.fillRect(x - Math.floor(s / 3), y - Math.floor(s / 3), Math.ceil(s * .7), Math.ceil(s * .7));
    });
    this.particles.forEach(p => { ctx.fillStyle = p.color; ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size); });
    this.labels.forEach(l => pixelText(ctx, l.value, l.x, l.y, '#ffe6a5'));
    if (this.view.lives > 0) {
      const px = Math.round(this.player.x), py = Math.round(this.player.y);
      ctx.fillStyle = '#34382a';
      ctx.fillRect(px - 6, py - 28, 13, 9);
      pixelText(ctx, '1P', px - 3, py - 26, '#ffe2a0');
      ctx.fillStyle = '#e7c681';
      ctx.fillRect(px - 1, py - 18, 3, 1);
      ctx.fillRect(px, py - 17, 1, 1);
    }
    ctx.restore();
  }
}