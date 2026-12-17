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
      const a = analyze(loadLevel(data), 200);
      expect(a.solvable).toBe(true);
      expect(a.solution).toHaveLength(a.cars);
    });
  }

  it('màn 1 dễ nhất, màn 5 khó nhất (ở giữa cho phép lên xuống: màn dạy cơ chế mới được dễ hơn)', () => {
    const rates = files.slice(0, 5).map((f) => analyze(loadLevel(JSON.parse(readFileSync(`levels/${f}`, 'utf8'))), 1000).randomWinRate);
    expect(Math.max(...rates)).toBe(rates[0]);
    expect(Math.min(...rates)).toBe(rates[4]);
  });
});
