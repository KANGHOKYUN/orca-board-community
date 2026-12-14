import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const board = fileURLToPath(new URL('../../', import.meta.url))
const api = 'http://127.0.0.1:' + (process.env.ORCA_BOARD_PORT || '8765')
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    fs: { allow: [board] },
    proxy: { '^/api/overview(?:\\?|$)': { target: api, changeOrigin: true } },
  },
  build: {
    rollupOptions: { output: {
      manualChunks(id) {
        if (id.includes('/node_modules/three/')) return 'three'
        if (id.includes('/skins/amazon/') || id.includes('/skins/voyage/star')) return 'fauna'
      },
    } },
  },
})
