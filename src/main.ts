// Điều khiển game: màn hình menu, hộp thoại, vòng vẽ canvas, nhập liệu và hoạt ảnh. Luật nằm ở core/.
import '@fontsource/baloo-2/600.css';
import '@fontsource/baloo-2/700.css';
import '@fontsource/baloo-2/800.css';
import './style.css';
import { applyTap, loadLevel, movableCars, newGame, revealedSet } from './core/rules.ts';
import type { Level, LevelData, State } from './core/types.ts';
import { buzz, sfx } from './ui/audio.ts';
import { burstStars, chips, clearParticles, confetti, drawBoard, drawCar, drawCrate, drawParticles, puff, rrect } from './ui/draw.ts';
import { progress, resetProgress, saveProgress, saveSettings, settings } from './ui/storage.ts';

// ---------- Nạp màn: mọi file levels/*.json, sắp theo tên. Thêm file là có màn mới. ----------
const modules = import.meta.glob<LevelData>('../levels/*.json', { eager: true, import: 'default' });
const levelFiles = Object.keys(modules).sort();
const levelKeys = levelFiles.map((f) => f.split('/').pop()!);
const levels: (Level | Error)[] = levelFiles.map((f) => {
  try { return loadLevel(modules[f]); } catch (e) { return e as Error; }
});
progress.level = Math.min(Math.max(0, progress.level | 0), levels.length - 1);

// ---------- DOM ----------
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game');
const ctx = canvas.getContext('2d')!;
const screens = { menu: $('scr-menu'), levels: $('scr-levels'), game: $('scr-game') };
type ScreenName = keyof typeof screens;
let screen: ScreenName = 'menu';

// ---------- Trạng thái ván chơi (luật) ----------
let levelIndex = progress.level;
let state: State | null = null;
let history: State[] = [];
let undosUsed = 0;

// ---------- Trạng thái hình ảnh (tách khỏi luật: luật đổi ngay, hình chạy theo sau) ----------
type Mode = 'board' | 'drive' | 'bar' | 'pop' | 'gone';
interface Vis {
  mode: Mode;
  x: number; y: number; angle: number;
  /** Các điểm (pixel) xe còn phải đi qua trong bãi, rồi tới dải đường. */
  route: { x: number; y: number }[];
  /** Sau khi hết route: 'road' chạy ngang trên dải đường, 'down' chạy xuống ô chờ. */
  leg: 'route' | 'road' | 'down';
  tapT: number; landT: number; popT: number; shakeT: number; puffT: number;
  popFrom: number; burst: boolean;
  revealT: number; revealed: boolean;
}
let vis: Vis[] = [];
/** Thứ tự xe trong bãi chờ theo hình ảnh (gồm xe đang chạy tới và bộ ba đang chờ nổ). */
let vbar: number[] = [];
let pendingMatches: number[][] = [];
let settleT = 0;
let resultShown = false;
const POP_MS = 320;

// ---------- Màn hình & hộp thoại ----------
function show(name: ScreenName) {
  screen = name;
  for (const [k, el] of Object.entries(screens)) el.hidden = k !== name;
  if (name === 'menu') refreshMenu();
  if (name === 'levels') buildLevelGrid();
  if (name === 'game') requestAnimationFrame(() => { layout(); snapVisuals(); });
}

const modalStack: HTMLElement[] = [];
function openModal(id: string) {
  modalStack.at(-1)?.setAttribute('hidden', '');
  const el = $(id);
  el.hidden = false;
  modalStack.push(el);
  el.querySelector<HTMLButtonElement>('.btn')?.focus({ preventScroll: true });
}
function closeModal() {
  modalStack.pop()?.setAttribute('hidden', '');
  modalStack.at(-1)?.removeAttribute('hidden');
}
function closeAllModals() {
  while (modalStack.length) modalStack.pop()!.setAttribute('hidden', '');
}

function refreshMenu() {
  const started = progress.level > 0 || Object.keys(progress.stars).length > 0;
  $('play-label').textContent = started ? `Chơi tiếp · Màn ${progress.level + 1}` : 'Chơi';
}

