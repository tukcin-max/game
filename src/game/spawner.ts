import { Rng } from '../core/rng';
import { clamp, lerp } from '../core/math';
import type { FoodHeight, FoodKind, ObstacleKind, PowerKind, RowSpec } from './types';
import { LANES } from './types';

/** ระดับความยาก 0..1 คิดจากระยะทางที่วิ่งมา */
export function difficultyAt(distance: number): number {
  return clamp(distance / 2600, 0, 1);
}

/** ความเร็วโลก (หน่วยโลก/วินาที) */
export function speedAt(distance: number): number {
  return lerp(7.2, 21, difficultyAt(distance));
}

/**
 * ระยะห่างระหว่างแถวสิ่งกีดขวาง
 * ผูกกับความเร็วเพื่อให้ "เวลาที่มีให้ตัดสินใจ" ไม่หายไปตอนเกมเร็วขึ้น
 */
export function rowGapAt(distance: number): number {
  const d = difficultyAt(distance);
  const reactionTime = lerp(0.62, 0.4, d); // วินาทีต่อแถว
  return Math.max(2.6, speedAt(distance) * reactionTime);
}

/** แถวนี้รอดได้ไหม — ต้องมีอย่างน้อย 1 เลนที่ไม่ใช่กำแพงทึบ */
export function rowIsSurvivable(row: RowSpec): boolean {
  for (let lane = 0; lane < LANES; lane++) {
    const spec = row.obstacles.find((o) => o.lane === lane);
    if (!spec || spec.kind !== 'full') return true;
  }
  return false;
}

const ALL_KINDS: readonly ObstacleKind[] = ['low', 'high', 'full'];

export interface SpawnResult {
  rows: RowSpec[];
  foods: Array<{ lane: number; z: number; kind: FoodKind; height: FoodHeight }>;
  powers: Array<{ lane: number; z: number; kind: PowerKind }>;
  /** z ของแถวสุดท้ายที่สร้าง */
  nextZ: number;
}

/**
 * สร้างสิ่งกีดขวาง + ของกิน เป็นแถวๆ ไปข้างหน้า
 *
 * กฎเหล็ก: ทุกแถวต้องมีเลนที่ผ่านได้ (ไม่ใช่กำแพงทึบ) และเลน "ปลอดภัย"
 * จะเลื่อนไปทีละหนึ่งเลนเท่านั้น เพื่อให้ผู้เล่นตามทันด้วยการปัดครั้งเดียว
 */
/** ของกินต้องห่างจากกำแพงทึบในเลนเดียวกันตามแนวราง อย่างน้อยเท่านี้ */
const FOOD_CLEARANCE_Z = 1.15;

export class Spawner {
  private safeLane = 1;
  private lastPowerZ = 0;
  private prevRow: RowSpec | null = null;

  constructor(private readonly rng: Rng) {}

  reset(): void {
    this.safeLane = 1;
    this.lastPowerZ = 0;
    this.prevRow = null;
  }

