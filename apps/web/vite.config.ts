import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// Fixed, documented port map (docs/runbooks/local-setup.md):
// V1 5000 · API 8000 · web 5173 · admin 5174 · Mailpit 8025
/**
 * Preload the display face (Newsreader, regular) so headings do not swap late.
 * Vite hashes the file name, so the link is added after the bundle exists.
 */
function preloadDisplayFont(): Plugin {
  return {
    name: 'nv-preload-display-font',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const file = Object.keys(ctx.bundle ?? {}).find((name) =>
          /(^|\/)newsreader-latin-[^/]+\.woff2$/.test(name),
        );
        if (!file) return [];
        return [
          {
            tag: 'link',
            attrs: { rel: 'preload', href: `/${file}`, as: 'font', type: 'font/woff2', crossorigin: '' },
            injectTo: 'head-prepend',
          },
        ];
      },
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiTarget = env.VITE_API_BASE_URL || 'http://localhost:8000';
  return {
    plugins: [
      react(),
      preloadDisplayFont(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.ico',
          'apple-touch-icon.png',
          'brand/nelavista-mark.png',
          'media/nelavista-loader.webp',
          'icons/icon-192.png',
          'icons/icon-512.png',
          'icons/maskable-512.png',
        ],
        manifest: {
          name: 'Nelavista',
          short_name: 'Nelavista',
          description: 'Learn it, prove it, get paid for it.',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          background_color: '#1535A8',
          theme_color: '#1535A8',
          orientation: 'portrait',
          categories: ['education', 'productivity'],
          icons: [
            { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
            {
              src: '/icons/maskable-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          // The app shell works offline. API responses are deliberately never
          // cached: they can contain one student's work, earnings or identity,
          // and must not be served to another account after a sign-out.
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//],
          cleanupOutdatedCaches: true,
          // Web Push handlers live in a plain file rather than importManifest
          // mode: the same worker must serve the app shell, and one extra script
          // is cheaper than losing the generated precache list.
          importScripts: ['push-sw.js'],
        },
      }),
    ],
    server: {
      port: 5173,
      strictPort: true,
      // Same-origin API in local dev -> no CORS surprises; cookies keep working.
      // The API serves /v1/..., the app calls /api/v1/..., so strip the prefix.
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api/, ''),
        },
      },
    },
    build: { outDir: 'dist', sourcemap: true },
  };
});