const starsOf = (i: number) => progress.stars[levelKeys[i]] ?? 0;
const starText = (n: number) => [0, 1, 2].map((k) => `<span class="${k < n ? 'on' : ''}">★</span>`).join('');

function buildLevelGrid() {
  const grid = $('level-grid');
  grid.innerHTML = '';
  levels.forEach((lv, i) => {
    const b = document.createElement('button');
    b.className = `btn lv${i === progress.level ? ' current' : ''}`;
    b.dataset.act = 'level';
    b.dataset.i = String(i);
    b.innerHTML = `<b>${i + 1}</b><small></small><span class="mini-stars">${starText(starsOf(i))}</span>`;
    b.querySelector('small')!.textContent = lv instanceof Error ? 'Lỗi dữ liệu' : lv.name;
    grid.appendChild(b);
  });
  const total = levels.reduce((s, _, i) => s + starsOf(i), 0);
  $('star-total').textContent = `Tổng sao: ${total} / ${levels.length * 3}`;
}

// ---------- Bắt đầu màn ----------
function startLevel(i: number) {
  levelIndex = (i + levels.length) % levels.length;
  progress.level = levelIndex;
  saveProgress();
  closeAllModals();
  clearParticles();
  history = [];
  undosUsed = 0;
  const lv = levels[levelIndex];
  if (lv instanceof Error) {
    state = null;
    $('level-name').textContent = `Màn ${levelIndex + 1} · ${levelKeys[levelIndex]}`;
    $('hint').textContent = lv.message;
  } else {
    state = newGame(lv);
    $('level-name').textContent = `Màn ${levelIndex + 1} · ${lv.name}`;
    $('hint').textContent = lv.hint;
  }
  refreshHud();
  show('game');
  layout();
  snapVisuals();
}

function refreshHud() {
  $<HTMLButtonElement>('btn-undo').disabled = history.length === 0;
  if (!state) { $('level-meta').textContent = ''; return; }
  const left = state.removed.filter((r) => !r).length;
  $('level-meta').textContent = `Còn ${left} xe · ${state.moves} lượt`;
}

// ---------- Bố cục canvas ----------
let dpr = 1, W = 0, H = 0, cell = 40, ox = 0, oy = 0;
let slotSize = 40, barX = 0, barY = 0, trayY = 0, roadY = 0, roadH = 0, roadX = 0, roadW = 0;
const SLOT_GAP = 6;

function layout() {
  const r = canvas.getBoundingClientRect();
  dpr = Math.min(window.devicePixelRatio || 1, 3);
  W = r.width; H = r.height;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  if (!state) return;
  const { w, h, slots } = state.level;
  const pad = 12;
  slotSize = Math.min(58, (Math.min(W, 520) - pad * 2 - 24 - SLOT_GAP * (slots - 1)) / slots);
  const trayH = slotSize + 46;
  // Theo chiều dọc: viền cỏ 0.3 ô + bãi h ô + khe 0.2 ô + dải đường 0.85 ô + 14 + khay.
  // Chiều ngang chỉ chừa 8px mỗi bên để ô xe trên điện thoại to nhất có thể.
  cell = Math.floor(Math.min((Math.min(W, 560) - 16) / (w + 0.6), (H - pad * 2 - 14 - trayH) / (h + 1.35), 72));
  const total = cell * (h + 1.35) + 14 + trayH;
  ox = Math.round((W - cell * w) / 2);
  oy = Math.round(Math.max(pad, (H - total) / 2) + cell * 0.3);
  roadY = oy + h * cell + cell * 0.2;
  roadH = cell * 0.85;
  trayY = roadY + roadH + 14;
  barY = trayY + 30;
  barX = (W - (slotSize * slots + SLOT_GAP * (slots - 1))) / 2;
  const left = Math.min(ox - cell * 0.3, barX - 12), right = Math.max(ox + w * cell + cell * 0.3, barX - 12 + slots * slotSize + (slots - 1) * SLOT_GAP + 24);
  roadX = left; roadW = right - left;
}

