export type SwipeDir = 'left' | 'right' | 'up' | 'down';

export interface SwipeEvent {
  dir: SwipeDir;
  /** performance.now() ตอนที่เกิด — ใช้ทำ input buffer */
  time: number;
}

const SWIPE_THRESHOLD = 24; // px — ระยะน้อยสุดที่นับว่า "ปัด"
const QUEUE_MAX = 3; // กันการปัดรัวจนคิวล้น

/**
 * ตัวอ่านท่าปัดนิ้วสำหรับมือถือ + คีย์บอร์ดสำหรับเดสก์ท็อป
 *
 * - ปัดได้ทั้งหน้าจอ ไม่ต้องเล็งปุ่ม
 * - ยิงทันทีที่ระยะถึง threshold (ไม่ต้องรอปล่อยนิ้ว) → รู้สึกตอบสนองไว
 * - ลากนิ้วเดิมต่อไปอีกทางก็ปัดซ้ำได้ ไม่ต้องยกนิ้ว
 * - เก็บเป็นคิว ให้เกมมาดูดไปใช้ในเฟรมถัดไป (input buffer)
 */
export class InputManager {
  private queue: SwipeEvent[] = [];
  private touchId: number | null = null;
  private originX = 0;
  private originY = 0;
  private tapStart = 0;
  private tapMoved = false;
  /** ทิศที่ยิงไปแล้วในนิ้วนี้ — กันปัดยาวครั้งเดียวแล้วนับเป็นสองครั้ง */
  private lastDir: SwipeDir | null = null;
  private taps = 0;
  private detachFns: Array<() => void> = [];

  constructor(private readonly target: HTMLElement) {
    this.attach();
  }

  /** ดึงท่าที่ปัดค้างไว้ทั้งหมด แล้วเคลียร์คิว */
  drain(now: number, maxAgeMs = 140): SwipeEvent[] {
    if (this.queue.length === 0) return [];
    const fresh = this.queue.filter((e) => now - e.time <= maxAgeMs);
    this.queue.length = 0;
    return fresh;
  }

  /** จำนวนครั้งที่แตะจอ (ไม่ปัด) ตั้งแต่เช็คครั้งก่อน */
  consumeTaps(): number {
    const n = this.taps;
    this.taps = 0;
    return n;
  }

  clear(): void {
    this.queue.length = 0;
    this.taps = 0;
    this.touchId = null;
  }

  destroy(): void {
    for (const fn of this.detachFns) fn();
    this.detachFns.length = 0;
  }

  private push(dir: SwipeDir): void {
    if (this.queue.length >= QUEUE_MAX) this.queue.shift();
    this.queue.push({ dir, time: performance.now() });
  }

  private attach(): void {
    const t = this.target;

    const onTouchStart = (e: TouchEvent) => {
      if (this.touchId !== null) return;
      const touch = e.changedTouches[0];
      if (!touch) return;
      this.touchId = touch.identifier;
      this.originX = touch.clientX;
      this.originY = touch.clientY;
      this.tapStart = performance.now();
      this.tapMoved = false;
      this.lastDir = null;
      e.preventDefault();
    };

    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      if (this.touchId === null) return;
      const touch = findTouch(e.changedTouches, this.touchId);
      if (!touch) return;

      const dx = touch.clientX - this.originX;
      const dy = touch.clientY - this.originY;
      const adx = Math.abs(dx);
      const ady = Math.abs(dy);
      if (Math.max(adx, ady) < SWIPE_THRESHOLD) return;

      this.tapMoved = true;
      // แกนที่เคลื่อนมากกว่า ชนะ — กันปัดเฉียงแล้วได้ทิศมั่ว
      const dir: SwipeDir = adx > ady ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';

      // ตั้งจุดเริ่มใหม่เสมอ ไม่ว่าจะยิงหรือไม่ เพื่อวัดระยะรอบถัดไปจากจุดนี้
      this.originX = touch.clientX;
      this.originY = touch.clientY;

      // ลากยาวๆ ไปทางเดิม = ปัดครั้งเดียว
      // ถ้าเปลี่ยนทิศกลางนิ้ว (เช่น ซ้ายแล้วขวา) ถือเป็นการปัดใหม่ ไม่ต้องยกนิ้ว
      if (dir === this.lastDir) return;
      this.lastDir = dir;
      this.push(dir);
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (this.touchId === null) return;
      if (!findTouch(e.changedTouches, this.touchId)) return;
      // แตะสั้นๆ ไม่ขยับ = tap (ใช้ปลดล็อกเสียง / เริ่มเกม)
      if (!this.tapMoved && performance.now() - this.tapStart < 300) this.taps++;
      this.touchId = null;
      if (e.cancelable) e.preventDefault();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const dir = KEY_MAP[e.key];
      if (dir) {
        this.push(dir);
        e.preventDefault();
      } else if (e.key === ' ' || e.key === 'Enter') {
        this.taps++;
        e.preventDefault();
      }
    };

    const listen = <K extends keyof HTMLElementEventMap>(
      el: HTMLElement | Window,
      type: K | string,
      fn: EventListener,
      opts?: AddEventListenerOptions,
    ) => {
      el.addEventListener(type, fn, opts);
      this.detachFns.push(() => el.removeEventListener(type, fn, opts));
    };

    listen(t, 'touchstart', onTouchStart as EventListener, { passive: false });
    listen(t, 'touchmove', onTouchMove as EventListener, { passive: false });
    listen(t, 'touchend', onTouchEnd as EventListener, { passive: false });
    listen(t, 'touchcancel', onTouchEnd as EventListener, { passive: false });
    listen(window, 'keydown', onKeyDown as EventListener);
    // กัน double-tap zoom บน iOS Safari
    listen(t, 'dblclick', ((e: Event) => e.preventDefault()) as EventListener);
  }
}

const KEY_MAP: Record<string, SwipeDir | undefined> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  a: 'left',
  d: 'right',
  w: 'up',
  s: 'down',
  A: 'left',
  D: 'right',
  W: 'up',
  S: 'down',
};

function findTouch(list: TouchList, id: number): Touch | null {
  for (let i = 0; i < list.length; i++) {
    if (list[i].identifier === id) return list[i];
  }
  return null;
}
