import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import fs from 'node:fs'
import path from 'node:path'

/**
 * Dev-only: lets the running page POST its static interior geometry (GLB) so
 * Blender can bake global illumination against exactly what the site renders.
 */
function bakeExport(): Plugin {
  return {
    name: 'bake-export',
    apply: 'serve',
    configureServer(server) {
      // dev-only: save a canvas frame as PNG for visual QA (assets-src/shots/<name>.png)
      server.middlewares.use('/__shot', (req, res) => {
        const name = (req.url || '').replace(/[^a-z0-9_-]/gi, '') || 'shot'
        const chunks: Buffer[] = []
        req.on('data', (c: Buffer) => chunks.push(c))
        req.on('end', () => {
          const dir = path.resolve(__dirname, 'assets-src/shots')
          fs.mkdirSync(dir, { recursive: true })
          const b64 = Buffer.concat(chunks).toString().replace(/^data:image\/png;base64,/, '')
          fs.writeFileSync(path.join(dir, `${name}.png`), Buffer.from(b64, 'base64'))
          res.end('ok')
        })
      })
      server.middlewares.use('/__bake/upload', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.end()
          return
        }
        const chunks: Buffer[] = []
        req.on('data', (c: Buffer) => chunks.push(c))
        req.on('end', () => {
          const dir = path.resolve(__dirname, 'assets-src/bake')
          fs.mkdirSync(dir, { recursive: true })
          const file = path.join(dir, 'scene_for_bake.glb')
          fs.writeFileSync(file, Buffer.concat(chunks))
          res.end(`saved ${file}`)
        })
      })
    },
  }
}

export default defineConfig({
  // relative base: the built site works from any folder or host path
  base: './',
  plugins: [react(), tailwindcss(), bakeExport()],
  build: {
    chunkSizeWarningLimit: 2000,
  },
})
