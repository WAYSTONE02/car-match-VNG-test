// Lõi luật Car Match. Hàm thuần: nhận state, trả state mới. Dùng chung cho game, test và solver.
//
// Luật:
// - Mỗi xe chiếm 1 ô. Bãi có tường. Lối ra là cạnh dưới của bãi.
// - Chạm xe: nếu có đường qua các ô trống (đi 4 hướng) tới hàng cuối thì xe chạy ra và vào bãi chờ;
//   nếu không thì xe chỉ rung.
// - Trong bãi chờ, đủ 3 xe cùng màu thì cả 3 biến mất.
// - Thắng: bãi trống và bãi chờ trống.
// - Thua: bãi chờ đầy mà không gom được, hoặc còn xe nhưng không xe nào ra được (kẹt).
// - Xe giấu màu (hộp "?") lộ màu khi có đường ra; luật chạy ra giống xe thường.

import { COLOR_KEYS, type Car, type Cell, type Level, type LevelData, type State, type TapResult, type Tile } from './types.ts';

const STEPS: Cell[] = [[0, 1], [-1, 0], [1, 0], [0, -1]];

/** Kiểm tra dữ liệu màn, trả danh sách lỗi dễ đọc (rỗng = hợp lệ). */
export function validateLevel(data: unknown): string[] {
  const errors: string[] = [];
  const d = data as Partial<LevelData>;
  if (!d || typeof d !== 'object') return ['File màn không phải một object JSON'];
  if (typeof d.name !== 'string' || !d.name) errors.push('Thiếu "name"');
  if (!Number.isInteger(d.slots) || d.slots! < 3 || d.slots! > 10) errors.push('"slots" phải là số nguyên 3–10');
  if (!Array.isArray(d.map) || d.map.length < 1 || d.map.some((r) => typeof r !== 'string')) {
    errors.push('"map" phải là mảng các chuỗi, mỗi chuỗi là một hàng');
    return errors;
  }
  const w = d.map[0].length, h = d.map.length;
  if (w < 1 || w > 12 || h > 14) errors.push(`Bản đồ ${w}×${h} vượt giới hạn 12 cột × 14 hàng`);
  d.map.forEach((row, y) => { if (row.length !== w) errors.push(`Hàng ${y} dài ${row.length} ký tự, phải bằng hàng đầu (${w})`); });
  if (errors.length) return errors;

  const counts = new Map<string, number>();
  let cars = 0;
  d.map.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '#' || ch === '.' || ch === ' ') return;
    const color = COLOR_KEYS[ch.toUpperCase()];
    if (!color) { errors.push(`Ký tự "${ch}" ở cột ${x}, hàng ${y} không hợp lệ (dùng # . khoảng trắng hoặc ${Object.keys(COLOR_KEYS).join('')})`); return; }
    counts.set(color, (counts.get(color) ?? 0) + 1);
    cars++;
  }));
  if (cars === 0) errors.push('Màn không có xe nào');
  if (cars > 52) errors.push(`Màn có ${cars} xe, tối đa 52`);
  for (const [color, n] of counts) if (n % 3 !== 0) errors.push(`Màu ${color} có ${n} xe, phải là bội số của 3`);
  if (![...d.map[h - 1]].some((ch) => ch !== '#' && ch !== ' ')) errors.push('Hàng cuối phải có ít nhất một ô đi được (lối ra ở cạnh dưới)');
  if (errors.length) return errors;

  // Mỗi xe phải nối được tới lối ra khi bãi trống, nếu không xe đó bị nhốt vĩnh viễn.
  const walk = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && d.map![y][x] !== '#' && d.map![y][x] !== ' ';
  const seen = new Set<string>();
  const stack: Cell[] = [];
  for (let x = 0; x < w; x++) if (walk(x, h - 1)) { seen.add(`${x},${h - 1}`); stack.push([x, h - 1]); }
  while (stack.length) {
    const [x, y] = stack.pop()!;
    for (const [dx, dy] of STEPS) {
      const k = `${x + dx},${y + dy}`;
      if (walk(x + dx, y + dy) && !seen.has(k)) { seen.add(k); stack.push([x + dx, y + dy]); }
    }
  }
  d.map.forEach((row, y) => [...row].forEach((ch, x) => {
    if (COLOR_KEYS[ch.toUpperCase()] && !seen.has(`${x},${y}`)) errors.push(`Xe ở cột ${x}, hàng ${y} bị tường nhốt, không bao giờ ra được`);
  }));
  return errors;
}

export function loadLevel(data: LevelData): Level {
  const errors = validateLevel(data);
  if (errors.length) throw new Error(`Màn "${data?.name ?? '?'}" không hợp lệ:\n- ${errors.join('\n- ')}`);
  const h = data.map.length, w = data.map[0].length;
  const tiles: Tile[] = [];
  const cars: Car[] = [];
  data.map.forEach((row, y) => [...row].forEach((ch, x) => {
    tiles.push(ch === '#' ? 'wall' : ch === ' ' ? 'void' : 'floor');
    if (ch !== '#' && ch !== ' ' && ch !== '.')
      cars.push({ id: cars.length, x, y, color: COLOR_KEYS[ch.toUpperCase()], hidden: ch !== ch.toUpperCase() });
  }));
  return { name: data.name, hint: data.hint ?? '', w, h, slots: data.slots, tiles, cars };
}

