import { TAU } from '../core/math';

export type ParticleShape = 'dot' | 'star' | 'crumb' | 'ring';

interface Particle {
  active: boolean;
  laneX: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  shape: ParticleShape;
  spin: number;
  spinV: number;
}

const CAP = 220;

/** ระบบพาร์ทิเคิลแบบ pool — ไม่ allocate ระหว่างเล่น */
export class Particles {
  private readonly items: Particle[] = [];

  constructor() {
    for (let i = 0; i < CAP; i++) {
      this.items.push({
        active: false,
        laneX: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 4,
        color: '#fff',
        shape: 'dot',
        spin: 0,
        spinV: 0,
      });
    }
  }

  clear(): void {
    for (const p of this.items) p.active = false;
  }

  private take(): Particle | null {
    for (const p of this.items) if (!p.active) return p;
    return null;
  }

  emit(
    laneX: number,
    y: number,
    z: number,
    count: number,
    color: string,
    shape: ParticleShape = 'dot',
    power = 1,
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.take();
      if (!p) return;
      const ang = Math.random() * TAU;
      const spd = (0.5 + Math.random() * 1.6) * power;
      p.active = true;
      p.laneX = laneX;
      p.y = y;
      p.z = z;
      p.vx = Math.cos(ang) * spd * 0.55;
      p.vy = Math.abs(Math.sin(ang)) * spd * 1.5 + 0.6;
      p.vz = (Math.random() - 0.35) * spd * 0.8;
      p.maxLife = 0.4 + Math.random() * 0.5;
      p.life = p.maxLife;
      p.size = (3 + Math.random() * 4) * power;
      p.color = color;
      p.shape = shape;
      p.spin = Math.random() * TAU;
      p.spinV = (Math.random() - 0.5) * 12;
    }
  }

  /** ระเบิดวงแหวนตอนพุ่งพลังพุง */
  burstRing(laneX: number, y: number, z: number, color: string): void {
    const p = this.take();
    if (!p) return;
    p.active = true;
    p.laneX = laneX;
    p.y = y;
    p.z = z;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.maxLife = 0.42;
    p.life = p.maxLife;
    p.size = 10;
    p.color = color;
    p.shape = 'ring';
    p.spin = 0;
    p.spinV = 0;
  }

  update(dt: number, worldSpeed: number): void {
    for (const p of this.items) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.laneX += p.vx * dt;
      p.y += p.vy * dt;
      p.vy -= 7 * dt; // แรงโน้มถ่วง
      if (p.y < 0) {
        p.y = 0;
        p.vy *= -0.32;
      }
      p.z += (p.vz - worldSpeed * 0.02) * dt;
      p.spin += p.spinV * dt;
    }
  }

  /** วาดโดยเรียก projector ที่ renderer ส่งมา */
  draw(
    ctx: CanvasRenderingContext2D,
    project: (laneX: number, y: number, z: number) => { x: number; y: number; scale: number },
  ): void {
    for (const p of this.items) {
      if (!p.active) continue;
      const pos = project(p.laneX, p.y, p.z);
      if (pos.scale <= 0.05) continue;
      const t = p.life / p.maxLife;
      ctx.globalAlpha = Math.min(1, t * 1.6);
      const size = p.size * pos.scale * (p.shape === 'ring' ? 1 + (1 - t) * 6 : t * 0.5 + 0.6);

      ctx.save();
      ctx.translate(pos.x, pos.y);
      if (p.shape === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.5, 4 * pos.scale * t);
        ctx.beginPath();
        ctx.arc(0, 0, size * 3, 0, TAU);
        ctx.stroke();
      } else if (p.shape === 'star') {
        ctx.rotate(p.spin);
        ctx.fillStyle = p.color;
        drawStar(ctx, size * 1.2);
      } else if (p.shape === 'crumb') {
        ctx.rotate(p.spin);
        ctx.fillStyle = p.color;
        ctx.fillRect(-size * 0.5, -size * 0.5, size, size * 0.8);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, size, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
}

function drawStar(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = (i / 10) * TAU - Math.PI / 2;
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}
