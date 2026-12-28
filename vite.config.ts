import { existsSync, readdirSync } from 'node:fs'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  define: {
    __ART_FILES__: JSON.stringify(existsSync('public/art') ? readdirSync('public/art') : []),
  },
})
