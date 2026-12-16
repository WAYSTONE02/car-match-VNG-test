import { defineConfig } from 'vitest/config';

// base './' để chạy được ở GitHub Pages (https://<user>.github.io/<repo>/) lẫn mở thư mục dist trực tiếp.
export default defineConfig({
  base: './',
  test: { include: ['tests/**/*.test.ts'] },
});
