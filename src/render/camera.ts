import { VIEW_AHEAD } from '../game/types';

/** ระยะกล้อง — ยิ่งน้อยยิ่งเพอร์สเปกทีฟแรง */
const FOCAL = 11;

export interface Projected {
  x: number;
  y: number;
  /** ขนาดย่อตามระยะ 1 = ติดตัวผู้เล่น */
  scale: number;
}

/**
 * แปลงพิกัดโลก (เลน, ความสูง, ระยะข้างหน้า) → พิกัดจอ
 * ใช้เพอร์สเปกทีฟ 1/(d+f) ให้ได้ความรู้สึกลึกแบบวิ่งเข้าหาขอบฟ้า
 */
export class Camera {
  width = 0;
  height = 0;
  groundY = 0;
  horizonY = 0;
  laneSpacing = 0;
  unit = 0;
  centerX = 0;
  /** เลื่อนกล้องตามผู้เล่นเล็กน้อย ให้ดูมีน้ำหนัก */
  sway = 0;

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    const portrait = height >= width;
    this.groundY = height * (portrait ? 0.73 : 0.82);
    this.horizonY = height * (portrait ? 0.2 : 0.14);
    // เลนต้องพอดีนิ้ว: กว้างพอกดง่าย แต่ไม่ล้นจอแนวนอน
    this.laneSpacing = Math.min(width * 0.245, height * 0.13);
    this.unit = this.laneSpacing;
    this.centerX = width * 0.5;
  }

  scaleAt(depth: number): number {
    return FOCAL / (Math.max(depth, -FOCAL * 0.85) + FOCAL);
  }

  project(laneX: number, yWorld: number, depth: number, out: Projected): Projected {
    const s = this.scaleAt(depth);
    out.scale = s;
    out.x = this.centerX + (laneX - 1) * this.laneSpacing * s - this.sway * s;
    out.y = this.horizonY + (this.groundY - this.horizonY) * s - yWorld * this.unit * s;
    return out;
  }

  /** ไกลสุดที่ยังวาด */
  get maxDepth(): number {
    return VIEW_AHEAD;
  }
}
