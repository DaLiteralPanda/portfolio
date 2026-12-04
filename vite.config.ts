import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ command, isPreview }) => ({
  plugins: [react()],
  // served by GitHub Pages at daliteralpanda.github.io/portfolio/ (dev stays at the root; `vite preview` uses the built path)
  base: command === 'build' || isPreview ? '/portfolio/' : '/',
  server: { port: 5173, strictPort: true },
  build: { chunkSizeWarningLimit: 1000 }, // three.js lives in its own lazy hero chunk
}))
