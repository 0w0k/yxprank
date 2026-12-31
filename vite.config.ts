import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

const iconIndex = 'public/art/icons.json'
const wikiIndex = '.cache/wiki.json'
const sampleDir = `samples/v5/${JSON.parse(readFileSync('data/analysis.json', 'utf8')).revision}`

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [
    viteSingleFile(),
    mode === 'pages' && {
      name: 'hero-samples',
      generateBundle() {
        const samples: Record<string, string> = JSON.parse(readFileSync('data/samples.json', 'utf8'))
        for (const [id, payload] of Object.entries(samples)) {
          const fileName = `${sampleDir}/${id}.bin`
          this.emitFile({ type: 'asset', fileName, source: Buffer.from(payload, 'base64') })
        }
      },
    },
  ],
  define: {
    __SAMPLE_DIR__: JSON.stringify(sampleDir),
    __WIKI__: existsSync(wikiIndex) ? readFileSync(wikiIndex, 'utf8') : 'null',
    __GAME_ICONS__: existsSync(iconIndex) ? readFileSync(iconIndex, 'utf8') : '{}',
    __ART_FILES__: JSON.stringify(existsSync('public/art') ? readdirSync('public/art') : []),
  },
}))