  /** สร้างเนื้อหาช่วง z จาก `fromZ` ไปจนถึง `toZ` */
  generate(fromZ: number, toZ: number): SpawnResult {
    const rows: RowSpec[] = [];
    const foods: SpawnResult['foods'] = [];
    const powers: SpawnResult['powers'] = [];
    let z = fromZ;

    while (z < toZ) {
      const gap = rowGapAt(z);
      z += gap;
      const d = difficultyAt(z);

      // เลนปลอดภัยขยับได้ไม่เกิน 1 ช่อง — ปัดครั้งเดียวก็ถึง
      const drift = this.rng.next();
      if (drift < 0.34) this.safeLane = clamp(this.safeLane - 1, 0, LANES - 1);
      else if (drift > 0.66) this.safeLane = clamp(this.safeLane + 1, 0, LANES - 1);

      const row: RowSpec = { z, safeLane: this.safeLane, obstacles: [] };

      // ช่วงต้นเกมปล่อยแถวเปล่าบ้าง ให้หายใจ
      const emptyRowChance = lerp(0.3, 0.04, d);
      if (!this.rng.chance(emptyRowChance)) {
        for (let lane = 0; lane < LANES; lane++) {
          if (lane === this.safeLane) continue;
          // ยิ่งยากยิ่งเติมเลนอื่นถี่ขึ้น
          if (!this.rng.chance(lerp(0.4, 0.92, d))) continue;
          const kind = this.pickKind(d);
          row.obstacles.push({ lane, kind });
        }
      }

      // บางครั้งวางของที่ต้องกระโดด/มุด ในเลนปลอดภัย เพื่อบังคับให้ใช้ท่า
      if (this.rng.chance(lerp(0.1, 0.42, d))) {
        row.obstacles.push({
          lane: this.safeLane,
          kind: this.rng.chance(0.5) ? 'low' : 'high',
        });
      }

      // ตาข่ายกันพลาด: ถ้าเผลอทำให้แถวตายสนิท ให้เปิดเลนปลอดภัยคืน
      if (!rowIsSurvivable(row)) {
        row.obstacles = row.obstacles.filter((o) => o.lane !== this.safeLane);
      }

      rows.push(row);
      this.prevRow = row;

      // ---- ของกิน: วางเป็นสายในเลนที่ผ่านได้ ----
      const foodLane = this.pickPassableLane(row);
      const chainLen = 1 + this.rng.int(3);
      for (let i = 0; i < chainLen; i++) {
        const fz = z - gap * 0.55 + i * 0.85;
        if (fz <= fromZ) continue;
        // ห้ามวางของกินซ้อนกับกำแพงทึบ ไม่ว่าจะแถวนี้หรือแถวก่อน — เก็บไม่ได้อยู่ดี
        if (this.blockedByWall(foodLane, fz, row)) continue;
        const kind = this.pickFood(d);
        // ของลอยกลางอากาศ = ต้องกระโดดเก็บ (คุ้มกว่า)
        const overLowObstacle = row.obstacles.some((o) => o.lane === foodLane && o.kind === 'low');
        const height: FoodHeight = overLowObstacle || this.rng.chance(0.22) ? 'air' : 'ground';
        foods.push({ lane: foodLane, z: fz, kind, height });
      }

      // ---- ไอเทมพิเศษ: ห่างกันพอควร ----
      if (z - this.lastPowerZ > lerp(150, 95, d) && this.rng.chance(0.5)) {
        const powerLane = this.pickPassableLane(row);
        const powerZ = z - gap * 0.3;
        if (!this.blockedByWall(powerLane, powerZ, row)) {
          this.lastPowerZ = z;
          powers.push({
            lane: powerLane,
            z: powerZ,
            kind: this.rng.pick<PowerKind>(['magnet', 'shield', 'slowmo']),
          });
        }
      }
    }

    return { rows, foods, powers, nextZ: z };
  }

  /** ตำแหน่งนี้มีกำแพงทึบขวางอยู่ในเลนเดียวกันไหม */
  private blockedByWall(lane: number, z: number, row: RowSpec): boolean {
    for (const candidate of [row, this.prevRow]) {
      if (!candidate) continue;
      if (Math.abs(candidate.z - z) > FOOD_CLEARANCE_Z) continue;
      if (candidate.obstacles.some((o) => o.lane === lane && o.kind === 'full')) return true;
    }
    return false;
  }

  private pickKind(d: number): ObstacleKind {
    // ต้นเกมเน้นก้อนหินเตี้ย (กระโดดง่ายสุด) แล้วค่อยเพิ่มกำแพงทึบ
    const fullWeight = lerp(0.12, 0.42, d);
    const highWeight = lerp(0.28, 0.32, d);
    const r = this.rng.next();
    if (r < fullWeight) return 'full';
    if (r < fullWeight + highWeight) return 'high';
    return ALL_KINDS[0];
  }

  private pickFood(d: number): FoodKind {
    const r = this.rng.next();
    if (r < lerp(0.08, 0.2, d)) return 'cake';
    if (r < lerp(0.3, 0.45, d)) return 'donut';
    return 'apple';
  }

  private pickPassableLane(row: RowSpec): number {
    const open: number[] = [];
    for (let lane = 0; lane < LANES; lane++) {
      const spec = row.obstacles.find((o) => o.lane === lane);
      if (!spec) open.push(lane);
    }
    if (open.length > 0) return this.rng.pick(open);
    // ไม่มีเลนว่างเลย → เอาเลนที่ไม่ใช่กำแพงทึบ
    for (let lane = 0; lane < LANES; lane++) {
      const spec = row.obstacles.find((o) => o.lane === lane);
      if (!spec || spec.kind !== 'full') return lane;
    }
    return this.safeLane;
  }
}
