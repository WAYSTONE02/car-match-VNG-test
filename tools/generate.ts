// Tô màu cho một khuôn màn: giữ tường và vị trí xe do người thiết kế vẽ, chỉ chọn màu cho từng xe
// sao cho màn giải được và độ khó (tỉ lệ thắng khi chơi bừa) nằm trong khoảng mong muốn.
//
//   npm run generate -- tools/templates/04.json --colors 5 --slots 6 --min 0.2 --max 0.35 --seed 3
//
// Khuôn: { "name", "hint"?, "map": [...] } với 'C' = chỗ đặt xe, 'H' = chỗ đặt xe giấu màu,
// '#' tường, '.' ô trống, ' ' ngoài bãi. In JSON màn ra màn hình; lưu thành levels/NN.json là game tự nạp.
import { readFileSync } from 'node:fs';
import { loadLevel, validateLevel } from '../src/core/rules.ts';
import { analyze } from '../src/core/solver.ts';
import { COLOR_KEYS, type LevelData } from '../src/core/types.ts';

const file = process.argv[2];
if (!file || file.startsWith('--')) {
  console.error('Cách dùng: npm run generate -- <khuôn.json> --colors N --slots N [--min 0] [--max 1] [--seed 1] [--tries 400]');
  process.exit(1);
}
const opt = (name: string, def: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
};
const template = JSON.parse(readFileSync(file, 'utf8')) as { name: string; hint?: string; map: string[] };
const colors = Number(opt('colors', '3'));
const slots = Number(opt('slots', '7'));
const minWin = Number(opt('min', '0')), maxWin = Number(opt('max', '1'));
const tries = Number(opt('tries', '400'));
let seed = Number(opt('seed', '1')) >>> 0;

const rand = () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const spots = template.map.join('').split('').filter((c) => c === 'C' || c === 'H').length;
if (spots % 3 !== 0 || spots / 3 < colors) {
  console.error(`Khuôn có ${spots} chỗ xe: cần chia hết cho 3 và đủ cho ${colors} màu.`);
  process.exit(1);
}
const letters = Object.keys(COLOR_KEYS).slice(0, colors);

function attempt(): LevelData {
  // Mỗi màu ít nhất một bộ ba, phần còn lại chia ngẫu nhiên.
  const triples = [...letters];
  while (triples.length < spots / 3) triples.push(letters[Math.floor(rand() * letters.length)]);
  const bag = triples.flatMap((l) => [l, l, l]);
  for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
  let k = 0;
  const map = template.map.map((row) => row.replace(/[CH]/g, (m) => (m === 'H' ? bag[k++].toLowerCase() : bag[k++])));
  return { name: template.name, ...(template.hint ? { hint: template.hint } : {}), slots, map };
}

let best: { data: LevelData; rate: number } | null = null;
for (let t = 0; t < tries && !best; t++) {
  const data = attempt();
  const errs = validateLevel(data);
  if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
  const quick = analyze(loadLevel(data), 300, 99, false);
  if (!quick.solvable || quick.truncated || quick.randomWinRate < minWin - 0.05 || quick.randomWinRate > maxWin + 0.05) continue;
  const full = analyze(loadLevel(data), 2000, 12345, false);
  if (full.randomWinRate >= minWin && full.randomWinRate <= maxWin) best = { data, rate: full.randomWinRate };
}

if (!best) {
  console.error('Không tìm được cách tô màu phù hợp; thử đổi --seed, nới --min/--max hoặc tăng --tries.');
  process.exit(1);
}
const d = best.data;
console.log(JSON.stringify({ name: d.name, ...(d.hint ? { hint: d.hint } : {}), slots: d.slots, map: [] }, null, 2)
  .replace('"map": []', `"map": [\n${d.map.map((r) => `    ${JSON.stringify(r)}`).join(',\n')}\n  ]`));
console.error(`Thắng khi chơi bừa: ${(best.rate * 100).toFixed(1)}%`);
