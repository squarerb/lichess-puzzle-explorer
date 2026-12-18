import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Starts downloading the puzzle data alongside the app code, at low priority,
// instead of waiting until the app code has arrived and run.
function preloadPuzzles() {
  return {
    name: 'preload-puzzles',
    transformIndexHtml: {
      order: 'post',
      handler(_html, { bundle }) {
        const chunk = Object.values(bundle ?? {}).find((c) => c.name === 'puzzleShards' && c.type === 'chunk')
        if (!chunk) return [] // dev server
        const href = `${BASE}${chunk.fileName}`
        return [{ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href, fetchpriority: 'low' }, injectTo: 'head' }]
      },
    },
  }
}

// IMPORTANT: BASE must match your GitHub repo name for GitHub Pages routing
// e.g. if your repo is github.com/squaresthetics/lichess-puzzle-explorer,
// BASE should be '/lichess-puzzle-explorer/'
const BASE = '/lichess-puzzle-explorer/'

export default defineConfig({
  plugins: [react(), preloadPuzzles()],
  base: BASE,
  // Emit JSON as JSON.parse("..."), which browsers read much faster than a
  // huge object literal.
  json: { stringify: true },
})
