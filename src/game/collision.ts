import type { Food, Obstacle, PowerPickup } from './types';
import { hitHalfWidth } from './snake';
import type { Snake } from './snake';

/** ครึ่งความกว้างของสิ่งกีดขวาง (หน่วยเลน) */
export const OBSTACLE_HALF_W = 0.34;
/** ครึ่งความลึกตามแนวราง */
export const OBSTACLE_HALF_Z = 0.42;
/** ความสูงสิ่งกีดขวางเตี้ย — กระโดดพ้นได้ */
export const LOW_TOP = 0.72;
/** ท้องของสิ่งกีดขวางสูง — ต้องมุดลอด */
export const HIGH_BOTTOM = 0.95;

export const FOOD_HALF_W = 0.42;
export const FOOD_HALF_Z = 0.62;
export const AIR_FOOD_Y = 1.25;
export const FOOD_REACH_Y = 0.75;

/**
 * ชนสิ่งกีดขวางนี้ไหม
 *
 * - low: พ้นได้ถ้ากระโดดสูงกว่ายอด
 * - high: พ้นได้ถ้ากำลังมุด
 * - full: พ้นได้ทางเดียวคือเปลี่ยนเลน (หรือพุ่งพลังพุงทะลุ)
 */
export function hitsObstacle(snake: Snake, o: Obstacle, playerZ: number): boolean {
  if (!o.active || o.smashed) return false;
  if (Math.abs(o.z - playerZ) > OBSTACLE_HALF_Z) return false;
  if (Math.abs(o.lane - snake.x) > OBSTACLE_HALF_W + hitHalfWidth(snake.fat)) return false;

  switch (o.kind) {
    case 'low':
      return snake.y < LOW_TOP;
    case 'high':
      return !snake.isSliding;
    case 'full':
      return true;
  }
}

export function reachesFood(snake: Snake, f: Food, playerZ: number, magnet: boolean): boolean {
  if (!f.active || f.eaten) return false;
  const reachZ = magnet ? FOOD_HALF_Z * 2.2 : FOOD_HALF_Z;
  const reachX = magnet ? FOOD_HALF_W * 3.4 : FOOD_HALF_W + hitHalfWidth(snake.fat);
  if (Math.abs(f.z - playerZ) > reachZ) return false;
  if (Math.abs(f.lane + f.offsetX - snake.x) > reachX) return false;
  if (magnet) return true;
  // ของลอย ต้องกระโดดขึ้นไปเก็บ
  if (f.height === 'air') return snake.y > AIR_FOOD_Y - FOOD_REACH_Y;
  return snake.y < FOOD_REACH_Y;
}

export function reachesPower(snake: Snake, p: PowerPickup, playerZ: number, magnet: boolean): boolean {
  if (!p.active || p.taken) return false;
  const reachX = magnet ? FOOD_HALF_W * 3.4 : FOOD_HALF_W + hitHalfWidth(snake.fat);
  if (Math.abs(p.z - playerZ) > FOOD_HALF_Z) return false;
  return Math.abs(p.lane - snake.x) <= reachX;
}

/** พุ่งพลังพุงทำลายสิ่งกีดขวางในระยะไหม */
export function dashSmashes(snake: Snake, o: Obstacle, playerZ: number): boolean {
  if (!o.active || o.smashed) return false;
  if (o.z - playerZ > 1.6 || playerZ - o.z > OBSTACLE_HALF_Z) return false;
  return Math.abs(o.lane - snake.x) <= OBSTACLE_HALF_W + hitHalfWidth(snake.fat) + 0.1;
}
