// Lõi luật Car Match. Hàm thuần: nhận state, trả state mới. Dùng chung cho game, test và solver.
//
// Luật:
// - Xe đứng yên trên lưới, mỗi xe có hướng. Chạm xe: nếu từ đầu xe tới mép bãi không còn xe nào
//   chắn thì xe chạy ra và vào hàng chờ; nếu bị chắn thì không có gì xảy ra (xe rung).
// - Trong hàng chờ, đủ 3 xe cùng màu thì cả 3 biến mất.
// - Thắng: bãi trống và hàng chờ trống.
// - Thua: hàng chờ đầy mà không gom được, hoặc còn xe nhưng không xe nào chạy ra được (kẹt).

import { COLORS, DIRS, type Car, type CarSpec, type Dir, type Level, type LevelData, type State, type TapResult } from './types.ts';

const VALID_DIRS: Dir[] = ['up', 'down', 'left', 'right'];

export function cellsOf(car: Pick<Car, 'x' | 'y' | 'len' | 'dir'>): [number, number][] {
  const vertical = car.dir === 'up' || car.dir === 'down';
  const cells: [number, number][] = [];
  for (let i = 0; i < car.len; i++) cells.push(vertical ? [car.x, car.y + i] : [car.x + i, car.y]);
  return cells;
}

/** Các ô từ đầu xe tới mép lưới, gần trước xa sau. */
export function exitPath(car: Car, w: number, h: number): [number, number][] {
  const { dx, dy } = DIRS[car.dir];
  const cells = cellsOf(car);
  // Ô đầu xe: ô đầu tiên với up/left, ô cuối với down/right.
  let [cx, cy] = car.dir === 'up' || car.dir === 'left' ? cells[0] : cells[cells.length - 1];
  const path: [number, number][] = [];
  cx += dx;
  cy += dy;
  while (cx >= 0 && cy >= 0 && cx < w && cy < h) {
    path.push([cx, cy]);
    cx += dx;
    cy += dy;
  }
  return path;
}

/** Kiểm tra dữ liệu màn, trả danh sách lỗi dễ đọc (rỗng = hợp lệ). */
export function validateLevel(data: unknown): string[] {
  const errors: string[] = [];
  const d = data as Partial<LevelData>;
  if (!d || typeof d !== 'object') return ['File màn không phải một object JSON'];
  if (typeof d.name !== 'string' || !d.name) errors.push('Thiếu "name"');
  const w = d.grid?.w, h = d.grid?.h;
  if (!Number.isInteger(w) || !Number.isInteger(h) || w! < 2 || h! < 2 || w! > 12 || h! > 12)
    errors.push('"grid" phải là { "w": 2–12, "h": 2–12 }');
  if (!Number.isInteger(d.slots) || d.slots! < 3 || d.slots! > 10) errors.push('"slots" phải là số nguyên 3–10');
  if (!Array.isArray(d.cars) || d.cars.length === 0) {
    errors.push('"cars" phải là mảng có ít nhất 1 xe');
    return errors;
  }
  if (errors.length) return errors;

  const owner = new Map<string, number>();
  const colorCount = new Map<string, number>();
  d.cars.forEach((c: CarSpec, i) => {
    const tag = `Xe #${i} (${c?.color ?? '?'} tại ${c?.x},${c?.y})`;
    const len = c.len ?? 2;
    const before = errors.length;
    if (!Number.isInteger(c.x) || !Number.isInteger(c.y)) errors.push(`${tag}: thiếu x/y nguyên`);
    if (!VALID_DIRS.includes(c.dir)) errors.push(`${tag}: "dir" phải là up/down/left/right`);
    if (!Number.isInteger(len) || len < 1 || len > 3) errors.push(`${tag}: "len" phải là 1–3`);
    if (!(c.color in COLORS)) errors.push(`${tag}: màu "${c.color}" không có trong bảng (${Object.keys(COLORS).join(', ')})`);
    if (errors.length > before) return;
    for (const [x, y] of cellsOf({ x: c.x, y: c.y, len, dir: c.dir })) {
      if (x < 0 || y < 0 || x >= w! || y >= h!) errors.push(`${tag}: ô ${x},${y} nằm ngoài lưới`);
      const key = `${x},${y}`;
      if (owner.has(key)) errors.push(`${tag}: chồng lên xe #${owner.get(key)} ở ô ${key}`);
      owner.set(key, i);
    }
    colorCount.set(c.color, (colorCount.get(c.color) ?? 0) + 1);
  });
  for (const [color, n] of colorCount)
    if (n % 3 !== 0) errors.push(`Màu ${color} có ${n} xe, phải là bội số của 3`);
  return errors;
}

