import { clamp, damp, jumpArc, lerp } from '../core/math';
import { LANES } from './types';

export const JUMP_TIME = 0.66;
export const JUMP_HEIGHT = 1.55; // หน่วยโลก
export const SLIDE_TIME = 0.5;
export const DASH_TIME = 0.85;
/** พุ่งพลังพุงกินความอ้วนเท่าไร */
export const DASH_FAT_COST = 6;
/** ต้องอ้วนขั้นต่ำเท่านี้จึงพุ่งได้ */
export const DASH_FAT_MIN = 6;
export const FAT_MAX = 60;

/** จำนวนปล้องของหางตามความอ้วน */
export function segmentCount(fat: number): number {
  return Math.round(lerp(5, 22, fatNorm(fat)));
}

/** ความอ้วน 0..1 */
export function fatNorm(fat: number): number {
  return clamp(fat / FAT_MAX, 0, 1);
}

/** รัศมีลำตัว (หน่วยโลก) — โตตามความอ้วน */
export function girth(fat: number): number {
  return lerp(0.25, 0.38, fatNorm(fat));
}

/** ครึ่งความกว้างของ hitbox — ยิ่งอ้วนยิ่งชนง่าย นี่คือความเสี่ยงที่แลกกับคะแนน */
export function hitHalfWidth(fat: number): number {
  return lerp(0.15, 0.31, fatNorm(fat));
}

/** ตัวคูณคะแนนจากความอ้วน 1.0 → 2.5 */
export function fatMultiplier(fat: number): number {
  return 1 + fatNorm(fat) * 1.5;
}

export interface TrailPoint {
  x: number;
  y: number;
  z: number;
}

export class Snake {
  /** เลนเป้าหมาย 0..LANES-1 */
  lane = 1;
  /** ตำแหน่งแนวนอนจริง (หน่วยเลน) วิ่งตาม lane แบบนุ่มๆ */
  x = 1;
  /** ความสูงจากพื้น (หน่วยโลก) */
  y = 0;
  fat = 0;
  fatPeak = 0;

  airT = -1;
  slideT = -1;
  dashT = -1;
  /** อมตะชั่วคราวหลังโดนโล่/หลังพุ่ง */
  invulnT = 0;

  /** เอียงตัวตามการเปลี่ยนเลน (-1..1) */
  bank = 0;
  /** ยืด/ยุบตัวเวลาเด้ง */
  squash = 0;
  /** เวลาสะสม ใช้ขยับลำตัวเป็นคลื่น */
  wiggleT = 0;
  blinkT = 2.4;
  blinking = false;

  readonly trail: TrailPoint[] = [];

  reset(): void {
    this.lane = 1;
    this.x = 1;
    this.y = 0;
    this.fat = 0;
    this.fatPeak = 0;
    this.airT = -1;
    this.slideT = -1;
    this.dashT = -1;
    this.invulnT = 0;
    this.bank = 0;
    this.squash = 0;
    this.wiggleT = 0;
    this.blinkT = 2.4;
    this.blinking = false;
    this.trail.length = 0;
  }

  get isAirborne(): boolean {
    return this.airT >= 0;
  }

  get isSliding(): boolean {
    return this.slideT >= 0;
  }

  get isDashing(): boolean {
    return this.dashT >= 0;
  }

  get isInvulnerable(): boolean {
    return this.invulnT > 0 || this.isDashing;
  }

  /** ย้ายเลน คืน true ถ้าย้ายได้จริง */
  moveLane(delta: number): boolean {
    const next = clamp(this.lane + delta, 0, LANES - 1);
    if (next === this.lane) return false;
    this.lane = next;
    return true;
  }

  jump(): boolean {
    if (this.isAirborne || this.isDashing) return false;
    this.slideT = -1;
    this.airT = 0;
    this.squash = -0.35;
    return true;
  }

  slide(): boolean {
    if (this.isDashing) return false;
    // ปัดลงกลางอากาศ = ทิ้งตัวลงเร็ว แล้วสไลด์ต่อ
    this.airT = -1;
    this.y = 0;
    this.slideT = 0;
    this.squash = 0.4;
    return true;
  }

