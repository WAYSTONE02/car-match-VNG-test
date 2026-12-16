// Hàm vẽ phong cách hoạt hình: xe bo tròn có bánh, đèn, kính; bãi xe viền cỏ; hạt sao và pháo giấy.
import { COLORS, type Dir } from '../core/types.ts';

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

const ANGLE: Record<Dir, number> = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };

export interface CarStyle {
  alpha?: number;
  /** Viền sáng nhấp nháy (xe đang chắn đường). */
  glow?: boolean;
  /** Xe đang được chạm thử (hơi phồng lên). */
  scale?: number;
}

/**
 * Vẽ một chiếc xe nằm gọn trong rect, đầu xe quay theo dir.
 * Phần nổi khối (đáy tối) vẽ theo màn hình để mọi xe như được chiếu sáng từ trên xuống.
 */
export function drawCar(ctx: CanvasRenderingContext2D, color: string, dir: Dir, rect: Rect, style: CarStyle = {}) {
  const base = COLORS[color] ?? color;
  const s = style.scale ?? 1;
  const pad = Math.min(rect.w, rect.h) * 0.1;
  const w = (rect.w - pad * 2) * s, h = (rect.h - pad * 2) * s;
  if (w <= 2 || h <= 2) return;
  const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;
  const horizontal = dir === 'left' || dir === 'right';
  const L = horizontal ? w : h; // chiều dài xe
  const B = horizontal ? h : w; // bề ngang xe
  const lift = Math.max(2, B * 0.07);

  ctx.save();
  ctx.globalAlpha = style.alpha ?? 1;

  // Bóng đổ mềm dưới gầm
  ctx.fillStyle = 'rgba(20,30,60,0.22)';
  rrect(ctx, cx - w / 2 + 2, cy - h / 2 + lift * 1.8, w, h, B * 0.36);
  ctx.fill();

  ctx.translate(cx, cy);
  ctx.rotate(ANGLE[dir]);

  // Bánh xe thò ra hai bên
  const wl = Math.min(L * 0.2, B * 0.42), wt = B * 0.16;
  ctx.fillStyle = '#2f3347';
  const wx = L > B * 1.3 ? L * 0.3 : L * 0.24;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    rrect(ctx, sx * wx - wl / 2, sy * (B / 2 - wt * 0.35) - wt / 2, wl, wt, wt / 2);
    ctx.fill();
  }

  // Thân xe: lớp đáy tối tạo khối, rồi lớp thân
  const bodyB = B * 0.86;
  ctx.fillStyle = shade(base, -0.28);
  rrect(ctx, -L / 2, -bodyB / 2 + lift * 0.5, L, bodyB, bodyB * 0.38);
  ctx.fill();
  ctx.fillStyle = base;
  rrect(ctx, -L / 2, -bodyB / 2 - lift * 0.5, L, bodyB, bodyB * 0.38);
  ctx.fill();

  // Nóc xe sáng hơn
  const roofL = L * 0.46, roofB = bodyB * 0.62;
  const roofX = -L * 0.3;
  ctx.fillStyle = shade(base, 0.28);
  rrect(ctx, roofX, -roofB / 2 - lift * 0.5, roofL, roofB, roofB * 0.32);
  ctx.fill();

  // Kính lái phía đầu xe
  const glassX = roofX + roofL + L * 0.02, glassL = L * 0.13;
  ctx.fillStyle = '#d4f1ff';
  rrect(ctx, glassX, -roofB / 2 - lift * 0.5, glassL, roofB, Math.min(glassL, roofB) * 0.4);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  rrect(ctx, glassX + glassL * 0.2, -roofB / 2 - lift * 0.5 + roofB * 0.12, glassL * 0.25, roofB * 0.4, glassL * 0.12);
  ctx.fill();

  // Đèn pha
  const lr = Math.max(1.5, bodyB * 0.09);
  ctx.fillStyle = '#fff3a3';
  for (const sy of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(L / 2 - lr * 1.5, sy * bodyB * 0.3 - lift * 0.5, lr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mũi tên trên nóc chỉ hướng chạy
  const a = Math.min(roofL, roofB) * 0.32;
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  const ax = roofX + roofL / 2 + a * 0.3, ay = -lift * 0.5;
  ctx.moveTo(ax + a * 0.7, ay);
  ctx.lineTo(ax - a * 0.5, ay - a * 0.75);
  ctx.lineTo(ax - a * 0.5, ay + a * 0.75);
  ctx.closePath();
  ctx.fill();

  if (style.glow) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(3, B * 0.08);
    rrect(ctx, -L / 2 - 2, -bodyB / 2 - lift * 0.5 - 2, L + 4, bodyB + 4, bodyB * 0.4);
    ctx.stroke();
  }
  ctx.restore();
}

