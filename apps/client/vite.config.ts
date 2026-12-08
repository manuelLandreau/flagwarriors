import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const serverUrl = process.env.FLAGWARRIORS_SERVER ?? 'http://localhost:3000';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'img/icons/*.png', 'sounds/*.mp3'],
      manifest: {
        name: 'Flag Warriors',
        short_name: 'Flag Warriors',
        description: 'Capture the flag meets Age of Empires 2, in tiny pixels. 1 vs 1 online.',
        lang: 'en',
        start_url: '/',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#212529',
        background_color: '#212529',
        icons: [
          { src: 'img/icons/android-chrome-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'img/icons/android-chrome-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'img/icons/android-chrome-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'img/icons/maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,woff2,mp3}'],
        // Phaser is big: let the service worker cache it anyway.
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallbackDenylist: [/^\/socket\.io/, /^\/health/],
      },
    }),
  ],
  server: {
    proxy: {
      '/socket.io': { target: serverUrl, ws: true },
    },
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2000,
    rolldownOptions: {
      output: {
        advancedChunks: {
          groups: [{ name: 'phaser', test: /node_modules[\\/]phaser/ }],
        },
      },
    },
  },
});
