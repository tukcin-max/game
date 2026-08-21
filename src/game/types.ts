export const LANES = 3;
/** ระยะห่างระหว่างเลน (หน่วยโลก) */
export const LANE_WIDTH = 1;
/** มองเห็นล่วงหน้ากี่หน่วยโลก */
export const VIEW_AHEAD = 21;

export type ObstacleKind = 'low' | 'high' | 'full';
export type FoodKind = 'apple' | 'donut' | 'cake';
export type FoodHeight = 'ground' | 'air';
export type PowerKind = 'magnet' | 'shield' | 'slowmo';

export interface Obstacle {
  active: boolean;
  kind: ObstacleKind;
  lane: number;
  /** ตำแหน่งตามแนวราง (หน่วยโลก) */
  z: number;
  /** เอียงเล็กน้อยให้ดูไม่ซ้ำกัน */
  tilt: number;
  /** ถูกพุ่งพลังพุงทำลายแล้ว */
  smashed: boolean;
  smashT: number;
}

export interface Food {
  active: boolean;
  kind: FoodKind;
  height: FoodHeight;
  lane: number;
  z: number;
  /** เยื้องจากกลางเลน ตอนถูกแม่เหล็กดูด */
  offsetX: number;
  eaten: boolean;
  bob: number;
}

export interface PowerPickup {
  active: boolean;
  kind: PowerKind;
  lane: number;
  z: number;
  taken: boolean;
  bob: number;
}

export interface ObstacleSpec {
  lane: number;
  kind: ObstacleKind;
}

export interface RowSpec {
  z: number;
  /** เลนที่การันตีว่าไม่มีกำแพงทึบ — ขยับได้ทีละหนึ่งเลนจากแถวก่อน */
  safeLane: number;
  obstacles: ObstacleSpec[];
}

export type Phase = 'menu' | 'playing' | 'paused' | 'dying' | 'over';

export const FOOD_VALUE: Record<FoodKind, number> = {
  apple: 1,
  donut: 2,
  cake: 3,
};

export const POWER_DURATION: Record<PowerKind, number> = {
  magnet: 7,
  shield: 0, // โล่อยู่จนโดนชน ไม่นับเวลา
  slowmo: 4.5,
};

export const POWER_LABEL: Record<PowerKind, string> = {
  magnet: '🧲 แม่เหล็กดูดของ!',
  shield: '🛡️ โล่ฟองสบู่!',
  slowmo: '🐌 ช้าลง คะแนน x2!',
};
