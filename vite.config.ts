import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // Relatieve paden, zodat de app ook in een submap werkt (bv. GitHub Pages).
  base: './',
  server: { host: true },
  preview: { host: true },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png', 'logo.png'],
      manifest: {
        name: 'Darts scoreteller',
        short_name: 'Darts',
        description: 'Scores bijhouden voor 301/501/701 met uitgooi-suggesties.',
        lang: 'nl',
        theme_color: '#0e1418',
        background_color: '#0e1418',
        display: 'standalone',
        orientation: 'portrait',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
