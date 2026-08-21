let enabled = true;

export function setHapticsEnabled(v: boolean): void {
  enabled = v;
}

/** สั่นสั้นๆ บนมือถือที่รองรับ (iOS Safari ไม่รองรับ — เรียกแล้วเงียบไป) */
export function buzz(pattern: number | number[]): void {
  if (!enabled) return;
  const nav = navigator as Navigator & { vibrate?: (p: number | number[]) => boolean };
  if (typeof nav.vibrate !== 'function') return;
  try {
    nav.vibrate(pattern);
  } catch {
    /* ไม่รองรับก็ข้ามไป */
  }
}

export const HAPTIC = {
  eat: 8,
  jump: 6,
  dash: [0, 18, 24, 18] as number[],
  smash: 22,
  powerUp: [0, 10, 30, 14] as number[],
  crash: [0, 40, 50, 90] as number[],
} as const;
