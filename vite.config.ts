import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// GitHub Pages serves this project site under /<repo-name>/.
export const BASE_PATH = '/property-planner/';

export default defineConfig({
  base: BASE_PATH,
  plugins: [react()],
  test: {
    environment: 'node',
    include: ['src/core/**/*.test.ts'],
  },
});
