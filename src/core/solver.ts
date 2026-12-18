// Solver cho Car Match.
//
// Mỗi lần chạm luôn đưa đúng 1 xe ra khỏi bãi, nên mọi lời giải đều dài đúng bằng số xe.
// "Số bước tối thiểu" vì vậy không đo được độ khó. Solver đo:
//   - màn có giải được không, và một lời giải;
//   - bao nhiêu nước đầu tiên còn đường thắng;
//   - tỉ lệ thắng khi chạm ngẫu nhiên vào xe ra được (người chơi không suy nghĩ);
//   - số trạng thái đi tới được và số trạng thái đã chắc chắn thua (đếm tới một giới hạn).
//
// Trạng thái = tập xe đã rời bãi. Nội dung bãi chờ suy ra được từ tập này
// (mỗi màu còn lại số_xe_đã_ra mod 3 xe), nên ghi nhớ theo tập này là chính xác.
// Khóa của tập = tổng 2^id các xe đã ra, là số nguyên chính xác tới 2^53, nên hỗ trợ tới 52 xe.

import type { Level } from './types.ts';

export const MAX_SOLVER_CARS = 52;

export interface Analysis {
  solvable: boolean;
  /** Thứ tự id xe để thắng (rỗng nếu không giải được). */
  solution: number[];
  cars: number;
  /** Số trạng thái đi tới được và số trạng thái chắc chắn thua; chỉ đủ khi statsComplete. */
  reachableStates: number;
  losingStates: number;
  statsComplete: boolean;
  firstMoves: number;
  safeFirstMoves: number;
  randomWinRate: number;
  /** true nếu việc tìm lời giải dừng vì quá nhiều trạng thái: khi đó "không giải được" chưa chắc. */
  truncated: boolean;
}

const MAX_SEARCH = 3_000_000;
const STATS_CAP = 400_000;

/** Bộ tính "xe nào ra được" cho một màn, theo mảng removed[id]. */
export function makeMovable(level: Level): (removed: Uint8Array) => number[] {
  const { w, h, tiles, cars } = level;
  const carAt = new Int16Array(w * h).fill(-1);
  for (const c of cars) carAt[c.y * w + c.x] = c.id;
  const nbrs: number[][] = tiles.map((_, i) => {
    const x = i % w, y = (i - x) / w;
    const out: number[] = [];
    for (const [dx, dy] of [[0, 1], [-1, 0], [1, 0], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < h && tiles[ny * w + nx] === 'floor') out.push(ny * w + nx);
    }
    return out;
  });
  const bottom: number[] = [];
  for (let x = 0; x < w; x++) if (tiles[(h - 1) * w + x] === 'floor') bottom.push((h - 1) * w + x);
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];

  return (removed: Uint8Array) => {
    const empty = (i: number) => { const c = carAt[i]; return c === -1 || removed[c] === 1; };
    seen.fill(0);
    for (const i of bottom) if (empty(i)) { seen[i] = 1; stack.push(i); }
    while (stack.length) {
      const i = stack.pop()!;
      for (const j of nbrs[i]) if (!seen[j] && empty(j)) { seen[j] = 1; stack.push(j); }
    }
    const out: number[] = [];
    for (const c of cars) {
      if (removed[c.id]) continue;
      const i = c.y * w + c.x;
      if (c.y === h - 1 || nbrs[i].some((j) => seen[j])) out.push(c.id);
    }
    return out;
  };
}

