import './styles.css';

import { GameLoop } from './core/loop';
import { InputManager } from './core/input';
import { Sfx } from './core/audio';
import { HAPTIC, buzz } from './core/haptics';
import { refreshInsets } from './core/safeArea';
import { clamp, damp } from './core/math';
import { load, save } from './core/storage';

import { World } from './game/world';
import { FAT_MAX } from './game/snake';
import type { FoodKind, PowerKind } from './game/types';
import { POWER_LABEL } from './game/types';

import { Camera } from './render/camera';
import { Particles } from './render/particles';
import { drawShieldBubble, drawSnake } from './render/snakeRenderer';
import { drawHud } from './render/hud';
import {
  drawBackground,
  drawFood,
  drawGround,
  drawObstacle,
  drawPower,
  drawSpeedLines,
  drawVignette,
  paletteFor,
} from './render/renderer';
import { Overlays } from './ui/overlays';

const MAX_DPR = 2; // ไม่เกินนี้ ประหยัด GPU บนมือถือความละเอียดสูง
const FOOD_COLOR: Record<FoodKind, string> = {
  apple: '#ff5d6c',
  donut: '#ff8fb1',
  cake: '#fdf3d7',
};

function mount(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; app: HTMLElement } {
  const canvas = document.getElementById('game') as HTMLCanvasElement | null;
  const app = document.getElementById('app') as HTMLElement | null;
  if (!canvas || !app) throw new Error('ไม่พบ element ของเกมใน DOM');
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('เบราว์เซอร์นี้ไม่รองรับ canvas 2d');
  return { canvas, ctx, app };
}

const { canvas, ctx, app } = mount();
const camera = new Camera();
const particles = new Particles();
const save0 = load();
const sfx = new Sfx(save0.muted);
let saveData = save0;
let time = 0;

const world = new World({
  onEat(kind, comboStep, points, lane, y) {
    sfx.eat(comboStep);
    buzz(HAPTIC.eat);
    particles.emit(lane, y, world.distance, 7, FOOD_COLOR[kind], 'crumb', 1);
    if (world.combo > 0 && world.combo % 8 === 0) {
      particles.emit(world.snake.x, 0.7, world.distance, 14, '#ffd166', 'star', 1.5);
      overlays.flashToast(`คอมโบ ${world.combo}! x${world.comboMultiplier.toFixed(1)}`);
    }
    void points;
  },
  onJump() {
    sfx.jump();
    buzz(HAPTIC.jump);
    particles.emit(world.snake.x, 0.05, world.distance, 5, 'rgba(255,255,255,0.75)', 'dot', 0.7);
  },
  onSlide() {
    sfx.slide();
    particles.emit(world.snake.x, 0.05, world.distance, 8, 'rgba(255,246,233,0.7)', 'dot', 1);
  },
  onDash() {
    sfx.dash();
    buzz(HAPTIC.dash);
    particles.burstRing(world.snake.x, 0.4, world.distance, '#ffd166');
    particles.emit(world.snake.x, 0.3, world.distance, 18, '#ffd166', 'star', 1.6);
    overlays.flashToast('💨 พุ่งพลังพุง!');
  },
  onDashFail() {
    overlays.flashToast('ยังไม่อ้วนพอ กินก่อน!');
  },
  onSmash(o) {
    sfx.smash();
    buzz(HAPTIC.smash);
    particles.emit(o.lane, 0.4, o.z, 12, '#c98a54', 'crumb', 1.4);
  },
  onPower(kind: PowerKind) {
    sfx.powerUp();
    buzz(HAPTIC.powerUp);
    particles.emit(world.snake.x, 0.7, world.distance, 16, '#fffdf7', 'star', 1.3);
    overlays.flashToast(POWER_LABEL[kind]);
  },
  onShieldBreak() {
    sfx.shieldBreak();
    buzz(HAPTIC.smash);
    particles.burstRing(world.snake.x, 0.5, world.distance, '#8fd6ff');
    overlays.flashToast('🛡️ โล่ช่วยไว้!');
  },
  onCrash() {
    sfx.crash();
    buzz(HAPTIC.crash);
    particles.emit(world.snake.x, 0.5, world.distance, 22, '#ff8fb1', 'star', 1.8);
  },
  onMilestone(meters) {
    sfx.levelUp();
    overlays.flashToast(`${meters} เมตร! เร็วขึ้นอีก 🔥`);
  },
});

