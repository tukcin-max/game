import { describe, expect, it } from 'vitest';
import {
  DASH_FAT_COST,
  DASH_FAT_MIN,
  DASH_TIME,
  FAT_MAX,
  JUMP_TIME,
  SLIDE_TIME,
  Snake,
  fatMultiplier,
  girth,
  hitHalfWidth,
  segmentCount,
} from '../src/game/snake';

const STEP = 1 / 60;

/** เดินเวลาให้งู แล้วคืนระยะทางสะสม เพื่อให้เรียกต่อกันได้โดยรอยทางไม่รีเซ็ต */
function run(snake: Snake, seconds: number, speed = 10, from = 0): number {
  let distance = from;
  for (let t = 0; t < seconds; t += STEP) {
    distance += speed * STEP;
    snake.update(STEP, speed, distance);
  }
  return distance;
}

describe('ความอ้วนกับความเสี่ยง', () => {
  it('ยิ่งอ้วน ยิ่งตัวใหญ่ ยาวขึ้น และ hitbox กว้างขึ้น', () => {
    expect(girth(FAT_MAX)).toBeGreaterThan(girth(0));
    expect(segmentCount(FAT_MAX)).toBeGreaterThan(segmentCount(0));
    expect(hitHalfWidth(FAT_MAX)).toBeGreaterThan(hitHalfWidth(0));
  });

  it('ยิ่งอ้วน ยิ่งได้ตัวคูณคะแนนสูง — นี่คือรางวัลที่แลกกับความเสี่ยง', () => {
    expect(fatMultiplier(0)).toBeCloseTo(1, 5);
    expect(fatMultiplier(FAT_MAX)).toBeCloseTo(2.5, 5);
  });

  it('กินแล้วอ้วนขึ้นแต่ไม่เกินเพดาน และจำค่าอ้วนสุด', () => {
    const s = new Snake();
    s.feed(20);
    expect(s.fat).toBe(20);
    s.feed(999);
    expect(s.fat).toBe(FAT_MAX);
    expect(s.fatPeak).toBe(FAT_MAX);
  });
});

describe('การเปลี่ยนเลน', () => {
  it('ย้ายได้ในช่วง 0..2 และไม่หลุดขอบ', () => {
    const s = new Snake();
    expect(s.lane).toBe(1);
    expect(s.moveLane(-1)).toBe(true);
    expect(s.lane).toBe(0);
    expect(s.moveLane(-1)).toBe(false);
    expect(s.lane).toBe(0);
    expect(s.moveLane(1)).toBe(true);
    expect(s.moveLane(1)).toBe(true);
    expect(s.lane).toBe(2);
    expect(s.moveLane(1)).toBe(false);
  });

  it('ตำแหน่งจริงค่อยๆ ไล่ตามเลนเป้าหมาย ไม่กระโดดทันที', () => {
    const s = new Snake();
    s.moveLane(1);
    s.update(STEP, 10, 0);
    expect(s.x).toBeGreaterThan(1);
    expect(s.x).toBeLessThan(2);
    run(s, 1);
    expect(s.x).toBeCloseTo(2, 1);
  });
});

describe('กระโดด / มุด / พุ่งพลังพุง', () => {
  it('กระโดดแล้วลอย และกลับลงพื้นเมื่อครบเวลา', () => {
    const s = new Snake();
    expect(s.jump()).toBe(true);
    run(s, JUMP_TIME * 0.5);
    expect(s.y).toBeGreaterThan(1);
    expect(s.isAirborne).toBe(true);
    run(s, JUMP_TIME);
    expect(s.isAirborne).toBe(false);
    expect(s.y).toBeLessThan(0.2);
  });

  it('กระโดดซ้ำกลางอากาศไม่ได้', () => {
    const s = new Snake();
    s.jump();
    expect(s.jump()).toBe(false);
  });

  it('มุดได้ชั่วคราวแล้วลุกเอง', () => {
    const s = new Snake();
    expect(s.slide()).toBe(true);
    expect(s.isSliding).toBe(true);
    run(s, SLIDE_TIME + 0.1);
    expect(s.isSliding).toBe(false);
  });

  it('ปัดลงกลางอากาศ = ทิ้งตัวลงมามุดทันที', () => {
    const s = new Snake();
    s.jump();
    run(s, 0.2);
    expect(s.y).toBeGreaterThan(0);
    s.slide();
    expect(s.y).toBe(0);
    expect(s.isAirborne).toBe(false);
    expect(s.isSliding).toBe(true);
  });

  it('พุ่งพลังพุงต้องอ้วนพอ และจ่ายด้วยความอ้วน', () => {
    const s = new Snake();
    expect(s.canDash()).toBe(false);
    expect(s.dash()).toBe(false);

    s.feed(DASH_FAT_MIN);
    expect(s.canDash()).toBe(true);
    expect(s.dash()).toBe(true);
    expect(s.fat).toBe(Math.max(0, DASH_FAT_MIN - DASH_FAT_COST));
    expect(s.isInvulnerable).toBe(true);

    run(s, DASH_TIME + 0.5);
    expect(s.isDashing).toBe(false);
    expect(s.isInvulnerable).toBe(false);
  });
});

describe('รอยทางของลำตัว', () => {
  it('ลำตัวตามหลังหัว — จุดที่อยู่ข้างหลังต้องเป็นตำแหน่งเก่า', () => {
    const s = new Snake();
    let distance = run(s, 0.5); // อยู่เลน 1
    s.moveLane(1);
    distance = run(s, 0.6, 10, distance); // ย้ายไปเลน 2
    const out = { x: 0, y: 0, z: 0 };

    s.sampleTrail(distance, 0.1, out);
    const near = out.x;
    s.sampleTrail(distance, 5, out);
    const far = out.x;
    expect(near).toBeGreaterThan(far); // หัวไปถึงเลน 2 แล้ว หางยังอยู่แถวเลน 1
  });

  it('รอยทางไม่โตไม่จำกัด', () => {
    const s = new Snake();
    run(s, 30, 20);
    expect(s.trail.length).toBeLessThan(200);
  });
});
