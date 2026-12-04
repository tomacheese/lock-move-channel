import path from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve('src'),
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/*.test.ts',
        'src/test-helpers.ts',
        'src/vitest.config.ts',
        'src/main.ts',
        'src/discord.ts',
      ],
      thresholds: {
        lines: 80,
      },
    },
  },
})