const overlays = new Overlays({
  onPlay: () => {
    sfx.unlock();
    sfx.uiTap();
    particles.clear();
    world.start();
    input.clear();
    overlays.showPlaying();
    loop.resetClock();
  },
  onResume: () => {
    sfx.uiTap();
    if (world.phase === 'paused') world.phase = 'playing';
    overlays.hidePaused();
    input.clear();
    loop.resetClock();
  },
  onPause: () => {
    sfx.uiTap();
    pauseGame();
  },
  onQuit: () => {
    sfx.uiTap();
    world.toMenu();
    overlays.showMenu(saveData.best, saveData.bestDistance);
  },
  onToggleSound: () => {
    sfx.unlock();
    const muted = !sfx.isMuted;
    sfx.setMuted(muted);
    saveData = { ...saveData, muted };
    save(saveData);
    overlays.setSoundIcon(muted);
    if (!muted) sfx.uiTap();
  },
});

const input = new InputManager(app);

function pauseGame(): void {
  if (world.phase !== 'playing') return;
  world.phase = 'paused';
  overlays.showPaused();
}

// ---------- ปรับขนาด canvas ----------
function resize(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
  const w = app.clientWidth || window.innerWidth;
  const h = app.clientHeight || window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  camera.resize(w, h);
  refreshInsets();

  // เกมออกแบบมาสำหรับแนวตั้ง — ถือมือถือนอนแล้วเลนจะแคบจนเล่นไม่สนุก
  const needsRotate = w > h && h < 520;
  overlays.setRotateHint(needsRotate);
  if (needsRotate) pauseGame();
}

resize();
if ('ResizeObserver' in window) new ResizeObserver(resize).observe(app);
window.addEventListener('orientationchange', () => window.setTimeout(resize, 120));
window.addEventListener('resize', resize);

// ---------- พักเกมเมื่อสลับแอป ----------
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseGame();
  else loop.resetClock();
});
window.addEventListener('blur', pauseGame);

// ---------- ลูปเกม ----------
let overShown = false;

function update(dt: number): void {
  time += dt;

  const swipes = input.drain(performance.now());
  if (world.phase === 'playing') {
    for (const s of swipes) world.handleSwipe(s.dir, s.time);
  } else if (swipes.length > 0 || input.consumeTaps() > 0) {
    // แตะ/ปัดที่หน้าเมนูหรือหน้าจบเกม = เริ่มเล่นทันที
    if (world.phase === 'menu' || world.phase === 'over') {
      sfx.unlock();
      startFromInput();
    }
  }
  input.consumeTaps();

  world.update(dt);
  particles.update(dt, world.speed);

  // กล้องขยับตามผู้เล่นเล็กน้อย ให้รู้สึกมีน้ำหนัก
  camera.sway = damp(camera.sway, (world.snake.x - 1) * camera.laneSpacing * 0.16, 0.09, dt);

  if (world.phase === 'over' && !overShown) {
    overShown = true;
    finishRun();
  }
  if (world.phase === 'playing' || world.phase === 'menu') overShown = false;
}

function startFromInput(): void {
  particles.clear();
  world.start();
  input.clear();
  overlays.showPlaying();
}

function finishRun(): void {
  const score = Math.floor(world.score);
  const newBest = score > saveData.best;
  saveData = {
    best: Math.max(saveData.best, score),
    bestDistance: Math.max(saveData.bestDistance, world.meters),
    muted: sfx.isMuted,
    runs: saveData.runs + 1,
  };
  save(saveData);
  overlays.showGameOver({
    score,
    best: saveData.best,
    meters: world.meters,
    fatPeak: world.snake.fatPeak,
    newBest,
  });
}

