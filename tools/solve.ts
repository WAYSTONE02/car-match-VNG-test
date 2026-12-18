// Kiểm tra màn: hợp lệ không, giải được không, khó cỡ nào.
//   npm run solve                 -> phân tích mọi file trong levels/
//   npm run solve -- levels/05.json -> một màn, in kèm lời giải
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { loadLevel, validateLevel } from '../src/core/rules.ts';
import { analyze } from '../src/core/solver.ts';
import type { LevelData } from '../src/core/types.ts';

const args = process.argv.slice(2);
const files = args.length
  ? args
  : readdirSync('levels').filter((f) => f.endsWith('.json')).sort().map((f) => join('levels', f));

let failed = false;
const rows: string[][] = [['File', 'Tên', 'Lưới', 'Xe', 'Ô chờ', 'Giải được', 'Thắng ngẫu nhiên', 'Nước đầu an toàn', 'Trạng thái', 'Thua']];

for (const file of files) {
  const data = JSON.parse(readFileSync(file, 'utf8')) as LevelData;
  const errors = validateLevel(data);
  if (errors.length) {
    failed = true;
    console.error(`✗ ${file}:\n  - ${errors.join('\n  - ')}`);
    continue;
  }
  const level = loadLevel(data);
  const t0 = performance.now();
  const a = analyze(level);
  const ms = performance.now() - t0;
  if (!a.solvable) failed = true;
  rows.push([
    basename(file),
    level.name,
    `${level.w}×${level.h}`,
    String(a.cars),
    String(level.slots),
    a.solvable ? 'có' : a.truncated ? 'CHƯA RÕ' : 'KHÔNG',
    `${(a.randomWinRate * 100).toFixed(1)}%`,
    `${a.safeFirstMoves}/${a.firstMoves}`,
    `${a.reachableStates}${a.statsComplete ? '' : '+'}`,
    `${a.losingStates}${a.statsComplete ? '' : '+'}`,
  ]);
  if (files.length === 1 || args.length) {
    const sol = a.solution.map((id) => `#${id}(${level.cars[id].color})`).join(' → ');
    console.log(`${basename(file)} · ${ms.toFixed(0)} ms\nLời giải: ${sol || '(không có)'}\n`);
  }
}

const widths = rows[0].map((_, c) => Math.max(...rows.map((r) => r[c].length)));
for (const r of rows) console.log(r.map((v, c) => v.padEnd(widths[c])).join('  '));
console.log('\nThắng ngẫu nhiên = tỉ lệ thắng khi chạm bừa vào xe chạy được (2000 ván). Càng thấp càng phải tính trước.');
console.log('Mọi lời giải đều dài đúng bằng số xe, nên số bước tối thiểu không phân biệt độ khó.');
if (failed) process.exit(1);
