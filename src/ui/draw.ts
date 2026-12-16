// Hàm vẽ phong cách hoạt hình: xe 1 ô nhìn từ trên xuống, hộp "?", bãi xe có tường, hạt hiệu ứng.
import { COLORS } from '../core/types.ts';

export type Rect = { x: number; y: number; w: number; h: number };

export function rrect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  if (w <= 0 || h <= 0) return;
  ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
}

/** Pha màu với trắng (amt > 0) hoặc đen (amt < 0). */
export function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) =>
    Math.round(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt)),
  );
  return `rgb(${ch[0]},${ch[1]},${ch[2]})`;
}

export interface CarStyle {
  alpha?: number;
  /** Co giãn theo chiều dài / chiều ngang xe (hiệu ứng nảy). */
  sx?: number;
  sy?: number;
  /** Viền đỏ (xe bị chặn). */
  warn?: number;
}

/**
 * Xe 1 ô nằm giữa (cx, cy), kích thước theo ô `size`, đầu xe quay theo góc `angle`
 * (0 = sang phải, PI/2 = xuống dưới). Bóng đổ luôn rơi xuống dưới màn hình.
 */
export function drawCar(ctx: CanvasRenderingContext2D, color: string, angle: number, cx: number, cy: number, size: number, style: CarStyle = {}) {
  const base = COLORS[color] ?? color;
  const L = size * 0.84 * (style.sx ?? 1); // chiều dài
  const B = size * 0.66 * (style.sy ?? 1); // bề ngang
  if (L < 2 || B < 2) return;
  ctx.save();
  ctx.globalAlpha = style.alpha ?? 1;

  // Bóng mềm dưới gầm
  ctx.fillStyle = 'rgba(15,20,45,0.25)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + size * 0.1, size * 0.4, size * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(cx, cy);
  ctx.rotate(angle);

  // Bánh xe
  ctx.fillStyle = '#272b40';
  const wl = L * 0.24, wt = B * 0.2, wx = L * 0.27;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    rrect(ctx, sx * wx - wl / 2, sy * (B / 2 - wt * 0.3) - wt / 2, wl, wt, wt / 2);
    ctx.fill();
  }

  // Thân: lớp đáy tối tạo khối rồi lớp thân
  const r = B * 0.42;
  ctx.fillStyle = shade(base, -0.3);
  rrect(ctx, -L / 2, -B / 2 + B * 0.06, L, B, r);
  ctx.fill();
  ctx.fillStyle = base;
  rrect(ctx, -L / 2, -B / 2 - B * 0.04, L, B, r);
  ctx.fill();

  // Nóc sáng và kính lái phía trước
  ctx.fillStyle = shade(base, 0.32);
  rrect(ctx, -L * 0.3, -B * 0.3, L * 0.38, B * 0.56, B * 0.18);
  ctx.fill();
  ctx.fillStyle = '#d6f3ff';
  rrect(ctx, L * 0.1, -B * 0.3, L * 0.17, B * 0.56, B * 0.14);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  rrect(ctx, L * 0.13, -B * 0.24, L * 0.05, B * 0.22, B * 0.03);
  ctx.fill();
  // Kính sau
  ctx.fillStyle = shade(base, 0.55);
  rrect(ctx, -L * 0.42, -B * 0.24, L * 0.08, B * 0.44, B * 0.06);
  ctx.fill();

  // Đèn pha
  ctx.fillStyle = '#fff4a8';
  for (const sy of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(L / 2 - B * 0.12, sy * B * 0.3 - B * 0.04, B * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }

  if (style.warn) {
    ctx.strokeStyle = `rgba(255,70,70,${style.warn})`;
    ctx.lineWidth = Math.max(2.5, B * 0.1);
    rrect(ctx, -L / 2 - 3, -B / 2 - 3, L + 6, B + 6, r + 3);
    ctx.stroke();
  }
  ctx.restore();
}

