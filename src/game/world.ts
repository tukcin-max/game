import { Rng } from '../core/rng';
import { clamp, damp, lerp } from '../core/math';
import { Snake, fatMultiplier, fatNorm } from './snake';
import { Spawner, difficultyAt, speedAt } from './spawner';
import { PowerState } from './powerups';
import {
  dashSmashes,
  hitsObstacle,
  reachesFood,
  reachesPower,
} from './collision';
import type { Food, FoodKind, Obstacle, Phase, PowerKind, PowerPickup } from './types';
import { FOOD_VALUE, VIEW_AHEAD } from './types';

const COMBO_WINDOW = 2.8; // วินาที — เกินนี้คอมโบหลุด
const DYING_TIME = 1.15;
const DOUBLE_SWIPE_WINDOW = 340; // ms — ปัดลงสองครั้ง = พุ่งพลังพุง
const MILESTONE = 250; // ทุกๆ กี่เมตรถึงจะประกาศ

export interface WorldEvents {
  onEat?(kind: FoodKind, comboStep: number, points: number, lane: number, y: number): void;
  onJump?(): void;
  onSlide?(): void;
  onDash?(): void;
  onDashFail?(): void;
  onSmash?(o: Obstacle): void;
  onPower?(kind: PowerKind): void;
  onShieldBreak?(): void;
  onComboLost?(): void;
  onCrash?(): void;
  onMilestone?(meters: number): void;
}

/** เก็บของที่ตายแล้วไว้ใช้ซ้ำ เลี่ยงการ allocate ในลูปเกม */
class Pool<T extends { active: boolean }> {
  readonly items: T[] = [];
  constructor(private readonly make: () => T) {}

  spawn(): T {
    for (const item of this.items) {
      if (!item.active) {
        item.active = true;
        return item;
      }
    }
    const fresh = this.make();
    fresh.active = true;
    this.items.push(fresh);
    return fresh;
  }

  clear(): void {
    for (const item of this.items) item.active = false;
  }
}

export class World {
  phase: Phase = 'menu';
  readonly snake = new Snake();
  readonly power = new PowerState();

  distance = 0;
  score = 0;
  combo = 0;
  comboBest = 0;
  private comboT = 0;
  speed = 0;
  /** สั่นจอ 0..1 */
  shake = 0;
  /** ฟิล์มขาววาบตอนกินคอมโบสูง */
  flash = 0;
  dyingT = 0;
  private milestone = 0;
  private lastDownSwipe = -1e9;
  private generatedTo = 0;

  private readonly rng: Rng;
  private readonly spawner: Spawner;
  readonly obstacles: Pool<Obstacle>;
  readonly foods: Pool<Food>;
  readonly powers: Pool<PowerPickup>;

  constructor(
    private readonly events: WorldEvents = {},
    seed = 12345,
  ) {
    this.rng = new Rng(seed);
    this.spawner = new Spawner(this.rng);
    this.obstacles = new Pool<Obstacle>(() => ({
      active: false,
      kind: 'low',
      lane: 1,
      z: 0,
      tilt: 0,
      smashed: false,
      smashT: 0,
    }));
    this.foods = new Pool<Food>(() => ({
      active: false,
      kind: 'apple',
      height: 'ground',
      lane: 1,
      z: 0,
      offsetX: 0,
      eaten: false,
      bob: 0,
    }));
    this.powers = new Pool<PowerPickup>(() => ({
      active: false,
      kind: 'magnet',
      lane: 1,
      z: 0,
      taken: false,
      bob: 0,
    }));
  }

  get difficulty(): number {
    return difficultyAt(this.distance);
  }

  get meters(): number {
    return Math.floor(this.distance);
  }

  get comboMultiplier(): number {
    return 1 + Math.floor(this.combo / 4) * 0.5;
  }

  get comboFill(): number {
    return this.comboT > 0 ? this.comboT / COMBO_WINDOW : 0;
  }

