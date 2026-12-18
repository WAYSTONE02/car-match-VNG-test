// Mọi file trong levels/ phải hợp lệ và giải được. Thêm màn mới mà màn đó không giải được thì test đỏ.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadLevel, validateLevel } from '../src/core/rules.ts';
import { analyze } from '../src/core/solver.ts';

const files = readdirSync('levels').filter((f) => f.endsWith('.json')).sort();

describe('levels/', () => {
  it('có ít nhất 5 màn', () => expect(files.length).toBeGreaterThanOrEqual(5));

  for (const f of files) {
    it(`${f} hợp lệ và giải được`, () => {
      const data = JSON.parse(readFileSync(`levels/${f}`, 'utf8'));
      expect(validateLevel(data)).toEqual([]);
      const a = analyze(loadLevel(data), 200, 12345, false);
      expect(a.solvable).toBe(true);
      expect(a.solution).toHaveLength(a.cars);
    });
  }

  it('độ khó tăng dần: tỉ lệ thắng khi chơi bừa không tăng lên ở màn sau', () => {
    const rates = files.slice(0, 5).map((f) => analyze(loadLevel(JSON.parse(readFileSync(`levels/${f}`, 'utf8'))), 2000, 12345, false).randomWinRate);
    for (let i = 1; i < rates.length; i++) expect(rates[i]).toBeLessThanOrEqual(rates[i - 1]);
  });
});
