import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

const iconIndex = 'public/art/icons.json'
const wikiIndex = '.cache/wiki.json'
const sampleDir = `samples/v7/${JSON.parse(readFileSync('data/analysis.json', 'utf8')).revision}`

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [
    mode === 'mod' && {
      name: 'rank-window',
      transformIndexHtml: {
        order: 'pre',
        handler: (html) => html.replace('/src/main.tsx', '/src/mod/main.tsx'),
      },
    },
    viteSingleFile(),
    {
      name: 'hero-samples',
      apply: 'build',
      // Pages and WebView2 fetch only the current character. File builds stay standalone.
      generateBundle() {
        const files = readdirSync('data/samples').filter(file => /^\d+\.bin$/.test(file))
        if (mode === 'pages' || mode === 'mod') {
          for (const file of files) {
            const source = readFileSync('data/samples/' + file)
            this.emitFile({ type: 'asset', fileName: sampleDir + '/' + file, source })
          }
        }
      },
      transformIndexHtml: {
        order: 'post',
        handler(html) {
          if (mode === 'pages' || mode === 'mod') return html
          const tags = readdirSync('data/samples')
            .filter(file => /^\d+\.bin$/.test(file))
            .map(file => {
              const payload = readFileSync('data/samples/' + file, 'base64')
              return '<script type="application/octet-stream" id="hero-' + file + '">' + payload + '</script>'
            })
          return html.replace('<body>', '<body>' + tags.join(''))
        },
      },
    },
  ],
  define: {
    __BUILT_AT__: Date.now(),
    __SAMPLE_DIR__: JSON.stringify(sampleDir),
    __WIKI__: existsSync(wikiIndex) ? readFileSync(wikiIndex, 'utf8') : 'null',
    __GAME_ICONS__: existsSync(iconIndex) ? readFileSync(iconIndex, 'utf8') : '{}',
    __ART_FILES__: JSON.stringify(existsSync('public/art') ? readdirSync('public/art') : []),
  },
}))
