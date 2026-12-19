import { buildArt, COLS, drawPickup, drawTank, HEIGHT, makeMap, pixelText, ROWS, TILE, vectors, WIDTH } from './art';
import type { Direction, TankColor, Tile } from './art';
import type { ArcadeSound } from './sound';
import { POSITION_SAMPLE_SECONDS, TelemetryLog } from './telemetry';
import type { SupplyCardId } from './telemetry';

export type { SupplyCardId };

export type FireLevel = 1 | 2 | 3 | 4;
export type PickupKind = 'core' | 'medkit';
export type WaveSlotRole = 'hunter' | 'assault';
export type WavePreviewItem = { color: TankColor; role: WaveSlotRole };
export type ClearBreakdown = { base: number; durability: number; lives: number; total: number };

export type GameMode = 'ready' | 'supply' | 'playing' | 'paused' | 'gameover' | 'cleared';
export type GameView = {
  mode: GameMode;
  score: number;
  lives: number;
  maxLives: number;
  stage: number;
  remaining: number;
  total: number;
  baseAlive: boolean;
  fireLevel: FireLevel;
  maxFireLevel: number;
  baseDurability: number;
  baseMaxDurability: number;
  baseAlert: boolean;
  nextWave: WavePreviewItem[];
  clearBreakdown: ClearBreakdown | null;
  supplyOffer: SupplyCardId[] | null;
  supplyTaken: SupplyCardId[];
};

export const initialView: GameView = {
  mode: 'ready', score: 0, lives: 3, maxLives: 5, stage: 1, remaining: 20, total: 20, baseAlive: true,
  fireLevel: 1, maxFireLevel: 4, baseDurability: 3, baseMaxDurability: 3, baseAlert: false,
  nextWave: [], clearBreakdown: null, supplyOffer: null, supplyTaken: [],
};

export const FIRE_TABLE: Record<FireLevel, { interval: number; maxBullets: number; speed: number; breakSteel: boolean }> = {
  1: { interval: 0.28, maxBullets: 3, speed: 170, breakSteel: false }, // L238 / L235 / L332
  2: { interval: 0.22, maxBullets: 3, speed: 170, breakSteel: false }, // 【待原型验证】
  3: { interval: 0.22, maxBullets: 4, speed: 185, breakSteel: false }, // 【待原型验证】
  4: { interval: 0.22, maxBullets: 4, speed: 185, breakSteel: true },  // 【待原型验证】
};

export const PICKUP_RADIUS = 8; // 【待原型验证】
export const STEEL_HP_PER_TILE = 2; // 【待原型验证】

export const BASE_MAX_DURABILITY = 3; // 【待原型验证】
export const BASE_CENTER = { x: 13 * TILE, y: 14 * TILE };
export const BASE_ALERT_RADIUS = 2 * TILE; // 【待原型验证】
export const BASE_HIT_FLASH = 0.4; // 【待原型验证】
export const BASE_ALARM_INTERVAL = 1.2; // 【待原型验证】
export const BASE_WALL_CELLS: ReadonlyArray<readonly [number, number]> = [
  [11, 12], [12, 12], [13, 12], [14, 12],
  [11, 13], [11, 14], [14, 13], [14, 14],
];

export const SCORE_RED = 100; // L374
export const SCORE_SILVER = 200; // 【待原型验证】
export const COMBO_WINDOW = 2.5; // 【待原型验证】
export const COMBO_STEP = 50; // 【待原型验证】
export const COMBO_CAP = 150; // 【待原型验证】

export const CLEAR_BASE_BONUS = 300; // 【待原型验证】
export const CLEAR_PER_DURABILITY = 200; // 【待原型验证】
export const CLEAR_PER_LIFE = 300; // 【待原型验证】

export const WAVE_SIZE = 4; // 【待原型验证】
export const HUNTER_CHASE_RATIO = 0.7; // 【待原型验证】

export const MAX_LIVES = 5; // 【待原型验证】

