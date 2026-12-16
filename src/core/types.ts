// Kiểu dữ liệu dùng chung cho lõi luật, game và công cụ. Không phụ thuộc vào đồ họa.

/**
 * Nội dung một file màn (levels/*.json). Màn vẽ bằng bản đồ chữ, mỗi chuỗi là một hàng:
 *   '#'  tường        '.'  ô trống        ' '  ngoài bãi (không đi được, không vẽ)
 *   chữ HOA = xe màu đó (xem COLOR_KEYS), chữ thường = xe giấu màu (hộp "?")
 * Lối ra là cạnh dưới: xe ra được khi có đường qua các ô trống tới hàng cuối cùng.
 */
export interface LevelData {
  name: string;
  /** Câu gợi ý ngắn hiện dưới tên màn (không bắt buộc). */
  hint?: string;
  /** Số ô của bãi chờ. */
  slots: number;
  map: string[];
}

export type Tile = 'floor' | 'wall' | 'void';

export interface Car {
  id: number;
  x: number;
  y: number;
  color: string;
  /** Xe giấu màu: hiện là hộp "?" cho tới khi có đường ra. */
  hidden: boolean;
}

export interface Level {
  name: string;
  hint: string;
  w: number;
  h: number;
  slots: number;
  /** tiles[y * w + x] */
  tiles: Tile[];
  cars: Car[];
}

export type Status = 'playing' | 'won' | 'lost-full' | 'lost-stuck';

export interface State {
  level: Level;
  /** removed[id] = true khi xe đã rời bãi. */
  removed: boolean[];
  /** Id các xe đang nằm trong bãi chờ, theo thứ tự hiển thị. */
  bar: number[];
  moves: number;
  status: Status;
}

export type Cell = [x: number, y: number];

/** Kết quả của một lần chạm, để phần đồ họa biết cần diễn hoạt gì. */
export type TapResult =
  | { kind: 'blocked'; carId: number }
  | { kind: 'ignored' }
  | {
      kind: 'moved';
      carId: number;
      /** Đường xe chạy trong bãi: từ ô của xe tới ô ở hàng cuối. */
      path: Cell[];
      /** Vị trí xe trong bãi chờ ngay khi vào (trước khi gom 3). */
      slotIndex: number;
      /** Bãi chờ ngay khi xe vào, trước khi gom. */
      barBefore: number[];
      /** Ba xe bị gom (cùng màu), rỗng nếu không gom. */
      matched: number[];
      state: State;
    };

export const COLORS: Record<string, string> = {
  red: '#f0444b',
  blue: '#3b82f6',
  green: '#2fb866',
  yellow: '#f7c21b',
  purple: '#9b5cf0',
  orange: '#fb7a1e',
  pink: '#ef4f9b',
  teal: '#14b3a6',
};

/** Chữ cái dùng trong bản đồ màn -> tên màu. */
export const COLOR_KEYS: Record<string, string> = {
  R: 'red', B: 'blue', G: 'green', Y: 'yellow', P: 'purple', O: 'orange', K: 'pink', T: 'teal',
};
