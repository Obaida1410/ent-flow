// Vite runs the app on your computer (npm run dev) and packs it into
// plain HTML/JS files for hosting (npm run build).
// During development every /api request is passed to the backend on port 4000.
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:4000', changeOrigin: false },
    },
  },
})