  start(): void {
    this.snake.reset();
    this.power.reset();
    this.obstacles.clear();
    this.foods.clear();
    this.powers.clear();
    this.spawner.reset();
    this.distance = 0;
    this.score = 0;
    this.combo = 0;
    this.comboBest = 0;
    this.comboT = 0;
    this.shake = 0;
    this.flash = 0;
    this.dyingT = 0;
    this.milestone = 0;
    this.lastDownSwipe = -1e9;
    this.generatedTo = 6; // เว้นช่วงหายใจตอนเริ่ม
    this.speed = speedAt(0);
    this.phase = 'playing';
    this.ensureContent();
  }

  toMenu(): void {
    this.phase = 'menu';
  }

  /** รับท่าที่ผู้เล่นปัด */
  handleSwipe(dir: 'left' | 'right' | 'up' | 'down', time: number): void {
    if (this.phase !== 'playing') return;
    const s = this.snake;
    switch (dir) {
      case 'left':
        s.moveLane(-1);
        break;
      case 'right':
        s.moveLane(1);
        break;
      case 'up':
        if (s.jump()) this.events.onJump?.();
        break;
      case 'down': {
        const isDouble = time - this.lastDownSwipe < DOUBLE_SWIPE_WINDOW;
        this.lastDownSwipe = time;
        if (isDouble) {
          if (s.dash()) {
            this.lastDownSwipe = -1e9;
            this.shake = Math.min(1, this.shake + 0.5);
            this.events.onDash?.();
            return;
          }
          this.events.onDashFail?.();
        }
        if (s.slide()) this.events.onSlide?.();
        break;
      }
    }
  }