export function newGame(level: Level): State {
  return { level, removed: level.cars.map(() => false), bar: [], moves: 0, status: 'playing' };
}

/** Bảng ô -> id xe còn trong bãi (-1 nếu trống). */
function occupancy(state: State): Int16Array {
  const { w, h, cars } = state.level;
  const occ = new Int16Array(w * h).fill(-1);
  for (const c of cars) if (!state.removed[c.id]) occ[c.y * w + c.x] = c.id;
  return occ;
}

/**
 * Đánh dấu các ô trống nối được với lối ra (loang từ hàng cuối).
 * Xe ra được khi nằm ở hàng cuối hoặc kề một ô đã đánh dấu.
 */
function exitReach(state: State, occ = occupancy(state)): Uint8Array {
  const { w, h, tiles } = state.level;
  const seen = new Uint8Array(w * h);
  const queue: number[] = [];
  for (let x = 0; x < w; x++) {
    const i = (h - 1) * w + x;
    if (tiles[i] === 'floor' && occ[i] === -1) { seen[i] = 1; queue.push(i); }
  }
  while (queue.length) {
    const i = queue.pop()!;
    const x = i % w, y = (i - x) / w;
    for (const [dx, dy] of STEPS) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (!seen[j] && tiles[j] === 'floor' && occ[j] === -1) { seen[j] = 1; queue.push(j); }
    }
  }
  return seen;
}

function touchesExit(level: Level, car: Car, reach: Uint8Array): boolean {
  const { w, h } = level;
  if (car.y === h - 1) return true;
  for (const [dx, dy] of STEPS) {
    const nx = car.x + dx, ny = car.y + dy;
    if (nx >= 0 && ny >= 0 && nx < w && ny < h && reach[ny * w + nx]) return true;
  }
  return false;
}

export function movableCars(state: State): number[] {
  const reach = exitReach(state);
  return state.level.cars.filter((c) => !state.removed[c.id] && touchesExit(state.level, c, reach)).map((c) => c.id);
}

export function canExit(state: State, id: number): boolean {
  return !state.removed[id] && touchesExit(state.level, state.level.cars[id], exitReach(state));
}

/** Xe giấu màu đã lộ chưa: lộ khi đã có đường ra (hoặc đã rời bãi). */
export function isRevealed(state: State, id: number, reach?: Uint8Array): boolean {
  const car = state.level.cars[id];
  if (!car.hidden || state.removed[id]) return true;
  return touchesExit(state.level, car, reach ?? exitReach(state));
}

export function revealedSet(state: State): boolean[] {
  const reach = exitReach(state);
  return state.level.cars.map((c) => isRevealed(state, c.id, reach));
}

/** Đường ngắn nhất từ ô của xe tới hàng cuối qua ô trống, hoặc null nếu không có. */
export function findPath(state: State, id: number): Cell[] | null {
  const { w, h, tiles } = state.level;
  const car = state.level.cars[id];
  const occ = occupancy(state);
  const start = car.y * w + car.x;
  const prev = new Int32Array(w * h).fill(-2);
  prev[start] = -1;
  const queue = [start];
  for (let qi = 0; qi < queue.length; qi++) {
    const i = queue[qi];
    const x = i % w, y = (i - x) / w;
    if (y === h - 1) {
      const path: Cell[] = [];
      for (let k = i; k !== -1; k = prev[k]) path.push([k % w, Math.floor(k / w)]);
      return path.reverse();
    }
    for (const [dx, dy] of STEPS) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (prev[j] === -2 && tiles[j] === 'floor' && occ[j] === -1) { prev[j] = i; queue.push(j); }
    }
  }
  return null;
}

export function applyTap(state: State, id: number): TapResult {
  if (state.status !== 'playing' || id < 0 || id >= state.level.cars.length || state.removed[id]) return { kind: 'ignored' };
  const path = findPath(state, id);
  if (!path) return { kind: 'blocked', carId: id };

  const { cars, slots } = state.level;
  const color = cars[id].color;
  const removed = state.removed.slice();
  removed[id] = true;

  // Xe mới đứng cạnh xe cùng màu cuối cùng trong bãi chờ.
  const barBefore = state.bar.slice();
  let slotIndex = barBefore.length;
  for (let i = barBefore.length - 1; i >= 0; i--)
    if (cars[barBefore[i]].color === color) { slotIndex = i + 1; break; }
  barBefore.splice(slotIndex, 0, id);

  const same = barBefore.filter((c) => cars[c].color === color);
  const matched = same.length >= 3 ? same.slice(0, 3) : [];
  const bar = barBefore.filter((c) => !matched.includes(c));

  const next: State = { level: state.level, removed, bar, moves: state.moves + 1, status: 'playing' };
  next.status = statusOf(next, slots);
  return { kind: 'moved', carId: id, path, slotIndex, barBefore, matched, state: next };
}

function statusOf(s: State, slots: number): State['status'] {
  const left = s.removed.filter((r) => !r).length;
  if (left === 0 && s.bar.length === 0) return 'won';
  if (s.bar.length >= slots) return 'lost-full';
  if (left > 0 && movableCars(s).length === 0) return 'lost-stuck';
  return 'playing';
}