export function loadLevel(data: LevelData): Level {
  const errors = validateLevel(data);
  if (errors.length) throw new Error(`Màn "${data?.name ?? '?'}" không hợp lệ:\n- ${errors.join('\n- ')}`);
  const cars: Car[] = data.cars.map((c, id) => ({ id, x: c.x, y: c.y, len: c.len ?? 2, dir: c.dir, color: c.color }));
  return { name: data.name, hint: data.hint ?? '', w: data.grid.w, h: data.grid.h, slots: data.slots, cars };
}

export interface Board {
  level: Level;
  /** blockers[id] = id các xe nằm trên đường thoát của xe id, gần trước xa sau. */
  blockers: number[][];
}

const boardCache = new WeakMap<Level, Board>();

/** Xe không bao giờ đổi chỗ (chỉ biến mất), nên tính trước ai chắn ai một lần cho mỗi màn. */
export function boardOf(level: Level): Board {
  let b = boardCache.get(level);
  if (b) return b;
  const owner = new Map<string, number>();
  for (const car of level.cars) for (const [x, y] of cellsOf(car)) owner.set(`${x},${y}`, car.id);
  const blockers = level.cars.map((car) => {
    const ids: number[] = [];
    for (const [x, y] of exitPath(car, level.w, level.h)) {
      const o = owner.get(`${x},${y}`);
      if (o !== undefined && !ids.includes(o)) ids.push(o);
    }
    return ids;
  });
  b = { level, blockers };
  boardCache.set(level, b);
  return b;
}

export function newGame(level: Level): State {
  return { level, removed: level.cars.map(() => false), bar: [], moves: 0, status: 'playing' };
}

/** Xe chắn gần nhất của xe id, hoặc -1 nếu đường thoát trống. */
export function firstBlocker(state: State, id: number): number {
  for (const b of boardOf(state.level).blockers[id]) if (!state.removed[b]) return b;
  return -1;
}

export function canExit(state: State, id: number): boolean {
  return !state.removed[id] && firstBlocker(state, id) === -1;
}

export function movableCars(state: State): number[] {
  return state.level.cars.filter((c) => canExit(state, c.id)).map((c) => c.id);
}

export function applyTap(state: State, id: number): TapResult {
  if (state.status !== 'playing' || id < 0 || id >= state.level.cars.length || state.removed[id]) return { kind: 'ignored' };
  const blocker = firstBlocker(state, id);
  if (blocker !== -1) return { kind: 'blocked', carId: id, blockerId: blocker };

  const { cars, slots } = state.level;
  const color = cars[id].color;
  const removed = state.removed.slice();
  removed[id] = true;

  // Xe mới đứng cạnh xe cùng màu cuối cùng trong hàng chờ, giống cách xếp của thể loại tile-match.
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
  return { kind: 'moved', carId: id, slotIndex, barBefore, matched, state: next };
}

function statusOf(s: State, slots: number): State['status'] {
  const left = s.removed.filter((r) => !r).length;
  if (left === 0 && s.bar.length === 0) return 'won';
  if (s.bar.length >= slots) return 'lost-full';
  if (left > 0 && movableCars(s).length === 0) return 'lost-stuck';
  return 'playing';
}