export const SUPPLY_POOL: readonly SupplyCardId[] = ['armor', 'boost', 'repair'];
export const SUPPLY_OFFER_SIZE = 2;
export const ARMOR_MAX_LAYERS = 1;
export const BOOST_MAX_LAYERS = 1;
export const BOOST_MOVE_MULT = 1.15; // 51 → 约 58.65 像素/秒（L221）
export const BLOCK_LABEL_LIFE = 0.7; // 【待原型验证】
export const SUPPLY_CARD_LABELS: Record<SupplyCardId, { name: string; detail: string }> = {
  armor: { name: '附加装甲', detail: '每条命首次受击免伤，过关与复活重置' },
  boost: { name: '履带增压', detail: '移动速度 +15%，上限 1 层' },
  repair: { name: '工兵抢修', detail: '复原基地外墙，基地耐久 +1（最高 3）' },
};
const SUPPLY_MAX_LAYERS: Record<SupplyCardId, number> = {
  armor: ARMOR_MAX_LAYERS,
  boost: BOOST_MAX_LAYERS,
  repair: Number.POSITIVE_INFINITY,
};

export const MEDKIT_WAVE = 2; // 【待原型验证】
export const MEDKIT_TRIGGER_INDEX = (MEDKIT_WAVE - 1) * WAVE_SIZE + 1; // 5
export const MEDKIT_CANDIDATES: ReadonlyArray<readonly [number, number]> = [
  [8, 7], [15, 7], [19, 7],
];

export type Pickup = { kind: PickupKind; x: number; y: number };
export type EnemyPlanItem = { index: number; color: TankColor; role: WaveSlotRole; dropCore: boolean };

export function supplyCardMaxed(card: SupplyCardId, taken: readonly SupplyCardId[]): boolean {
  return taken.filter(c => c === card).length >= SUPPLY_MAX_LAYERS[card];
}

export function rollSupplyOffer(rand: () => number = Math.random): SupplyCardId[] {
  const pool = [...SUPPLY_POOL];
  for (let i = pool.length - 1; i > 0; i--) {
    const raw = rand();
    const normalized = Number.isFinite(raw) ? raw : 0;
    const j = Math.max(0, Math.min(i, Math.floor(normalized * (i + 1))));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, SUPPLY_OFFER_SIZE);
}

const isSilverSlot = (index: number, stage: number) => index === 2 || (stage >= 3 && index > 4 && index % 5 === 0);

export function enemyPlanFor(index: number, total: number, stage: number): EnemyPlanItem {
  const start = Math.floor((index - 1) / WAVE_SIZE) * WAVE_SIZE + 1;
  const end = Math.min(start + WAVE_SIZE - 1, total);
  let assault = end;
  for (let i = start; i <= end; i++) {
    if (isSilverSlot(i, stage)) { assault = i; break; }
  }
  const silver = isSilverSlot(index, stage);
  return { index, color: silver ? 'silver' : 'red', role: index === assault ? 'assault' : 'hunter', dropCore: silver };
}

export function buildNextWave(spawned: number, total: number, stage: number): WavePreviewItem[] {
  if (spawned >= total) return [];
  const next = spawned + 1;
  const start = Math.floor((next - 1) / WAVE_SIZE) * WAVE_SIZE + 1;
  const end = Math.min(start + WAVE_SIZE - 1, total);
  const wave: WavePreviewItem[] = [];
  for (let i = next; i <= end; i++) {
    const item = enemyPlanFor(i, total, stage);
    wave.push({ color: item.color, role: item.role });
  }
  return wave;
}

type Tank = {
  x: number; y: number; dir: Direction; color: TankColor;
  cooldown: number; tread: number; recoil: number; hp: number;
  target: { x: number; y: number } | null; wait: number; shield: number;
  dropCore: boolean; role: WaveSlotRole;
};
type Bullet = { x: number; y: number; dir: Direction; player: boolean; dead: boolean; speed: number };
type Particle = { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string };
type Burst = { x: number; y: number; life: number; size: number };
type ScoreLabel = { x: number; y: number; life: number; value: string };

