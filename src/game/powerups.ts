import type { PowerKind } from './types';
import { POWER_DURATION } from './types';

/** จับเวลาไอเทมที่กำลังออกฤทธิ์ */
export class PowerState {
  magnetT = 0;
  slowmoT = 0;
  shield = false;

  reset(): void {
    this.magnetT = 0;
    this.slowmoT = 0;
    this.shield = false;
  }

  get magnetActive(): boolean {
    return this.magnetT > 0;
  }

  get slowmoActive(): boolean {
    return this.slowmoT > 0;
  }

  grant(kind: PowerKind): void {
    switch (kind) {
      case 'magnet':
        this.magnetT = POWER_DURATION.magnet;
        break;
      case 'slowmo':
        this.slowmoT = POWER_DURATION.slowmo;
        break;
      case 'shield':
        this.shield = true;
        break;
    }
  }

  /** ใช้โล่กันการชนหนึ่งครั้ง — คืน true ถ้ากันได้ */
  consumeShield(): boolean {
    if (!this.shield) return false;
    this.shield = false;
    return true;
  }

  update(dt: number): void {
    if (this.magnetT > 0) this.magnetT = Math.max(0, this.magnetT - dt);
    if (this.slowmoT > 0) this.slowmoT = Math.max(0, this.slowmoT - dt);
  }

  /** ตัวคูณความเร็วโลก */
  get speedScale(): number {
    return this.slowmoActive ? 0.55 : 1;
  }

  /** ตัวคูณคะแนนจากไอเทม */
  get scoreScale(): number {
    return this.slowmoActive ? 2 : 1;
  }
}
