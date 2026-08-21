import { TAU, clamp, lerp } from '../core/math';
import { HIGH_BOTTOM, LOW_TOP, OBSTACLE_HALF_W } from '../game/collision';
import { AIR_FOOD_Y } from '../game/collision';
import type { Food, Obstacle, PowerPickup } from '../game/types';
import { LANES, VIEW_AHEAD } from '../game/types';
import type { Camera, Projected } from './camera';

const proj: Projected = { x: 0, y: 0, scale: 1 };
const proj2: Projected = { x: 0, y: 0, scale: 1 };

/** ไล่โทนพื้นหลังตามความยาก: เช้า → เย็น → กลางคืน */
const BIOMES = [
  { sky: ['#8fd6ff', '#dff6ff'], ground: ['#79c46b', '#4f9d54'], accent: '#ffe9a8' },
  { sky: ['#ff9a76', '#ffd6a0'], ground: ['#c98a54', '#8a5a3b'], accent: '#ffd166' },
  { sky: ['#2b1b4a', '#5b3a86'], ground: ['#3b2b63', '#241a44'], accent: '#b39cff' },
] as const;

function mixHex(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const r = Math.round(lerp((pa >> 16) & 255, (pb >> 16) & 255, t));
  const g = Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, t));
  const bl = Math.round(lerp(pa & 255, pb & 255, t));
  return `rgb(${r},${g},${bl})`;
}

/** ผสมสีที่อาจเป็น rgb() หรือ #hex ก็ได้ — ใช้ผสมเนินเขากับท้องฟ้า */
function mixRgb(a: string, b: string, t: number): string {
  const ca = parseColor(a);
  const cb = parseColor(b);
  return `rgb(${Math.round(lerp(ca[0], cb[0], t))},${Math.round(lerp(ca[1], cb[1], t))},${Math.round(
    lerp(ca[2], cb[2], t),
  )})`;
}

