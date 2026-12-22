import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import handle from './server/studio.mjs'

function api(app) {
  app.middlewares.use('/api/studio', handle)
}
export default defineConfig({
  publicDir: 'static',
  plugins: [react(), { name: 'studio', configureServer: api, configurePreviewServer: api }],
  server: { port: 4617, host: '127.0.0.1', strictPort: true },
})
