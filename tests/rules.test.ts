import { describe, expect, it } from 'vitest';
import { applyTap, canExit, findPath, isRevealed, loadLevel, movableCars, newGame, validateLevel } from '../src/core/rules.ts';
import type { State } from '../src/core/types.ts';

const lv = (map: string[], slots = 7) => ({ name: 't', slots, map });

function tap(s: State, id: number): State {
  const r = applyTap(s, id);
  if (r.kind !== 'moved') throw new Error(`tap ${id} -> ${r.kind}`);
  return r.state;
}

describe('validateLevel', () => {
  it('chấp nhận màn hợp lệ', () => {
    expect(validateLevel(lv(['RRR', '...']))).toEqual([]);
  });
  it('báo lỗi hàng lệch độ dài, ký tự lạ, màu không chia hết cho 3', () => {
    expect(validateLevel(lv(['RR', '...'])).some((e) => e.includes('Hàng 1'))).toBe(true);
    expect(validateLevel(lv(['RRZ', '...'])).some((e) => e.includes('"Z"'))).toBe(true);
    expect(validateLevel(lv(['RRB', '...'])).some((e) => e.includes('bội số của 3'))).toBe(true);
  });
  it('báo lỗi xe bị tường nhốt và hàng cuối không có lối ra', () => {
    expect(validateLevel(lv(['#R#', '###', 'RR.'])).some((e) => e.includes('nhốt'))).toBe(true);
    expect(validateLevel(lv(['RRR', '###'])).some((e) => e.includes('Hàng cuối'))).toBe(true);
  });
});

describe('đường ra', () => {
  // Cột giữa là làn có 3 xe xếp chồng; xe dưới cùng ra trước.
  //   #R#
  //   #R#
  //   #R#
  //   ...
  const level = loadLevel(lv(['#R#', '#R#', '#R#', '...'], 7));

  it('chỉ xe ở đầu làn (gần lối ra) chạy được', () => {
    expect(movableCars(newGame(level))).toEqual([2]);
    expect(applyTap(newGame(level), 0)).toEqual({ kind: 'blocked', carId: 0 });
  });

  it('đường chạy đi qua các ô trống tới hàng cuối', () => {
    const s = tap(newGame(level), 2);
    expect(findPath(s, 1)).toEqual([[1, 1], [1, 2], [1, 3]]);
  });

  it('xe đi vòng qua tường được, không chỉ chạy thẳng', () => {
    //   R..
    //   ##.
    //   ...
    const l = loadLevel(lv(['RRR', '##.', '...']));
    const s = newGame(l);
    expect(canExit(s, 2)).toBe(true);
    const p = findPath(tap(s, 2), 1)!;
    expect(p[0]).toEqual([1, 0]);
    expect(p.at(-1)![1]).toBe(2);
  });
});

describe('bãi chờ, thắng, thua', () => {
  it('đủ 3 xe cùng màu thì gom và thắng', () => {
    let s = newGame(loadLevel(lv(['RRR', '...'])));
    s = tap(s, 0);
    s = tap(s, 1);
    const r = applyTap(s, 2);
    expect(r.kind === 'moved' && [...r.matched].sort()).toEqual([0, 1, 2]);
    expect(r.kind === 'moved' && r.state.status).toBe('won');
  });

  it('xe cùng màu đứng cạnh nhau trong bãi chờ', () => {
    let s = newGame(loadLevel(lv(['RBRRBB', '......'])));
    s = tap(s, 0);
    s = tap(s, 1);
    const r = applyTap(s, 2);
    expect(r.kind === 'moved' && r.slotIndex).toBe(1);
    expect(r.kind === 'moved' && r.state.bar).toEqual([0, 2, 1]);
  });

  it('thua khi bãi chờ đầy mà không gom được', () => {
    let s = newGame(loadLevel(lv(['RBGRBGRBG', '.........'], 3)));
    s = tap(s, 0);
    s = tap(s, 1);
    const r = applyTap(s, 2);
    expect(r.kind === 'moved' && r.state.status).toBe('lost-full');
  });

  it('chạm xe đã ra hoặc khi ván đã kết thúc thì bỏ qua', () => {
    const s = tap(newGame(loadLevel(lv(['RRR', '...']))), 0);
    expect(applyTap(s, 0).kind).toBe('ignored');
  });
});

describe('xe giấu màu', () => {
  it('hộp ? lộ màu khi có đường ra', () => {
    const level = loadLevel(lv(['#r#', '#B#', '#B#', 'RRB']));
    expect(level.cars[0].hidden).toBe(true);
    let s = newGame(level);
    expect(isRevealed(s, 0)).toBe(false);
    // Mở dần làn giữa từ dưới lên: xe 4 (hàng cuối), rồi xe 2, rồi xe 1.
    s = tap(s, 4);
    s = tap(s, 2);
    expect(isRevealed(s, 0)).toBe(false);
    s = tap(s, 1);
    expect(isRevealed(s, 0)).toBe(true);
  });
});
