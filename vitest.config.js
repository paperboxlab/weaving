import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.js';

export default mergeConfig(viteConfig, defineConfig({
  test: {
    include: ['tests/unit/**/*.test.js'],
    coverage: { include: ['src/**/*.js'], reporter: ['text', 'html'] },
  },
}));
