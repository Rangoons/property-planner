import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages serves this project site under /<repo-name>/.
export const BASE_PATH = '/property-planner/';

// Also set in index.html as <meta name="theme-color">.
const THEME_COLOR = '#6b8f71';

export default defineConfig({
  base: BASE_PATH,
  plugins: [
    react(),
    VitePWA({
      // 'prompt' leaves a new service worker waiting until every window of the
      // app is closed, so an open session keeps running the version it loaded
      // and the update takes over on the next launch. We never show the prompt.
      registerType: 'prompt',
      injectRegister: 'script',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Property Planner',
        short_name: 'Planner',
        description: 'A Sims-style 3D planner for a home and property.',
        theme_color: THEME_COLOR,
        background_color: '#f4efe6',
        display: 'standalone',
        scope: BASE_PATH,
        start_url: BASE_PATH,
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,woff2}'],
        // The three.js bundle is over Workbox's 2 MiB default once it grows.
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/core/**/*.test.ts'],
  },
});