/** Bãi xe: viền cỏ có hoa, mặt nhựa đường, vạch kẻ ô đỗ. */
export function drawLot(ctx: CanvasRenderingContext2D, x: number, y: number, cols: number, rows: number, cell: number) {
  const border = Math.max(12, cell * 0.28);
  const W = cols * cell, H = rows * cell;
  // Cỏ
  ctx.fillStyle = '#4fae3c';
  rrect(ctx, x - border, y - border + 6, W + border * 2, H + border * 2, 26);
  ctx.fill();
  ctx.fillStyle = '#74d15a';
  rrect(ctx, x - border, y - border, W + border * 2, H + border * 2, 26);
  ctx.fill();
  // Hoa nhỏ trên viền cỏ, vị trí cố định theo kích thước bãi
  const flowers = [[0.08, -0.5], [0.55, -0.5], [0.92, -0.5], [-0.5, 0.3], [1.5, 0.62], [0.3, 1.5], [0.78, 1.5]];
  for (const [fx, fy] of flowers) {
    const px = fx < 0 ? x - border / 2 : fx > 1 ? x + W + border / 2 : x + W * fx;
    const py = fy < 0 ? y - border / 2 : fy > 1 ? y + H + border / 2 : y + H * fy;
    const r = border * 0.24;
    ctx.fillStyle = '#ffffff';
    for (let k = 0; k < 5; k++) {
      const t = (k / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(px + Math.cos(t) * r, py + Math.sin(t) * r, r * 0.75, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffc93c';
    ctx.beginPath();
    ctx.arc(px, py, r * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
  // Mặt đường
  ctx.fillStyle = '#6d7891';
  rrect(ctx, x - 4, y - 4, W + 8, H + 8, 16);
  ctx.fill();
  // Vạch ô đỗ nét đứt
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  ctx.setLineDash([cell * 0.14, cell * 0.12]);
  for (let i = 1; i < cols; i++) { ctx.beginPath(); ctx.moveTo(x + i * cell, y + 6); ctx.lineTo(x + i * cell, y + H - 6); ctx.stroke(); }
  for (let j = 1; j < rows; j++) { ctx.beginPath(); ctx.moveTo(x + 6, y + j * cell); ctx.lineTo(x + W - 6, y + j * cell); ctx.stroke(); }
  ctx.setLineDash([]);
}

// ---------- Hạt: sao khi gom 3, pháo giấy khi thắng ----------
interface Particle {
  x: number; y: number; vx: number; vy: number; g: number;
  life: number; age: number; size: number; rot: number; vr: number;
  color: string; shape: 'star' | 'paper';
}

const particles: Particle[] = [];

export function burstStars(x: number, y: number, color: string) {
  for (let i = 0; i < 14; i++) {
    const t = (i / 14) * Math.PI * 2 + Math.random() * 0.3;
    const sp = 120 + Math.random() * 160;
    particles.push({
      x, y, vx: Math.cos(t) * sp, vy: Math.sin(t) * sp - 60, g: 380,
      life: 0.7 + Math.random() * 0.3, age: 0, size: 6 + Math.random() * 6,
      rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10,
      color: i % 3 === 0 ? '#ffd23f' : COLORS[color] ?? color, shape: 'star',
    });
  }
}

export function confetti(width: number) {
  const palette = Object.values(COLORS);
  for (let i = 0; i < 140; i++) {
    particles.push({
      x: Math.random() * width, y: -20 - Math.random() * 200,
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
    const fade = 1 - Math.max(0, (p.age - p.life * 0.6) / (p.life * 0.4));
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    if (p.shape === 'star') { star(ctx, p.size); ctx.fill(); }
    else { ctx.scale(1, Math.abs(Math.cos(p.age * 6))); ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66); }
    ctx.restore();
  }
}

export const hasParticles = () => particles.length > 0;
