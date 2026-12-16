// Phần chơi: vẽ bằng Canvas 2D, nhận chạm, gọi lõi luật. Không chứa luật chơi.
import { applyTap, cellsOf, loadLevel, newGame } from './core/rules.ts';
import { COLORS, type Car, type Level, type State } from './core/types.ts';
import type { LevelData } from './core/types.ts';

// ---------- Nạp màn: mọi file levels/*.json, sắp theo tên. Thêm file là có màn mới. ----------
const modules = import.meta.glob<LevelData>('../levels/*.json', { eager: true, import: 'default' });
const levelFiles = Object.keys(modules).sort();
const levels: (Level | Error)[] = levelFiles.map((f) => {
  try { return loadLevel(modules[f]); } catch (e) { return e as Error; }
});

// ---------- DOM ----------
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game');
const ctx = canvas.getContext('2d')!;
const ui = {
  name: $('level-name'), meta: $('level-meta'), hint: $('hint'),
  prev: $<HTMLButtonElement>('prev'), next: $<HTMLButtonElement>('next'),
  undo: $<HTMLButtonElement>('undo'), restart: $<HTMLButtonElement>('restart'),
  overlay: $('overlay'), ovTitle: $('ov-title'), ovText: $('ov-text'),
  ovUndo: $<HTMLButtonElement>('ov-undo'), ovRestart: $<HTMLButtonElement>('ov-restart'), ovNext: $<HTMLButtonElement>('ov-next'),
};

// ---------- Trạng thái phiên chơi ----------
let levelIndex = 0;
let state: State | null = null;
let history: State[] = [];
/** Hàng chờ đang hiển thị; có thể lệch state.bar trong lúc xe đang bay hoặc đang gom. */
let displayBar: number[] = [];
let eventSeq = 0;

type Rect = { x: number; y: number; w: number; h: number };
type Anim =
  | { kind: 'fly'; car: number; from: Rect; slot: number; t0: number; dur: number; event: number; matched: number[]; barAfter: number[] }
  | { kind: 'pop'; car: number; rect: Rect; t0: number; dur: number }
  | { kind: 'shake'; car: number; t0: number; dur: number }
  | { kind: 'flash'; car: number; t0: number; dur: number };
let anims: Anim[] = [];
let overlayTimer = 0;

const FLY_MS = 230, POP_MS = 170, SHAKE_MS = 260;

try { levelIndex = Math.min(Number(localStorage.getItem('carmatch.level') ?? 0) || 0, levels.length - 1); } catch { /* bộ nhớ trình duyệt không dùng được */ }

function startLevel(i: number) {
  levelIndex = (i + levels.length) % levels.length;
  try { localStorage.setItem('carmatch.level', String(levelIndex)); } catch { /* bỏ qua */ }
  const lv = levels[levelIndex];
  history = [];
  anims = [];
  hideOverlay();
  ui.name.textContent = `Màn ${levelIndex + 1}/${levels.length}`;
  if (lv instanceof Error) {
    state = null;
    ui.meta.textContent = levelFiles[levelIndex].split('/').pop() ?? '';
    ui.hint.textContent = lv.message;
  } else {
    state = newGame(lv);
    ui.name.textContent = `Màn ${levelIndex + 1}/${levels.length} · ${lv.name}`;
    ui.hint.textContent = lv.hint;
  }
  displayBar = [];
  refreshUi();
  layout();
}

function refreshUi() {
  ui.undo.disabled = history.length === 0;
  if (!state) return;
  const left = state.removed.filter((r) => !r).length;
  ui.meta.textContent = `Còn ${left} xe · ${state.moves} lượt · hàng chờ ${state.bar.length}/${state.level.slots}`;
}

// ---------- Bố cục ----------
let dpr = 1, W = 0, H = 0, cell = 40, ox = 0, oy = 0, slotSize = 40, barX = 0, barY = 0, slotGap = 6;

