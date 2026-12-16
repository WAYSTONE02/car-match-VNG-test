// Solver cho Car Match.
//
// Nhận xét quan trọng: mỗi lần chạm luôn đưa đúng 1 xe ra khỏi bãi, nên mọi lời giải đều dài đúng
// bằng số xe. "Số bước tối thiểu" vì vậy không đo được độ khó. Thay vào đó solver đo:
//   - màn có giải được không, và một lời giải;
//   - số trạng thái đi tới được và bao nhiêu trong đó đã chắc chắn thua;
//   - tỉ lệ thắng khi chạm ngẫu nhiên vào xe chạy được (người chơi không suy nghĩ).
// Tỉ lệ thắng ngẫu nhiên càng thấp thì màn càng đòi hỏi tính trước.
//
// Trạng thái = tập xe đã rời bãi. Nội dung hàng chờ suy ra được từ tập này
// (mỗi màu còn lại số_xe_đã_ra mod 3 xe), nên ghi nhớ theo bitmask là chính xác.

import { boardOf } from './rules.ts';
import type { Level } from './types.ts';

export interface Analysis {
  solvable: boolean;
  /** Thứ tự id xe để thắng (rỗng nếu không giải được). */
  solution: number[];
  cars: number;
  /** Số trạng thái khác nhau đi tới được từ đầu màn. */
  reachableStates: number;
  /** Số trạng thái từ đó không còn đường thắng. */
  losingStates: number;
  /** Số xe chạy được ngay lúc đầu, và bao nhiêu trong đó vẫn còn đường thắng. */
  firstMoves: number;
  safeFirstMoves: number;
  /** Tỉ lệ thắng (0–1) khi chạm ngẫu nhiên vào xe chạy được. */
  randomWinRate: number;
  /** true nếu dừng sớm vì quá nhiều trạng thái (số liệu khi đó chỉ là cận dưới). */
  truncated: boolean;
}

const MAX_STATES = 3_000_000;

export function analyze(level: Level, randomRuns = 2000, seed = 12345): Analysis {
  const n = level.cars.length;
  if (n > 30) throw new Error(`Solver hỗ trợ tối đa 30 xe (màn có ${n})`);
  const { blockers } = boardOf(level);
  const blockMask = blockers.map((ids) => ids.reduce((m, b) => m | (1 << b), 0));
  const colorNames = [...new Set(level.cars.map((c) => c.color))];
  const colorOf = level.cars.map((c) => colorNames.indexOf(c.color));
  const full = n === 30 ? 0x3fffffff : (1 << n) - 1;
  const slots = level.slots;

  const counts = new Array(colorNames.length).fill(0);
  const memo = new Map<number, boolean>();
  let truncated = false;

  const movable = (mask: number): number[] => {
    const out: number[] = [];
    for (let i = 0; i < n; i++) if (!(mask & (1 << i)) && (blockMask[i] & ~mask) === 0) out.push(i);
    return out;
  };

  // Trả true nếu từ trạng thái (mask, barSize) còn đường thắng.
  const win = (mask: number, barSize: number): boolean => {
    if (mask === full) return true;
    const known = memo.get(mask);
    if (known !== undefined) return known;
    if (memo.size >= MAX_STATES) { truncated = true; return false; }
    let ok = false;
    for (const i of movable(mask)) {
      const c = colorOf[i];
      counts[c]++;
      const nextBar = barSize + (counts[c] % 3 === 0 ? -2 : 1);
      // Hàng chờ đầy sau khi xe vào mà không gom được = thua ngay, không đi tiếp.
      const r = nextBar < slots && win(mask | (1 << i), nextBar);
      counts[c]--;
      if (r) { ok = true; break; }
    }
    memo.set(mask, ok);
    return ok;
  };

  const solvable = win(0, 0);
  const solution: number[] = [];
  if (solvable) {
    let mask = 0, bar = 0;
    counts.fill(0);
    while (mask !== full) {
      for (const i of movable(mask)) {
        const c = colorOf[i];
        const nb = bar + ((counts[c] + 1) % 3 === 0 ? -2 : 1);
        const nm = mask | (1 << i);
        if (nb < slots && (nm === full || memo.get(nm) === true || (memo.get(nm) === undefined && win(nm, nb)))) {
          counts[c]++; mask = nm; bar = nb; solution.push(i);
          break;
        }
      }
    }
  }

  // Đếm đầy đủ: duyệt toàn bộ trạng thái đi tới được (không cắt nhánh khi đã thắng).
  const seen = new Map<number, boolean>();
  counts.fill(0);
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
      else seen.set(-1 - (mask | (1 << i)), false); // trạng thái thua vì đầy hàng chờ
      counts[c]--;
    }
    seen.set(mask, ok);
    return ok;
  };
  explore(0, 0);
  let losingStates = 0;
  for (const v of seen.values()) if (!v) losingStates++;

  const first = movable(0);
  const safeFirstMoves = first.filter((i) => seen.get(1 << i) === true).length;

  // Chơi ngẫu nhiên với bộ sinh số cố định để kết quả lặp lại được.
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
    solvable,
    solution,
    cars: n,
    reachableStates: seen.size,
    losingStates,
    firstMoves: first.length,
    safeFirstMoves,
    randomWinRate: randomRuns ? wins / randomRuns : 0,
    truncated,
  };
}
