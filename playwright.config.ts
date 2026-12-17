import { defineConfig, devices } from '@playwright/test';
import { BASE_PATH } from './vite.config';

// A port of its own per checkout, so worktrees running smoke tests at once
// don't serve each other's builds. PORT overrides it.
const PORT = Number(process.env.PORT) || 4173 + (hashOf(process.cwd()) % 800);

function hashOf(text: string): number {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash;
}

// Builds the production app and serves it under the GitHub Pages base path.
export default defineConfig({
  testDir: './e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}${BASE_PATH}`,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chrome',
      use: {
        ...devices['Desktop Chrome'],
        channel: 'chromium',
        // Software WebGL so the canvas renders in headless CI machines.
        launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
      },
    },
  ],
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}${BASE_PATH}`,
    // Never reuse a server: it may be serving another checkout's build.
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