const cellCenter = (x: number, y: number) => ({ x: ox + (x + 0.5) * cell, y: oy + (y + 0.5) * cell });
const slotCenter = (i: number) => ({ x: barX + i * (slotSize + SLOT_GAP) + slotSize / 2, y: barY + slotSize / 2 });
/** Chỗ của xe thứ i trong bãi chờ theo hình ảnh. Khi tạm thời nhiều xe hơn số ô (bộ ba chưa nổ xong), xe xích sát lại cho vừa khay. */
function barPos(i: number) {
  const n = vbar.length, slots = state!.level.slots;
  if (n <= slots) return slotCenter(i);
  const span = (slots - 1) * (slotSize + SLOT_GAP);
  return { x: barX + slotSize / 2 + (i * span) / (n - 1), y: barY + slotSize / 2 };
}

/** Dựng lại hình ảnh khớp với state (khi vào màn, hoàn tác, đổi kích thước). */
function snapVisuals() {
  if (!state) { vis = []; vbar = []; return; }
  const revealed = revealedSet(state);
  vbar = state.bar.slice();
  pendingMatches = [];
  settleT = 0;
  resultShown = false;
  vis = state.level.cars.map((c) => {
    const inBar = vbar.indexOf(c.id);
    const p = inBar >= 0 ? slotCenter(inBar) : cellCenter(c.x, c.y);
    return {
      mode: !state!.removed[c.id] ? 'board' : inBar >= 0 ? 'bar' : 'gone',
      x: p.x, y: p.y, angle: Math.PI / 2, route: [], leg: 'route',
      tapT: -1e9, landT: -1e9, popT: 0, shakeT: -1e9, puffT: 0, popFrom: 0, burst: false,
      revealT: 0, revealed: revealed[c.id],
    } as Vis;
  });
}

// ---------- Vòng vẽ ----------
let lastFrame = 0;
const angleTo = (a: number, b: number, k: number) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
};

function frame(now: number) {
  requestAnimationFrame(frame); // đặt trước để một lỗi vẽ không dừng vòng lặp
  const dt = Math.min(0.05, (now - (lastFrame || now)) / 1000);
  lastFrame = now;
  if (screen !== 'game') return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (state) { update(now, dt); render(now); }
  drawParticles(ctx, dt);
}

