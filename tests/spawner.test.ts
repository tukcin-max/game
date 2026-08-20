import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { Spawner, difficultyAt, rowGapAt, rowIsSurvivable, speedAt } from '../src/game/spawner';
import { LANES } from '../src/game/types';
import { FOOD_HALF_Z, OBSTACLE_HALF_Z } from '../src/game/collision';

describe('difficulty curve', () => {
  it('เริ่มช้าและไต่ขึ้นจนถึงเพดาน', () => {
    expect(speedAt(0)).toBeCloseTo(7.2, 5);
    expect(speedAt(1000)).toBeGreaterThan(speedAt(0));
    expect(speedAt(99999)).toBeCloseTo(21, 5);
    expect(difficultyAt(99999)).toBe(1);
  });

  it('ให้เวลาตัดสินใจอย่างน้อย 0.4 วินาทีต่อแถว ไม่ว่าเกมจะเร็วแค่ไหน', () => {
    for (let d = 0; d <= 6000; d += 100) {
      const timePerRow = rowGapAt(d) / speedAt(d);
      expect(timePerRow).toBeGreaterThanOrEqual(0.39);
    }
  });
});

describe('Spawner', () => {
  it('ทุกแถวที่สร้างต้องมีเลนที่ผ่านได้ (ไม่ตายสนิท)', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const spawner = new Spawner(new Rng(seed * 7919));
      let z = 0;
      for (let chunk = 0; chunk < 20; chunk++) {
        const result = spawner.generate(z, z + 120);
        z = result.nextZ;
        expect(result.rows.length).toBeGreaterThan(0);
        for (const row of result.rows) {
          expect(rowIsSurvivable(row), `seed ${seed} ที่ z=${row.z}`).toBe(true);
        }
      }
    }
  });

  it('เลนที่ปลอดภัยขยับได้ไม่เกินหนึ่งช่องต่อแถว — ปัดครั้งเดียวตามทัน', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const spawner = new Spawner(new Rng(seed * 4242));
      const { rows } = spawner.generate(0, 900);
      let prevSafe: number | null = null;
      for (const row of rows) {
        expect(row.safeLane).toBeGreaterThanOrEqual(0);
        expect(row.safeLane).toBeLessThan(LANES);
        // เลนปลอดภัยต้องไม่มีกำแพงทึบจริงๆ
        const wall = row.obstacles.find((o) => o.lane === row.safeLane && o.kind === 'full');
        expect(wall).toBeUndefined();
        if (prevSafe !== null) expect(Math.abs(row.safeLane - prevSafe)).toBeLessThanOrEqual(1);
        prevSafe = row.safeLane;
      }
    }
  });

  it('ไม่วางสิ่งกีดขวางเกินจำนวนเลน และเลนอยู่ในช่วงที่ถูกต้อง', () => {
    const spawner = new Spawner(new Rng(99));
    const { rows, foods, powers } = spawner.generate(0, 1500);
    for (const row of rows) {
      expect(row.obstacles.length).toBeLessThanOrEqual(LANES);
      for (const o of row.obstacles) {
        expect(o.lane).toBeGreaterThanOrEqual(0);
        expect(o.lane).toBeLessThan(LANES);
      }
    }
    for (const f of foods) {
      expect(f.lane).toBeGreaterThanOrEqual(0);
      expect(f.lane).toBeLessThan(LANES);
    }
    for (const p of powers) {
      expect(p.lane).toBeGreaterThanOrEqual(0);
      expect(p.lane).toBeLessThan(LANES);
    }
  });

  it('ไม่วางของกินหรือไอเทมซ้อนกับกำแพงทึบ — ต้องเก็บได้จริงทุกชิ้น', () => {
    const reach = OBSTACLE_HALF_Z + FOOD_HALF_Z;
    for (let seed = 1; seed <= 25; seed++) {
      const spawner = new Spawner(new Rng(seed * 13));
      const { rows, foods, powers } = spawner.generate(0, 900);
      const walls = rows.flatMap((r) => r.obstacles.filter((o) => o.kind === 'full').map((o) => ({ lane: o.lane, z: r.z })));
      for (const item of [...foods, ...powers]) {
        const clash = walls.find((w) => w.lane === item.lane && Math.abs(w.z - item.z) < reach);
        expect(clash, `seed ${seed} ของที่ z=${item.z} เลน ${item.lane}`).toBeUndefined();
      }
    }
  });

  it('สร้างของกินและไอเทมพิเศษออกมาจริง', () => {
    const spawner = new Spawner(new Rng(2024));
    const { foods, powers } = spawner.generate(0, 2000);
    expect(foods.length).toBeGreaterThan(20);
    expect(powers.length).toBeGreaterThan(0);
    expect(foods.some((f) => f.height === 'air')).toBe(true);
  });
});
