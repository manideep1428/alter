import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/account-api': { target: 'http://127.0.0.1:8787', changeOrigin: true },
      '/api/': { target: 'http://127.0.0.1:8787', changeOrigin: true },
    },
    host: '0.0.0.0',
    allowedHosts: ['sb-66dzvas4jej4.vercel.run', 'sb-4qohuq24lsa8.vercel.run'],
  },
})