function update(now: number, dt: number) {
  const s = state!;
  const cars = s.level.cars;

  for (let id = 0; id < vis.length; id++) {
    const v = vis[id];
    if (v.mode === 'drive') {
      // Tốc độ: chạy nhanh trong bãi, nhanh hơn nữa trên dải đường.
      let budget = (v.leg === 'route' ? cell * 13 : cell * 17) * dt;
      while (budget > 0 && v.mode === 'drive') {
        let tx: number, ty: number;
        if (v.leg === 'route') {
          const p = v.route[0];
          if (!p) { v.leg = 'road'; continue; }
          tx = p.x; ty = p.y;
        } else {
          const slot = Math.max(0, vbar.indexOf(id));
          const t = barPos(slot);
          if (v.leg === 'road') { tx = t.x; ty = v.y; } else { tx = t.x; ty = t.y; }
        }
        const dx = tx - v.x, dy = ty - v.y, d = Math.hypot(dx, dy);
        if (d > 0.5) v.angle = angleTo(v.angle, Math.atan2(dy, dx), Math.min(1, dt * 22));
        if (d <= budget) {
          v.x = tx; v.y = ty; budget -= d;
          if (v.leg === 'route') v.route.shift();
          else if (v.leg === 'road') v.leg = 'down';
          else { v.mode = 'bar'; v.landT = now; v.angle = Math.PI / 2; sfx.land(); }
        } else {
          v.x += (dx / d) * budget; v.y += (dy / d) * budget; budget = 0;
        }
      }
      if (v.mode === 'drive' && now - v.puffT > 45) {
        v.puffT = now;
        puff(v.x - Math.cos(v.angle) * cell * 0.38, v.y - Math.sin(v.angle) * cell * 0.38 + cell * 0.1, cell);
      }
    } else if (v.mode === 'bar') {
      // Xe trong bãi chờ trượt tới ô của mình khi hàng xe thay đổi.
      const t = barPos(vbar.indexOf(id));
      const k = Math.min(1, dt * 16);
      v.x += (t.x - v.x) * k; v.y += (t.y - v.y) * k;
    } else if (v.mode === 'pop') {
      const t = (now - v.popT) / POP_MS;
      if (t >= 0.45 && !v.burst) {
        v.burst = true;
        burstStars(v.x, v.y - cell * 0.3, cars[id].color, 10);
      }
      if (t >= 1) { v.mode = 'gone'; vbar = vbar.filter((c) => c !== id); }
    }
    if (!v.revealed && v.revealT && now >= v.revealT) {
      v.revealed = true;
      chips(v.x, v.y, cell);
      sfx.reveal();
    }
  }

  // Bộ ba nổ khi cả 3 xe đã đậu vào bãi chờ.
  pendingMatches = pendingMatches.filter((ids) => {
    if (!ids.every((id) => vis[id].mode === 'bar' && now - vis[id].landT > 40)) return true;
    for (const id of ids) { const v = vis[id]; v.mode = 'pop'; v.popT = now; v.popFrom = v.x; v.burst = false; }
    sfx.match();
    buzz(25);
    return false;
  });

  // Ván kết thúc: chờ mọi hoạt ảnh xong rồi mới hiện kết quả.
  if (s.status !== 'playing' && !resultShown) {
    const busy = pendingMatches.length > 0 || vis.some((v) => v.mode === 'drive' || v.mode === 'pop');
    if (busy) settleT = 0;
    else if (!settleT) settleT = now;
    else if (now - settleT > 350) { resultShown = true; showResult(); }
  }
}

