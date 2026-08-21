import { TAU, clamp, lerp } from '../core/math';
import { girth, segmentCount, fatNorm, DASH_TIME, SLIDE_TIME } from '../game/snake';
import type { Snake, TrailPoint } from '../game/snake';
import type { Camera, Projected } from './camera';

const SEG_SPACING = 0.34; // หน่วยโลก ระหว่างปล้อง
/** หัวต้องโตกว่าลำตัวชัดๆ ไม่งั้นตัวการ์ตูนจะไม่น่ารัก */
const HEAD_SCALE = 1.2;
/** ความลึกของหางถูกบีบไม่ให้ล้นจอ (เพอร์สเปกทีฟจะระเบิดถ้าเข้าใกล้กล้อง) */
const TAIL_DEPTH_CAP = 2.6;

const BODY = '#7ee0a2';
const BODY_DARK = '#4bbd7d';
const BELLY = '#fdf3d7';
const BLUSH = 'rgba(255, 122, 158, 0.85)';

const scratchTrail: TrailPoint = { x: 0, y: 0, z: 0 };
const scratchProj: Projected = { x: 0, y: 0, scale: 1 };

interface Node {
  x: number;
  y: number;
  scale: number;
  radius: number;
}

const nodes: Node[] = [];
for (let i = 0; i < 40; i++) nodes.push({ x: 0, y: 0, scale: 1, radius: 1 });

/** ยิ่งใกล้กล้องยิ่งบีบ เพื่อไม่ให้ปล้องหางใหญ่จนเต็มจอ */
function compressDepth(back: number): number {
  return -TAIL_DEPTH_CAP * (1 - Math.exp(-back / TAIL_DEPTH_CAP));
}

/** รูปทรงตัวอ้วน: คอเรียว → พุงป่อง → หางเรียวแหลม */
function taper(t: number, fat: number): number {
  const belly = 0.55 + fatNorm(fat) * 0.5;
  const bulge = Math.sin(clamp(t, 0, 1) * Math.PI) * belly;
  return clamp(0.55 + bulge, 0.3, 1.35) * (1 - t * 0.4);
}

export function drawSnake(
  ctx: CanvasRenderingContext2D,
  snake: Snake,
  camera: Camera,
  distance: number,
  dying: boolean,
): void {
  const count = segmentCount(snake.fat);
  const g = girth(snake.fat);
  const slideFlat = snake.isSliding ? lerp(0.55, 1, clamp(snake.slideT / SLIDE_TIME, 0, 1) ** 0.5) : 1;

  // ---- คำนวณตำแหน่งทุกปล้องก่อน แล้วค่อยวาด ----
  for (let i = 0; i < count; i++) {
    const back = i * SEG_SPACING;
    snake.sampleTrail(distance, back, scratchTrail);
    // ลำตัวส่ายเป็นคลื่นแบบงูจริง
    const wave = Math.sin(snake.wiggleT * 1.5 - i * 0.55) * (0.055 + fatNorm(snake.fat) * 0.045);
    const laneX = scratchTrail.x + (i === 0 ? 0 : wave);
    camera.project(laneX, scratchTrail.y, compressDepth(back), scratchProj);
    const n = nodes[i];
    n.x = scratchProj.x;
    n.y = scratchProj.y;
    n.scale = scratchProj.scale;
    n.radius = (i === 0 ? HEAD_SCALE : taper(i / count, snake.fat)) * g * camera.unit * scratchProj.scale;
  }

  ctx.save();
  if (dying) ctx.globalAlpha = 0.85;

  // ---- เงาใต้ตัว ----
  ctx.fillStyle = 'rgba(20, 12, 38, 0.22)';
  for (let i = count - 1; i >= 0; i--) {
    const n = nodes[i];
    const back = i * SEG_SPACING;
    snake.sampleTrail(distance, back, scratchTrail);
    camera.project(scratchTrail.x, 0, compressDepth(back), scratchProj);
    ctx.beginPath();
    const shadowR = i === 0 ? n.radius * 0.6 : n.radius * 0.95;
    ctx.ellipse(scratchProj.x, scratchProj.y + shadowR * 0.15, shadowR, shadowR * 0.34, 0, 0, TAU);
    ctx.fill();
  }

  // ---- ลำตัว: วาดจากหางมาหัว ให้หัวอยู่บนสุด ----
  for (let i = count - 1; i >= 1; i--) {
    const n = nodes[i];
    const r = n.radius;
    if (r < 0.5) continue;

    ctx.beginPath();
    ctx.ellipse(n.x, n.y, r, r * slideFlat, 0, 0, TAU);
    ctx.fillStyle = i % 2 === 0 ? BODY : BODY_DARK;
    ctx.fill();

    // แถบท้องสีครีม ให้ดูนุ่มๆ
    if (r > 3) {
      ctx.beginPath();
      ctx.ellipse(n.x, n.y + r * 0.34, r * 0.52, r * 0.3 * slideFlat, 0, 0, TAU);
      ctx.fillStyle = BELLY;
      ctx.globalAlpha = 0.75;
      ctx.fill();
      ctx.globalAlpha = dying ? 0.85 : 1;
    }
  }

  drawHead(ctx, snake, nodes[0], slideFlat, dying);

  // ---- โล่ฟองสบู่ / อมตะ ----
  ctx.restore();
}

