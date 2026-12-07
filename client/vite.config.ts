import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Forward API calls to the Tonight server, so the browser sees one origin (no CORS).
    // vercel.json does the same job in production.
    proxy: {
      '/pairs': 'http://localhost:3000',
      '/health': 'http://localhost:3000',
    },
  },
})