/** Hộp gỗ "?" che một xe giấu màu. */
export function drawCrate(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, scale = 1) {
  const s = size * 0.8 * scale;
  if (s < 2) return;
  const x = cx - s / 2, y = cy - s / 2;
  ctx.fillStyle = 'rgba(15,20,45,0.25)';
  rrect(ctx, x + 2, y + s * 0.1, s, s, s * 0.18);
  ctx.fill();
  ctx.fillStyle = '#a8612a';
  rrect(ctx, x, y + s * 0.06, s, s, s * 0.18);
  ctx.fill();
  ctx.fillStyle = '#e09650';
  rrect(ctx, x, y, s, s, s * 0.18);
  ctx.fill();
  ctx.strokeStyle = '#b96d2e';
  ctx.lineWidth = Math.max(1.5, s * 0.06);
  rrect(ctx, x + s * 0.1, y + s * 0.1, s * 0.8, s * 0.8, s * 0.1);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = `800 ${Math.round(s * 0.62)}px "Baloo 2", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', cx, cy + s * 0.05);
  ctx.textBaseline = 'alphabetic';
}

/**
 * Bãi xe: nền cỏ, ô đi được là mặt đường, tường là khối đá nổi.
 * Hàng cuối nối thẳng xuống dải đường dẫn tới bãi chờ.
 */
export function drawBoard(
  ctx: CanvasRenderingContext2D, tiles: string[], cols: number, rows: number,
  x: number, y: number, cell: number, roadY: number, roadH: number, roadX: number, roadW: number,
) {
  const at = (cx: number, cy: number) => (cx < 0 || cy < 0 || cx >= cols || cy >= rows ? 'void' : tiles[cy * cols + cx]);
  const pad = Math.max(10, cell * 0.3);

  // Nền cỏ quanh bãi và dải đường phía dưới
  ctx.fillStyle = '#4fae3c';
  rrect(ctx, x - pad, y - pad + 6, cols * cell + pad * 2, rows * cell + pad + 6, 24);
  ctx.fill();
  ctx.fillStyle = '#74d15a';
  rrect(ctx, x - pad, y - pad, cols * cell + pad * 2, rows * cell + pad + 4, 24);
  ctx.fill();
  ctx.fillStyle = '#585f7d';
  rrect(ctx, roadX, roadY, roadW, roadH, roadH * 0.45);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([cell * 0.22, cell * 0.18]);
  ctx.beginPath();
  ctx.moveTo(roadX + roadH * 0.5, roadY + roadH / 2);
  ctx.lineTo(roadX + roadW - roadH * 0.5, roadY + roadH / 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Mặt đường: các ô đi được, nối liền nhau
  ctx.fillStyle = '#585f7d';
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    if (at(i, j) !== 'floor') continue;
    const ext = j === rows - 1 ? roadY - (y + j * cell) + 2 : cell; // hàng cuối kéo xuống dải đường
    ctx.fillRect(x + i * cell - 0.5, y + j * cell - 0.5, cell + 1, Math.max(cell, ext) + 1);
  }
  // Tường: khối đá nổi
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    if (at(i, j) !== 'wall') continue;
    const px = x + i * cell, py = y + j * cell, ins = cell * 0.06;
    ctx.fillStyle = '#b9a58a';
    rrect(ctx, px + ins, py + ins + cell * 0.08, cell - ins * 2, cell - ins * 2, cell * 0.2);
    ctx.fill();
    ctx.fillStyle = '#efe2cc';
    rrect(ctx, px + ins, py + ins, cell - ins * 2, cell - ins * 2 - cell * 0.04, cell * 0.2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    rrect(ctx, px + cell * 0.2, py + cell * 0.16, cell * 0.36, cell * 0.12, cell * 0.06);
    ctx.fill();
  }
}

// ---------- Hạt: sao khi gom 3, pháo giấy khi thắng, khói sau xe, vụn gỗ khi hộp vỡ ----------
type Shape = 'star' | 'paper' | 'puff' | 'chip';
interface Particle {
  x: number; y: number; vx: number; vy: number; g: number;
  life: number; age: number; size: number; rot: number; vr: number;
  color: string; shape: Shape;
}

const particles: Particle[] = [];

export function burstStars(x: number, y: number, color: string, n = 16) {
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2 + Math.random() * 0.3;
    const sp = 140 + Math.random() * 180;
    particles.push({
      x, y, vx: Math.cos(t) * sp, vy: Math.sin(t) * sp - 80, g: 420,
      life: 0.6 + Math.random() * 0.35, age: 0, size: 5 + Math.random() * 6,
      rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10,
      color: i % 3 === 0 ? '#ffd23f' : i % 3 === 1 ? '#ffffff' : COLORS[color] ?? color, shape: 'star',
    });
  }
}

export function puff(x: number, y: number, size: number) {
  particles.push({
    x: x + (Math.random() - 0.5) * size * 0.2, y: y + (Math.random() - 0.5) * size * 0.2,
    vx: (Math.random() - 0.5) * 20, vy: -10 - Math.random() * 20, g: 0,
    life: 0.35 + Math.random() * 0.15, age: 0, size: size * (0.12 + Math.random() * 0.08),
    rot: 0, vr: 0, color: '#ffffff', shape: 'puff',
  });
}

export function chips(x: number, y: number, size: number) {
  for (let i = 0; i < 12; i++) {
    const t = Math.random() * Math.PI * 2;
    const sp = 80 + Math.random() * 160;
    particles.push({
      x, y, vx: Math.cos(t) * sp, vy: Math.sin(t) * sp - 120, g: 700,
      life: 0.5 + Math.random() * 0.3, age: 0, size: size * (0.08 + Math.random() * 0.08),
      rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14,
      color: i % 2 ? '#e09650' : '#a8612a', shape: 'chip',
    });
  }
}

export function confetti(width: number) {
  const palette = Object.values(COLORS);
  for (let i = 0; i < 150; i++) {
    particles.push({
      x: Math.random() * width, y: -20 - Math.random() * 220,
      vx: (Math.random() - 0.5) * 80, vy: 80 + Math.random() * 120, g: 160,
      life: 2.6 + Math.random(), age: 0, size: 6 + Math.random() * 6,
      rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12,
      color: palette[i % palette.length], shape: 'paper',
    });
  }
}

export function clearParticles() { particles.length = 0; }

function star(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const t = (i / 10) * Math.PI * 2 - Math.PI / 2;
    ctx.lineTo(Math.cos(t) * rad, Math.sin(t) * rad);
  }
  ctx.closePath();
}

export function drawParticles(ctx: CanvasRenderingContext2D, dt: number) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.age += dt;
    if (p.age >= p.life) { particles.splice(i, 1); continue; }
    p.vy += p.g * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;
    const k = p.age / p.life;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    if (p.shape === 'puff') {
      ctx.globalAlpha = 0.7 * (1 - k);
      ctx.beginPath();
      ctx.arc(0, 0, p.size * (1 + k * 1.2), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.globalAlpha = 1 - Math.max(0, (k - 0.6) / 0.4);
      if (p.shape === 'star') { star(ctx, p.size); ctx.fill(); }
      else if (p.shape === 'chip') ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      else { ctx.scale(1, Math.abs(Math.cos(p.age * 6))); ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66); }
    }
    ctx.restore();
  }
}
