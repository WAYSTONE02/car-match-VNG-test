// Solver cho Car Match.
//
// Mỗi lần chạm luôn đưa đúng 1 xe ra khỏi bãi, nên mọi lời giải đều dài đúng bằng số xe.
// "Số bước tối thiểu" vì vậy không đo được độ khó. Solver đo:
//   - màn có giải được không, và một lời giải;
//   - số trạng thái đi tới được và bao nhiêu trong đó đã chắc chắn thua;
//   - tỉ lệ thắng khi chạm ngẫu nhiên vào xe ra được (người chơi không suy nghĩ).
//
// Trạng thái = tập xe đã rời bãi (bitmask). Nội dung bãi chờ suy ra được từ tập này
// (mỗi màu còn lại số_xe_đã_ra mod 3 xe), nên ghi nhớ theo bitmask là chính xác.

import type { Level } from './types.ts';

export interface Analysis {
  solvable: boolean;
  /** Thứ tự id xe để thắng (rỗng nếu không giải được). */
  solution: number[];
  cars: number;
  reachableStates: number;
  losingStates: number;
  firstMoves: number;
  safeFirstMoves: number;
  randomWinRate: number;
  truncated: boolean;
}

const MAX_STATES = 2_000_000;

/** Bộ tính "xe nào ra được" nhanh cho một màn, dùng bitmask xe đã ra. */
export function makeMovable(level: Level): (mask: number) => number[] {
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

  return (mask: number) => {
    const empty = (i: number) => { const c = carAt[i]; return c === -1 || (mask & (1 << c)) !== 0; };
    seen.fill(0);
    for (const i of bottom) if (empty(i)) { seen[i] = 1; stack.push(i); }
    while (stack.length) {
      const i = stack.pop()!;
      for (const j of nbrs[i]) if (!seen[j] && empty(j)) { seen[j] = 1; stack.push(j); }
    }
    const out: number[] = [];
    for (const c of cars) {
      if (mask & (1 << c.id)) continue;
      const i = c.y * w + c.x;
      if (c.y === h - 1 || nbrs[i].some((j) => seen[j])) out.push(c.id);
    }
    return out;
  };
}

export function analyze(level: Level, randomRuns = 2000, seed = 12345): Analysis {
  const n = level.cars.length;
  if (n > 30) throw new Error(`Solver hỗ trợ tối đa 30 xe (màn có ${n})`);
  const movable = makeMovable(level);
  const colorNames = [...new Set(level.cars.map((c) => c.color))];
  const colorOf = level.cars.map((c) => colorNames.indexOf(c.color));
  const full = n === 30 ? 0x3fffffff : (1 << n) - 1;
  const slots = level.slots;
  const counts = new Array(colorNames.length).fill(0);
  let truncated = false;

  // Duyệt toàn bộ trạng thái đi tới được; seen[mask] = còn đường thắng hay không.
  const seen = new Map<number, boolean>();
  let fullLosses = 0;
  const explore = (mask: number, barSize: number): boolean => {
    if (mask === full) { seen.set(mask, true); return true; }
    const known = seen.get(mask);
    if (known !== undefined) return known;
    if (seen.size >= MAX_STATES) { truncated = true; return false; }
    let ok = false;
    for (const i of movable(mask)) {
      const c = colorOf[i];
      counts[c]++;
      const nextBar = barSize + (counts[c] % 3 === 0 ? -2 : 1);
      if (nextBar < slots) { if (explore(mask | (1 << i), nextBar)) ok = true; }
      else fullLosses++;
      counts[c]--;
    }
    seen.set(mask, ok);
    return ok;
  };
  const solvable = explore(0, 0);

  const solution: number[] = [];
  if (solvable) {
    let mask = 0, bar = 0;
    const cnt = new Array(colorNames.length).fill(0);
    while (mask !== full) {
      for (const i of movable(mask)) {
        const nb = bar + ((cnt[colorOf[i]] + 1) % 3 === 0 ? -2 : 1);
        const nm = mask | (1 << i);
        if (nb < slots && seen.get(nm) === true) { cnt[colorOf[i]]++; mask = nm; bar = nb; solution.push(i); break; }
      }
    }
  }

  let losingStates = 0;
  for (const v of seen.values()) if (!v) losingStates++;
  const first = movable(0);
  const safeFirstMoves = first.filter((i) => seen.get(1 << i) === true).length;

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
    let mask = 0, bar = 0;
    const cnt = new Array(colorNames.length).fill(0);
    for (;;) {
      if (mask === full) { wins++; break; }
      const opts = movable(mask);
      if (opts.length === 0) break;
      const i = opts[Math.floor(rand() * opts.length)];
      cnt[colorOf[i]]++;
      bar += cnt[colorOf[i]] % 3 === 0 ? -2 : 1;
      mask |= 1 << i;
      if (bar >= slots) break;
    }
  }

  return {
    solvable, solution, cars: n,
    reachableStates: seen.size, losingStates: losingStates + fullLosses,
    firstMoves: first.length, safeFirstMoves,
    randomWinRate: randomRuns ? wins / randomRuns : 0, truncated,
  };
}
