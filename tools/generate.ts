// Sinh màn ngẫu nhiên, giữ màn giải được và có độ khó nằm trong khoảng mong muốn.
//   npm run generate -- --w 6 --h 7 --colors 5 --slots 6 --min 0.2 --max 0.4 --seed 7 --name "Màn mới"
// In JSON ra màn hình; lưu thành levels/NN.json là game tự nạp.
import { loadLevel, validateLevel } from '../src/core/rules.ts';
import { analyze } from '../src/core/solver.ts';
import { COLORS, type CarSpec, type Dir, type LevelData } from '../src/core/types.ts';

const opt = (name: string, def: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
};
const w = Number(opt('w', '6')), h = Number(opt('h', '6'));
const colors = Number(opt('colors', '4'));
const perColor = Number(opt('per', '3'));
const slots = Number(opt('slots', '6'));
const minWin = Number(opt('min', '0')), maxWin = Number(opt('max', '1'));
const tries = Number(opt('tries', '3000'));
const name = opt('name', 'Màn mới');
const longShare = Number(opt('long', '0.15'));
const minBlocked = Number(opt('blocked', '0'));
let seed = Number(opt('seed', '1')) >>> 0;

const rand = () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T,>(xs: T[]): T => xs[Math.floor(rand() * xs.length)];
const DIRS: Dir[] = ['up', 'down', 'left', 'right'];

function attempt(): LevelData | null {
  const palette = Object.keys(COLORS).slice(0, colors);
  const bag = palette.flatMap((c) => Array(perColor).fill(c) as string[]);
  for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
  const used = new Set<string>();
  const cars: CarSpec[] = [];
  for (const color of bag) {
    let placed = false;
    for (let k = 0; k < 200 && !placed; k++) {
      const dir = pick(DIRS);
      const len = rand() < longShare ? 3 : 2;
      const vertical = dir === 'up' || dir === 'down';
      const x = Math.floor(rand() * (vertical ? w : w - len + 1));
      const y = Math.floor(rand() * (vertical ? h - len + 1 : h));
      const cells = Array.from({ length: len }, (_, i) => (vertical ? `${x},${y + i}` : `${x + i},${y}`));
      if (cells.some((c) => used.has(c))) continue;
      cells.forEach((c) => used.add(c));
      cars.push({ x, y, len, dir, color });
      placed = true;
    }
    if (!placed) return null;
  }
  return { name, grid: { w, h }, slots, cars };
}

let best: { data: LevelData; rate: number } | null = null;
for (let t = 0; t < tries; t++) {
  const data = attempt();
  if (!data || validateLevel(data).length) continue;
  const a = analyze(loadLevel(data), 400, 99);
  if (!a.solvable || a.truncated || a.cars - a.firstMoves < minBlocked) continue;
  if (a.randomWinRate >= minWin && a.randomWinRate <= maxWin) {
    const full = analyze(loadLevel(data));
    if (full.randomWinRate >= minWin && full.randomWinRate <= maxWin) { best = { data, rate: full.randomWinRate }; break; }
  }
}

if (!best) {
  console.error('Không tìm được màn phù hợp; thử đổi --seed, nới --min/--max hoặc tăng --tries.');
  process.exit(1);
}
const lines = best.data.cars.map((c) => '    ' + JSON.stringify(c).replace(/,/g, ', ').replace(/:/g, ': '));
console.log(`{\n  "name": ${JSON.stringify(best.data.name)},\n  "grid": { "w": ${w}, "h": ${h} },\n  "slots": ${slots},\n  "cars": [\n${lines.join(',\n')}\n  ]\n}`);
console.error(`Thắng ngẫu nhiên: ${(best.rate * 100).toFixed(1)}%`);