const directions: Direction[] = ['up', 'right', 'down', 'left'];
const opposite: Record<Direction, Direction> = { up: 'down', down: 'up', left: 'right', right: 'left' };
const spawnTank = (x: number, y: number, dir: Direction, color: TankColor, role: WaveSlotRole = 'hunter'): Tank => ({
  x, y, dir, color, cooldown: 1.8 + Math.random() * 2.2, tread: 0, recoil: 0,
  hp: color === 'silver' ? 2 : 1, target: null, wait: .3, shield: 0,
  dropCore: color === 'silver', role,
});

export class BattleGame {
  view: GameView = { ...initialView, nextWave: [], supplyTaken: [] };
  private ctx: CanvasRenderingContext2D;
  private sound: ArcadeSound;
  private notify: (v: GameView) => void;
  private telemetry: TelemetryLog;
  private map: Tile[][] = [];
  private masks: number[][] = [];
  private steelHp: number[][] = [];
  private art!: ReturnType<typeof buildArt>;
  private player!: Tank;
  private enemies: Tank[] = [];
  private bullets: Bullet[] = [];
  private pickups: Pickup[] = [];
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
  private armorBlockUsed = false;
  private comboChain = 0;
  private comboTimer = 0;
  private deathsThisStage = 0;
  private medkitDropped = false;
  private baseFlash = 0;
  private alarmClock = 0;
  private telemetryClock = 0;
  private runActive = false;

  constructor(canvas: HTMLCanvasElement, sound: ArcadeSound, notify: (v: GameView) => void, telemetry?: TelemetryLog) {
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.ctx.imageSmoothingEnabled = false;
    this.sound = sound;
    this.notify = notify;
    this.telemetry = telemetry ?? new TelemetryLog();
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.setupStage();
    this.emit();
    this.draw();
    this.frameId = requestAnimationFrame(this.frame);
  }

  private emit() { this.notify({ ...this.view }); }

  private setupStage() {
    this.map = makeMap(this.view.stage);
    this.masks = this.map.map(row => row.map(tile => tile === 'b' ? 15 : 0));
    this.steelHp = this.map.map(row => row.map(tile => tile === 's' ? STEEL_HP_PER_TILE : 0));
    this.view.baseAlive = true;
    this.view.baseAlert = false;
    this.art = buildArt(this.map, this.masks, true, undefined, this.steelHp);
    this.player = spawnTank(10 * TILE, 13.5 * TILE, 'up', 'gold');
    this.player.cooldown = 0;
    this.enemies = [];
    const layout = [[3.5, 1.5], [12.5, 1.5], [22.5, 2.5], [18.5, 7.5]];
    layout.forEach(([x, y], i) => {
      const item = enemyPlanFor(i + 1, this.view.total, this.view.stage);
      const tank = spawnTank((this.view.stage % 2 === 0 ? COLS - x : x) * TILE, y * TILE, i === 3 ? 'left' : 'down', item.color, item.role);
      tank.dropCore = item.dropCore;
      this.enemies.push(tank);
    });
    this.spawned = this.enemies.length;
    this.spawnClock = 2;
    this.bullets = [];
    this.pickups = [];
    this.particles = [];
    this.bursts = [];
    this.labels = [];
    this.shake = 0;
    this.armorBlockUsed = false;
    this.comboChain = 0;
    this.comboTimer = 0;
    this.deathsThisStage = 0;
    this.medkitDropped = false;
    this.baseFlash = 0;
    this.alarmClock = 0;
    this.view.nextWave = buildNextWave(this.spawned, this.view.total, this.view.stage);
    this.clearInput();
  }

  private beginSupply() {
    if (!this.runActive) {
      this.telemetry.startRun();
      this.runActive = true;
      this.telemetry.record('run_start', this.view.stage);
    }
    const offer = rollSupplyOffer();
    this.view.supplyOffer = offer;
    this.view.mode = 'supply';
    this.clearInput();
    this.sound.play('select');
    this.telemetry.record('stage_pick', this.view.stage, { offer });
    this.emit();
  }