function drawHead(ctx: CanvasRenderingContext2D, snake: Snake, n: Node, slideFlat: number, dying: boolean): void {
  const r = Math.max(5, n.radius);
  const sq = snake.squash;
  const sx = 1 + sq * 0.5;
  const sy = (1 - sq * 0.5) * slideFlat;
  const dashing = snake.isDashing;

  ctx.save();
  ctx.translate(n.x, n.y - r * 0.15);
  ctx.rotate(snake.bank * 0.22);
  ctx.scale(sx, sy);

  // หัวกลมป้อม
  const grad = ctx.createLinearGradient(0, -r, 0, r);
  grad.addColorStop(0, '#a5f0c0');
  grad.addColorStop(1, BODY_DARK);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.06, r, 0, 0, TAU);
  ctx.fill();

  // ปากน้อยๆ
  ctx.fillStyle = BELLY;
  ctx.beginPath();
  ctx.ellipse(0, r * 0.5, r * 0.34, r * 0.18, 0, 0, TAU);
  ctx.fill();

  if (r > 8) {
    // แก้มแดง
    ctx.fillStyle = BLUSH;
    ctx.beginPath();
    ctx.ellipse(-r * 0.68, r * 0.3, r * 0.19, r * 0.12, 0, 0, TAU);
    ctx.ellipse(r * 0.68, r * 0.3, r * 0.19, r * 0.12, 0, 0, TAU);
    ctx.fill();

    // ตาโตสองข้าง
    const eyeY = -r * 0.18;
    const eyeX = r * 0.38;
    const closed = snake.blinking || dying;
    for (const side of [-1, 1]) {
      if (closed) {
        ctx.strokeStyle = '#2b1b4a';
        ctx.lineWidth = Math.max(1.2, r * 0.07);
        ctx.lineCap = 'round';
        ctx.beginPath();
        if (dying) {
          // ตาเป็นกากบาทตอนชน
          ctx.moveTo(side * eyeX - r * 0.16, eyeY - r * 0.16);
          ctx.lineTo(side * eyeX + r * 0.16, eyeY + r * 0.16);
          ctx.moveTo(side * eyeX + r * 0.16, eyeY - r * 0.16);
          ctx.lineTo(side * eyeX - r * 0.16, eyeY + r * 0.16);
        } else {
          ctx.moveTo(side * eyeX - r * 0.18, eyeY);
          ctx.lineTo(side * eyeX + r * 0.18, eyeY);
        }
        ctx.stroke();
        continue;
      }
      ctx.fillStyle = '#fffdf7';
      ctx.beginPath();
      ctx.ellipse(side * eyeX, eyeY, r * 0.26, r * 0.3, 0, 0, TAU);
      ctx.fill();
      // ตาดำมองไปทางที่เอียง
      ctx.fillStyle = '#2b1b4a';
      ctx.beginPath();
      ctx.ellipse(side * eyeX + snake.bank * r * 0.1, eyeY + r * 0.04, r * 0.14, r * 0.17, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(side * eyeX - r * 0.06, eyeY - r * 0.09, r * 0.06, 0, TAU);
      ctx.fill();
    }

    // ลิ้นแลบเป็นจังหวะ
    const tongueOut = dashing ? 1 : Math.max(0, Math.sin(snake.wiggleT * 0.9));
    if (tongueOut > 0.55) {
      const len = r * (0.5 + tongueOut * 0.4);
      ctx.strokeStyle = '#ff6f91';
      ctx.lineWidth = Math.max(1.2, r * 0.07);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, r * 0.62);
      ctx.lineTo(0, r * 0.62 + len * 0.6);
      ctx.moveTo(0, r * 0.62 + len * 0.6);
      ctx.lineTo(-r * 0.13, r * 0.62 + len);
      ctx.moveTo(0, r * 0.62 + len * 0.6);
      ctx.lineTo(r * 0.13, r * 0.62 + len);
      ctx.stroke();
    }
  }

  ctx.restore();

  // ---- เอฟเฟกต์รอบตัว ----
  if (dashing) {
    const t = clamp(snake.dashT / DASH_TIME, 0, 1);
    ctx.save();
    ctx.globalAlpha = (1 - t) * 0.75;
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = Math.max(2, r * 0.2);
    ctx.beginPath();
    ctx.arc(n.x, n.y, r * (1.3 + t * 1.4), 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
}

/** ฟองสบู่โล่ — วาดแยกเพื่อให้อยู่บนสุด */
export function drawShieldBubble(
  ctx: CanvasRenderingContext2D,
  snake: Snake,
  camera: Camera,
  time: number,
): void {
  camera.project(snake.x, snake.y, 0, scratchProj);
  const r = girth(snake.fat) * camera.unit * 2.5;
  const pulse = 1 + Math.sin(time * 4) * 0.06;
  ctx.save();
  ctx.globalAlpha = 0.4;
  ctx.fillStyle = 'rgba(160, 220, 255, 0.35)';
  ctx.beginPath();
  ctx.arc(scratchProj.x, scratchProj.y - r * 0.25, r * pulse, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 0.8;
  ctx.strokeStyle = '#bfe9ff';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.restore();
}