function render(now: number) {
  const s = state!;
  const { w, h, slots, cars, tiles } = s.level;

  drawBoard(ctx, tiles, w, h, ox, oy, cell, roadY, roadH, roadX, roadW);

  // Xe trong bãi
  for (const c of cars) {
    const v = vis[c.id];
    if (v.mode !== 'board') continue;
    const p = cellCenter(c.x, c.y);
    if (!v.revealed) {
      const rs = v.revealT && now < v.revealT ? 1 + 0.08 * Math.sin((v.revealT - now) / 30) : 1;
      drawCrate(ctx, p.x, p.y, cell, rs);
      continue;
    }
    const st = (now - v.shakeT) / 380;
    const wob = st < 1 ? Math.sin(st * Math.PI * 7) * (1 - st) * 0.35 : 0;
    const rv = (now - v.revealT) / 260;
    const pop = v.revealT && rv >= 0 && rv < 1 ? 1 + 0.3 * Math.sin(rv * Math.PI) : 1;
    drawCar(ctx, c.color, Math.PI / 2 + wob, p.x, p.y, cell, { sx: pop, sy: pop, warn: st < 1 ? 1 - st : 0 });
  }

  // Màn 1: chỉ tay vào một xe ra được cho tới lần chạm đầu tiên.
  if (levelIndex === 0 && s.moves === 0 && s.status === 'playing') drawTutorial(now, s);

  // Khay bãi chờ
  const trayX = barX - 12, trayW = slots * slotSize + (slots - 1) * SLOT_GAP + 24;
  ctx.fillStyle = '#e0a92e';
  rrect(ctx, trayX, trayY + 5, trayW, slotSize + 46, 20);
  ctx.fill();
  ctx.fillStyle = '#fff4cf';
  rrect(ctx, trayX, trayY, trayW, slotSize + 46, 20);
  ctx.fill();
  // Số ô thật đã dùng theo luật (bộ ba đã gom không tính), cũng là thứ quyết định thua.
  const filled = s.bar.length;
  ctx.fillStyle = '#9a6b00';
  ctx.font = '800 14px "Baloo 2", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`BÃI CHỜ  ${filled}/${slots}`, W / 2, trayY + 21);
  const danger = filled >= slots - 1;
  const pulse = 0.5 + 0.5 * Math.sin(now / 150);
  for (let i = 0; i < slots; i++) {
    const c = slotCenter(i);
    ctx.fillStyle = danger && i >= filled ? `rgba(255,107,107,${0.35 + 0.35 * pulse})` : '#ffe39a';
    rrect(ctx, c.x - slotSize / 2, c.y - slotSize / 2, slotSize, slotSize, 12);
    ctx.fill();
  }

  // Xe trong bãi chờ (nảy nhẹ khi vừa đậu)
  for (const id of vbar) {
    const v = vis[id];
    if (v.mode !== 'bar') continue;
    const t = (now - v.landT) / 280;
    const sq = t < 1 ? Math.sin(t * Math.PI) * (1 - t) : 0;
    drawCar(ctx, cars[id].color, v.angle, v.x, v.y, slotSize, { sx: 1 - sq * 0.25, sy: 1 + sq * 0.22 });
  }
  // Bộ ba nổ: nhảy lên, phồng to rồi biến mất
  for (const id of vbar) {
    const v = vis[id];
    if (v.mode !== 'pop') continue;
    const t = Math.min(1, (now - v.popT) / POP_MS);
    const jump = Math.sin(Math.min(1, t / 0.6) * Math.PI) * slotSize * 0.45;
    const k = t < 0.45 ? 1 + t * 0.6 : Math.max(0, 1.27 * (1 - (t - 0.45) / 0.55));
    drawCar(ctx, cars[id].color, Math.PI / 2, v.x, v.y - jump, slotSize, { sx: k, sy: k });
  }
  // Xe đang chạy vẽ trên cùng
  for (let id = 0; id < vis.length; id++) {
    const v = vis[id];
    if (v.mode !== 'drive') continue;
    const t = (now - v.tapT) / 140;
    const k = t < 1 ? 1 + 0.18 * Math.sin(t * Math.PI) : 1;
    const size = v.leg === 'down' ? cell + (slotSize - cell) * Math.min(1, Math.max(0, (v.y - trayY + 20) / 40)) : cell;
    drawCar(ctx, cars[id].color, v.angle, v.x, v.y, size, { sx: k, sy: k });
  }
}

