// Lưu cài đặt và tiến độ vào localStorage. Mọi lần đọc/ghi đều bọc try/catch:
// trình duyệt có thể chặn bộ nhớ (tab ẩn danh, iframe), khi đó game vẫn chạy, chỉ không nhớ.

export interface Settings {
  sound: boolean;
  vibrate: boolean;
}

export interface Progress {
  /** Màn đang chơi dở (chỉ số trong danh sách màn). */
  level: number;
  /** Số sao tốt nhất theo tên file màn, ví dụ { "03.json": 2 }. */
  stars: Record<string, number>;
}

const KEY_SETTINGS = 'carmatch.settings';
const KEY_PROGRESS = 'carmatch.progress';

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* không lưu được thì thôi */ }
}

export const settings: Settings = read<Settings>(KEY_SETTINGS, { sound: true, vibrate: true });
export const progress: Progress = read<Progress>(KEY_PROGRESS, { level: 0, stars: {} });

export const saveSettings = () => write(KEY_SETTINGS, settings);
export const saveProgress = () => write(KEY_PROGRESS, progress);

export function resetProgress() {
  progress.level = 0;
  progress.stars = {};
  saveProgress();
}