  chooseSupply(card: SupplyCardId): boolean {
    if (this.view.mode !== 'supply' || !this.view.supplyOffer || !this.view.supplyOffer.includes(card)) return false;
    const maxed = supplyCardMaxed(card, this.view.supplyTaken);
    this.applySupplyCard(card);
    this.view.supplyTaken = [...this.view.supplyTaken, card];
    const layers = this.cardLayers(card);
    this.view.supplyOffer = null;
    this.view.mode = 'playing';
    this.player.shield = 2;
    this.sound.play('start');
    this.telemetry.record('card_take', this.view.stage, { card, layers, maxed });
    this.telemetry.record('stage_start', this.view.stage, {
      total: this.view.total, lives: this.view.lives, baseDurability: this.view.baseDurability, fireLevel: this.view.fireLevel,
    });
    this.emit();
    return true;
  }

  private hasCard(card: SupplyCardId): boolean { return this.view.supplyTaken.includes(card); }

  private cardLayers(card: SupplyCardId): number { return this.view.supplyTaken.filter(c => c === card).length; }

  private applySupplyCard(card: SupplyCardId) {
    if (card === 'armor' || card === 'boost') return; // 效果由 hasCard 判定，满层不叠加
    this.restoreBaseWall();
    this.view.baseDurability = Math.min(this.view.baseMaxDurability, this.view.baseDurability + 1);
  }

  private restoreBaseWall() {
    for (const [col, row] of BASE_WALL_CELLS) {
      this.map[row][col] = 'b';
      this.masks[row][col] = 15;
    }
    this.art = buildArt(this.map, this.masks, this.view.baseAlive, this.art, this.steelHp);
  }

  start() {
    if (this.view.mode === 'paused') { this.resume(); return; }
    if (this.view.mode === 'cleared') { this.nextStage(); return; }
    if (this.view.mode === 'gameover') { this.restart(); return; }
    if (this.view.mode !== 'ready') return;
    this.beginSupply();
  }

  restart() {
    if (this.runActive) {
      this.telemetry.record('run_end', this.view.stage, { reason: 'restart', score: this.view.score });
      this.runActive = false;
    }
    this.view = { ...initialView, nextWave: [], supplyTaken: [] };
    this.setupStage();
    this.start();
  }

  nextStage() {
    if (this.view.mode !== 'cleared') return;
    this.view.clearBreakdown = null;
    this.grantNoDamageLife();
    this.carryBaseDurability();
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
      if (this.view.mode !== 'paused' && this.view.mode !== 'supply') this.clock += dt;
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
    const speed = 51 * (this.hasCard('boost') ? BOOST_MOVE_MULT : 1);
    const nx = p.x + dx * dt * speed, ny = p.y + dy * dt * speed;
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
    const fire = FIRE_TABLE[this.view.fireLevel];
    if (player && this.bullets.filter(b => b.player && !b.dead).length >= fire.maxBullets) return;
    const [dx, dy] = vectors[tank.dir];
    const speed = player ? fire.speed : 86 + Math.min(24, this.view.stage * 3);
    this.bullets.push({ x: tank.x + dx * 11, y: tank.y + dy * 11, dir: tank.dir, player, dead: false, speed });
    tank.cooldown = player ? fire.interval : 1.5 + Math.random() * 2;
    tank.recoil = 2;
    this.sound.play(player ? 'fire' : 'enemyFire', player ? this.view.fireLevel : 1);
    this.bursts.push({ x: tank.x + dx * 14, y: tank.y + dy * 14, life: .085, size: 4 });
  }

  private routeHunterGoal(): { x: number; y: number } {
    for (let i = 0; i < 10; i++) {
      const col = Math.floor(Math.random() * COLS);
      const row = Math.floor(Math.random() * ROWS);
      const cx = col * TILE + TILE / 2, cy = row * TILE + TILE / 2;
      if (Math.hypot(cx - BASE_CENTER.x, cy - BASE_CENTER.y) <= 3 * TILE) continue;
      if (this.open(cx, cy, undefined, false)) return { x: cx, y: cy };
    }
    return { x: this.player.x, y: this.player.y };
  }