function layout() {
  const r = canvas.getBoundingClientRect();
  dpr = Math.min(window.devicePixelRatio || 1, 3);
  W = r.width; H = r.height;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  if (!state) return;
  const { w, h, slots } = state.level;
  const pad = 16;
  slotGap = 6;
  slotSize = Math.min(54, (Math.min(W, 520) - pad * 2 - slotGap * (slots - 1)) / slots);
  const barBlock = slotSize + 28;
  cell = Math.floor(Math.min((Math.min(W, 560) - pad * 2) / w, (H - barBlock - pad * 2) / h, 72));
  const boardH = cell * h;
  const totalH = boardH + barBlock;
  ox = Math.round((W - cell * w) / 2);
  oy = Math.round(Math.max(pad, (H - totalH) / 2));
  barX = (W - (slotSize * slots + slotGap * (slots - 1))) / 2;
  barY = oy + boardH + 24;
}

const carRect = (c: Car): Rect => {
  const vertical = c.dir === 'up' || c.dir === 'down';
  return { x: ox + c.x * cell, y: oy + c.y * cell, w: (vertical ? 1 : c.len) * cell, h: (vertical ? c.len : 1) * cell };
};
const slotRect = (i: number): Rect => ({ x: barX + i * (slotSize + slotGap), y: barY, w: slotSize, h: slotSize });

// ---------- Vẽ ----------
function roundRect(r: Rect, rad: number) {
  ctx.beginPath();
  if (r.w <= 0 || r.h <= 0) return;
  ctx.roundRect(r.x, r.y, r.w, r.h, Math.max(0, Math.min(rad, r.w / 2, r.h / 2)));
}

