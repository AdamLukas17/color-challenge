import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

// Link preview for challenge links. Chat apps don't run JavaScript, so the
// preview card comes from the HTML itself: vercel.json serves /c/* from
// dist/challenge.html, a copy of index.html with challenge-specific tags.
const CHALLENGE_TAGS = `<!-- og:start -->
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Color Snap" />
    <meta property="og:title" content="You've been challenged on Color Snap" />
    <meta property="og:description" content="Find today's color and beat my score. Tap to play." />
    <meta property="og:image" content="https://colorsnap.app/og-challenge.png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <!-- og:end -->`

function challengePage() {
  let outDir = 'dist'
  return {
    name: 'challenge-page',
    apply: 'build',
    configResolved(config) { outDir = resolve(config.root, config.build.outDir) },
    closeBundle() {
      const html = readFileSync(resolve(outDir, 'index.html'), 'utf8')
      const out = html.replace(/<!-- og:start[\s\S]*?<!-- og:end -->/, CHALLENGE_TAGS)
      if (out === html) throw new Error('challenge-page: og markers not found in index.html')
      writeFileSync(resolve(outDir, 'challenge.html'), out)
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), challengePage()],
  server: {
    host: '0.0.0.0',
  },
})