function render(): void {
  const pal = paletteFor(world.difficulty);
  const shake = world.shake;

  ctx.save();
  if (shake > 0.01) {
    const amp = shake * Math.min(camera.width, camera.height) * 0.022;
    ctx.translate((Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp);
  }

  drawBackground(ctx, camera, pal, world.distance, world.difficulty);
  drawGround(ctx, camera, pal, world.distance);

  // วาดไกล → ใกล้ เพื่อให้ของใกล้ทับของไกล
  const items: Array<{ z: number; draw: () => void }> = [];
  for (const o of world.obstacles.items) {
    if (!o.active) continue;
    items.push({ z: o.z, draw: () => drawObstacle(ctx, camera, o, world.distance) });
  }
  for (const f of world.foods.items) {
    if (!f.active || f.eaten) continue;
    items.push({ z: f.z, draw: () => drawFood(ctx, camera, f, world.distance, time) });
  }
  for (const p of world.powers.items) {
    if (!p.active || p.taken) continue;
    items.push({ z: p.z, draw: () => drawPower(ctx, camera, p, world.distance, time) });
  }
  items.sort((a, b) => b.z - a.z);
  for (const item of items) item.draw();

  if (world.phase === 'menu') poseMenuSnake();
  drawSnake(ctx, world.snake, camera, world.distance, world.phase === 'dying' || world.phase === 'over');
  if (world.power.shield) drawShieldBubble(ctx, world.snake, camera, time);

  particles.draw(ctx, (laneX, y, z) => {
    const p = { x: 0, y: 0, scale: 1 };
    return camera.project(laneX, y, z - world.distance, p);
  });

  // เส้นความเร็ว: มาแรงตอนวิ่งเร็วหรือกำลังพุ่ง
  const speedNorm = clamp((world.speed - 11) / 12, 0, 1);
  drawSpeedLines(ctx, camera, world.snake.isDashing ? 1 : speedNorm, time);
  drawVignette(ctx, camera, 0.35 + world.difficulty * 0.3);

  ctx.restore();

  if (world.flash > 0.01) {
    ctx.fillStyle = `rgba(255, 253, 240, ${world.flash * 0.5})`;
    ctx.fillRect(0, 0, camera.width, camera.height);
  }

  if (world.phase === 'playing' || world.phase === 'paused' || world.phase === 'dying') {
    drawHud(ctx, camera, world);
  }

}

/** งูอ้วนโชว์ตัวหน้าเมนู — พองยุบไปมาอยู่หลังแผงเมนู */
function poseMenuSnake(): void {
  const s = world.snake;
  s.lane = 1;
  s.x = 1 + Math.sin(time * 0.8) * 0.35;
  s.y = 0;
  s.fat = FAT_MAX * (0.5 + Math.sin(time * 0.7) * 0.22);
  s.wiggleT = time * 2.4;
  s.bank = Math.cos(time * 0.8) * 0.4;
  s.trail.length = 0;
  s.blinkT -= 1 / 60;
  if (s.blinkT <= 0) {
    s.blinking = !s.blinking;
    s.blinkT = s.blinking ? 0.11 : 1.8 + Math.random() * 2;
  }
}

const loop = new GameLoop(update, render);
overlays.showMenu(saveData.best, saveData.bestDistance);
overlays.setSoundIcon(sfx.isMuted);
loop.start();

// ลงทะเบียน service worker เฉพาะ production — เปิดเกมได้แม้ไม่มีเน็ต
// และทำให้ติดตั้งลงหน้าจอโฮมแล้วเล่นเหมือนแอปได้ (ตอน dev ไม่ลง เพราะจะกวน HMR)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
      /* ลงทะเบียนไม่ได้ก็เล่นออนไลน์ได้ตามปกติ */
    });
  });
}

// ปลดล็อกเสียงตอนแตะจอครั้งแรก (นโยบาย autoplay)
const unlockOnce = () => {
  sfx.unlock();
  window.removeEventListener('pointerdown', unlockOnce);
  window.removeEventListener('touchstart', unlockOnce);
};
window.addEventListener('pointerdown', unlockOnce, { once: false });
window.addEventListener('touchstart', unlockOnce, { once: false });

// ---------- ช่องส่องสถานะสำหรับเทสอัตโนมัติ (มีแค่ตอน dev) ----------
if (import.meta.env.DEV) {
  (window as unknown as { __gameDebug: () => unknown }).__gameDebug = Object.assign(
    () => ({
      phase: world.phase,
      lane: world.snake.lane,
      x: Number(world.snake.x.toFixed(3)),
      y: Number(world.snake.y.toFixed(3)),
      airborne: world.snake.isAirborne,
      sliding: world.snake.isSliding,
      dashing: world.snake.isDashing,
      fat: Number(world.snake.fat.toFixed(2)),
      score: Math.floor(world.score),
      meters: world.meters,
      speed: Number(world.speed.toFixed(2)),
      obstacles: world.obstacles.items.filter((o) => o.active).length,
      foods: world.foods.items.filter((f) => f.active).length,
    }),
    {
      kill: () => {
        world.snake.invulnT = 0;
        world.phase = 'dying';
        world.dyingT = 0;
      },
      feed: (n: number) => world.snake.feed(n),
      warp: (meters: number) => {
        world.distance = meters;
        world.snake.invulnT = 999; // ข้ามไปดูช่วงท้ายเกมโดยไม่ตายกลางทาง
      },
    },
  );
}