  canDash(): boolean {
    return !this.isDashing && this.fat >= DASH_FAT_MIN;
  }

  dash(): boolean {
    if (!this.canDash()) return false;
    this.dashT = 0;
    this.airT = -1;
    this.slideT = -1;
    this.y = 0;
    this.fat = Math.max(0, this.fat - DASH_FAT_COST);
    this.squash = -0.5;
    return true;
  }

  feed(amount: number): void {
    this.fat = Math.min(FAT_MAX, this.fat + amount);
    if (this.fat > this.fatPeak) this.fatPeak = this.fat;
    this.squash = -0.28;
  }

  update(dt: number, speed: number, distance: number): void {
    this.wiggleT += dt * (2.2 + speed * 0.16);

    // เลื่อนเข้าหาเลนเป้าหมาย — อ้วนมากยิ่งเลื่อนช้า (เฉื่อย)
    const agility = lerp(0.055, 0.1, fatNorm(this.fat));
    this.x = damp(this.x, this.lane, agility, dt);
    this.bank = damp(this.bank, clamp((this.lane - this.x) * 2.4, -1, 1), 0.06, dt);

    if (this.airT >= 0) {
      this.airT += dt;
      const t = this.airT / JUMP_TIME;
      if (t >= 1) {
        this.airT = -1;
        this.y = 0;
        this.squash = 0.42; // เด้งตอนลงพื้น
      } else {
        this.y = jumpArc(t) * JUMP_HEIGHT;
      }
    } else {
      this.y = damp(this.y, 0, 0.04, dt);
    }

    if (this.slideT >= 0) {
      this.slideT += dt;
      if (this.slideT >= SLIDE_TIME) {
        this.slideT = -1;
        this.squash = -0.2;
      }
    }

    if (this.dashT >= 0) {
      this.dashT += dt;
      if (this.dashT >= DASH_TIME) {
        this.dashT = -1;
        this.invulnT = Math.max(this.invulnT, 0.35);
      }
    }

    if (this.invulnT > 0) this.invulnT = Math.max(0, this.invulnT - dt);

    this.squash = damp(this.squash, 0, 0.075, dt);

    // กระพริบตาเป็นจังหวะ ให้ดูมีชีวิต
    this.blinkT -= dt;
    if (this.blinkT <= 0) {
      this.blinking = !this.blinking;
      this.blinkT = this.blinking ? 0.11 : 1.6 + Math.random() * 2.4;
    }

    this.recordTrail(distance);
  }

  /** เก็บรอยทางเดินของหัว เพื่อให้ลำตัววิ่งตามหลัง */
  private recordTrail(distance: number): void {
    const head = this.trail[0];
    if (!head || distance - head.z > 0.08) {
      this.trail.unshift({ x: this.x, y: this.y, z: distance });
      const maxLen = segmentCount(FAT_MAX) * 6 + 20;
      if (this.trail.length > maxLen) this.trail.length = maxLen;
    } else {
      head.x = this.x;
      head.y = this.y;
      head.z = distance;
    }
  }

  /** หาตำแหน่งลำตัวที่อยู่หลังหัวไป `back` หน่วยโลก */
  sampleTrail(distance: number, back: number, out: TrailPoint): TrailPoint {
    const targetZ = distance - back;
    const trail = this.trail;
    if (trail.length === 0) {
      out.x = this.x;
      out.y = this.y;
      out.z = targetZ;
      return out;
    }
    for (let i = 0; i < trail.length - 1; i++) {
      const a = trail[i];
      const b = trail[i + 1];
      if (targetZ <= a.z && targetZ >= b.z) {
        const span = a.z - b.z;
        const t = span > 1e-6 ? (targetZ - b.z) / span : 0;
        out.x = lerp(b.x, a.x, t);
        out.y = lerp(b.y, a.y, t);
        out.z = targetZ;
        return out;
      }
    }
    const last = trail[trail.length - 1];
    out.x = last.x;
    out.y = last.y;
    out.z = targetZ;
    return out;
  }
}
