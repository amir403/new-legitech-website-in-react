import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// API_URL points the proxy elsewhere when another project already uses port 8000.
const api = process.env.API_URL ?? 'http://127.0.0.1:8000'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
  // Laravel runs on :8000 in dev (php artisan serve). /storage serves uploaded images (backend/public/storage).
  server: { proxy: { '/api': api, '/sitemap.xml': api, '/storage': api } },
})
