import { describe, expect, it } from 'vitest';
import { applyTap, canExit, loadLevel, newGame, validateLevel } from '../src/core/rules.ts';
import type { LevelData, State } from '../src/core/types.ts';

const base = (cars: LevelData['cars'], slots = 7, w = 4, h = 4): LevelData => ({ name: 't', grid: { w, h }, slots, cars });

function tap(s: State, id: number): State {
  const r = applyTap(s, id);
  if (r.kind !== 'moved') throw new Error(`tap ${id} -> ${r.kind}`);
  return r.state;
}

describe('validateLevel', () => {
  it('chấp nhận màn hợp lệ', () => {
    expect(validateLevel(base([
      { x: 0, y: 0, dir: 'up', color: 'red' },
      { x: 1, y: 0, dir: 'up', color: 'red' },
      { x: 2, y: 0, dir: 'up', color: 'red' },
    ]))).toEqual([]);
  });
  it('báo lỗi xe chồng nhau, ra ngoài lưới, màu không chia hết cho 3', () => {
    const errs = validateLevel(base([
      { x: 0, y: 0, dir: 'up', color: 'red' },
      { x: 0, y: 1, dir: 'right', color: 'red' },
      { x: 3, y: 3, dir: 'down', color: 'blue' },
    ]));
    expect(errs.some((e) => e.includes('chồng'))).toBe(true);
    expect(errs.some((e) => e.includes('ngoài lưới'))).toBe(true);
    expect(errs.some((e) => e.includes('bội số của 3'))).toBe(true);
  });
  it('báo lỗi màu lạ và hướng sai', () => {
    const errs = validateLevel(base([{ x: 0, y: 0, dir: 'north' as never, color: 'gold' }]));
    expect(errs.length).toBeGreaterThan(0);
  });
});

describe('applyTap', () => {
  // Xe 0 (dọc, hướng lên) ở cột 0 hàng 2–3; xe 1 nằm ngang ở hàng 0 chắn đường của xe 0.
  const lvl = loadLevel(base([
    { x: 0, y: 2, dir: 'up', color: 'red' },
    { x: 0, y: 0, dir: 'right', color: 'red' },
    { x: 3, y: 2, dir: 'down', color: 'red' },
  ]));

  it('xe bị chắn thì không chạy, báo xe chắn', () => {
    const r = applyTap(newGame(lvl), 0);
    expect(r).toEqual({ kind: 'blocked', carId: 0, blockerId: 1 });
  });

  it('gỡ xe chắn rồi xe sau chạy được; đủ 3 cùng màu thì gom và thắng', () => {
    let s = newGame(lvl);
    s = tap(s, 1);
    expect(canExit(s, 0)).toBe(true);
    s = tap(s, 0);
    expect(s.bar).toEqual([1, 0]);
    const r = applyTap(s, 2);
    expect(r.kind).toBe('moved');
    if (r.kind !== 'moved') return;
    expect(r.matched.sort()).toEqual([0, 1, 2]);
    expect(r.state.bar).toEqual([]);
    expect(r.state.status).toBe('won');
  });

  it('thua khi hàng chờ đầy mà không gom được', () => {
    const l = loadLevel(base([
      { x: 0, y: 0, len: 1, dir: 'up', color: 'red' },
      { x: 1, y: 0, len: 1, dir: 'up', color: 'blue' },
      { x: 2, y: 0, len: 1, dir: 'up', color: 'green' },
      { x: 0, y: 3, len: 1, dir: 'down', color: 'red' },
      { x: 1, y: 3, len: 1, dir: 'down', color: 'blue' },
      { x: 2, y: 3, len: 1, dir: 'down', color: 'green' },
      { x: 3, y: 0, len: 1, dir: 'up', color: 'red' },
      { x: 3, y: 1, len: 1, dir: 'right', color: 'blue' },
      { x: 3, y: 2, len: 1, dir: 'right', color: 'green' },
    ], 3));
    let s = newGame(l);
    s = tap(s, 0);
    s = tap(s, 1);
    const r = applyTap(s, 2);
    expect(r.kind === 'moved' && r.state.status).toBe('lost-full');
  });

  it('thua khi kẹt: hai xe chĩa đầu vào nhau', () => {
    const l = loadLevel(base([
      { x: 0, y: 0, len: 1, dir: 'right', color: 'red' },
      { x: 3, y: 0, len: 1, dir: 'left', color: 'red' },
      { x: 0, y: 3, len: 1, dir: 'down', color: 'red' },
    ]));
    const s = tap(newGame(l), 2);
    expect(s.status).toBe('lost-stuck');
  });

  it('xe cùng màu đứng cạnh nhau trong hàng chờ', () => {
    const l = loadLevel(base([
      { x: 0, y: 0, len: 1, dir: 'up', color: 'red' },
      { x: 1, y: 0, len: 1, dir: 'up', color: 'blue' },
      { x: 2, y: 0, len: 1, dir: 'up', color: 'red' },
      { x: 0, y: 3, len: 1, dir: 'down', color: 'red' },
      { x: 1, y: 3, len: 1, dir: 'down', color: 'blue' },
      { x: 2, y: 3, len: 1, dir: 'down', color: 'blue' },
    ]));
    let s = tap(newGame(l), 0);
    s = tap(s, 1);
    const r = applyTap(s, 2);
    expect(r.kind === 'moved' && r.slotIndex).toBe(1);
    expect(r.kind === 'moved' && r.state.bar).toEqual([0, 2, 1]);
  });

  it('chạm xe đã ra hoặc khi ván đã kết thúc thì bỏ qua', () => {
    let s = newGame(lvl);
    s = tap(s, 1);
    expect(applyTap(s, 1).kind).toBe('ignored');
  });
});
