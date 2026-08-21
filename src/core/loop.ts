const STEP = 1 / 60; // ความละเอียดของการจำลอง
const MAX_FRAME_DT = 0.1; // clamp กันสลับแอปแล้วกลับมา sim กระโดดยาว
const MAX_STEPS = 6;

export type UpdateFn = (dt: number) => void;
export type RenderFn = (alpha: number) => void;

/**
 * ลูปเกม fixed-timestep — ฟิสิกส์เดินคงที่ 60Hz ต่อให้จอ 120Hz หรือเครื่องกระตุก
 * เพื่อให้ความยากเท่ากันทุกอุปกรณ์
 */
export class GameLoop {
  private raf = 0;
  private last = 0;
  private accumulator = 0;
  private running = false;

  constructor(
    private readonly update: UpdateFn,
    private readonly render: RenderFn,
  ) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.accumulator = 0;
    this.raf = requestAnimationFrame(this.tick);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  /** เรียกหลังกลับมาจากหน้าอื่น เพื่อไม่ให้ dt พุ่ง */
  resetClock(): void {
    this.last = performance.now();
    this.accumulator = 0;
  }

  private tick = (now: number): void => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.tick);

    let frameDt = (now - this.last) / 1000;
    this.last = now;
    if (frameDt > MAX_FRAME_DT) frameDt = MAX_FRAME_DT;
    if (frameDt < 0) frameDt = 0;

    this.accumulator += frameDt;
    let steps = 0;
    while (this.accumulator >= STEP && steps < MAX_STEPS) {
      this.update(STEP);
      this.accumulator -= STEP;
      steps++;
    }
    if (steps === MAX_STEPS) this.accumulator = 0;

    this.render(this.accumulator / STEP);
  };
}

export { STEP };