  update(dt: number): void {
    if (this.phase === 'dying') {
      this.dyingT += dt;
      this.shake = damp(this.shake, 0, 0.07, dt);
      this.snake.update(dt, 0, this.distance);
      if (this.dyingT >= DYING_TIME) this.phase = 'over';
      return;
    }
    if (this.phase !== 'playing') return;

    const targetSpeed = speedAt(this.distance) * this.power.speedScale;
    this.speed = damp(this.speed, targetSpeed, 0.25, dt);
    this.distance += this.speed * dt;

    this.power.update(dt);
    this.snake.update(dt, this.speed, this.distance);

    // คะแนนจากระยะทาง — วิ่งเร็วได้แต้มไวขึ้น
    this.score += this.speed * dt * 0.6 * this.power.scoreScale;

    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0 && this.combo > 0) {
        this.combo = 0;
        this.events.onComboLost?.();
      }
    }

    this.shake = damp(this.shake, 0, 0.07, dt);
    this.flash = damp(this.flash, 0, 0.05, dt);

    this.ensureContent();
    this.magnetPull(dt);
    this.collide();
    this.recycle();

    const nextMilestone = (this.milestone + 1) * MILESTONE;
    if (this.meters >= nextMilestone) {
      this.milestone++;
      this.events.onMilestone?.(nextMilestone);
    }
  }

  /** สร้างเนื้อหาข้างหน้าให้พอมองเห็นเสมอ */
  private ensureContent(): void {
    const horizon = this.distance + VIEW_AHEAD + 8;
    if (this.generatedTo >= horizon) return;

    const result = this.spawner.generate(this.generatedTo, horizon);
    this.generatedTo = result.nextZ;

    for (const row of result.rows) {
      for (const spec of row.obstacles) {
        const o = this.obstacles.spawn();
        o.kind = spec.kind;
        o.lane = spec.lane;
        o.z = row.z;
        o.tilt = this.rng.range(-0.13, 0.13);
        o.smashed = false;
        o.smashT = 0;
      }
    }
    for (const f of result.foods) {
      const food = this.foods.spawn();
      food.kind = f.kind;
      food.height = f.height;
      food.lane = f.lane;
      food.z = f.z;
      food.offsetX = 0;
      food.eaten = false;
      food.bob = this.rng.range(0, Math.PI * 2);
    }
    for (const p of result.powers) {
      const pick = this.powers.spawn();
      pick.kind = p.kind;
      pick.lane = p.lane;
      pick.z = p.z;
      pick.taken = false;
      pick.bob = this.rng.range(0, Math.PI * 2);
    }
  }

  /** แม่เหล็กดูดของกินเข้าหาเลนผู้เล่น */
  private magnetPull(dt: number): void {
    if (!this.power.magnetActive) {
      for (const f of this.foods.items) {
        if (f.active && f.offsetX !== 0) f.offsetX = damp(f.offsetX, 0, 0.1, dt);
      }
      return;
    }
    for (const f of this.foods.items) {
      if (!f.active || f.eaten) continue;
      const ahead = f.z - this.distance;
      if (ahead < 0 || ahead > 7) continue;
      const target = this.snake.x - f.lane;
      f.offsetX = damp(f.offsetX, target, 0.12, dt);
    }
  }

  private collide(): void {
    const s = this.snake;
    const z = this.distance;

    // พุ่งพลังพุง: ทำลายทุกอย่างที่ขวางหน้า
    if (s.isDashing) {
      for (const o of this.obstacles.items) {
        if (dashSmashes(s, o, z)) {
          o.smashed = true;
          o.smashT = 0;
          this.score += 25 * this.power.scoreScale;
          this.shake = Math.min(1, this.shake + 0.24);
          this.events.onSmash?.(o);
        }
      }
    }

    for (const f of this.foods.items) {
      if (!f.active || f.eaten) continue;
      if (!reachesFood(s, f, z, this.power.magnetActive)) continue;
      f.eaten = true;
      this.eat(f);
    }

    for (const p of this.powers.items) {
      if (!p.active || p.taken) continue;
      if (!reachesPower(s, p, z, this.power.magnetActive)) continue;
      p.taken = true;
      this.power.grant(p.kind);
      this.flash = Math.min(1, this.flash + 0.5);
      this.events.onPower?.(p.kind);
    }

    if (s.isInvulnerable) return;

    for (const o of this.obstacles.items) {
      if (!hitsObstacle(s, o, z)) continue;
      if (this.power.consumeShield()) {
        o.smashed = true;
        o.smashT = 0;
        s.invulnT = 0.9;
        this.shake = Math.min(1, this.shake + 0.45);
        this.events.onShieldBreak?.();
        return;
      }
      this.crash();
      return;
    }
  }

  private eat(f: Food): void {
    const value = FOOD_VALUE[f.kind];
    const comboStep = this.combo;
    this.combo++;
    if (this.combo > this.comboBest) this.comboBest = this.combo;
    this.comboT = COMBO_WINDOW;

    // ของลอยกลางอากาศคุ้มกว่า เพราะต้องกระโดดเก็บ
    const airBonus = f.height === 'air' ? 1.5 : 1;
    const points =
      value * 10 * airBonus * this.comboMultiplier * fatMultiplier(this.snake.fat) * this.power.scoreScale;
    this.score += points;
    this.snake.feed(value * 1.6);
    if (this.combo > 0 && this.combo % 8 === 0) this.flash = Math.min(1, this.flash + 0.42);
    this.events.onEat?.(f.kind, comboStep, points, f.lane + f.offsetX, f.height === 'air' ? 1.25 : 0.3);
  }

  private crash(): void {
    this.phase = 'dying';
    this.dyingT = 0;
    this.combo = 0;
    this.comboT = 0;
    this.shake = 1;
    this.events.onCrash?.();
  }

  /** ปิดของที่เลยตัวไปแล้ว เพื่อนำกลับมาใช้ซ้ำ */
  private recycle(): void {
    const behind = this.distance - 4;
    for (const o of this.obstacles.items) {
      if (!o.active) continue;
      if (o.smashed) o.smashT += 1 / 60;
      if (o.z < behind) o.active = false;
    }
    for (const f of this.foods.items) {
      if (f.active && f.z < behind) f.active = false;
    }
    for (const p of this.powers.items) {
      if (p.active && p.z < behind) p.active = false;
    }
  }

  /** ค่าที่ HUD ใช้แสดงมิเตอร์ความอ้วน 0..1 */
  get fatFill(): number {
    return fatNorm(this.snake.fat);
  }

  /** เอาไว้ปรับสีพื้นหลังตามความยาก */
  get biomeMix(): number {
    return clamp(lerp(0, 1, this.difficulty), 0, 1);
  }
}
