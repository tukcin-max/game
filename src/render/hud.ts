import { clamp } from '../core/math';
import { getInsets } from '../core/safeArea';
import { DASH_FAT_MIN } from '../game/snake';
import type { World } from '../game/world';
import type { Camera } from './camera';
import { roundRect } from './renderer';

const CREAM = '#fff6e9';
const INK = 'rgba(43, 27, 74, 0.55)';

export function drawHud(ctx: CanvasRenderingContext2D, camera: Camera, world: World): void {
  const pad = getInsets();
  // อ้างขนาดจากด้านที่สั้นกว่า ไม่งั้นพอหมุนจอเป็นแนวนอน HUD จะใหญ่เกินจริง
  const base = Math.min(camera.width, camera.height);
  const x = 14 + pad.left;
  const y = 14 + pad.top;

  ctx.save();
  ctx.textBaseline = 'top';

  // ---- คะแนน ----
  ctx.font = `800 ${Math.round(base * 0.085)}px 'Baloo 2', 'Noto Sans Thai', system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(43, 27, 74, 0.35)';
  ctx.fillText(String(Math.floor(world.score)), x + 2, y + 2);
  ctx.fillStyle = CREAM;
  ctx.fillText(String(Math.floor(world.score)), x, y);

  const scoreH = base * 0.085;

  // ---- ระยะทาง ----
  ctx.font = `600 ${Math.round(base * 0.038)}px 'Baloo 2', 'Noto Sans Thai', system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(255, 246, 233, 0.75)';
  ctx.fillText(`${world.meters} ม.`, x, y + scoreH * 0.98);

  // ---- มิเตอร์ความอ้วน ----
  const barW = Math.min(camera.width * 0.4, base * 0.5);
  const barH = Math.max(9, base * 0.016);
  const barY = y + scoreH * 1.62;
  drawMeter(ctx, x, barY, barW, barH, world.fatFill, '#ff8fb1', '🐛 อ้วน');

  // เส้นบอกว่าอ้วนพอพุ่งพลังพุงได้แล้ว
  const dashMark = DASH_FAT_MIN / 60;
  ctx.strokeStyle = world.snake.canDash() ? '#ffd166' : 'rgba(255,246,233,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + barW * dashMark, barY - 2);
  ctx.lineTo(x + barW * dashMark, barY + barH + 2);
  ctx.stroke();

  // ---- คอมโบ ----
  if (world.combo > 0) {
    const comboY = barY + barH + 8;
    drawMeter(ctx, x, comboY, barW, barH * 0.8, world.comboFill, '#ffd166', '');
    ctx.font = `800 ${Math.round(base * 0.055)}px 'Baloo 2', 'Noto Sans Thai', system-ui, sans-serif`;
    ctx.fillStyle = '#ffd166';
    ctx.fillText(`x${world.comboMultiplier.toFixed(1)} · ${world.combo} คำ`, x, comboY + barH * 0.8 + 4);
  }

  // ---- ไอเทมที่ออกฤทธิ์ (มุมขวา) ----
  const icons: Array<{ label: string; fill: number; color: string }> = [];
  if (world.power.magnetActive) icons.push({ label: '🧲', fill: world.power.magnetT / 7, color: '#ff8fb1' });
  if (world.power.slowmoActive) icons.push({ label: '🐌', fill: world.power.slowmoT / 4.5, color: '#ffd166' });
  if (world.power.shield) icons.push({ label: '🛡️', fill: 1, color: '#8fd6ff' });

  const iconSize = Math.max(32, base * 0.1);
  let iy = y + 52 + pad.top * 0;
  const ix = camera.width - 14 - pad.right - iconSize;
  for (const icon of icons) {
    ctx.fillStyle = INK;
    roundRect(ctx, ix, iy, iconSize, iconSize, iconSize * 0.28);
    ctx.fill();
    ctx.font = `${Math.round(iconSize * 0.52)}px system-ui, 'Apple Color Emoji', 'Noto Color Emoji', sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = CREAM;
    ctx.fillText(icon.label, ix + iconSize * 0.5, iy + iconSize * 0.2);
    ctx.textAlign = 'left';
    // แถบเวลาที่เหลือ
    ctx.fillStyle = icon.color;
    roundRect(ctx, ix, iy + iconSize - 5, iconSize * clamp(icon.fill, 0, 1), 4, 2);
    ctx.fill();
    iy += iconSize + 8;
  }

  ctx.restore();
}

function drawMeter(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: number,
  color: string,
  label: string,
): void {
  ctx.fillStyle = INK;
  roundRect(ctx, x, y, w, h, h * 0.5);
  ctx.fill();
  ctx.fillStyle = color;
  roundRect(ctx, x, y, Math.max(h, w * clamp(fill, 0, 1)), h, h * 0.5);
  ctx.fill();
  if (label) {
    ctx.font = `600 ${Math.round(h * 1.1)}px 'Baloo 2', 'Noto Sans Thai', system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(255,246,233,0.85)';
    ctx.fillText(label, x + w + 8, y - h * 0.1);
  }
}
