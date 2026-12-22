import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Relative Pfade: Die App läuft auch in einem Unterordner.
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // Neue Fassungen warten auf einen Tipp, damit beim Einkauf nichts von selbst neu lädt.
      registerType: 'prompt',
      workbox: { globPatterns: ['**/*.{js,css,html,woff2,png,svg}'] },
      manifest: {
        name: 'Wochenplaner',
        short_name: 'Wochenplaner',
        description: 'Mahlzeiten planen und mit Budget einkaufen',
        lang: 'de',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#f7f9fc',
        theme_color: '#f7f9fc',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
})
