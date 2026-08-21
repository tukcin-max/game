import { describe, expect, it } from 'vitest';
import {
  AIR_FOOD_Y,
  LOW_TOP,
  hitsObstacle,
  reachesFood,
  dashSmashes,
} from '../src/game/collision';
import { FAT_MAX, JUMP_TIME, Snake } from '../src/game/snake';
import type { Food, Obstacle } from '../src/game/types';

const STEP = 1 / 60;

function obstacle(over: Partial<Obstacle> = {}): Obstacle {
  return { active: true, kind: 'low', lane: 1, z: 0, tilt: 0, smashed: false, smashT: 0, ...over };
}

function food(over: Partial<Food> = {}): Food {
  return {
    active: true,
    kind: 'apple',
    height: 'ground',
    lane: 1,
    z: 0,
    offsetX: 0,
    eaten: false,
    bob: 0,
    ...over,
  };
}

function airborneSnake(): Snake {
  const s = new Snake();
  s.jump();
  for (let t = 0; t < JUMP_TIME * 0.5; t += STEP) s.update(STEP, 10, 0);
  return s;
}

describe('สิ่งกีดขวางเตี้ย (ต้องกระโดด)', () => {
  it('เดินชนถ้าอยู่พื้น', () => {
    expect(hitsObstacle(new Snake(), obstacle({ kind: 'low' }), 0)).toBe(true);
  });

  it('กระโดดพ้นได้', () => {
    const s = airborneSnake();
    expect(s.y).toBeGreaterThan(LOW_TOP);
    expect(hitsObstacle(s, obstacle({ kind: 'low' }), 0)).toBe(false);
  });

  it('มุดไม่ช่วยอะไรกับของเตี้ย', () => {
    const s = new Snake();
    s.slide();
    expect(hitsObstacle(s, obstacle({ kind: 'low' }), 0)).toBe(true);
  });
});

describe('สิ่งกีดขวางสูง (ต้องมุด)', () => {
  it('วิ่งชนถ้าไม่มุด', () => {
    expect(hitsObstacle(new Snake(), obstacle({ kind: 'high' }), 0)).toBe(true);
  });

  it('มุดลอดได้', () => {
    const s = new Snake();
    s.slide();
    expect(hitsObstacle(s, obstacle({ kind: 'high' }), 0)).toBe(false);
  });

  it('กระโดดยิ่งชนเต็มๆ', () => {
    expect(hitsObstacle(airborneSnake(), obstacle({ kind: 'high' }), 0)).toBe(true);
  });
});

describe('กำแพงทึบ', () => {
  it('ไม่ว่าจะกระโดดหรือมุดก็ไม่รอด — ต้องเปลี่ยนเลน', () => {
    const jumper = airborneSnake();
    const slider = new Snake();
    slider.slide();
    expect(hitsObstacle(jumper, obstacle({ kind: 'full' }), 0)).toBe(true);
    expect(hitsObstacle(slider, obstacle({ kind: 'full' }), 0)).toBe(true);
  });

  it('อยู่เลนอื่นแล้วปลอดภัย', () => {
    const s = new Snake();
    s.x = 0;
    expect(hitsObstacle(s, obstacle({ kind: 'full', lane: 1 }), 0)).toBe(false);
  });

  it('เลยตัวไปแล้วหรือยังไม่ถึงก็ไม่ชน', () => {
    const s = new Snake();
    expect(hitsObstacle(s, obstacle({ z: 5 }), 0)).toBe(false);
    expect(hitsObstacle(s, obstacle({ z: -5 }), 0)).toBe(false);
  });

  it('ของที่ถูกทำลายแล้วไม่ชน', () => {
    expect(hitsObstacle(new Snake(), obstacle({ kind: 'full', smashed: true }), 0)).toBe(false);
  });
});

describe('ยิ่งอ้วนยิ่งชนง่าย', () => {
  it('ตอนเปลี่ยนเลนอยู่ครึ่งทาง งูอ้วนเกี่ยวสิ่งกีดขวาง แต่งูผอมรอด', () => {
    const thin = new Snake();
    const fatty = new Snake();
    thin.x = 0.44;
    fatty.x = 0.44;
    fatty.feed(FAT_MAX);

    const wall = obstacle({ kind: 'full', lane: 1 });
    expect(hitsObstacle(thin, wall, 0)).toBe(false);
    expect(hitsObstacle(fatty, wall, 0)).toBe(true);
  });
});

describe('การเก็บของกิน', () => {
  it('ของบนพื้นเก็บได้ตอนอยู่พื้น', () => {
    expect(reachesFood(new Snake(), food(), 0, false)).toBe(true);
  });

  it('ของลอยต้องกระโดดเก็บ', () => {
    const ground = new Snake();
    const air = airborneSnake();
    const floating = food({ height: 'air' });
    expect(reachesFood(ground, floating, 0, false)).toBe(false);
    expect(air.y).toBeGreaterThan(AIR_FOOD_Y - 0.75);
    expect(reachesFood(air, floating, 0, false)).toBe(true);
  });

  it('แม่เหล็กดูดของจากเลนข้างๆ และดูดของลอยลงมาด้วย', () => {
    const s = new Snake();
    expect(reachesFood(s, food({ lane: 2 }), 0, false)).toBe(false);
    expect(reachesFood(s, food({ lane: 2 }), 0, true)).toBe(true);
    expect(reachesFood(s, food({ height: 'air' }), 0, true)).toBe(true);
  });

  it('ของที่กินแล้วเก็บซ้ำไม่ได้', () => {
    expect(reachesFood(new Snake(), food({ eaten: true }), 0, false)).toBe(false);
  });
});

describe('พุ่งพลังพุงทะลุสิ่งกีดขวาง', () => {
  it('ทำลายของที่อยู่ข้างหน้าในเลนเดียวกัน', () => {
    const s = new Snake();
    s.feed(20);
    s.dash();
    expect(dashSmashes(s, obstacle({ kind: 'full', z: 1 }), 0)).toBe(true);
    expect(dashSmashes(s, obstacle({ kind: 'full', z: 8 }), 0)).toBe(false);
    expect(dashSmashes(s, obstacle({ kind: 'full', lane: 2, z: 1 }), 0)).toBe(false);
  });

  it('ขณะพุ่งถือว่าอมตะ', () => {
    const s = new Snake();
    s.feed(20);
    s.dash();
    expect(s.isInvulnerable).toBe(true);
  });
});
