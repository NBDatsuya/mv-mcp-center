import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

const target = 'http://127.0.0.1:' + (process.env.MV_MCP_CENTER_PORT || '3717')
export default defineConfig({
  plugins: [vue(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  build: {
    rollupOptions: {
      output: { entryFileNames: 'app.js', assetFileNames: '[name][extname]' },
    },
  },
  server: {
    host: '127.0.0.1',
    proxy: {
      '/api': {
        target,
        changeOrigin: true,
        configure(proxy) {
          proxy.on('proxyReq', (out, req) => {
            if (req.headers.origin === 'http://' + req.headers.host)
              out.setHeader('origin', target)
          })
        },
      },
    },
  },
})
