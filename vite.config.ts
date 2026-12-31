import preact from '@preact/preset-vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [preact()],
  build: { target: 'es2023', assetsInlineLimit: 0 },
  test: { include: ['tests/**/*.test.ts'] },
});
