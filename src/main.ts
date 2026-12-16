// Điều khiển game: các màn hình menu, hộp thoại, vòng vẽ canvas và nhập liệu. Luật nằm ở core/.
import '@fontsource/baloo-2/600.css';
import '@fontsource/baloo-2/700.css';
import '@fontsource/baloo-2/800.css';
import './style.css';
import { applyTap, cellsOf, loadLevel, newGame } from './core/rules.ts';
import type { Car, Level, LevelData, State } from './core/types.ts';
import { buzz, sfx } from './ui/audio.ts';
import { burstStars, clearParticles, confetti, drawCar, drawLot, drawParticles, rrect, type Rect } from './ui/draw.ts';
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

// ---------- Trạng thái ván chơi ----------
let levelIndex = progress.level;
let state: State | null = null;
let history: State[] = [];
let undosUsed = 0;
let displayBar: number[] = [];
let eventSeq = 0;
let resultTimer = 0;

type Anim =
  | { kind: 'fly'; car: number; from: Rect; slot: number; t0: number; dur: number; event: number; matched: number[]; barAfter: number[] }
  | { kind: 'pop'; car: number; rect: Rect; t0: number; dur: number }
  | { kind: 'shake'; car: number; t0: number; dur: number }
  | { kind: 'flash'; car: number; t0: number; dur: number };
let anims: Anim[] = [];
const FLY_MS = 260, POP_MS = 200, SHAKE_MS = 280;

// ---------- Màn hình & hộp thoại ----------
function show(name: ScreenName) {
  screen = name;
  for (const [k, el] of Object.entries(screens)) el.hidden = k !== name;
  if (name === 'menu') refreshMenu();
  if (name === 'levels') buildLevelGrid();
  if (name === 'game') requestAnimationFrame(layout);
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
  clearTimeout(resultTimer);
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
    const name = lv instanceof Error ? 'Lỗi dữ liệu' : lv.name;
    b.innerHTML = `<b>${i + 1}</b><small></small><span class="mini-stars">${starText(starsOf(i))}</span>`;
    b.querySelector('small')!.textContent = name;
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
  anims = [];
  displayBar = [];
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
}

function refreshHud() {
  $<HTMLButtonElement>('btn-undo').disabled = history.length === 0;
  if (!state) { $('level-meta').textContent = ''; return; }
  const left = state.removed.filter((r) => !r).length;
  $('level-meta').textContent = `Còn ${left} xe · ${state.moves} lượt`;
}

// ---------- Bố cục canvas ----------
let dpr = 1, W = 0, H = 0, cell = 40, ox = 0, oy = 0, slotSize = 40, barX = 0, barY = 0;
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
  slotSize = Math.min(56, (Math.min(W, 520) - pad * 2 - 24 - SLOT_GAP * (slots - 1)) / slots);
  const trayH = slotSize + 46;
  // Chừa chỗ cho viền cỏ (~0.28 ô mỗi bên).
  cell = Math.floor(Math.min((Math.min(W, 560) - pad * 2) / (w + 0.6), (H - trayH - pad * 2 - 14) / (h + 0.6), 74));
  const border = Math.max(12, cell * 0.28);
  const totalH = h * cell + border * 2 + 14 + trayH;
  ox = Math.round((W - cell * w) / 2);
  oy = Math.round(Math.max(pad, (H - totalH) / 2) + border);
  barX = (W - (slotSize * slots + SLOT_GAP * (slots - 1))) / 2;
  barY = oy + h * cell + border + 14 + 30;
}

const carRect = (c: Car): Rect => {
  const v = c.dir === 'up' || c.dir === 'down';
  return { x: ox + c.x * cell, y: oy + c.y * cell, w: (v ? 1 : c.len) * cell, h: (v ? c.len : 1) * cell };
};
const slotRect = (i: number): Rect => ({ x: barX + i * (slotSize + SLOT_GAP), y: barY, w: slotSize, h: slotSize });
const miniRect = (r: Rect): Rect => ({ x: r.x, y: r.y + r.h * 0.16, w: r.w, h: r.h * 0.68 });

// ---------- Vẽ ----------
const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
let lastFrame = 0;

function frame(now: number) {
  requestAnimationFrame(frame); // đặt trước để một lỗi vẽ không dừng vòng lặp
  const dt = Math.min(0.05, (now - (lastFrame || now)) / 1000);
  lastFrame = now;
  if (screen !== 'game') return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (state) render(now);
  drawParticles(ctx, dt);
}

