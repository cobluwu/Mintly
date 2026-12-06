import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'assets/mochi/mochi-body-256.webp',
          'assets/mochi/mochi-body.png',
          'assets/mochi/mochi-master-256.webp',
          'assets/mochi/mochi-master.png',
        ],
        manifest: {
          id: '/',
          name: 'Mintly — Student Finance Companion',
          short_name: 'Mintly',
          description:
            'A calm, tactile student finance companion for allowance runway, smart budgets, savings vaults, social bill splitting, and grounded AI money coaching.',
          theme_color: '#E8F1EB',
          background_color: '#E8F1EB',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/assets/mochi/mochi-master-256.webp',
              sizes: '256x256',
              type: 'image/webp',
              purpose: 'any',
            },
            {
              src: '/assets/mochi/mochi-master.png',
              sizes: '1024x1024',
              type: 'image/png',
              purpose: 'any',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff,woff2}'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//],
          cleanupOutdatedCaches: true,
          runtimeCaching: [
            {
              urlPattern: /\/assets\/mochi\/.*\.(?:png|webp)$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'mintly-mochi-assets-v1',
                expiration: {
                  maxEntries: 16,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
