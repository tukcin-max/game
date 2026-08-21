const KEY = 'chubby-snake-run/v1';

export interface SaveData {
  best: number;
  bestDistance: number;
  muted: boolean;
  runs: number;
}

const DEFAULTS: SaveData = { best: 0, bestDistance: 0, muted: false, runs: 0 };

/** อ่าน/เขียน localStorage แบบไม่พังถ้าเบราว์เซอร์บล็อค (โหมดส่วนตัวบน iOS) */
export function load(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      best: Number(parsed.best) || 0,
      bestDistance: Number(parsed.bestDistance) || 0,
      muted: Boolean(parsed.muted),
      runs: Number(parsed.runs) || 0,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function save(data: SaveData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* เขียนไม่ได้ก็ปล่อยไป — ไม่ควรทำให้เกมพัง */
  }
}