  private enemyTurn(enemy: Tank) {
    const cx = Math.floor(enemy.x / TILE) * TILE + 8;
    const cy = Math.floor(enemy.y / TILE) * TILE + 8;
    const goal = enemy.role === 'assault'
      ? { x: BASE_CENTER.x, y: BASE_CENTER.y }
      : Math.random() < HUNTER_CHASE_RATIO ? { x: this.player.x, y: this.player.y } : this.routeHunterGoal();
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

  private showBlockedFeedback(x: number, y: number) {
    this.labels.push({ x: x - 10, y: y - 10, value: 'BLOCK', life: BLOCK_LABEL_LIFE });
    this.bursts.push({ x, y, life: .085, size: 4 });
    this.sound.play('steel');
  }

  private addScore(points: number, x: number, y: number, text: string) {
    this.view.score += points;
    this.labels.push({ x: x - 8, y: y - 11, value: text, life: .9 });
    this.emit();
  }

  private gainFireLevel(x: number, y: number) {
    if (this.view.fireLevel >= 4) return;
    const from = this.view.fireLevel;
    const to = (from + 1) as FireLevel;
    this.view.fireLevel = to;
    this.labels.push({ x: x - 10, y: y - 10, value: `LV${to}`, life: .9 });
    this.sound.play('select');
    this.telemetry.record('fire_level', this.view.stage, { from, to, reason: 'gain' });
    this.emit();
  }

  private dropFireLevel() {
    if (this.view.fireLevel <= 1) return;
    const from = this.view.fireLevel;
    const to = (from - 1) as FireLevel;
    this.view.fireLevel = to;
    this.telemetry.record('fire_level', this.view.stage, { from, to, reason: 'death' });
  }

  private registerKill(dropCore: boolean, x: number, y: number) {
    const base = dropCore ? SCORE_SILVER : SCORE_RED;
    this.comboChain = this.comboTimer > 0 ? this.comboChain + 1 : 1;
    this.comboTimer = COMBO_WINDOW;
    const bonus = Math.min(COMBO_CAP, (this.comboChain - 1) * COMBO_STEP);
    const total = base + bonus;
    this.addScore(total, x, y, `+${total}`);
    if (bonus > 0) this.labels.push({ x: x + 2, y: y - 19, value: `x${this.comboChain}`, life: .9 });
    this.telemetry.record('kill', this.view.stage, {
      color: dropCore ? 'silver' : 'red', base, bonus, total, comboChain: this.comboChain,
    });
  }

  private tickCombo(dt: number) {
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) this.comboChain = 0;
    }
  }

  private settleStageClear() {
    if (this.view.mode !== 'playing' || this.view.clearBreakdown) return;
    const durabilityScore = this.view.baseDurability * CLEAR_PER_DURABILITY;
    const livesScore = this.view.lives * CLEAR_PER_LIFE;
    const total = CLEAR_BASE_BONUS + durabilityScore + livesScore;
    this.view.clearBreakdown = { base: CLEAR_BASE_BONUS, durability: durabilityScore, lives: livesScore, total };
    this.view.score += total;
    this.view.mode = 'cleared';
    this.clearInput();
    this.sound.play('clear');
    this.telemetry.record('stage_clear', this.view.stage, {
      durability: this.view.baseDurability, lives: this.view.lives, total,
      noDamage: this.deathsThisStage === 0, fireLevel: this.view.fireLevel,
    });
    this.emit();
  }

  private damageBase() {
    this.view.baseDurability = Math.max(0, this.view.baseDurability - 1);
    this.telemetry.record('base_hit', this.view.stage, { durabilityAfter: this.view.baseDurability });
    this.onBaseDamaged();
    if (this.view.baseDurability <= 0) {
      this.view.baseAlive = false;
      this.art = buildArt(this.map, this.masks, false, this.art, this.steelHp);
      this.explode(13 * TILE, 14 * TILE, 20);
      this.endGame();
      return;
    }
    this.emit();
  }

  private onBaseDamaged() {
    this.baseFlash = BASE_HIT_FLASH;
    this.alarmClock = 0;
  }

  private baseWallBroken(): boolean {
    for (const [col, row] of BASE_WALL_CELLS) {
      if (this.map[row]?.[col] !== 'b' || this.masks[row]?.[col] !== 15) return true;
    }
    return false;
  }

  private updateBaseAlert(dt: number) {
    const near = this.enemies.some(e => Math.hypot(e.x - BASE_CENTER.x, e.y - BASE_CENTER.y) <= BASE_ALERT_RADIUS);
    const next = near || this.baseWallBroken();
    if (next !== this.view.baseAlert) {
      this.view.baseAlert = next;
      if (next) this.alarmClock = 0;
      this.emit();
    }
    if (next) {
      if (this.alarmClock <= 0) {
        this.sound.play('alarm');
        this.alarmClock = BASE_ALARM_INTERVAL;
      }
      this.alarmClock = Math.max(0, this.alarmClock - dt);
    } else {
      this.alarmClock = 0;
    }
  }

  private carryBaseDurability() {
    this.view.baseDurability = Math.min(this.view.baseMaxDurability, this.view.baseDurability + 1);
  }

  private grantNoDamageLife() {
    if (this.deathsThisStage === 0 && this.view.lives < this.view.maxLives) {
      const from = this.view.lives;
      this.view.lives += 1;
      this.telemetry.record('life_change', this.view.stage, { from, to: this.view.lives, reason: 'no_damage_clear' });
    }
  }

  private snapPickup(x: number, y: number): { x: number; y: number } {
    const startCol = Math.floor(x / TILE), startRow = Math.floor(y / TILE);
    const seen = new Set<string>();
    const queue: [number, number][] = [[startCol, startRow]];
    let head = 0;
    const steps: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    while (head < queue.length) {
      const [col, row] = queue[head++];
      if (col < 0 || row < 0 || col >= COLS || row >= ROWS) continue;
      const key = `${col},${row}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const cx = col * TILE + TILE / 2, cy = row * TILE + TILE / 2;
      if (this.open(cx, cy, undefined, false)) return { x: cx, y: cy };
      for (const [dc, dr] of steps) queue.push([col + dc, row + dr]);
    }
    return { x: startCol * TILE + TILE / 2, y: startRow * TILE + TILE / 2 };
  }

  private spawnPickup(kind: PickupKind, x: number, y: number) {
    const spot = this.snapPickup(x, y);
    this.pickups.push({ kind, x: spot.x, y: spot.y });
  }

  private dropMedkit() {
    const [col, row] = MEDKIT_CANDIDATES[Math.floor(Math.random() * MEDKIT_CANDIDATES.length)];
    this.spawnPickup('medkit', col * TILE + TILE / 2, row * TILE + TILE / 2);
  }

  private collectPickups() {
    const p = this.player;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      if (Math.abs(p.x - pk.x) < PICKUP_RADIUS && Math.abs(p.y - pk.y) < PICKUP_RADIUS) {
        this.pickups.splice(i, 1);
        this.applyPickup(pk.kind, pk.x, pk.y);
      }
    }
  }

  private applyPickup(kind: PickupKind, x: number, y: number) {
    if (kind === 'core') {
      if (this.view.fireLevel < 4) {
        this.gainFireLevel(x, y);
        this.telemetry.record('pickup', this.view.stage, { kind, outcome: 'level_up' });
      } else {
        this.addScore(100, x, y, '+100');
        this.telemetry.record('pickup', this.view.stage, { kind, outcome: 'score' });
      }
      return;
    }
    if (this.view.lives < this.view.maxLives) {
      const from = this.view.lives;
      this.view.lives += 1;
      this.sound.play('select');
      this.telemetry.record('life_change', this.view.stage, { from, to: this.view.lives, reason: 'medkit' });
      this.telemetry.record('pickup', this.view.stage, { kind, outcome: 'life_up' });
      this.emit();
    } else {
      this.addScore(100, x, y, '+100');
      this.telemetry.record('pickup', this.view.stage, { kind, outcome: 'score' });
    }
  }

  private pickRespawnSpot(): { x: number; y: number } {
    const spots: [number, number][] = [[10, 13.5], [15.5, 13.5], [10.5, 14.5], [15.5, 14.5]];
    for (const [gx, gy] of spots) {
      if (this.open(gx * TILE, gy * TILE, this.player)) return { x: gx * TILE, y: gy * TILE };
    }
    const seen = new Set<string>();
    const queue: [number, number][] = [[10, 13]];
    let head = 0;
    const steps: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    while (head < queue.length) {
      const [col, row] = queue[head++];
      if (col < 0 || row < 0 || col >= COLS || row >= ROWS) continue;
      const key = `${col},${row}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const cx = col * TILE + TILE / 2, cy = row * TILE + TILE / 2;
      if (this.open(cx, cy, this.player)) return { x: cx, y: cy };
      for (const [dc, dr] of steps) queue.push([col + dc, row + dr]);
    }
    return { x: spots[0][0] * TILE, y: spots[0][1] * TILE };
  }

  private onPlayerLifeLost() {
    const before = this.view.lives;
    this.view.lives -= 1;
    this.deathsThisStage += 1;
    this.telemetry.record('life_change', this.view.stage, { from: before, to: this.view.lives, reason: 'damage' });
    this.dropFireLevel();
    if (this.view.lives <= 0) { this.endGame(); return; }
    const spot = this.pickRespawnSpot();
    this.player = spawnTank(spot.x, spot.y, 'up', 'gold');
    this.player.shield = 3;
    this.player.cooldown = .15;
    this.armorBlockUsed = false;
    this.emit();
  }

  private hitPlayer() {
    if (this.player.shield > 0) return;
    if (this.hasCard('armor') && !this.armorBlockUsed) {
      this.armorBlockUsed = true;
      this.showBlockedFeedback(this.player.x, this.player.y);
      return;
    }
    this.explode(this.player.x, this.player.y);
    this.onPlayerLifeLost();
  }

  private endGame() {
    if (this.runActive) {
      const reason = this.view.baseDurability <= 0 ? 'base' : 'lives';
      this.telemetry.record('run_end', this.view.stage, { reason, score: this.view.score });
      this.runActive = false;
    }
    this.view.mode = 'gameover';
    this.clearInput();
    this.sound.play('lose');
    this.emit();
  }

  private updateBullet(b: Bullet, dt: number) {
    const [dx, dy] = vectors[b.dir];
    b.x += dx * b.speed * dt; b.y += dy * b.speed * dt;
    const cx = Math.floor(b.x / TILE), cy = Math.floor(b.y / TILE);
    if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) { b.dead = true; return; }
    const tile = this.map[cy][cx];
    if (tile === 's') {
      if (b.player && FIRE_TABLE[this.view.fireLevel].breakSteel) {
        b.dead = true;
        const hp = Math.max(0, (this.steelHp[cy][cx] ?? STEEL_HP_PER_TILE) - 1);
        this.steelHp[cy][cx] = hp;
        if (hp <= 0) {
          this.map[cy][cx] = '.';
          this.debris(b.x, b.y, 10, ['#e6e4b6', '#c1bd8f', '#8f988a', '#eeeece'], 32);
          this.art = buildArt(this.map, this.masks, this.view.baseAlive, this.art, this.steelHp);
          this.sound.play('boom');
        } else {
          this.debris(b.x, b.y, 6, ['#e6e4b6', '#c1bd8f', '#eeeece'], 23);
          this.art = buildArt(this.map, this.masks, this.view.baseAlive, this.art, this.steelHp);
          this.sound.play('steel');
        }
        return;
      }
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
        this.art = buildArt(this.map, this.masks, this.view.baseAlive, this.art, this.steelHp);
        this.debris(b.x, b.y, 8, ['#d08a5e', '#975a40', '#bf7552'], 28);
        b.dead = true;
        if (b.player) this.sound.play('brick');
        return;
      }
    }
    if (tile === 'h') {
      b.dead = true;
      if (!b.player) this.damageBase();
      return;
    }
    if (b.player) {
      const hit = this.enemies.find(e => Math.abs(e.x - b.x) < 8 && Math.abs(e.y - b.y) < 8);
      if (hit) {
        b.dead = true;
        if (hit.shield > 0) { this.showBlockedFeedback(b.x, b.y); return; }
        hit.hp--;
        if (hit.hp > 0) { this.sound.play('steel'); hit.color = 'red'; return; }
        this.explode(hit.x, hit.y);
        this.enemies = this.enemies.filter(e => e !== hit);
        this.view.remaining--;
        this.spawnClock = 1.6;
        if (hit.dropCore) this.spawnPickup('core', hit.x, hit.y);
        this.registerKill(hit.dropCore, hit.x, hit.y);
        if (this.view.remaining === 0) this.settleStageClear();
      }
    } else if (Math.abs(this.player.x - b.x) < 7 && Math.abs(this.player.y - b.y) < 7) {
      b.dead = true;
      this.hitPlayer();
    }
  }

  private update(dt: number) {
    this.tickCombo(dt);
    this.player.cooldown -= dt;
    this.player.recoil = Math.max(0, this.player.recoil - dt * 24);
    this.player.shield = Math.max(0, this.player.shield - dt);
    this.movePlayer(dt);
    this.collectPickups();
    if (this.view.mode !== 'playing') return;
    if (this.firing) this.shoot(this.player, true);
    this.telemetryClock += dt;
    if (this.telemetryClock >= POSITION_SAMPLE_SECONDS) {
      this.telemetryClock -= POSITION_SAMPLE_SECONDS;
      this.telemetry.record('pos_sample', this.view.stage, {
        x: Math.floor(this.player.x / TILE), y: Math.floor(this.player.y / TILE),
      });
    }
    this.enemies.forEach(e => this.moveEnemy(e, dt));
    for (const b of this.bullets) {
      if (b.dead || this.view.mode !== 'playing') continue;
      this.updateBullet(b, dt);
      if (b.dead) continue;
      const clash = this.bullets.find(o => !o.dead && o.player !== b.player && Math.abs(o.x - b.x) < 3 && Math.abs(o.y - b.y) < 3);
      if (clash) { b.dead = clash.dead = true; this.debris(b.x, b.y, 5, ['#ebd7a1', '#c58e5c'], 15); }
    }
    this.bullets = this.bullets.filter(b => !b.dead);
    if (this.view.mode !== 'playing') { this.updateEffects(dt); return; }
    this.spawnClock -= dt;
    if (this.spawned < this.view.total && this.enemies.length < 4 && this.spawnClock <= 0) {
      const slots = [3.5, 12.5, 22.5, 7.5, 18.5].sort(() => Math.random() - .5);
      const x = slots.find(s => this.open(s * TILE, 8));
      if (x !== undefined) {
        const index = this.spawned + 1;
        const item = enemyPlanFor(index, this.view.total, this.view.stage);
        const e = spawnTank(x * TILE, 8, 'down', item.color, item.role);
        e.dropCore = item.dropCore;
        e.shield = .8;
        this.enemies.push(e);
        this.spawned++;
        if (index === MEDKIT_TRIGGER_INDEX && !this.medkitDropped) {
          this.medkitDropped = true;
          this.dropMedkit();
        }
        this.view.nextWave = buildNextWave(this.spawned, this.view.total, this.view.stage);
        this.emit();
      }
      this.spawnClock = 1.5;
    }
    this.updateBaseAlert(dt);
    this.updateEffects(dt);
  }

  private updateEffects(dt: number) {
    this.shake = Math.max(0, this.shake - dt);
    this.baseFlash = Math.max(0, this.baseFlash - dt);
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
    this.pickups.forEach(p => drawPickup(ctx, p.kind, p.x, p.y, this.clock));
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
    if (this.baseFlash > 0) {
      const alpha = Math.max(0, Math.min(.5, (this.baseFlash / BASE_HIT_FLASH) * .45));
      ctx.fillStyle = `rgba(214, 88, 62, ${alpha})`;
      const edge = 7;
      ctx.fillRect(0, 0, WIDTH, edge);
      ctx.fillRect(0, HEIGHT - edge, WIDTH, edge);
      ctx.fillRect(0, 0, edge, HEIGHT);
      ctx.fillRect(WIDTH - edge, 0, edge, HEIGHT);
    }
    ctx.restore();
  }
}
