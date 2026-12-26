import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'lab-notices',
      generateBundle() {
        for (const [fileName, source] of [
          ['licenses/lifo.txt', 'src/linux/lifo/LICENSE'],
          ['licenses/ruby-notice.txt', 'node_modules/@ruby/3.4-wasm-wasi/dist/NOTICE'],
        ]) {
          this.emitFile({ type: 'asset', fileName, source: readFileSync(source, 'utf8') })
        }
      },
    },
  ],
  base: process.env.BASE_PATH ?? '/',
  server: { port: 5187 },
  worker: { format: 'es' },
  // 検索用のデータは約2.5MB（gzipで約0.7MB）。検索を開いたときにだけ読み込む。
  build: { chunkSizeWarningLimit: 2700, license: true },
})