function render(now: number) {
  const s = state!;
  const { w, h, slots, cars } = s.level;

  // Xe bay tới hàng chờ xong thì gom bộ ba, bắn sao.
  for (const a of anims) {
    if (a.kind === 'fly' && now - a.t0 >= a.dur && a.event === eventSeq) {
      a.event = -1;
      if (a.matched.length) {
        for (const m of a.matched) {
          const idx = displayBar.indexOf(m);
          if (idx < 0) continue;
          const r = slotRect(idx);
          anims.push({ kind: 'pop', car: m, rect: r, t0: now, dur: POP_MS });
          burstStars(r.x + r.w / 2, r.y + r.h / 2, cars[m].color);
        }
        sfx.match();
        buzz(25);
      }
      displayBar = a.barAfter.slice();
    }
  }
  anims = anims.filter((a) => now - a.t0 < a.dur);
  const flying = new Set(anims.filter((a) => a.kind === 'fly').map((a) => a.car));

  drawLot(ctx, ox, oy, w, h, cell);

  for (const c of cars) {
    if (s.removed[c.id]) continue;
    const r = carRect(c);
    const sh = anims.find((a) => a.kind === 'shake' && a.car === c.id);
    if (sh) {
      const t = (now - sh.t0) / sh.dur;
      const off = Math.sin(t * Math.PI * 6) * (1 - t) * cell * 0.1;
      if (c.dir === 'up' || c.dir === 'down') r.y += off * (c.dir === 'up' ? -1 : 1);
      else r.x += off * (c.dir === 'left' ? -1 : 1);
    }
    const fl = anims.find((a) => a.kind === 'flash' && a.car === c.id);
    drawCar(ctx, c.color, c.dir, r, { glow: !!fl && Math.floor((now - fl.t0) / 100) % 2 === 0 });
  }

  // Khay bãi chờ
  const trayX = barX - 12, trayW = slots * slotSize + (slots - 1) * SLOT_GAP + 24;
  ctx.fillStyle = '#e0a92e';
  rrect(ctx, trayX, barY - 34 + 5, trayW, slotSize + 46, 20);
  ctx.fill();
  ctx.fillStyle = '#fff4cf';
  rrect(ctx, trayX, barY - 34, trayW, slotSize + 46, 20);
  ctx.fill();
  ctx.fillStyle = '#9a6b00';
  ctx.font = '800 14px "Baloo 2", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`BÃI CHỜ  ${displayBar.length}/${slots}`, W / 2, barY - 12);
  const danger = displayBar.length >= slots - 1;
  const pulse = 0.5 + 0.5 * Math.sin(now / 160);
  for (let i = 0; i < slots; i++) {
    const r = slotRect(i);
    const empty = i >= displayBar.length;
    ctx.fillStyle = danger && empty ? `rgba(255,107,107,${0.35 + 0.35 * pulse})` : '#ffe39a';
    rrect(ctx, r.x, r.y, r.w, r.h, 12);
    ctx.fill();
  }
  displayBar.forEach((id, i) => {
    if (!flying.has(id)) drawCar(ctx, cars[id].color, 'right', miniRect(slotRect(i)));
  });

  for (const a of anims) {
    const t = ease((now - a.t0) / a.dur);
    if (a.kind === 'fly') {
      const to = miniRect(slotRect(a.slot));
      // Đi theo đường cong nhẹ cho vui mắt.
      const lift = Math.sin(t * Math.PI) * cell * 0.6;
      const r = { x: lerp(a.from.x, to.x, t), y: lerp(a.from.y, to.y, t) - lift, w: lerp(a.from.w, to.w, t), h: lerp(a.from.h, to.h, t) };
      drawCar(ctx, cars[a.car].color, t < 0.55 ? cars[a.car].dir : 'right', r);
    } else if (a.kind === 'pop') {
      const k = Math.max(0, 1 + 0.35 * Math.sin(t * Math.PI) - t);
      drawCar(ctx, cars[a.car].color, 'right', miniRect(a.rect), { scale: k, alpha: 1 - t * 0.5 });
    }
  }
}

// ---------- Nhập liệu ----------
function carAt(px: number, py: number): number {
  if (!state) return -1;
  const gx = Math.floor((px - ox) / cell), gy = Math.floor((py - oy) / cell);
  for (const c of state.level.cars) {
    if (!state.removed[c.id] && cellsOf(c).some(([x, y]) => x === gx && y === gy)) return c.id;
  }
  return -1;
}

canvas.addEventListener('pointerdown', (e) => {
  sfx.unlock();
  if (!state || state.status !== 'playing' || modalStack.length) return;
  const r = canvas.getBoundingClientRect();
  const id = carAt(e.clientX - r.left, e.clientY - r.top);
  if (id < 0) return;
  const res = applyTap(state, id);
  const now = performance.now();
  if (res.kind === 'blocked') {
    anims = anims.filter((a) => !(a.kind === 'shake' && a.car === id) && !(a.kind === 'flash' && a.car === res.blockerId));
    anims.push({ kind: 'shake', car: id, t0: now, dur: SHAKE_MS }, { kind: 'flash', car: res.blockerId, t0: now, dur: 420 });
    sfx.honk();
    buzz(20);
    return;
  }
  if (res.kind !== 'moved') return;
  history.push(state);
  const from = carRect(state.level.cars[id]);
  state = res.state;
  eventSeq++;
  displayBar = res.barBefore.slice();
  anims.push({ kind: 'fly', car: id, from, slot: res.slotIndex, t0: now, dur: FLY_MS, event: eventSeq, matched: res.matched, barAfter: res.state.bar });
  sfx.go();
  refreshHud();
  if (state.status !== 'playing') resultTimer = window.setTimeout(showResult, FLY_MS + POP_MS + 250);
});

function undo() {
  const prev = history.pop();
  if (!prev) return;
  closeAllModals();
  state = prev;
  undosUsed++;
  anims = [];
  eventSeq++;
  displayBar = state.bar.slice();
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
  if (!['undo'].includes(act)) sfx.click();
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
new ResizeObserver(layout).observe(canvas);

// ---------- Logo xe ở menu ----------
function drawLogo() {
  const c = $<HTMLCanvasElement>('logo-cars');
  const k = Math.min(window.devicePixelRatio || 1, 3);
  c.width = 240 * k; c.height = 72 * k;
  const g = c.getContext('2d')!;
  g.scale(k, k);
  drawCar(g, 'red', 'right', { x: 4, y: 16, w: 88, h: 44 });
  drawCar(g, 'yellow', 'up', { x: 98, y: 0, w: 44, h: 72 });
  drawCar(g, 'blue', 'left', { x: 148, y: 16, w: 88, h: 44 });
}

drawLogo();
show('menu');
requestAnimationFrame(frame);
