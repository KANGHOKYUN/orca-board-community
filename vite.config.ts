import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => ({
  appType: 'mpa',
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'board-routes',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const url = new URL(req.url ?? '/', 'http://localhost')
          if (url.pathname === '/') {
            res.writeHead(302, { Location: '/overview' + url.search }).end()
            return
          }
          if (url.pathname === '/overview') req.url = '/index.html' + url.search
          if (url.pathname === '/studio' || url.pathname === '/studio/') req.url = '/studio.html' + url.search
          next()
        })
      },
    },
  ],
  build: {
    outDir: mode === 'desktop' ? 'dist-desktop' : 'dist',
    rollupOptions: {
      input: mode === 'desktop' ? 'index.html' : { index: 'index.html', studio: 'studio.html' },
    },
    assetsInlineLimit: 2048,
  },
  server: {
    host: '127.0.0.1',
    proxy: { '/api/': { target: 'http://127.0.0.1:8765', changeOrigin: true } },
  },
}))