export function analyze(level: Level, randomRuns = 2000, seed = 12345, withStats = true): Analysis {
  const n = level.cars.length;
  if (n > MAX_SOLVER_CARS) throw new Error(`Solver hỗ trợ tối đa ${MAX_SOLVER_CARS} xe (màn có ${n})`);
  const movable = makeMovable(level);
  const colorNames = [...new Set(level.cars.map((c) => c.color))];
  const colorOf = level.cars.map((c) => colorNames.indexOf(c.color));
  const pow = Array.from({ length: n }, (_, i) => 2 ** i);
  const slots = level.slots;

  // ---- Tìm lời giải: DFS, ghi nhớ các trạng thái chắc chắn thua, thử nước "có lợi" trước ----
  const removed = new Uint8Array(n);
  const counts = new Array(colorNames.length).fill(0);
  const dead = new Set<number>();
  const path: number[] = [];
  let truncated = false;

  // Ưu tiên xe hoàn thành bộ ba, rồi xe cùng màu với xe đang chờ, rồi xe khác.
  const order = (ids: number[]) => ids
    .map((i) => ({ i, r: counts[colorOf[i]] % 3 === 2 ? 0 : counts[colorOf[i]] % 3 === 1 ? 1 : 2 }))
    .sort((a, b) => a.r - b.r)
    .map((o) => o.i);

  const dfs = (key: number, left: number, bar: number): boolean => {
    if (left === 0) return true;
    if (dead.has(key)) return false;
    if (dead.size >= MAX_SEARCH) { truncated = true; return false; }
    for (const i of order(movable(removed))) {
      const c = colorOf[i];
      counts[c]++;
      const nb = bar + (counts[c] % 3 === 0 ? -2 : 1);
      if (nb < slots) {
        removed[i] = 1;
        path.push(i);
        if (dfs(key + pow[i], left - 1, nb)) return true;
        path.pop();
        removed[i] = 0;
      }
      counts[c]--;
    }
    dead.add(key);
    return false;
  };
  const solvable = dfs(0, n, 0);
  const solution = solvable ? path.slice() : [];

  // ---- Nước đầu an toàn: từ mỗi nước đầu tiên, còn đường thắng không ----
  const first = (() => { removed.fill(0); return movable(removed); })();
  let safeFirstMoves = 0;
  for (const i of first) {
    removed.fill(0); counts.fill(0); path.length = 0;
    removed[i] = 1; counts[colorOf[i]] = 1;
    if (dfs(pow[i], n - 1, 1)) safeFirstMoves++;
  }

  // ---- Thống kê trạng thái (đếm tới giới hạn) ----
  removed.fill(0); counts.fill(0);
  const seen = new Map<number, boolean>();
  let fullLosses = 0;
  let statsComplete = true;
  const explore = (key: number, left: number, bar: number): boolean => {
    if (left === 0) { seen.set(key, true); return true; }
    const known = seen.get(key);
    if (known !== undefined) return known;
    if (seen.size >= STATS_CAP) { statsComplete = false; return false; }
    let ok = false;
    for (const i of movable(removed)) {
      const c = colorOf[i];
      counts[c]++;
      const nb = bar + (counts[c] % 3 === 0 ? -2 : 1);
      if (nb < slots) {
        removed[i] = 1;
        if (explore(key + pow[i], left - 1, nb)) ok = true;
        removed[i] = 0;
      } else fullLosses++;
      counts[c]--;
    }
    seen.set(key, ok);
    return ok;
  };
  if (withStats) explore(0, n, 0); else statsComplete = false;
  let losingStates = fullLosses;
  for (const v of seen.values()) if (!v) losingStates++;

  // ---- Chơi bừa với bộ sinh số cố định để kết quả lặp lại được ----
  let s = seed >>> 0;
  const rand = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let wins = 0;
  for (let run = 0; run < randomRuns; run++) {
    removed.fill(0);
    const cnt = new Array(colorNames.length).fill(0);
    let left = n, bar = 0;
    for (;;) {
      if (left === 0) { wins++; break; }
      const opts = movable(removed);
      if (opts.length === 0) break;
      const i = opts[Math.floor(rand() * opts.length)];
      cnt[colorOf[i]]++;
      bar += cnt[colorOf[i]] % 3 === 0 ? -2 : 1;
      removed[i] = 1;
      left--;
      if (bar >= slots) break;
    }
  }

  return {
    solvable, solution, cars: n,
    reachableStates: seen.size, losingStates, statsComplete,
    firstMoves: first.length, safeFirstMoves,
    randomWinRate: randomRuns ? wins / randomRuns : 0, truncated,
  };
}
