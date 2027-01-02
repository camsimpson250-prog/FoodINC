import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'FoodINC',
        short_name: 'FoodINC',
        description: 'Track calories, macros and micronutrients against your goals.',
        theme_color: '#101113',
        background_color: '#101113',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallbackDenylist: [/^\/__\//, /^\/api\//],
        // The typefaces too, so the app opens without a signal.
        globPatterns: ['**/*.{js,css,html,woff2}'],
      },
    }),
  ],
})