function drawCar(c: Car, r: Rect, opts: { inset?: number; arrow?: boolean; alpha?: number; outline?: string } = {}) {
  const ins = opts.inset ?? Math.max(3, cell * 0.08);
  const rr = { x: r.x + ins, y: r.y + ins, w: r.w - ins * 2, h: r.h - ins * 2 };
  if (rr.w <= 0 || rr.h <= 0) return;
  ctx.globalAlpha = opts.alpha ?? 1;
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  roundRect({ ...rr, y: rr.y + 3 }, 9);
  ctx.fill();
  ctx.fillStyle = COLORS[c.color];
  roundRect(rr, 9);
  ctx.fill();
  // Kính lái: dải sáng gần đầu xe để nhìn ra hướng xe ngay cả khi chưa thấy mũi tên.
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  const k = Math.min(rr.w, rr.h) * 0.22;
  const glass: Record<Car['dir'], Rect> = {
    up: { x: rr.x + 5, y: rr.y + 5, w: rr.w - 10, h: k },
    down: { x: rr.x + 5, y: rr.y + rr.h - 5 - k, w: rr.w - 10, h: k },
    left: { x: rr.x + 5, y: rr.y + 5, w: k, h: rr.h - 10 },
    right: { x: rr.x + rr.w - 5 - k, y: rr.y + 5, w: k, h: rr.h - 10 },
  };
  roundRect(glass[c.dir], 4);
  ctx.fill();
  if (opts.arrow !== false) {
    const cx = rr.x + rr.w / 2, cy = rr.y + rr.h / 2, s = Math.min(rr.w, rr.h) * 0.26;
    const ang = { up: -Math.PI / 2, down: Math.PI / 2, left: Math.PI, right: 0 }[c.dir];
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.moveTo(s, 0);
    ctx.lineTo(-s * 0.6, -s * 0.8);
    ctx.lineTo(-s * 0.6, s * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  if (opts.outline) {
    ctx.strokeStyle = opts.outline;
    ctx.lineWidth = 3;
    roundRect(rr, 9);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function frame(now: number) {
  // Đặt khung tiếp theo trước, để một lỗi vẽ không làm dừng hẳn vòng lặp.
  requestAnimationFrame(frame);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (state) render(now);
}

function render(now: number) {
  const s = state!;
  const { w, h, slots, cars } = s.level;

  // Kết thúc các hoạt ảnh đã xong; xe bay tới nơi thì gom bộ ba (nếu có).
  for (const a of anims) {
    if (a.kind === 'fly' && now - a.t0 >= a.dur && a.event === eventSeq) {
      if (a.matched.length) {
        for (const m of a.matched) {
          const idx = displayBar.indexOf(m);
          if (idx >= 0) anims.push({ kind: 'pop', car: m, rect: slotRect(idx), t0: now, dur: POP_MS });
        }
      }
      displayBar = a.barAfter.slice();
    }
  }
  anims = anims.filter((a) => now - a.t0 < a.dur);
  const flying = new Set(anims.filter((a) => a.kind === 'fly').map((a) => a.car));

  // Bãi xe
  ctx.fillStyle = '#2a2f37';
  roundRect({ x: ox - 8, y: oy - 8, w: w * cell + 16, h: h * cell + 16 }, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  for (let i = 1; i < w; i++) { ctx.beginPath(); ctx.moveTo(ox + i * cell, oy); ctx.lineTo(ox + i * cell, oy + h * cell); ctx.stroke(); }
  for (let j = 1; j < h; j++) { ctx.beginPath(); ctx.moveTo(ox, oy + j * cell); ctx.lineTo(ox + w * cell, oy + j * cell); ctx.stroke(); }

  for (const c of cars) {
    if (s.removed[c.id]) continue;
    const r = carRect(c);
    const shake = anims.find((a) => a.kind === 'shake' && a.car === c.id);
    if (shake) {
      const t = (now - shake.t0) / shake.dur;
      const off = Math.sin(t * Math.PI * 6) * (1 - t) * cell * 0.08;
      if (c.dir === 'up' || c.dir === 'down') r.y += off * (c.dir === 'up' ? -1 : 1);
      else r.x += off * (c.dir === 'left' ? -1 : 1);
    }
    const flash = anims.find((a) => a.kind === 'flash' && a.car === c.id);
    const outline = flash && Math.floor((now - flash.t0) / 90) % 2 === 0 ? '#ffffff' : undefined;
    drawCar(c, r, { outline });
  }

  // Hàng chờ
  ctx.fillStyle = '#9aa1ad';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HÀNG CHỜ', W / 2, barY - 8);
  for (let i = 0; i < slots; i++) {
    const r = slotRect(i);
    ctx.fillStyle = displayBar.length >= slots - 1 && i >= displayBar.length ? '#3a2a2e' : '#2a2f37';
    roundRect(r, 10);
    ctx.fill();
  }
  displayBar.forEach((id, i) => {
    if (flying.has(id)) return;
    drawCar({ ...cars[id], dir: 'up' }, slotRect(i), { inset: 4, arrow: false });
  });

  // Xe đang bay vào hàng chờ, xe đang gom
  for (const a of anims) {
    const t = ease((now - a.t0) / a.dur);
    if (a.kind === 'fly') {
      const to = slotRect(a.slot);
      const r = { x: lerp(a.from.x, to.x, t), y: lerp(a.from.y, to.y, t), w: lerp(a.from.w, to.w, t), h: lerp(a.from.h, to.h, t) };
      drawCar(cars[a.car], r, { inset: lerp(Math.max(3, cell * 0.08), 4, t), arrow: t < 0.5 });
    } else if (a.kind === 'pop') {
      const k = 1 + 0.25 * Math.sin(t * Math.PI) - t;
      const r = a.rect;
      const rr = { x: r.x + (r.w * (1 - k)) / 2, y: r.y + (r.h * (1 - k)) / 2, w: r.w * k, h: r.h * k };
      drawCar({ ...cars[a.car], dir: 'up' }, rr, { inset: 4 * k, arrow: false, alpha: 1 - t * 0.6 });
    }
  }
}

// ---------- Nhập liệu ----------
function carAt(px: number, py: number): number {
  if (!state) return -1;
  const gx = Math.floor((px - ox) / cell), gy = Math.floor((py - oy) / cell);
  for (const c of state.level.cars) {
    if (state.removed[c.id]) continue;
    if (cellsOf(c).some(([x, y]) => x === gx && y === gy)) return c.id;
  }
  return -1;
}

canvas.addEventListener('pointerdown', (e) => {
  if (!state || state.status !== 'playing') return;
  const r = canvas.getBoundingClientRect();
  const id = carAt(e.clientX - r.left, e.clientY - r.top);
  if (id < 0) return;
  const res = applyTap(state, id);
  const now = performance.now();
  if (res.kind === 'blocked') {
    anims = anims.filter((a) => !(a.kind === 'shake' && a.car === id) && !(a.kind === 'flash' && a.car === res.blockerId));
    anims.push({ kind: 'shake', car: id, t0: now, dur: SHAKE_MS }, { kind: 'flash', car: res.blockerId, t0: now, dur: 360 });
    navigator.vibrate?.(20);
    return;
  }
  if (res.kind !== 'moved') return;
  history.push(state);
  const from = carRect(state.level.cars[id]);
  state = res.state;
  eventSeq++;
  displayBar = res.barBefore.slice();
  anims.push({ kind: 'fly', car: id, from, slot: res.slotIndex, t0: now, dur: FLY_MS, event: eventSeq, matched: res.matched, barAfter: res.state.bar });
  refreshUi();
  scheduleOverlay();
});

function undo() {
  const prev = history.pop();
  if (!prev) return;
  state = prev;
  anims = [];
  eventSeq++;
  displayBar = state.bar.slice();
  hideOverlay();
  refreshUi();
}

// ---------- Thắng / thua ----------
function scheduleOverlay() {
  clearTimeout(overlayTimer);
  if (!state || state.status === 'playing') return;
  overlayTimer = window.setTimeout(showOverlay, FLY_MS + POP_MS + 120);
}

function showOverlay() {
  if (!state) return;
  const won = state.status === 'won';
  const last = levelIndex === levels.length - 1;
  ui.ovTitle.textContent = won ? 'Thắng!' : state.status === 'lost-full' ? 'Hàng chờ đầy' : 'Kẹt xe';
  ui.ovText.textContent = won
    ? `Dọn sạch bãi sau ${state.moves} lượt.${last ? ' Bạn đã qua hết các màn.' : ''}`
    : state.status === 'lost-full'
      ? 'Không còn chỗ trong hàng chờ. Hoàn tác vài bước hoặc chơi lại.'
      : 'Các xe còn lại chắn đường nhau, không xe nào chạy ra được.';
  ui.ovUndo.hidden = won;
  ui.ovNext.hidden = !won;
  ui.ovNext.textContent = last ? 'Về màn 1' : 'Màn tiếp';
  ui.overlay.hidden = false;
  (won ? ui.ovNext : ui.ovRestart).focus();
}

function hideOverlay() {
  clearTimeout(overlayTimer);
  ui.overlay.hidden = true;
}

// ---------- Nút & phím ----------
ui.prev.onclick = () => startLevel(levelIndex - 1);
ui.next.onclick = () => startLevel(levelIndex + 1);
ui.restart.onclick = ui.ovRestart.onclick = () => startLevel(levelIndex);
ui.undo.onclick = ui.ovUndo.onclick = undo;
ui.ovNext.onclick = () => startLevel(levelIndex + 1);
window.addEventListener('keydown', (e) => {
  if (e.key === 'r' || e.key === 'R') startLevel(levelIndex);
  else if (e.key === 'z' || e.key === 'Z' || e.key === 'Backspace') undo();
  else if (e.key === 'ArrowRight') startLevel(levelIndex + 1);
  else if (e.key === 'ArrowLeft') startLevel(levelIndex - 1);
});
new ResizeObserver(layout).observe(canvas);

startLevel(levelIndex);
requestAnimationFrame(frame);
