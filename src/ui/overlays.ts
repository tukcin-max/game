export interface OverlayHandlers {
  onPlay(): void;
  onResume(): void;
  onPause(): void;
  onQuit(): void;
  onToggleSound(): void;
}

function need<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`ไม่พบ element #${id}`);
  return el as T;
}

/** จัดการหน้าเมนู / หน้าพัก / หน้าจบเกม ที่เป็น DOM ทับบน canvas */
export class Overlays {
  private readonly menu = need<HTMLDivElement>('overlay-menu');
  private readonly pause = need<HTMLDivElement>('overlay-pause');
  private readonly over = need<HTMLDivElement>('overlay-over');
  private readonly rotate = need<HTMLDivElement>('overlay-rotate');
  private readonly toast = need<HTMLDivElement>('toast');
  private readonly btnPause = need<HTMLButtonElement>('btn-pause');
  private readonly btnSound = need<HTMLButtonElement>('btn-sound');
  private readonly menuBest = need<HTMLParagraphElement>('menu-best');

  constructor(handlers: OverlayHandlers) {
    need<HTMLButtonElement>('btn-play').addEventListener('click', handlers.onPlay);
    need<HTMLButtonElement>('btn-again').addEventListener('click', handlers.onPlay);
    need<HTMLButtonElement>('btn-resume').addEventListener('click', handlers.onResume);
    need<HTMLButtonElement>('btn-quit').addEventListener('click', handlers.onQuit);
    need<HTMLButtonElement>('btn-home').addEventListener('click', handlers.onQuit);
    this.btnPause.addEventListener('click', handlers.onPause);
    this.btnSound.addEventListener('click', handlers.onToggleSound);
  }

  showMenu(best: number, bestDistance: number): void {
    this.menu.hidden = false;
    this.pause.hidden = true;
    this.over.hidden = true;
    this.btnPause.hidden = true;
    this.menuBest.textContent =
      best > 0 ? `🏆 สูงสุด ${best.toLocaleString('th-TH')} · ไกลสุด ${bestDistance} ม.` : 'ยังไม่มีสถิติ ลองเลย!';
  }

  showPlaying(): void {
    this.menu.hidden = true;
    this.pause.hidden = true;
    this.over.hidden = true;
    this.btnPause.hidden = false;
  }

  showPaused(): void {
    this.pause.hidden = false;
  }

  hidePaused(): void {
    this.pause.hidden = true;
  }

  showGameOver(info: {
    score: number;
    best: number;
    meters: number;
    fatPeak: number;
    newBest: boolean;
  }): void {
    this.over.hidden = false;
    this.btnPause.hidden = true;
    need<HTMLElement>('over-score').textContent = info.score.toLocaleString('th-TH');
    need<HTMLElement>('over-best').textContent = info.best.toLocaleString('th-TH');
    need<HTMLElement>('over-dist').textContent = `${info.meters} ม.`;
    need<HTMLElement>('over-fat').textContent = `${Math.round((info.fatPeak / 60) * 100)}%`;
    need<HTMLElement>('over-newbest').hidden = !info.newBest;
    need<HTMLElement>('over-face').textContent = info.newBest ? '🤩' : '😵';
    need<HTMLElement>('over-title').textContent = info.newBest ? 'เก่งมาก!' : 'โอ๊ย! ชนแล้ว';
  }

  setSoundIcon(muted: boolean): void {
    this.btnSound.textContent = muted ? '🔇' : '🔊';
    this.btnSound.classList.toggle('off', muted);
  }

  setRotateHint(show: boolean): void {
    this.rotate.hidden = !show;
  }

  /** ป้ายเด้งขึ้นวูบเดียว บอกว่าเพิ่งทำอะไรได้ */
  flashToast(text: string): void {
    const el = document.createElement('div');
    el.className = 'toast-item';
    el.textContent = text;
    this.toast.appendChild(el);
    window.setTimeout(() => el.remove(), 1150);
    // กันป้ายซ้อนกันเยอะเกินไป
    while (this.toast.childElementCount > 3) this.toast.firstElementChild?.remove();
  }
}
