type Wave = OscillatorType;

/**
 * เสียงทั้งหมดสังเคราะห์สดด้วย WebAudio — ไม่มีไฟล์เสียงให้โหลด
 * เกมจึงเปิดเล่นได้ทันทีบนเน็ตมือถือ
 */
export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private muted: boolean;

  constructor(muted = false) {
    this.muted = muted;
  }

  get isMuted(): boolean {
    return this.muted;
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.32, this.ctx.currentTime, 0.02);
    }
  }

  /** ต้องเรียกจาก gesture ของผู้ใช้ (นโยบาย autoplay ของ iOS/Chrome) */
  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      try {
        this.ctx = new Ctor();
      } catch {
        return;
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.32;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private blip(freq: number, dur: number, wave: Wave, gain = 1, slideTo?: number): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master || this.muted) return;

    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);

    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(env).connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private noise(dur: number, gain = 0.5, freq = 900): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master || this.muted) return;

    const t = ctx.currentTime;
    const frames = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const env = ctx.createGain();
    env.gain.value = gain;
    src.connect(filter).connect(env).connect(master);
    src.start(t);
  }

  /** เสียงกิน — ยิ่งคอมโบสูง พิตช์ยิ่งสูง (ไล่บันไดเสียงเพนทาโทนิก) */
  eat(comboStep: number): void {
    const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
    const semis = scale[Math.min(comboStep, scale.length - 1)];
    const freq = 523.25 * Math.pow(2, semis / 12);
    this.blip(freq, 0.11, 'triangle', 0.55);
    this.blip(freq * 2, 0.06, 'sine', 0.2);
  }

  jump(): void {
    this.blip(320, 0.14, 'sine', 0.4, 700);
  }

  slide(): void {
    this.noise(0.16, 0.28, 1400);
  }

  dash(): void {
    this.blip(150, 0.32, 'sawtooth', 0.34, 800);
    this.noise(0.28, 0.3, 2200);
  }

  smash(): void {
    this.noise(0.2, 0.42, 700);
    this.blip(110, 0.16, 'square', 0.24, 60);
  }

  powerUp(): void {
    this.blip(660, 0.09, 'square', 0.3);
    window.setTimeout(() => this.blip(880, 0.09, 'square', 0.3), 80);
    window.setTimeout(() => this.blip(1320, 0.14, 'square', 0.26), 160);
  }

  shieldBreak(): void {
    this.blip(900, 0.2, 'sine', 0.3, 300);
    this.noise(0.18, 0.2, 3000);
  }

  crash(): void {
    this.blip(220, 0.5, 'sawtooth', 0.4, 55);
    this.noise(0.42, 0.4, 500);
  }

  levelUp(): void {
    this.blip(523, 0.1, 'triangle', 0.3);
    window.setTimeout(() => this.blip(784, 0.18, 'triangle', 0.3), 90);
  }

  uiTap(): void {
    this.blip(700, 0.05, 'sine', 0.22);
  }
}
