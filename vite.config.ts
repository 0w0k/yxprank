import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

const iconIndex = 'public/art/icons.json'

export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  define: {
    __GAME_ICONS__: existsSync(iconIndex) ? readFileSync(iconIndex, 'utf8') : '{}',
    __ART_FILES__: JSON.stringify(existsSync('public/art') ? readdirSync('public/art') : []),
  },
})
