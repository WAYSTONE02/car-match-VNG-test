// Kiểu dữ liệu dùng chung cho lõi luật, game và công cụ. Không phụ thuộc vào đồ họa.

export type Dir = 'up' | 'down' | 'left' | 'right';

/** Một chiếc xe như được viết trong file màn (levels/*.json). */
export interface CarSpec {
  /** Ô trên-trái của xe (x: cột, y: hàng, gốc ở góc trên-trái). */
  x: number;
  y: number;
  /** Số ô xe chiếm dọc theo hướng chạy (1–3). Mặc định 2. */
  len?: number;
  /** Hướng đầu xe; xe chỉ chạy thẳng theo hướng này. */
  dir: Dir;
  /** Tên màu trong bảng màu (xem COLORS). */
  color: string;
}

/** Nội dung một file màn. */
export interface LevelData {
  name: string;
  /** Câu gợi ý ngắn hiện dưới tên màn (không bắt buộc). */
  hint?: string;
  grid: { w: number; h: number };
  /** Số ô của hàng chờ. */
  slots: number;
  cars: CarSpec[];
}

export interface Car {
  id: number;
  x: number;
  y: number;
  len: number;
  dir: Dir;
  color: string;
}

export interface Level {
  name: string;
  hint: string;
  w: number;
  h: number;
  slots: number;
  cars: Car[];
}

export type Status = 'playing' | 'won' | 'lost-full' | 'lost-stuck';

export interface State {
  level: Level;
  /** removed[id] = true khi xe đã rời bãi. */
  removed: boolean[];
  /** Id các xe đang nằm trong hàng chờ, theo thứ tự hiển thị. */
  bar: number[];
  moves: number;
  status: Status;
}

/** Kết quả của một lần chạm, để phần đồ họa biết cần diễn hoạt gì. */
export type TapResult =
  | { kind: 'blocked'; carId: number; blockerId: number }
  | { kind: 'ignored' }
  | {
      kind: 'moved';
      carId: number;
      /** Vị trí xe trong hàng chờ ngay khi vào (trước khi gom 3). */
      slotIndex: number;
      /** Hàng chờ ngay khi xe vào, trước khi gom. */
      barBefore: number[];
      /** Các xe bị gom (3 xe cùng màu), rỗng nếu không gom. */
      matched: number[];
      state: State;
    };

export const COLORS: Record<string, string> = {
  red: '#e5484d',
  blue: '#3e7bfa',
  green: '#30a46c',
  yellow: '#f5c400',
  purple: '#8e4ec6',
  orange: '#f76b15',
  pink: '#e93d82',
  teal: '#12a594',
};

export const DIRS: Record<Dir, { dx: number; dy: number }> = {
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
};
