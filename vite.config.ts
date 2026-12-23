import { copyFileSync, mkdirSync, readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The engine comes from the "stockfish" package and is served as plain files.
mkdirSync('public/engine', { recursive: true })
for (const file of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']) {
  copyFileSync(`node_modules/stockfish/bin/${file}`, `public/engine/${file}`)
}
copyFileSync('node_modules/stockfish/Copying.txt', 'public/engine/LICENSE.txt')

export default defineConfig({
  base: './',
  plugins: [react()],
  define: { __VERSION__: JSON.stringify(JSON.parse(readFileSync('package.json', 'utf8')).version) },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
})