function parseColor(c: string): [number, number, number] {
  if (c.startsWith('#')) {
    const v = parseInt(c.slice(1), 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  }
  const m = c.match(/-?\d+(\.\d+)?/g);
  if (!m || m.length < 3) return [0, 0, 0];
  return [Number(m[0]), Number(m[1]), Number(m[2])];
}

interface Palette {
  sky0: string;
  sky1: string;
  ground0: string;
  ground1: string;
  accent: string;
}

export function paletteFor(difficulty: number): Palette {
  const pos = clamp(difficulty, 0, 1) * (BIOMES.length - 1);
  const i = Math.min(BIOMES.length - 2, Math.floor(pos));
  const t = pos - i;
  const a = BIOMES[i];
  const b = BIOMES[i + 1];
  return {
    sky0: mixHex(a.sky[0], b.sky[0], t),
    sky1: mixHex(a.sky[1], b.sky[1], t),
    ground0: mixHex(a.ground[0], b.ground[0], t),
    ground1: mixHex(a.ground[1], b.ground[1], t),
    accent: mixHex(a.accent, b.accent, t),
  };
}

export function drawBackground(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  pal: Palette,
  distance: number,
  difficulty: number,
): void {
  const { width, height, horizonY } = camera;

  const sky = ctx.createLinearGradient(0, 0, 0, horizonY + 40);
  sky.addColorStop(0, pal.sky0);
  sky.addColorStop(1, pal.sky1);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, horizonY + 42);

  // ดวงอาทิตย์/ดวงจันทร์
  const sunX = width * 0.62;
  const sunY = horizonY * 0.42;
  const sunR = Math.min(width, height) * 0.075;
  ctx.fillStyle = pal.accent;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;

  // ดาวช่วงกลางคืน
  if (difficulty > 0.55) {
    ctx.fillStyle = '#fff';
    ctx.globalAlpha = (difficulty - 0.55) / 0.45;
    for (let i = 0; i < 26; i++) {
      const sx = ((i * 97.13) % 1) * width;
      const sy = ((i * 43.77) % 1) * horizonY * 0.9;
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  // เนินเขาแบบ parallax — ขยับช้ากว่าพื้น ทำให้รู้สึกไกล
  drawHills(ctx, camera, pal, distance * 0.06, 0.5, 0.34);
  drawHills(ctx, camera, pal, distance * 0.13, 0.72, 0.2);
}

function drawHills(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  pal: Palette,
  offset: number,
  shade: number,
  heightRatio: number,
): void {
  const { width, horizonY } = camera;
  const baseY = horizonY + 6;
  const h = horizonY * heightRatio;
  const period = width * 0.55;
  ctx.fillStyle = mixRgb(pal.sky1, pal.ground1, shade);
  ctx.beginPath();
  ctx.moveTo(0, baseY);
  const shift = -((offset * period) % period);
  for (let x = shift - period; x <= width + period; x += 6) {
    const y = baseY - h * (0.5 + 0.5 * Math.sin((x / period) * TAU));
    ctx.lineTo(x, y);
  }
  ctx.lineTo(width, baseY);
  ctx.closePath();
  ctx.fill();
}

export function drawGround(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  pal: Palette,
  distance: number,
): void {
  const { width, height, horizonY } = camera;

  const g = ctx.createLinearGradient(0, horizonY, 0, height);
  g.addColorStop(0, pal.ground1);
  g.addColorStop(1, pal.ground0);
  ctx.fillStyle = g;
  ctx.fillRect(0, horizonY, width, height - horizonY);

  // แถบขวางเลื่อนเข้าหาตัว = รู้สึกความเร็ว
  const bandSize = 2;
  const start = Math.floor(distance / bandSize) * bandSize;
  ctx.fillStyle = 'rgba(255,255,255,0.055)';
  for (let z = start; z < distance + VIEW_AHEAD; z += bandSize * 2) {
    const d0 = z - distance;
    const d1 = d0 + bandSize;
    if (d1 < -2) continue;
    camera.project(0, 0, d0, proj);
    camera.project(0, 0, d1, proj2);
    const y0 = proj2.y;
    const y1 = proj.y;
    if (y1 < horizonY) continue;
    const halfTop = camera.laneSpacing * LANES * 0.62 * proj2.scale;
    const halfBot = camera.laneSpacing * LANES * 0.62 * proj.scale;
    ctx.beginPath();
    ctx.moveTo(camera.centerX - halfTop, y0);
    ctx.lineTo(camera.centerX + halfTop, y0);
    ctx.lineTo(camera.centerX + halfBot, y1);
    ctx.lineTo(camera.centerX - halfBot, y1);
    ctx.closePath();
    ctx.fill();
  }

  // เส้นแบ่งเลน
  ctx.strokeStyle = 'rgba(255, 246, 233, 0.3)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= LANES; i++) {
    const laneX = i - 0.5;
    camera.project(laneX, 0, VIEW_AHEAD, proj);
    const fx = proj.x;
    const fy = proj.y;
    camera.project(laneX, 0, -2.8, proj);
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(proj.x, proj.y);
    ctx.stroke();
  }
}

export function drawObstacle(ctx: CanvasRenderingContext2D, camera: Camera, o: Obstacle, distance: number): void {
  const depth = o.z - distance;
  if (depth > VIEW_AHEAD || depth < -2.5) return;
  camera.project(o.lane, 0, depth, proj);
  const s = proj.scale;
  const w = OBSTACLE_HALF_W * 2 * camera.laneSpacing * s;
  const unit = camera.unit * s;
  const alpha = o.smashed ? Math.max(0, 1 - o.smashT * 4) : clamp(depth < 0 ? 1 + depth / 2.5 : 1, 0, 1);
  if (alpha <= 0.02) return;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(proj.x, proj.y);
  if (o.smashed) ctx.scale(1 + o.smashT * 3, 1 + o.smashT * 3);
  ctx.rotate(o.tilt * 0.4);

  // เงา
  ctx.fillStyle = 'rgba(20,12,38,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 0, w * 0.6, w * 0.2, 0, 0, TAU);
  ctx.fill();

  if (o.kind === 'low') drawStump(ctx, w, unit);
  else if (o.kind === 'high') drawBranch(ctx, w, unit);
  else drawCrate(ctx, w, unit);

  ctx.restore();
  ctx.globalAlpha = 1;
}

/** ตอไม้เตี้ย — กระโดดข้าม */
function drawStump(ctx: CanvasRenderingContext2D, w: number, unit: number): void {
  const h = LOW_TOP * unit * 0.85;
  ctx.fillStyle = '#8a5a3b';
  roundRect(ctx, -w * 0.42, -h, w * 0.84, h, w * 0.16);
  ctx.fill();
  ctx.fillStyle = '#b8794f';
  ctx.beginPath();
  ctx.ellipse(0, -h, w * 0.42, w * 0.15, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#8a5a3b';
  ctx.beginPath();
  ctx.ellipse(0, -h, w * 0.2, w * 0.07, 0, 0, TAU);
  ctx.fill();
  // เห็ดน้อยข้างตอ ให้ดูน่ารัก
  if (w > 22) {
    ctx.fillStyle = '#ff8fb1';
    ctx.beginPath();
    ctx.arc(-w * 0.36, -h * 0.28, w * 0.1, Math.PI, TAU);
    ctx.fill();
  }
}

/**
 * กิ่งไม้พาดสูง — ต้องมุดลอด
 * ช่องว่างใต้กิ่งต้องโล่งสะอาด ห้ามมีอะไรห้อยลงมา ไม่งั้นผู้เล่นอ่านไม่ออกว่าลอดได้
 */
function drawBranch(ctx: CanvasRenderingContext2D, w: number, unit: number): void {
  const bottom = -HIGH_BOTTOM * unit;
  const thick = unit * 0.34;
  // ใบไม้ชี้ขึ้น บอกว่าของอยู่สูง
  ctx.fillStyle = '#3fae74';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * w * 0.42, bottom - thick * 1.5, w * 0.18, thick * 0.55, side * 0.7, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = '#6b4326';
  roundRect(ctx, -w * 0.66, bottom - thick, w * 1.32, thick, thick * 0.45);
  ctx.fill();
  // ลายเสี้ยนไม้
  ctx.strokeStyle = 'rgba(255, 246, 233, 0.22)';
  ctx.lineWidth = Math.max(1, thick * 0.1);
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, bottom - thick * 0.4);
  ctx.lineTo(w * 0.5, bottom - thick * 0.55);
  ctx.stroke();
  // ขอบล่างสีอ่อน ขีดเส้นให้เห็นว่า "ใต้นี้ลอดได้"
  ctx.strokeStyle = 'rgba(255, 209, 102, 0.75)';
  ctx.lineWidth = Math.max(1.5, thick * 0.14);
  ctx.beginPath();
  ctx.moveTo(-w * 0.62, bottom);
  ctx.lineTo(w * 0.62, bottom);
  ctx.stroke();
}

/** ลังไม้ทึบ — ต้องเปลี่ยนเลน หรือพุ่งพลังพุงทะลุ */
function drawCrate(ctx: CanvasRenderingContext2D, w: number, unit: number): void {
  const h = unit * 1.42;
  ctx.fillStyle = '#c98a54';
  roundRect(ctx, -w * 0.5, -h, w, h, w * 0.12);
  ctx.fill();
  ctx.strokeStyle = '#8a5a3b';
  ctx.lineWidth = Math.max(1.5, w * 0.06);
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, -h);
  ctx.lineTo(w * 0.5, 0);
  ctx.moveTo(w * 0.5, -h);
  ctx.lineTo(-w * 0.5, 0);
  ctx.stroke();
  roundRect(ctx, -w * 0.5, -h, w, h, w * 0.12);
  ctx.stroke();
  // หน้าตาเจ้าเล่ห์
  if (w > 26) {
    ctx.fillStyle = '#2b1b4a';
    ctx.beginPath();
    ctx.arc(-w * 0.16, -h * 0.62, w * 0.06, 0, TAU);
    ctx.arc(w * 0.16, -h * 0.62, w * 0.06, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#2b1b4a';
    ctx.lineWidth = Math.max(1.2, w * 0.04);
    ctx.beginPath();
    ctx.arc(0, -h * 0.4, w * 0.14, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }
}

export function drawFood(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  f: Food,
  distance: number,
  time: number,
): void {
  const depth = f.z - distance;
  if (depth > VIEW_AHEAD || depth < -1.5) return;
  const baseY = f.height === 'air' ? AIR_FOOD_Y : 0.32;
  const bob = Math.sin(time * 3 + f.bob) * 0.07;
  camera.project(f.lane + f.offsetX, baseY + bob, depth, proj);
  const r = camera.unit * proj.scale * 0.26;
  if (r < 1.2) return;

  ctx.save();
  ctx.translate(proj.x, proj.y);
  ctx.rotate(Math.sin(time * 2 + f.bob) * 0.12);

  if (f.height === 'air') {
    // แสงเรืองบอกว่า "ต้องกระโดด"
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.7, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  if (f.kind === 'apple') {
    ctx.fillStyle = '#ff5d6c';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#3fae74';
    ctx.beginPath();
    ctx.ellipse(r * 0.4, -r * 0.9, r * 0.42, r * 0.2, -0.6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.32, -r * 0.3, r * 0.2, r * 0.3, -0.4, 0, TAU);
    ctx.fill();
  } else if (f.kind === 'donut') {
    // วาดเป็นวงแหวนด้วยเส้นหนา — ห้ามใช้ destination-out เพราะจะเจาะทะลุพื้นหลัง
    const ringR = r * 0.76;
    ctx.lineCap = 'butt';
    ctx.strokeStyle = '#e0a06a';
    ctx.lineWidth = r * 0.78;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = '#ff8fb1';
    ctx.lineWidth = r * 0.6;
    ctx.beginPath();
    ctx.arc(0, -r * 0.06, ringR, 0, TAU);
    ctx.stroke();
    if (r > 5) {
      ctx.fillStyle = '#fffdf7';
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + 0.4;
        ctx.fillRect(Math.cos(a) * ringR - r * 0.09, Math.sin(a) * ringR - r * 0.05, r * 0.2, r * 0.11);
      }
    }
  } else {
    // เค้กชิ้น
    ctx.fillStyle = '#fdf3d7';
    ctx.beginPath();
    ctx.moveTo(-r, r * 0.9);
    ctx.lineTo(r, r * 0.9);
    ctx.lineTo(0, -r * 1.1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff8fb1';
    ctx.beginPath();
    ctx.moveTo(-r * 0.62, -r * 0.05);
    ctx.lineTo(r * 0.62, -r * 0.05);
    ctx.lineTo(0, -r * 1.1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff5d6c';
    ctx.beginPath();
    ctx.arc(0, -r * 1.15, r * 0.24, 0, TAU);
    ctx.fill();
  }

  ctx.restore();
}

export function drawPower(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  p: PowerPickup,
  distance: number,
  time: number,
): void {
  const depth = p.z - distance;
  if (depth > VIEW_AHEAD || depth < -1.5) return;
  const bob = Math.sin(time * 2.6 + p.bob) * 0.12;
  camera.project(p.lane, 0.7 + bob, depth, proj);
  const r = camera.unit * proj.scale * 0.34;
  if (r < 1.5) return;

  const color = p.kind === 'magnet' ? '#ff8fb1' : p.kind === 'shield' ? '#8fd6ff' : '#ffd166';

  ctx.save();
  ctx.translate(proj.x, proj.y);

  ctx.globalAlpha = 0.35;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.7, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.fillStyle = '#fffdf7';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.6, r * 0.18);
  ctx.stroke();

  ctx.strokeStyle = '#2b1b4a';
  ctx.lineWidth = Math.max(1.4, r * 0.2);
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (p.kind === 'magnet') {
    ctx.arc(0, r * 0.1, r * 0.45, Math.PI, TAU);
    ctx.moveTo(-r * 0.45, r * 0.1);
    ctx.lineTo(-r * 0.45, r * 0.5);
    ctx.moveTo(r * 0.45, r * 0.1);
    ctx.lineTo(r * 0.45, r * 0.5);
  } else if (p.kind === 'shield') {
    ctx.moveTo(0, -r * 0.55);
    ctx.lineTo(r * 0.45, -r * 0.25);
    ctx.lineTo(r * 0.3, r * 0.45);
    ctx.lineTo(0, r * 0.6);
    ctx.lineTo(-r * 0.3, r * 0.45);
    ctx.lineTo(-r * 0.45, -r * 0.25);
    ctx.closePath();
  } else {
    // นาฬิกา = ช้าลง
    ctx.arc(0, 0, r * 0.5, 0, TAU);
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r * 0.34);
    ctx.moveTo(0, 0);
    ctx.lineTo(r * 0.26, r * 0.05);
  }
  ctx.stroke();
  ctx.restore();
}

/** เส้นความเร็วรอบขอบจอ ยิ่งเร็วยิ่งเยอะ */
export function drawSpeedLines(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  intensity: number,
  time: number,
): void {
  if (intensity <= 0.02) return;
  const { width, height } = camera;
  ctx.save();
  ctx.globalAlpha = clamp(intensity, 0, 1) * 0.5;
  ctx.strokeStyle = '#fffdf7';
  ctx.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const seed = (i * 137.5) % 1;
    const t = (time * (1.4 + seed) + seed) % 1;
    const x = camera.centerX + side * width * (0.3 + seed * 0.22);
    const y = height * (0.15 + t * 0.9);
    const len = height * 0.09 * (0.5 + seed);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + side * width * 0.05, y + len);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawVignette(ctx: CanvasRenderingContext2D, camera: Camera, strength: number): void {
  if (strength <= 0.01) return;
  const { width, height } = camera;
  const g = ctx.createRadialGradient(
    width * 0.5,
    height * 0.55,
    Math.min(width, height) * 0.22,
    width * 0.5,
    height * 0.55,
    Math.max(width, height) * 0.72,
  );
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(30, 8, 30, ${clamp(strength, 0, 1) * 0.6})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
}

export function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, Math.abs(w) * 0.5, Math.abs(h) * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}