/** Vòng sáng quanh xe và mũi tên nhấp nhô chỉ vào xe, kèm chữ "Chạm vào xe!". */
function drawTutorial(now: number, s: State) {
  const id = movableCars(s)[Math.floor(movableCars(s).length / 2)];
  if (id === undefined) return;
  const c = s.level.cars[id];
  const p = cellCenter(c.x, c.y);
  const k = (now % 1000) / 1000;
  ctx.save();
  ctx.strokeStyle = `rgba(255,255,255,${1 - k})`;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(p.x, p.y, cell * (0.45 + 0.35 * k), 0, Math.PI * 2);
  ctx.stroke();
  // Mũi tên từ phía lối ra chỉ lên xe
  const bob = Math.sin(now / 160) * cell * 0.08;
  const ay = p.y + cell * 0.62 + bob, size = cell * 0.32;
  ctx.fillStyle = '#ffd23f';
  ctx.strokeStyle = '#263357';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(p.x, ay);
  ctx.lineTo(p.x - size, ay + size);
  ctx.lineTo(p.x - size * 0.4, ay + size);
  ctx.lineTo(p.x - size * 0.4, ay + size * 1.9);
  ctx.lineTo(p.x + size * 0.4, ay + size * 1.9);
  ctx.lineTo(p.x + size * 0.4, ay + size);
  ctx.lineTo(p.x + size, ay + size);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.font = `800 ${Math.round(Math.max(15, cell * 0.3))}px "Baloo 2", system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#263357';
  ctx.fillStyle = '#ffffff';
  const tx = p.x + size * 1.3, ty = ay + size * 1.5;
  ctx.strokeText('Chạm vào xe!', tx, ty);
  ctx.fillText('Chạm vào xe!', tx, ty);
  ctx.restore();
}

// ---------- Nhập liệu ----------
canvas.addEventListener('pointerdown', (e) => {
  sfx.unlock();
  if (!state || state.status !== 'playing' || modalStack.length) return;
  const r = canvas.getBoundingClientRect();
  const gx = Math.floor((e.clientX - r.left - ox) / cell), gy = Math.floor((e.clientY - r.top - oy) / cell);
  const car = state.level.cars.find((c) => c.x === gx && c.y === gy && !state!.removed[c.id]);
  if (!car) return;
  const now = performance.now();
  const res = applyTap(state, car.id);
  if (res.kind === 'blocked') {
    vis[car.id].shakeT = now;
    sfx.honk();
    buzz(20);
    return;
  }
  if (res.kind !== 'moved') return;
  history.push(state);
  state = res.state;

  const v = vis[car.id];
  v.mode = 'drive';
  v.leg = 'route';
  v.tapT = now;
  v.revealed = true;
  const pts = res.path.slice(1).map(([x, y]) => cellCenter(x, y));
  const last = res.path.at(-1)!;
  pts.push({ x: cellCenter(last[0], last[1]).x, y: roadY + roadH / 2 });
  v.route = pts;

  // Chỗ đậu theo hình ảnh: sau xe cùng màu cuối cùng.
  const color = car.color;
  let at = vbar.length;
  for (let i = vbar.length - 1; i >= 0; i--) if (state.level.cars[vbar[i]].color === color) { at = i + 1; break; }
  vbar.splice(at, 0, car.id);
  if (res.matched.length) pendingMatches.push(res.matched.slice());

  // Hộp "?" vừa có đường ra thì vỡ sau một nhịp, như bị xe vừa đi làm lộ ra.
  const rev = revealedSet(state);
  rev.forEach((ok, id) => { if (ok && !vis[id].revealed && !vis[id].revealT) vis[id].revealT = now + 160; });

  sfx.go();
  refreshHud();
});

function undo() {
  const prev = history.pop();
  if (!prev) return;
  closeAllModals();
  state = prev;
  undosUsed++;
  clearParticles();
  snapVisuals();
  sfx.click();
  refreshHud();
}

// ---------- Kết quả ----------
function showResult() {
  if (!state || state.status === 'playing') return;
  const won = state.status === 'won';
  const last = levelIndex === levels.length - 1;
  const starsEl = $('res-stars');
  const icons = [...starsEl.querySelectorAll('i')];
  icons.forEach((el) => el.classList.remove('on'));
  starsEl.hidden = !won;
  $('res-next').hidden = !won;
  $('res-undo').hidden = won;
  if (won) {
    const stars = undosUsed === 0 ? 3 : undosUsed <= 2 ? 2 : 1;
    const key = levelKeys[levelIndex];
    progress.stars[key] = Math.max(progress.stars[key] ?? 0, stars);
    if (!last) progress.level = levelIndex + 1;
    saveProgress();
    $('res-title').textContent = stars === 3 ? 'Tuyệt vời!' : stars === 2 ? 'Giỏi lắm!' : 'Qua màn rồi!';
    $('res-text').textContent = last
      ? `Bạn đã qua hết ${levels.length} màn sau ${state.moves} lượt!`
      : `Dọn sạch bãi sau ${state.moves} lượt${undosUsed ? `, hoàn tác ${undosUsed} lần` : ', không cần hoàn tác'}.`;
    $('res-next').textContent = last ? 'Về màn 1' : 'Màn tiếp';
    confetti(W);
    sfx.win();
    icons.slice(0, stars).forEach((el, i) => setTimeout(() => { el.classList.add('on'); sfx.star(i); }, 350 + i * 260));
  } else {
    $('res-title').textContent = state.status === 'lost-full' ? 'Bãi chờ đầy rồi!' : 'Ôi, kẹt xe rồi!';
    $('res-text').textContent = state.status === 'lost-full'
      ? 'Không còn chỗ cho xe mới. Hoàn tác một bước hoặc chơi lại nhé.'
      : 'Các xe còn lại chắn đường nhau, không xe nào chạy ra được.';
    sfx.lose();
    buzz(120);
  }
  openModal('mdl-result');
}

// ---------- Nút ----------
function syncSettingsUi() {
  $<HTMLInputElement>('set-sound').checked = settings.sound;
  $<HTMLInputElement>('set-vibrate').checked = settings.vibrate;
  $('pause-sound').textContent = `Âm thanh: ${settings.sound ? 'Bật' : 'Tắt'}`;
}

let resetArmed = false;
document.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!btn || (btn as HTMLButtonElement).disabled) return;
  sfx.unlock();
  const act = btn.dataset.act!;
  if (act !== 'reset' && resetArmed) { resetArmed = false; $('btn-reset').textContent = 'Xóa tiến độ'; }
  if (act !== 'undo') sfx.click();
  switch (act) {
    case 'play': startLevel(progress.level); break;
    case 'levels': closeAllModals(); show('levels'); break;
    case 'level': startLevel(Number(btn.dataset.i)); break;
    case 'menu': closeAllModals(); show('menu'); break;
    case 'help': openModal('mdl-help'); break;
    case 'settings': syncSettingsUi(); openModal('mdl-settings'); break;
    case 'pause': syncSettingsUi(); openModal('mdl-pause'); break;
    case 'resume': case 'close': closeModal(); break;
    case 'undo': undo(); break;
    case 'restart': startLevel(levelIndex); break;
    case 'next': startLevel(levelIndex + 1); break;
    case 'toggle-sound':
      settings.sound = !settings.sound; saveSettings(); syncSettingsUi(); sfx.click(); break;
    case 'reset':
      if (!resetArmed) { resetArmed = true; btn.textContent = 'Bấm lần nữa để xóa'; }
      else { resetArmed = false; resetProgress(); btn.textContent = 'Đã xóa tiến độ'; levelIndex = 0; refreshMenu(); }
      break;
  }
});

$<HTMLInputElement>('set-sound').addEventListener('change', (e) => {
  settings.sound = (e.target as HTMLInputElement).checked; saveSettings(); syncSettingsUi(); sfx.click();
});
$<HTMLInputElement>('set-vibrate').addEventListener('change', (e) => {
  settings.vibrate = (e.target as HTMLInputElement).checked; saveSettings(); buzz(30);
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (modalStack.length) { if ($('mdl-result').hidden) closeModal(); }
    else if (screen === 'game') { syncSettingsUi(); openModal('mdl-pause'); }
    else if (screen === 'levels') show('menu');
    return;
  }
  if (screen !== 'game' || (modalStack.length && $('mdl-result').hidden)) return;
  const k = e.key.toLowerCase();
  if (k === 'r') startLevel(levelIndex);
  else if (k === 'z' || e.key === 'Backspace') undo();
  else if (e.key === 'ArrowRight') startLevel(levelIndex + 1);
  else if (e.key === 'ArrowLeft') startLevel(levelIndex - 1);
});

// Đổi kích thước: tính lại bố cục, đưa mọi xe về đúng chỗ (xe đang chạy coi như đã tới nơi).
new ResizeObserver(() => {
  const busy = vis.some((v) => v.mode === 'drive' || v.mode === 'pop');
  layout();
  if (state && (busy || vis.length)) {
    const keepRes = resultShown;
    snapVisuals();
    resultShown = keepRes;
  }
}).observe(canvas);

// ---------- Logo xe ở menu ----------
function drawLogo() {
  const c = $<HTMLCanvasElement>('logo-cars');
  const k = Math.min(window.devicePixelRatio || 1, 3);
  c.width = 240 * k; c.height = 72 * k;
  const g = c.getContext('2d')!;
  g.scale(k, k);
  drawCar(g, 'red', 0, 50, 38, 64);
  drawCar(g, 'yellow', Math.PI / 2, 120, 36, 64);
  drawCar(g, 'blue', Math.PI, 190, 38, 64);
}

drawLogo();
show('menu');
requestAnimationFrame(frame);
